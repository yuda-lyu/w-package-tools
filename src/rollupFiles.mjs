import path from 'path'
import w from './wsemip.umd.js'
import { findFpSrc, getOutName, rollupFileAt } from './rollupFile.mjs'
import { cleanFolderStrict } from './buildCheck.mjs'
import { rejectWpt, isPathStr, snapOpt, readOptReplace, MSG_INVALID_REPLACE } from './wptCommon.mjs'


/**
 * 使用rollup轉譯檔案
 *
 * 建置期檢查同rollupFile，fns各檔即入口(format非es、system時，任一檔同時有default與具名匯出即reject)。
 * 各項輸入皆先於清空fdTar檢測，任一無效即reject且不更動fdTar。
 * 給定fdTar時，清空前先算出各檔之輸出檔(名稱、format、ext)，有相同者(不分大小寫，各平台一致)即reject(WPT_DUPLICATE_OUTPUT，訊息列出相撞之檔案名稱，錯誤物件之duplicates為其分組)。
 * fdTar內原有之檔會先全部刪除：各檔直接或間接匯入之檔不得放在其中，否則已被刪除而建置失敗(只檢查fns各檔本身，不檢查其匯入之檔)。
 *
 * @param {Object} opt 輸入設定物件
 * @param {String|Array} opt.fns 輸入原始碼檔案名稱字串或非空之字串陣列，各檔案含副檔名，不含所在資料夾；非此類(空字串、空陣列、任一項非字串或為空字串)即reject(WPT_INVALID_FNS)，任一檔不存在亦reject(WPT_INVALID_FPSRC)
 * @param {String} [opt.fdSrc='./'] 輸入原始碼檔案所在資料夾字串，給定時須為既存資料夾否則reject(WPT_INVALID_FDSRC)，預設'./'
 * @param {String} [opt.fdTar=null] 輸入轉譯檔案至儲存資料夾字串，給定時先清空該資料夾(不存在則建立)，清空失敗(含暫時性占用重試後仍失敗)即reject且不建置；任一來源檔位於該資料夾之內(連結解開後再判定一次)即reject(WPT_CLEAN_FOLDER)而不清空；未給(undefined、null)時不清空且為回傳程式碼模式；給了而無效(空字串、非字串、含NUL字元、讀取拋錯)即reject(WPT_INVALID_OPT)，不視為未給，預設null
 * @param {String} [opt.nameDistType=''] 輸入轉譯檔案名稱格式字串，可選'kebabCase'，預設''
 * @param {Function} [opt.hookNameDist=null]  輸入強制指定轉譯檔案名稱函數，每檔呼叫一次，給定fdTar時於清空前即依序呼叫全部檔案，預設null，會複寫nameDistType之處理結果
 * @param {String} [opt.format='umd'] 輸入轉譯格式字串，可選'umd'、'iife'、'es'，預設'umd'
 * @param {String} [opt.targets='old'] 輸入轉譯等級字串，可選'new'、'old'，預設'old'
 * @param {String} [opt.ext='js'] 輸入轉譯檔案副檔名字串，可選'js'、'mjs'，預設'js'
 * @param {Boolean} [opt.bSourcemap=true] 輸入轉譯檔案是否提供sourcemap布林值，預設true
 * @param {Boolean} [opt.bBanner=true] 輸入轉譯檔案是否帶有開頭banner布林值，預設true
 * @param {String} [opt.runin='browser'] 輸入執行環境字串，可選'nodejs'、'browser'，預設'browser'。供Node.js使用之套件應給'nodejs'；未給而產物引用Node內建模組且打包了依賴之瀏覽器版檔案者，建置完成後以console.log印警告(不影響產物)
 * @param {Boolean} [opt.bNodePolyfill=false] 輸入轉譯檔案是否自動加入Nodejs polyfill布林值，主要把Nodejs語法(例如fs)轉為瀏覽器端語法，限制(stream為舊版介面、自己之原始碼直接使用之process等全域須匯入)見rollupFile，預設false
 * @param {Boolean} [opt.bMinify=true] 輸入轉譯檔案是否進行壓縮布林值，預設true
 * @param {Boolean} [opt.keepFnames=false] 輸入當轉譯檔案需壓縮時，是否保留函數名稱布林值，預設false
 * @param {Array} [opt.mangleReserved=[]] 輸入當轉譯檔案需壓縮時，需保留函數名稱或變數名稱陣列，預設[]
 * @param {Array} [opt.mainFields=null] 輸入取用套件內環境入口時，可強制給予循序入口陣列，各入口可選'browser'、'module'、'main'，給予null則代表用rollup內建，預設null
 * @param {Object} [opt.globals={}] 輸入指定內外模組的關聯性物件，未列之Node內建模組見opt.external，預設{}
 * @param {Array} [opt.external=[]] 輸入指定內部模組需引用外部模組陣列(字串以全名比對，深層子路徑須另列全名或改給RegExp)，未列入且無法解析之裸引用(Node內建模組除外)建置即失敗；runin為'nodejs'且format非'iife'時Node內建模組(含'node:fs'、'fs/promises'等寫法)不必列入：打包時遇到即視同列入，其全域名稱為去除'node:'之模組名稱(如'fs'、'fs/promises')，已列於opt.external或opt.globals者以所列為準，預設[]
 * @param {Object} [opt.replace=null] 輸入於建置時替換原始碼(含被打包之相依)內運算式之物件，鍵為運算式字串、值為替換後之程式碼字串，各檔皆套用，規則同rollupFile之opt.replace(未給則不替換且產物不變；給了而無效即reject，WPT_INVALID_REPLACE，且先於清空fdTar與任何建置)，預設null
 * @param {Boolean} [opt.bLog=true] 輸入是否顯示預設log布林值，預設true
 */
