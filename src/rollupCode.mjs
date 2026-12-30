import fs from 'fs'
import path from 'path'
import _ from 'lodash-es'
import w from './wsemip.umd.js'
import { rollupFileAt } from './rollupFile.mjs'
import { rejectWpt, rmTempFile, msgOptPath, snapOpt, readOptReplace, MSG_INVALID_REPLACE } from './wptCommon.mjs'


/**
 * 使用rollup轉譯程式碼
 *
 * 建置期檢查同rollupFile(無法解析之裸引用、動態require樁、import.meta之屬性與墊片、formatOut非es、system時之default與具名匯出混用)，codeSrc即入口。
 *
 * @param {String} codeSrc 輸入程式碼字串
 * @param {Object} opt 輸入設定物件
 * @param {String} opt.name 輸入模組名稱字串
 * @param {String} [opt.formatIn='js'] 輸入待轉譯程式碼格式字串(即副檔名，只含英文字母與數字，至多16字)，可選'js'、'mjs'，非此類者視為未給，預設'js'
 * @param {String} [opt.formatOut='umd'] 輸入欲轉譯成js格式字串，可選'umd'、'iife'、'es'，預設'umd'
 * @param {String} [opt.targets='old'] 輸入轉譯等級字串，可選'new'、'old'，預設'old'
 * @param {String} [opt.runin='browser'] 輸入執行環境字串，可選'nodejs'、'browser'，預設'browser'。供Node.js使用之套件應給'nodejs'；未給而產物引用Node內建模組且打包了依賴之瀏覽器版檔案者，建置完成後以console.log印警告(不影響產物)
 * @param {Boolean} [opt.bNodePolyfill=false] 輸入轉譯是否自動加入Nodejs polyfill布林值，主要把Nodejs語法(例如fs)轉為瀏覽器端語法，限制(stream為舊版介面、自己之原始碼直接使用之process等全域須匯入)見rollupFile，預設false
 * @param {Boolean} [opt.bMinify=true] 輸入轉譯是否進行壓縮布林值，預設true
 * @param {Boolean} [opt.keepFnames=false] 輸入當轉譯需壓縮時，是否保留函數名稱布林值，預設false
 * @param {Array} [opt.mangleReserved=[]] 輸入當轉譯需壓縮時，需保留函數名稱或變數名稱陣列，預設[]
 * @param {Array} [opt.mainFields=null] 輸入取用套件內環境入口時，可強制給予循序入口陣列，各入口可選'browser'、'module'、'main'，給予null則代表用rollup內建，預設null
 * @param {Object} [opt.globals={}] 輸入指定內外模組的關聯性物件，預設{}
 * @param {Array} [opt.external=[]] 輸入指定內部模組需引用外部模組陣列(字串以全名比對，深層子路徑須另列全名或改給RegExp)，未列入且無法解析之裸引用(Node內建模組除外)建置即失敗，預設[]
 * @param {Object} [opt.replace=null] 輸入於建置時替換原始碼(含被打包之相依)內運算式之物件，鍵為運算式字串、值為替換後之程式碼字串，規則同rollupFile之opt.replace(未給則不替換且產物不變；給了而無效即reject，WPT_INVALID_REPLACE，且先於寫入暫存檔與任何建置)，預設null
 * @param {Boolean} [opt.bLog=true] 輸入是否顯示預設log布林值，預設true
 */
async function rollupCode(codeSrc, opt = {}) {
    return rollupCodeAt(codeSrc, opt)
}


