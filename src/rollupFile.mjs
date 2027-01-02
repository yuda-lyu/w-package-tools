import fs from 'fs'
import path from 'path'
import _ from 'lodash-es'
import w from './wsemip.umd.js'
import { rollup } from 'rollup'
import rollupVue from './rollupVue.mjs' //包裝rollup-plugin-vue使產物不含建置機路徑, 帳本R30
import commonjs from '@rollup/plugin-commonjs'
import json from '@rollup/plugin-json'
import resolve from '@rollup/plugin-node-resolve'
import replace from '@rollup/plugin-replace'
import postcss from 'rollup-plugin-postcss'
// import babelForVue2 from 'rollup-plugin-babel' //才能轉譯vue2含async語法的組件
import terser from '@rollup/plugin-terser'
import rollupNodePolyfills from './rollupNodePolyfills.mjs' //包裝rollup-plugin-node-polyfills使__dirname不含建置機路徑, 帳本R30
import presetEnv from '@babel/preset-env'
import pluginTransformRuntime from '@babel/plugin-transform-runtime'
import rollupBabel from './rollupBabel.mjs' //取代@rollup/plugin-babel(其peer至7.1.0仍為@babel/core ^7), 帳本R25
import getPks from './getPks.mjs'
import { genBuildCheck } from './buildCheck.mjs'
import { genExternalInterop } from './externalInterop.mjs'
import { genBrowserWarning } from './browserFiles.mjs'
import lodashPatch from './lodashPatch.mjs' //被打包之lodash-es於umd、cjs產物內與原始碼形式同一行為, 帳本R37
import { rejectWpt, wptError, isPathStr, msgOptPath, snapOpt, readOptReplace, KEY_NODE_ENV, MSG_INVALID_REPLACE } from './wptCommon.mjs'


// let babelForJs = babel
// let babelForVue2 = babel


//findFpSrc, 內部用: 由opt之fpSrc, 或fdSrc與fn, 取得欲轉譯檔之絕對路徑(相對者以cwd起算), 不為既有檔即拋錯; 供rollupFile與rollupFiles(清空輸出夾之前先逐檔檢測, 帳本R39)共用, opt須為snapOpt之快照
//  fdSrc給定即須為既存資料夾(路徑不可用即拒絕, 不靜默改用'./'), 未給才為'./'
//  訊息不含傳入之路徑(V20), 絕對路徑另置於錯誤物件之fpSrc欄位供辨識是哪一檔(rollupFiles逐檔轉譯)
function findFpSrc(opt, cwd) {
    let fpSrc = ''
    let msg = ''
    if (w.isestr(opt.fpSrc)) {
        fpSrc = path.resolve(cwd, opt.fpSrc)
        msg = 'invalid opt.fpSrc: must be an existing file'
    }
    else {
        let fdSrc = './' //工作目錄本身可為連結(fsIsFolder不收), 故未給者不檢查
        if (w.isestr(opt.fdSrc)) {
            fdSrc = opt.fdSrc
            if (!w.fsIsFolder(path.resolve(cwd, fdSrc))) {
                throw wptError('WPT_INVALID_FDSRC', `invalid opt.fdSrc[${fdSrc}]: not a folder`)
            }
        }
        if (!isPathStr(opt.fn)) {
            throw wptError('WPT_INVALID_FPSRC', msgOptPath('fn'))
        }
        fpSrc = path.resolve(cwd, fdSrc, opt.fn)
        msg = 'invalid opt.fn: must be an existing file in opt.fdSrc'
    }
    if (!w.fsIsFile(fpSrc)) {
        throw Object.assign(wptError('WPT_INVALID_FPSRC', msg), { fpSrc })
    }
    return fpSrc
}


