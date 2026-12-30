import path from 'path'
import fs from 'fs'
import _ from 'lodash-es'
import w from './wsemip.umd.js'
// import rollupNodeWorker from './rollupNodeWorker.mjs'
// import rollupWebWorker from './rollupWebWorker.mjs'
import { rollupWorkerCoreAt } from './rollupWorkerCore.mjs'
import { rollupCodeAt } from './rollupCode.mjs'
import { rejectWpt, rmTempFile, isPathStr, msgOptPath, snapOpt } from './wptCommon.mjs'


function mergeNodejs(fpSrcNW) {
    let c = `
    import nw from '${fpSrcNW}'
    export default nw
    `
    return c
}


function mergeBrowser(fpSrcWW) {
    let c = `
    import ww from '${fpSrcWW}'
    export default ww
    `
    return c
}


function mergeBoth(fpSrcNW, fpSrcWW) {
    let c = `
    import nw from '${fpSrcNW}'
    import ww from '${fpSrcWW}'
    
    function isWindow() {
        return typeof window !== 'undefined' && typeof window.document !== 'undefined'
    }
    
    let wk
    if(isWindow()){
        wk = ww 
    }
    else {
        wk = nw
    }
    
    export default wk
    `
    return c
}


function mergeCore(runin, fpSrcNW, fpSrcWW) {
    if (runin === 'both') {
        return mergeBoth(fpSrcNW, fpSrcWW)
    }
    else if (runin === 'nodejs') {
        return mergeNodejs(fpSrcNW)
    }
    else if (runin === 'browser') {
        return mergeBrowser(fpSrcWW)
    }
    throw new Error(`invalid runin[${runin}]`)
}


/**
 * 使用rollup轉譯檔案，並封裝至前端web worker與後端worker內
 *
 * 原始碼之預設匯出(type='function'時須有；type='object'時取預設匯出，無預設匯出則以具名匯出之命名空間為物件)以CommonJS模組包裝執行後取得，與worker之內部程式碼互不可見，worker內為嚴格模式；
 * 呼叫type='object'與工廠回傳物件之方法時以該物件為this，type='function'且execFunctionByInstance=true時this為undefined。
 * 設計限制：worker內之程式碼若自行註冊process之uncaughtException，或瀏覽器error事件呼叫preventDefault，錯誤不會使worker結束，呼叫將懸置；
 * 瀏覽器worker內以self.close()自行結束時外層無從得知，呼叫將懸置(nodejs之process.exit則以worker exit拒絕)。
 * 每次呼叫新建worker者(execFunctionByInstance、execObjectFunsByInstance為true)於nodejs執行失敗時，待該次之worker結束後才拒絕，拒絕值為原錯誤；成功時不等待。
 * 建置期檢查：原始碼(含相依)不可使用import.meta.url(inner以eval或blob執行而無模組位置；只判斷存在之守衛不在此限)；runin為browser時inner不得引用外部模組(含Node內建模組與列於external者，瀏覽器worker內無require)；其餘同rollupFile。皆於建置即reject且不產出。
 *
 * @param {Object} opt 輸入設定物件
 * @param {String} opt.name 輸入模組名稱字串，將來會掛於winodw下或於node引入使用
 * @param {String} [opt.type='object'] 輸入模組類型字串，可選'function'、'object'。若使用'function'，於初始化後可呼叫terminate銷毀；若使用'object'，預設execObjectFunsByInstance為true，執行完指定函數後亦自動銷毀，若改execObjectFunsByInstance為false，就一樣得於初始化後呼叫terminate銷毀。回傳函數或物件。轉譯後會掛載模組名稱至window下，若type使用'function'時則window['模組名稱']為函數，得自己初始化才能呼叫其內函數或監聽事件；若type使用'object'時則window['模組名稱']為物件，可直接呼叫其內函數預設'object'
 * @param {Array} opt.funNames 輸入模組可被呼叫的函數名稱陣列，各名稱須為非空字串，且不得為回傳物件之介面名稱(EventEmitter之方法與欄位如emit、on、once、off、terminate、__proto__等)，否則建置時reject
 * @param {Array} [opt.evNames=[]] 輸入模組可監聽的事件名稱陣列，只支援type='function'且execFunctionByInstance=false(工廠，由工廠回傳物件之on轉送事件)，其餘模式給予即建置時reject，預設[]
 * @param {String} opt.fpSrc 輸入原始碼檔案位置字串
 * @param {String} opt.fpTar 輸入轉譯完程式碼檔案儲存位置字串
 * @param {String} [opt.nameDistType=''] 輸入轉譯檔案名稱格式字串，可選'kebabCase'，預設''
 * @param {Function} [opt.hookNameDist=null]  輸入強制指定轉譯檔案名稱函數，預設null，會複寫nameDistType之處理結果
 * @param {String} [opt.formatOut='es'] 輸入欲轉譯成js格式字串，可選'umd'、'iife'、'es'，其中'iife'僅支援runin為'browser'，預設'es'
 * @param {String} [opt.targets=null] 輸入轉譯等級字串，可選'new'、'old'，給予時worker內外各層皆依此值轉譯；未給時worker內之使用者程式碼以'new'、外層與合併層以'old'轉譯，預設null
 * @param {String} [opt.runin='both'] 輸入執行環境字串，可選'both'、'nodejs'、'browser'，預設'both'
 * @param {Boolean} [opt.bNodePolyfill=false] 輸入轉譯是否自動加入Nodejs polyfill布林值，主要把Nodejs語法(例如fs)轉為瀏覽器端語法，限制(stream為舊版介面、自己之原始碼直接使用之process等全域須匯入)見rollupFile，預設false
 * @param {Boolean} [opt.execFunctionByInstance=true] 輸入若模組類型為物件type='function'時，是否將function視為使用獨立實體執行並自動銷毀實體布林值，例如原模組就是一個運算函數，不需要回傳eventemmitter監聽事件，預設true
 * @param {Boolean} [opt.execObjectFunsByInstance=true] 輸入若模組類型為物件type='object'時，各函式是否使用獨立實體執行布林值，例如使用到stream的各函式會因共用同一個實體導致降速，故各函數需自動有各自實體，預設true
 * @param {Boolean} [opt.bMinify=true] 輸入轉譯檔案是否進行壓縮布林值，預設true
 * @param {Boolean} [opt.keepFnames=false] 輸入當轉譯檔案需壓縮時，是否保留函數名稱布林值，預設false
 * @param {Array} [opt.mangleReserved=[]] 輸入當轉譯檔案需壓縮時，需保留函數名稱或變數名稱陣列，預設[]
 * @param {Array} [opt.mainFields=null] 輸入取用套件內環境入口時，可強制給予循序入口陣列，各入口可選'browser'、'module'、'main'，給予null則代表用rollup內建，預設null
 * @param {Object} [opt.globals={}] 輸入指定內外模組的關聯性物件，預設{}
 * @param {Array} [opt.external=[]] 輸入指定內部模組需引用外部模組陣列(字串以全名比對，深層子路徑須另列全名或改給RegExp)，未列入且無法解析之裸引用(Node內建模組除外)建置即失敗，預設[]
 * @param {Boolean} [opt.bLog=true] 輸入是否顯示預設log布林值，預設true
 */