//rollupCodeAt, 內部用(非公開API): 同rollupCode, 另收internal: { cwd: 公開入口進入時之工作目錄, 未給為呼叫當下者(暫存檔與package.json以此為準, 帳本R38), bExternalBare: 同rollupFileCore之internal(rollupWorker之合併層, 帳本R41) }, 供rollupWorker、rollupWorkerCore於await之後呼叫
async function rollupCodeAt(codeSrc, opt, internal = {}) {
    let cwd = internal.cwd ?? process.cwd()

    //codeSrc, 可為空字串; 型別不符者先於寫入暫存檔拒絕(Node之原生錯誤會含傳入之值)
    if (typeof codeSrc !== 'string') {
        return rejectWpt('WPT_INVALID_CODESRC', 'invalid codeSrc: must be a string')
    }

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

    //formatIn, 作為暫存檔之副檔名, 非至多16字之英數字串者視為未給(K3)
    let formatIn = opt.formatIn
    if (typeof formatIn !== 'string' || !/^[a-z0-9]{1,16}$/i.test(formatIn)) {
        formatIn = 'js'
    }

    //formatOut
    let formatOut = _.get(opt, 'formatOut', null)
    if (!formatOut) {
        formatOut = 'umd'
    }

    //targets, 可選'new'、'old', 其餘為'old'(原以isbol檢查字串而恆為'old', 給值無效)
    let targets = _.get(opt, 'targets', null)
    if (targets !== 'new' && targets !== 'old') {
        targets = 'old'
    }

    //runin
    let runin = _.get(opt, 'runin', null)
    let bRuninDefault = false //是否未給(或給了非法值)而用預設者
    if (runin !== 'nodejs' && runin !== 'browser') {
        if (runin !== null) {
            console.log(`invalid runin[${runin}], set to 'browser'`) //未給即用預設browser, 給了非法值才提示
        }
        runin = 'browser'
        bRuninDefault = true
    }

    //bNodePolyfill
    let bNodePolyfill = _.get(opt, 'bNodePolyfill', null)
    if (!w.isbol(bNodePolyfill)) {
        bNodePolyfill = false
    }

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
        mangleReserved = []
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

    //replace, 帳本R27: 先於寫入暫存檔檢測(輸入參數之檢測機制V17), 無效即reject; 有效者以快照轉傳(下方o)
    let rep = readOptReplace(opt)
    if (!rep.ok) {
        return rejectWpt('WPT_INVALID_REPLACE', MSG_INVALID_REPLACE)
    }

    //fpSrc, 暫存檔; name只供辨識是哪一次建置, 其中不可作檔名之字元(分隔字元、冒號等)代以_, 至多64字且整個檔名不超過150位元組(檔案系統以位元組限長, 停於放不下之字元而不切斷), 不影響模組名稱
    let head = `temp-${w.genID()}-`
    let nameFile = ''
    for (let s of [...name.replace(/[^\p{L}\p{M}\p{N}_$@.-]/gu, '_')].slice(0, 64)) {
        if (Buffer.byteLength(`${head}${nameFile}${s}.${formatIn}`) > 150) {
            break
        }
        nameFile += s
    }
    let fpSrc = path.resolve(cwd, `${head}${nameFile}.${formatIn}`)

    //把欲轉換之程式碼寫入檔案
    fs.writeFileSync(fpSrc, codeSrc, 'utf8')

    //o, 沿用設定但另建物件, 不改寫呼叫端之opt
    let o = {
        ...opt,
        fdTar: null, //未給輸出資料夾則為回傳程式碼(空字串為無效)
        fpSrc, //直接給含隨機字串檔名
        hookNameDist: () => {
            return name //直接給模組名
        },
        format: formatOut, //rollupFile須使用format
        targets,
        bSourcemap: false,
        bBanner: false,
        runin,
        bNodePolyfill,
        bMinify,
        keepFnames,
        mangleReserved,
        mainFields,
        globals,
        external,
        bLog,
    }
    if (rep.given) {
        o.replace = rep.values //檢測當下之快照(opt之快照只及於鍵, 不及於replace內之值)
    }

    //rollupFile
    let code = await rollupFileAt(o, { cwd, name, bRuninDefault, bExternalBare: internal.bExternalBare === true })
        .finally(async () => {

            //rmTempFile, 不論轉譯成功失敗都刪除檔案; 刪除失敗只留一行警告, 不印Error物件、不拋錯(帳本R20)
            await rmTempFile(fpSrc)

        })

    return code
}


export { rollupCodeAt }
export default rollupCode