//getOutName, 內部用: 由opt與欲轉譯檔之絕對路徑取得輸出檔名之各段{ nameDist, format, extOut }, 輸出檔名為`${nameDist}.${format}.${extOut}`; 供rollupFile與rollupFiles(清空輸出夾之前先算出全部輸出檔, 帳本R40)共用, opt須為snapOpt之快照
function getOutName(opt, fpSrc) {

    //nameTrue
    let nameTrue = w.getFileTrueName(fpSrc)

    //nameDist
    let nameDist = nameTrue
    if (_.get(opt, 'nameDistType', null) === 'kebabCase') {
        nameDist = _.kebabCase(nameTrue)
    }

    //hookNameDist
    let hookNameDist = _.get(opt, 'hookNameDist', null)
    if (w.isfun(hookNameDist)) {
        nameDist = hookNameDist(nameDist, nameTrue, opt.fn ?? '') //fn為null同未給
    }

    //format
    let format = _.get(opt, 'format', null)
    if (!w.isestr(format)) {
        format = 'umd'
    }

    //extOut
    let extOut = _.get(opt, 'ext', null)
    if (extOut === null && format === 'es') {
        extOut = 'mjs' //若使用es且沒指定ext就改副檔名為mjs
    }
    if (extOut !== 'js' && extOut !== 'mjs') {
        extOut = 'js'
    }

    return { nameDist, format, extOut }
}