async function rollupFiles(opt = {}) {

    //cwd, 進入時即取定(帳本R38): 各檔依序轉譯, 其間宿主改變工作目錄不影響其後各檔
    let cwd = process.cwd()

    //snapOpt, opt之檢測與快照(帳本R33), 其後只用快照
    let so = snapOpt(opt, ['fdTar'])
    if (!so.ok) {
        return rejectWpt('WPT_INVALID_OPT', so.msg)
    }
    opt = so.opt

    //fns
    let fns = opt.fns
    if (typeof fns === 'string') {
        fns = [fns]
    }

    //check, fns須為字串或非空之陣列(物件容器仍沿用pmSeries之處理), 各項為路徑字串: 於清空fdTar之前檢查並以帶碼Error拒絕(帳本R19站點29、R39)
    let vs = w.isarr(fns) || w.isobj(fns) ? Object.values(fns) : []
    if (vs.length === 0 || !vs.every(isPathStr)) {
        return rejectWpt('WPT_INVALID_FNS', 'invalid opt.fns: need a file name string or an array of file name strings')
    }

    //replace, 帳本R27: 先於清空fdTar檢測(無效時fdTar內既有檔不被動, 輸入參數之檢測機制V17); 有效者以快照轉傳(下方), 各檔所用之替換表與此處檢測者相同
    let rep = readOptReplace(opt)
    if (!rep.ok) {
        return rejectWpt('WPT_INVALID_REPLACE', MSG_INVALID_REPLACE)
    }

    //fpsSrc, 各來源檔皆須存在, 先於清空fdTar檢測(帳本R39), 不可用即reject(async函數內拋錯)
    let fpsSrc = vs.map((fn) => findFpSrc({ ...opt, fn }, cwd))

    //items, 各檔之建置項目
    let items = vs.map((fn) => ({ fn }))

    //給定fdTar為寫檔模式, 未給者為回傳程式碼模式而不清空
    if (w.isestr(opt.fdTar)) {
        let fdTar = path.resolve(cwd, opt.fdTar)

        //out, 先於清空算出各檔之輸出檔, 相同者(以foldFileName不分大小寫, 各平台一致; 同Windows之檔案系統逐字元轉換, 詞尾之Σ不變為ς)後寫覆蓋先寫而整批仍成功, 故拒絕並列出相撞之入口(帳本R40); 各檔建置時沿用此處所得, hookNameDist每檔只呼叫一次
        let groups = new Map()
        items.forEach((it, i) => {
            it.out = getOutName({ ...opt, fn: it.fn }, fpsSrc[i])
            let key = w.foldFileName(path.resolve(fdTar, `${it.out.nameDist}.${it.out.format}.${it.out.extOut}`))
            if (!groups.has(key)) {
                groups.set(key, [])
            }
            groups.get(key).push(it.fn)
        })
        let duplicates = [...groups.values()].filter((g) => g.length > 1)
        if (duplicates.length > 0) {
            return rejectWpt('WPT_DUPLICATE_OUTPUT', `invalid opt.fns: the output files of ${duplicates.map((g) => `[${g.join(', ')}]`).join(', ')} are the same (case-insensitive), rename the source files or give different names by opt.hookNameDist`, { duplicates })
        }

        //cleanFolderStrict, 失敗(含暫時性占用重試後仍失敗、來源檔在其內)即reject, 不續行建置(帳本R18)
        cleanFolderStrict(w, fdTar, { fpsSrc })
    }

    //o, 各檔共用之設定, 不含fns: 每檔建置皆快照所收設定(陣列另複製一層), 帶著整份清單者複製總量隨檔數平方成長(帳本R40)
    let o = { ...opt }
    delete o.fns
    if (rep.given) {
        o.replace = rep.values //檢測當下之快照, 使各檔用同一份(opt之快照只及於鍵, 不及於replace內之值)
    }

    //pmSeries, 建置錯誤原樣往外拋(同rollupFile), 呼叫端才能中止後續產製; 註: 目標資料夾已於開頭清空, 失敗時其內為空或僅有先前檔案之產物
    return w.pmSeries(items, ({ fn, out }) => rollupFileAt({ ...o, fn }, { cwd, out, bNodeBuiltin: true }))

}


export default rollupFiles