async function rollupWorker(opt = {}) {

    //cwd, 進入時即取定(帳本R38): 各階段皆以此為準, 建置途中宿主改變工作目錄不影響
    let cwd = process.cwd()

    //snapOpt, opt之檢測與快照(帳本R33), 其後只用快照
    let so = snapOpt(opt)
    if (!so.ok) {
        return rejectWpt('WPT_INVALID_OPT', so.msg)
    }
    opt = so.opt

    //name
    let name = _.get(opt, 'name', null)
    if (!w.isestr(name)) {
        return rejectWpt('WPT_INVALID_NAME', msgOptPath('name'))
    }

    //fpSrc
    let fpSrc = _.get(opt, 'fpSrc', null)
    if (!w.fsIsFile(fpSrc)) {
        return rejectWpt('WPT_INVALID_FPSRC', 'invalid opt.fpSrc: must be an existing file')
    }
    fpSrc = path.resolve(cwd, fpSrc)

    //fn
    let fn = w.getFileName(fpSrc)

    //fpTar
    let fpTar = _.get(opt, 'fpTar', null)
    if (!isPathStr(fpTar)) {
        return rejectWpt('WPT_INVALID_FPTAR', msgOptPath('fpTar'))
    }
    fpTar = path.resolve(cwd, fpTar)

    //nameDistType
    let nameDistType = _.get(opt, 'nameDistType', null)

    //nameDist
    let nameDist = name
    if (nameDistType === 'kebabCase') {
        nameDist = _.kebabCase(name)
    }

    //hookNameDist
    let hookNameDist = _.get(opt, 'hookNameDist', null)
    if (_.isFunction(hookNameDist)) {
        nameDist = hookNameDist(nameDist, name, fn)
    }

    //formatOut, umd為瀏覽器端直接使用, es為供vue-cli或webpack使用
    let formatOut = _.get(opt, 'formatOut', null)
    if (!formatOut) {
        formatOut = 'es'
    }

    //targetsOuter, 合併層之轉譯等級: 給'new'或'old'即依值; 未給為'old'(與既有產物相同; 原以isbol檢查字串而給值無效, worker內外層之預設見rollupWorkerCore)
    let targets = _.get(opt, 'targets', null)
    let targetsOuter = 'old'
    if (targets === 'new' || targets === 'old') {
        targetsOuter = targets
    }

    //runin
    let runin = _.get(opt, 'runin', null)
    if (runin !== 'both' && runin !== 'nodejs' && runin !== 'browser') {
        runin = 'both'
    }

    //check, iife以全域識別子傳入external模組, nodejs版outer引用之worker_threads於任何環境皆非全域變數, 產物載入即拋ReferenceError, 故iife僅支援runin為browser
    if (formatOut === 'iife' && runin !== 'browser') {
        return rejectWpt('WPT_IIFE_RUNIN', `formatOut[iife] only supports runin[browser], but runin is [${runin}]`)
    }

    //formatOutCore, 中介產物須可被合併層import, iife無export故改用es; 其餘格式沿用使其產物不變
    let formatOutCore = formatOut === 'iife' ? 'es' : formatOut

    //bMinify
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

    //bLog
    let bLog = _.get(opt, 'bLog', null)
    if (!w.isbol(bLog)) {
        bLog = true
    }

    //console
    if (bLog) {
        console.log('transpiling: ' + w.getFileName(fpSrc))
    }

    //id, 相對寫法只供合併層之import(該層暫存檔與其同位於cwd), 檔案操作一律經abs取絕對路徑
    let id = w.genID()
    let fpSrcNW = `./temp-${id}-nw.js`
    let fpSrcWW = `./temp-${id}-ww.js`
    let fpSrcMg = `./temp-${id}-mg.js`
    let abs = (fp) => path.resolve(cwd, fp)

    async function core() {

        //rollupWorkerCore for nodejs worker
        let codeNW = ''
        if (runin === 'both' || runin === 'nodejs') {
            codeNW = await rollupWorkerCoreAt({
                ...opt, //沿用設定
                fpSrc,
                //rollupWorkerCore須使用formatIn(可不給)與formatOut
                formatOut: formatOutCore,
                runin: 'nodejs',
                bReturnCode: true,
                bLog: false,
            }, { cwd })
            fs.writeFileSync(abs(fpSrcNW), codeNW, 'utf8')
        }

        //rollupWorkerCore for browser web worker
        let codeWW = ''
        if (runin === 'both' || runin === 'browser') {
            codeWW = await rollupWorkerCoreAt({
                ...opt, //沿用設定
                fpSrc,
                //rollupWorkerCore須使用formatIn(可不給)與formatOut
                formatOut: formatOutCore,
                runin: 'browser',
                bReturnCode: true,
                bLog: false,
            }, { cwd })
            fs.writeFileSync(abs(fpSrcWW), codeWW, 'utf8')
        }

        //mergeCore, 合併nodejs與web的worker的程式碼
        let codeMerge = mergeCore(runin, fpSrcNW, fpSrcWW)
        fs.writeFileSync(abs(fpSrcMg), codeMerge, 'utf8')
        // fs.writeFileSync(`./z-2-node[both]-1-mergeBoth.js`, codeMerge, 'utf8')

        //rollupCode, 轉譯合併nodejs與web的worker的程式碼
        let codeRes = await rollupCodeAt(codeMerge, {
            //不沿用設定
            name: nameDist,
            formatOut, //rollupCode須使用formatIn(可不給)與formatOut
            targets: targetsOuter,
            bSourcemap: false, //rollupCode不提供sourcemap
            bBanner: false, //rollupCode不提供banner
            runin: runin === 'nodejs' ? 'nodejs' : 'browser', //outer執行環境若為單獨指定沒問題, 若指定為both, 則強制視為運行於browser
            bNodePolyfill: false, //outer不需使用node polyfill
            bMinify,
            keepFnames,
            mangleReserved,
            mainFields: null, //outer不需使用mainFields
            globals: { //因有已包含Nodejs與瀏覽器的worker封裝, 故需指定剔除Nodejs的inner的worker的引用即可
                'worker_threads': 'worker_threads',
                ...globals,
            },
            external: [
                'worker_threads',
                ...external,
            ],
            bLog: false,
        }, { cwd, bExternalBare: true }) //本層之檔案引用皆為上方寫出之暫存檔, 不得被external之RegExp比中(比中者成為外部引用, 而暫存檔於建置後即刪除, 帳本R41)

        //writeFileSync
        fs.writeFileSync(fpTar, codeRes, 'utf8')
        // fs.writeFileSync(`./z-2-node[both]-2-finall.js`, codeMerge, 'utf8')

        //console
        if (bLog) {
            console.log('\x1b[32m%s\x1b[0m', 'output: ' + w.getFileName(fpTar))
        }

    }

    //core, 建置錯誤原樣往外拋(同rollupFile、rollupCode、rollupWorkerCore), 呼叫端才能中止後續產製; 不可catch後只印出, 否則呼叫端照常往下而發布舊產物或缺產物
    await core()
        .finally(async () => {

            //rmTempFile, 不論轉譯成功失敗都刪除暫存檔; 失敗時部分暫存檔尚未建立, 以force略過不存在者, 不印出ENOENT(會被誤認為真因); 刪除失敗只留一行警告, 不印Error物件、不拋錯(帳本R20)
            let fps = [fpSrcMg]
            if (runin === 'both' || runin === 'nodejs') {
                fps.push(fpSrcNW)
            }
            if (runin === 'both' || runin === 'browser') {
                fps.push(fpSrcWW)
            }
            for (let fp of fps) {
                await rmTempFile(abs(fp))
            }

        })

}


export default rollupWorker