/**
 * 使用rollup轉譯檔案
 *
 * 建置期檢查(依tree-shaking後之產物判定，任一不通過即reject且不產出)：
 * ①產物仍引用之無法解析裸引用(套件或子路徑不存在、不存在之node:模組)建置失敗，Node內建模組除外(但iife、或runin為browser且bNodePolyfill時，未明列於external之內建模組亦失敗)；只以受守衛(try、.catch)之動態import()引用之選用相依只警告；確為執行期由使用端提供之模組須明列於opt.external；
 * ②require(非字面值)會被commonjs換成呼叫即拋錯之樁，未受守衛(不在try內)之呼叫即建置失敗；
 * ③format非es時，原始碼(含被打包之相依)取用import.meta之url以外屬性(dirname、filename、resolve、main、env、glob等)須受守衛(typeof、??、?.、條件判斷)，否則建置失敗(rollup只模擬url，其餘換成undefined)；亦不得寫入import.meta、以別名或解構取出url以外屬性；
 * ④format為umd或cjs時，使用import.meta(含只取用其本身而未取url，如typeof import.meta)處之各層函數、區塊與參數不得宣告其墊片所引用之名稱(__filename；umd另有location，含檔案最外層者；runin為browser時另有globalThis、encodeURI、encodeURIComponent)，否則墊片綁到該宣告而載入即TDZ或得錯值；壓縮之後再檢查一次；
 * ⑤format非es、system時，入口不得同時有default匯出與具名匯出(含export *)，否則產物之module.exports(iife之全域、amd之模組值)成為{ default, ...具名 }而非default本身(require()與<script>用法即壞)；入口只留default(具名者移至另一模組或掛在default上)，只有default或只有具名者照常。
 *
 * import.meta.url於umd、cjs為產物檔之URL(非原始碼位置)：於Node以__filename求得，與有無全域document、location無關(測試環境、伺服端渲染亦同)；於瀏覽器以<script>載入者為該script之網址，於classic worker以importScripts載入者為worker本身之網址；於iife為該script之網址。
 *
 * runin為browser且bNodePolyfill時，產物內有未匯入即使用、且未以typeof或try守衛之Node全域(process、global、Buffer、setImmediate、__dirname、__filename)者，建置時印一則警告列出模組檔與名稱，不影響產物：polyfill只補node_modules內.js檔之前述名稱(不含setImmediate)，其餘於瀏覽器執行到該處即ReferenceError；應改為匯入(如import process from 'process'、import { Buffer } from 'buffer')或加守衛。
 *
 * 產物(含.map)不含建置機之完整路徑，且同一原始碼於不同資料夾建置之vue產物相同：vue之樣式不附source map(無sourceURL、sourceMappingURL)，scopeId由元件檔名與編譯後之模板、樣式決定，<style module>之類名為「元件檔名-類名-雜湊」；bNodePolyfill時相依套件之__dirname、__filename為相對於cwd之路徑(如'/node_modules/xxx')；.map之sources無法以相對路徑表示(跨磁碟機)時只留檔名。
 *
 * @param {Object} opt 輸入設定物件
 * @param {String} opt.fn 輸入原始碼檔案名稱字串，檔案需含副檔名，不含所在資料夾
 * @param {String} [opt.fdSrc='./'] 輸入原始碼檔案所在資料夾字串，給定時須為既存資料夾否則reject(不改用'./')，未給才為'./'，預設'./'
 * @param {String} [opt.fdTar=null] 輸入轉譯檔案至儲存資料夾字串，給定時為寫檔模式(資料夾不存在則於各項輸入檢測通過後建立，為檔案或無法建立則reject)並回傳'finish'；未給(undefined、null)時為回傳程式碼模式，於記憶體產出、不寫入任何檔案且不產生sourcemap，回傳轉譯後程式碼字串；給了而無效(空字串、非字串、含NUL字元、讀取拋錯)即reject(WPT_INVALID_OPT)，不視為未給，預設null
 * @param {String} [opt.nameDistType=''] 輸入轉譯檔案名稱格式字串，可選'kebabCase'，預設''
 * @param {Function} [opt.hookNameDist=null]  輸入強制指定轉譯檔案名稱函數，預設null，會複寫nameDistType之處理結果
 * @param {String} [opt.format='umd'] 輸入轉譯格式字串，可選'umd'、'iife'、'es'，預設'umd'
 * @param {String} [opt.targets='old'] 輸入轉譯等級字串，可選'new'、'old'，預設'old'
 * @param {String} [opt.ext='js'] 輸入轉譯檔案副檔名字串，可選'js'、'mjs'，預設'js'
 * @param {Boolean} [opt.bSourcemap=true] 輸入轉譯檔案是否提供sourcemap布林值，僅寫檔模式有效(回傳程式碼模式一律不產生)，預設true
 * @param {Boolean} [opt.bBanner=true] 輸入轉譯檔案是否帶有開頭banner布林值，預設true
 * @param {String} [opt.runin='browser'] 輸入執行環境字串，可選'nodejs'、'browser'，預設'browser'。供Node.js使用之套件應給'nodejs'；未給而產物引用Node內建模組且打包了依賴之瀏覽器版檔案者，建置完成後以console.log印警告(不影響產物)
 * @param {Boolean} [opt.bResolveExtPath=true] 輸入是否啟用[深層子路徑無副檔名引用之補全解析]布林值，針對套件(如echarts-gl)以無副檔名寫法深層引用他套件(如'zrender/lib/core/LRU')、而被引用套件exports末端為萬用對應"./*"導致rollup載入ENOENT之情形，先試原樣解析、失敗才補.js重試，因自有套件會逐層被自有套件引用故預設需開啟，預設true
 * @param {Boolean} [opt.bNodePolyfill=false] 輸入當runin='browser'時，轉譯檔案是否自動加入node polyfill布林值，主要把node專用語法(例如fs)轉為瀏覽器端語法；其stream為舊版介面(沒有destroy、destroyed、errored、readableEnded、writableEnded、非同步迭代與pipeline等)，原始碼須自行處理；自己之原始碼直接使用之process、Buffer等全域不會補上，須匯入，預設false
 * @param {Boolean} [opt.bMinify=true] 輸入轉譯檔案是否進行壓縮布林值，預設true
 * @param {Boolean} [opt.keepFnames=false] 輸入當轉譯檔案需壓縮時，是否保留函數名稱布林值，預設false
 * @param {Array} [opt.mangleReserved=[]] 輸入當轉譯檔案需壓縮時，需保留函數名稱或變數名稱陣列，預設[]
 * @param {Array} [opt.mainFields=null] 輸入取用套件內環境入口時，可強制給予循序入口陣列，各入口可選'browser'、'module'、'main'，給予null則代表用rollup內建，預設null
 * @param {Object} [opt.globals={}] 輸入指定內外模組的關聯性物件，預設{}
 * @param {Array} [opt.external=[]] 輸入指定內部模組需引用外部模組陣列(字串以全名比對，深層子路徑須另列全名或改給RegExp)，未列入且無法解析之裸引用(Node內建模組除外)建置即失敗，預設[]
 * @param {Object} [opt.replace=null] 輸入於建置時替換原始碼(含被打包之相依)內運算式之物件，鍵為原始碼內之運算式字串(如'process.env.USE_CACHE')、值為替換後之程式碼字串(須為合法程式碼，如'"abc"'、'false'、'void 0')，經@rollup/plugin-replace(preventAssignment: true)與內建之'process.env.NODE_ENV'並存；以整個識別字為界(前後不得緊接識別字字元，後方不得緊接'.')，故'process.env.X'不替換'process.env.X.length'中之該段；賦值左側('process.env.X = 1'，僅'='，不含'+='等)不替換。未給(undefined、null)則不替換，產物與未有此選項時逐位元組相同。本選項決定產物內容，給了而無效即reject(WPT_INVALID_REPLACE，訊息'invalid opt.replace: must be an object of non-empty keys and string values'，不含傳入之值)，不視為未給，且先於任何寫檔或建立資料夾：須為一般物件(原型為Object.prototype或null；陣列、函數、類別實例、Map等無效)、鍵不得為空字串或'__proto__'、不得與內建同鍵('process.env.NODE_ENV')、值須為原始字串(空字串有效，表示刪除該運算式)，鍵之讀取或值之讀取拋錯亦無效；空物件{}有效(不替換)。rollupWorker、rollupParfor、rollupVueToHtml不支援本選項，預設null
 * @param {Boolean} [opt.bLog=true] 輸入是否顯示預設log布林值，預設true
 */
async function rollupFile(opt = {}) {
    return rollupFileAt(opt)
}


//rollupFileAt, 內部用(非公開API): 同rollupFile, 另收internal(見rollupFileCore)
async function rollupFileAt(opt, internal = {}) {

    //rollupFileCore
    let r = await rollupFileCore(opt, internal)

    //回傳程式碼模式回傳程式碼, 寫檔模式回傳'finish'
    if (r.bReturnCode) {
        return r.code
    }
    return 'finish'
}


//rollupFileCore, 內部用(非公開API): 轉譯並回傳{ bReturnCode, code, exports }, exports為rollup之chunk.exports(回傳程式碼模式才有), 供rollupWorkerCore於建置期檢查預設匯出; 此資訊不經公開opt交出
//  internal: 內部呼叫者之設定(不經公開opt), { workerInner: rollupWorkerCore之inner之runin('nodejs'或'browser'), 建置期另檢查inner不得使用import.meta.url、瀏覽器inner不得引用外部模組(帳本R16③、R17③),
//    cwd: 公開入口進入時之工作目錄, 於公開入口進入後才(await之後)呼叫者須給, 未給為呼叫當下者; 相對路徑與package.json皆以此為準, 建置途中宿主改變工作目錄不影響(帳本R38),
//    out: rollupFiles於清空前已算出之輸出檔名各段(getOutName之回傳, 帳本R40), bExternalBare: external只比對套件名稱而不比對檔案位置(rollupParfor與rollupWorker之合併層, 帳本R41),
//    bNodeBuiltin: runin為nodejs時未明列之Node內建模組視同明列於external與globals(rollupFiles, 帳本R46),
//    bRuninDefault: opt.runin為呼叫者所補之預設值而非使用者所給, name: 警告內之顯示名稱(未給為來源檔名; 皆供rollupCodeAt, 帳本R43) }
async function rollupFileCore(opt = {}, internal = {}) {
    let cwd = internal.cwd ?? process.cwd()

    //snapOpt, opt之檢測與快照(帳本R33), 其後只用快照
    let so = snapOpt(opt, ['fdTar'])
    if (!so.ok) {
        return rejectWpt('WPT_INVALID_OPT', so.msg)
    }
    opt = so.opt

    //bLog
    let bLog = _.get(opt, 'bLog', null)
    if (!w.isbol(bLog)) {
        bLog = true
    }

    //replace, 帳本R27: 使用者之替換表, 須先於任何副作用(fdTar之建立)檢測; K3例外, 給了而無效即reject, 不視為未給
    let rep = readOptReplace(opt)
    if (!rep.ok) {
        return rejectWpt('WPT_INVALID_REPLACE', MSG_INVALID_REPLACE)
    }

    //pkg
    let pkg = getPks(path.resolve(cwd, './package.json'))

    //env
    let env = process.env.NODE_ENV

    //fpSrc, 欲轉譯的檔案, 不可用即reject(async函數內拋錯)
    let fpSrc = findFpSrc(opt, cwd)

    //console
    if (bLog) {
        console.log('transpiling: ' + w.getFileName(fpSrc))
    }

    //extIn
    let extIn = _.toLower(w.strdelleft(path.extname(fpSrc), 1))

    //nameDist, format, extOut, 輸出檔名之各段; rollupFiles已於清空前算出者直接沿用, 不再呼叫hookNameDist(帳本R40)
    let { nameDist, format, extOut } = internal.out ?? getOutName(opt, fpSrc)

    //fdTar, 給定即為寫檔模式, 資料夾不存在則建立, 為檔案或無法建立即reject: 不可靜默改走回傳程式碼模式而不產出(呼叫端以為已寫檔, 等同吞錯); 未給才為回傳程式碼模式
    //  置於replace、來源檔與檔名回呼之後: 輸入無效時不留下空資料夾(帳本R39)
    let fdTar = ''
    let bReturnCode = !w.isestr(opt.fdTar)
    if (!bReturnCode) {
        fdTar = path.resolve(cwd, opt.fdTar)
        if (!w.fsIsFolder(fdTar)) {
            w.fsCreateFolder(fdTar) //失敗時不拋錯(回傳error物件), 由下方之檢查判定
        }
        if (!w.fsIsFolder(fdTar)) {
            return rejectWpt('WPT_INVALID_FDTAR', `invalid opt.fdTar[${opt.fdTar}]: not a folder and can not be created`)
        }
    }

    //targets
    let targets = _.get(opt, 'targets', null)
    if (targets === 'new') {
        targets = 'last 2 Chrome versions'
    }
    else {
        targets = 'defaults' //> 0.5%, last 2 versions, Firefox ESR, not dead
    }

    //license
    let license = _.get(opt, 'license', null)
    if (!w.isestr(license)) {
        license = 'MIT'
    }

    //bSourcemap
    let bSourcemap = _.get(opt, 'bSourcemap', null)
    if (!w.isbol(bSourcemap)) {
        bSourcemap = true
    }

    //banner
    let bBanner = _.get(opt, 'bBanner', null)
    if (!w.isbol(bBanner)) {
        bBanner = true
    }

    //banner
    let cbanner = null
    if (bBanner) {
        cbanner = `/*!\n * ${nameDist} v${pkg.version}\n * (c) 2018-2021 ${pkg.author}\n * Released under the ${license} License.\n */`
    }
    let banner = cbanner

    //runin
    let runin = _.get(opt, 'runin', null)
    let bRuninDefault = internal.bRuninDefault === true //是否未給(或給了非法值)而用預設者, rollupCodeAt已補為browser故由internal告知
    if (runin !== 'nodejs' && runin !== 'browser') {
        if (runin !== null) {
            console.log(`invalid runin[${runin}], set to 'browser'`) //未給即用預設browser, 給了非法值才提示
        }
        runin = 'browser'
        bRuninDefault = true
    }

    //bResolveExtPath
    let bResolveExtPath = _.get(opt, 'bResolveExtPath', null)
    if (!w.isbol(bResolveExtPath)) {
        bResolveExtPath = true
    }

    //bNodePolyfill, 提供使用node用api的轉譯
    let bNodePolyfill = _.get(opt, 'bNodePolyfill', null)
    if (!w.isbol(bNodePolyfill)) {
        bNodePolyfill = false
    }

    //minify
    let bMinify = _.get(opt, 'bMinify', null)
    if (!w.isbol(bMinify)) {
        bMinify = true
    }

    //keepFnames
    let keepFnames = _.get(opt, 'keepFnames', null)
    if (!w.isbol(keepFnames)) {
        keepFnames = false
    }

    //mangleReserved
    let mangleReserved = _.get(opt, 'mangleReserved', null)
    if (!w.isarr(mangleReserved)) {
        mangleReserved = [] //可禁止使用'$', 因有些技術使用取代字串成轉譯後程式碼, 若轉譯後程式碼內含$&會導致觸發regex的插入匹配的字串, 從而造成非預期問題
    }

    //mainFields
    let mainFields = _.get(opt, 'mainFields', null)
    if (!w.isearr(mainFields)) {
        mainFields = null
    }

    //globals, 提供字串需解析成物件, 指定內外模組的關聯性，左邊key為內部使用之模組名稱，右邊value為外部提供之模組名稱
    let globals = _.get(opt, 'globals', null)
    if (!w.isobj(globals)) {
        globals = {}
    }

    //external, 提供字串需解析成陣列, 指定哪些內部模組需引用外部模組
    let external = _.get(opt, 'external', null)
    if (!w.isarr(external)) {
        external = []
    }

    //plugins
    let plugins = []

    plugins.push(json())

    //replace, 替換表以values給外掛(不展開於選項頂層): 使用者之鍵若為include、exclude、delimiters、sourceMap、preventAssignment、objectGuards、values等外掛之選項名, 於頂層會被當選項而非替換項(帳本R27);
    //內建之NODE_ENV置前, 使用者之鍵已於readOptReplace拒絕與之同鍵, 故不會覆蓋; 未給時values僅有NODE_ENV一項, 與原頂層寫法等價(產物逐位元組相同)
    plugins.push(replace({
        'preventAssignment': true,
        'values': {
            [KEY_NODE_ENV]: JSON.stringify(env),
            ...(rep.given ? rep.values : null),
        },
    }))

    if (extIn === 'vue') {
        plugins.push(rollupVue())
    }

    //lodashPatch, 被打包之lodash-es不看產物外層之exports與module(帳本R37): 否則umd、cjs產物內cloneDeep、merge對Buffer得到共用記憶體之值, 與原始碼形式不同
    plugins.push(lodashPatch())

    plugins.push(commonjs())

    if (runin === 'browser' && bNodePolyfill) {
        //要放在commonjs之後否則無法處理require語法
        plugins.push(rollupNodePolyfills(cwd))
    }

    if (true) {

        //resolveExtSubpath, 深層子路徑無副檔名引用之補全解析
        //why: 部分套件(如echarts-gl)之esm原始碼以無副檔名寫法深層引用他套件(如'zrender/lib/core/LRU'),
        //而被引用套件(echarts, zrender)之package.json exports末端為萬用對應"./*": "./*",
        //依Node規範該對應原樣輸出不補副檔名, resolve(node-resolve)會回傳無副檔名之實體路徑, rollup載入時直接ENOENT,
        //且node-resolve之mainFields/exportConditions選項皆無法繞過(15.3.1與16.0.3實測皆然);
        //webpack對此類引用內建[補.js重試]行為(fullySpecified=false), 故同一套件於webpack可編譯而rollup失敗,
        //此plugin等效補上webpack行為, 且採fallback-first: 先試原樣解析, 成功且檔案存在則完全不介入(維持既有行為逐byte不變),
        //僅當原樣解析失敗(null)或解析出不存在之實體路徑時才補.js重試, 重試仍走完整解析鏈並驗證實體檔案存在才採用,
        //避免對現行正常引用搶答補.js造成劫持(如@babel/runtime之'./helpers/x'於import條件映射esm版, 補.js可能誤導向cjs版);
        //預設開啟(bResolveExtPath=true), 因自有套件會逐層被自有套件引用(如引用w-echarts-vue之自有套件),
        //下游打包時同樣會經過echarts-gl此類引用, 須靠預設開啟才能編譯, 故僅提供可選關閉不提供可選開啟
        if (bResolveExtPath) {
            plugins.push({
                name: 'resolve-ext-subpath',
                resolveId: async function(source, importer, options) {
                    if (source.startsWith('\0')) { //虛擬模組(commonjs proxy等)不介入
                        return null
                    }
                    let bBare = /^[^./\\]/.test(source) //裸套件引用(非相對/絕對路徑)
                    let bDeep = source.indexOf('/') >= 0 //深層子路徑
                    let bNoExt = path.extname(source) === '' //無副檔名
                    if (bBare && bDeep && bNoExt) {
                        //先試原樣解析, 成功且(為external或檔案存在)則不介入, 交回原流程
                        let r0 = await this.resolve(source, importer, { ...options, skipSelf: true })
                        if (r0 && (r0.external || fs.existsSync(r0.id))) {
                            return null
                        }
                        //原樣解析失敗或解析出不存在之實體路徑, 補.js重試
                        let r = await this.resolve(`${source}.js`, importer, { ...options, skipSelf: true })
                        if (r && !r.external && fs.existsSync(r.id)) {
                            return r
                        }
                    }
                    return null
                },
            })
        }

        let resolveOpt = {}
        if (runin === 'browser') {
            resolveOpt = {
                preferBuiltins: false,
                browser: true,
            }
        }
        else {
            resolveOpt = {
                preferBuiltins: true,
                browser: false,
            }
        }
        if (w.isearr(mainFields)) {
            //package.json內 browser:true => mainFields預設值['browser', 'module', 'main']
            //package.json內 browser:false => mainFields預設值['module', 'main']
            resolveOpt.mainFields = mainFields
        }
        plugins.push(resolve(resolveOpt))
    }

    //babelOpt, 帳本R25: 不讀使用端之babel設定(babel.config.*、.babelrc*、package.json之babel鍵), 其內容(如Babel 8已移除之useBuiltIns、corejs)與其以字串指名之外掛(自使用端根目錄解析, 版本取決於安裝擺放)皆不影響建置;
    //preset與外掛傳入本檔import之模組本身(自本套件位置解析), 不以字串指名;
    //轉譯等級只由targets決定: 頂層亦給targets並關閉browserslistConfigFile, 否則core於無頂層targets時會自cwd讀使用端之browserslist設定(.browserslistrc、package.json之browserslist鍵、環境變數BROWSERSLIST), 設定衝突或無效即建置失敗, 且讀api.targets()之外掛所見與preset不同
    let babelOpt = {
        babelrc: false,
        configFile: false,
        browserslistConfigFile: false,
        targets,
        presets: [
            [
                presetEnv,
                {
                    // modules: false,
                    targets,
                }
            ]
        ],
        plugins: [
            pluginTransformRuntime, //helpers改為引用@babel/runtime/helpers/*(同@rollup/plugin-babel之babelHelpers:'runtime'); 其預設version為8.0.0-beta.0, 較其新之helper改為內嵌; 引用自被轉譯檔之位置解析(帳本R25已知限制)
            // '@babel/plugin-proposal-nullish-coalescing-operator', //browser與nodejs已支援
            // '@babel/plugin-proposal-object-rest-spread', //browser與nodejs已支援
            // '@babel/plugin-proposal-optional-chaining', //browser與nodejs已支援
        ]
    }
    let babelPlugin
    // if (extIn === 'vue') {
    //     babelOpt.runtimeHelpers = true //給rollup-plugin-babel用, 為舊版babel設定
    //     babelPlugin = babelForVue2(babelOpt)
    // }
    // else {
    //     babelOpt.babelHelpers = 'runtime' //新版babel設定
    //     babelPlugin = babelForJs(babelOpt)
    // }
    babelPlugin = rollupBabel(babelOpt)
    plugins.push(babelPlugin)

    plugins.push(postcss({
        extensions: ['.css']
    }))

    //genBuildCheck, 建置期檢查(帳本R16、R17、R29、R44): 外掛須在terser之前以檢查未壓縮之輸出, onwarn記錄rollup之UNRESOLVED_IMPORT; workerInner由rollupWorkerCore經第二參數給定(不經公開opt)
    let bc = genBuildCheck({ external, runin, bNodePolyfill, workerInner: _.get(internal, 'workerInner', null) })
    plugins.push(bc.plugin)

    //genExternalInterop, 外部套件之預設匯入取其default(帳本R32): 外掛把其預設匯入改為引用虛擬模組, 於該處取default; ei.external取代陣列供下方inputOptions
    //  bNodeBuiltin: rollupFiles之Node端產物, 未明列之Node內建模組視同明列(帳本R46); iife產物不可能取得內建模組, 仍由genBuildCheck擋下(帳本R16)
    let bNodeBuiltin = internal.bNodeBuiltin === true && runin === 'nodejs' && format !== 'iife'
    let ei = genExternalInterop({ external, globals, format, bBare: internal.bExternalBare === true, bNodeBuiltin })
    plugins.push(ei.plugin)

    if (bMinify) {
        // plugins.push(terser.terser({
        //     output: {
        //         comments: false, //default
        //     },
        // }))
        plugins.push(terser({
            keep_fnames: keepFnames,
            mangle: {
                reserved: mangleReserved
            }
        }))
        plugins.push(bc.pluginMin) //壓縮後再核對import.meta.url之墊片, 須在terser之後(帳本R17②)
    }

    //fpTar, 轉譯後檔案; 回傳程式碼模式不寫檔, 此名稱只供rollup為產出命名
    let fpTar = ''
    if (!bReturnCode) {
        fpTar = path.resolve(fdTar, `${nameDist}.${format}.${extOut}`)
    }
    else {
        fpTar = path.resolve(cwd, `./temp-${w.genID()}`)
    }
    // console.log('fpTar', fpTar)

    //inputOptions
    let inputOptions = {
        external: ei.external,
        input: fpSrc,
        // treeshake: false,
        plugins,
        onwarn: bc.onwarn, //記錄無法解析之裸引用並照常輸出警告, 由bc.plugin依產物判定(帳本R16①); onwarn為rollup 5之正式選項, log掛鉤只此一個
    }

    //outputOptions
    let outputOptions = {
        banner,
        globals: ei.globals,
        format, //若format='umd', 則會被當成browser環境編譯, 偵測不支援套件而提示Creating a browser bundle that depends on Node.js built-in modules...
        name: nameDist,
        file: fpTar,
        inlineDynamicImports: true, //有些套件例如pyodide內會使用動態加載技術, 故得使用inlineDynamicImports
        sourcemap: bReturnCode ? false : bSourcemap, //回傳程式碼模式不產生sourcemap: 無檔可指, 產出則回傳碼末行指向不存在之檔案(帳本R14)
        sourcemapExcludeSources: true,
        sourcemapScopes: false, //rollup 5預設於map另寫作用域資訊(scopes欄), map約大一成而未有使用者讀取, 關閉以維持rollup 4時之map內容
        sourcemapPathTransform: (source) => path.isAbsolute(source) ? path.basename(source) : source, //來源與輸出分屬不同根(跨磁碟機)時rollup只能給完整路徑, 改只留檔名, 帳本R30
    }

    //bundle
    let bundle = await rollup(inputOptions)

    //回傳程式碼模式以generate於記憶體產出, 不寫任何檔案(cwd零寫入, 帳本R14); 寫檔模式才write
    let code = ''
    let exports = []
    let output = []
    if (bReturnCode) {

        //generate
        output = (await bundle.generate(outputOptions)).output

        //check, 回傳程式碼模式只能交出單一程式碼, 產出多項(外掛emitFile之asset等)即reject, 不可靜默丟失
        if (output.length > 1) {
            return rejectWpt('WPT_MULTI_OUTPUT', `return-code mode of rollupFile can not output multiple files: ${_.join(_.map(output, 'fileName'), ', ')}`)
        }

        //code, exports
        code = output[0].code
        exports = output[0].exports

    }
    else {

        //write
        output = (await bundle.write(outputOptions)).output

    }

    //console
    if (bLog && !bReturnCode) {
        console.log('\x1b[32m%s\x1b[0m', 'output: ' + w.getFileName(fpTar))
    }

    //genBrowserWarning, 未給runin之Node端產物含依賴之瀏覽器版時警告, 只印出, 不影響產物與回傳值(帳本R43); 有bNodePolyfill者已表明供瀏覽器使用
    if (bRuninDefault && !bNodePolyfill) {
        let msg = genBrowserWarning(output[0], bReturnCode ? internal.name ?? w.getFileName(fpSrc) : w.getFileName(fpTar))
        if (msg !== '') {
            console.log(msg)
        }
    }

    return {
        bReturnCode,
        code,
        exports,
    }
}


export { findFpSrc, getOutName, rollupFileAt, rollupFileCore }
export default rollupFile
