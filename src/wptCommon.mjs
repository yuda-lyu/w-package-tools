import fs from 'fs'
import path from 'path'


//wptCommon, 內部用(非公開API; 故用//註解而非JSDoc, 以免被jsdoc收進公開文件): 帶WPT_碼之Error物件與暫存檔清理(帳本R19、R20)


//mkError, 建立帶code之Error物件, 堆疊自topFn之呼叫處起算(不含本檔之輔助函數框)
function mkError(code, msg, topFn) {
    let err = new Error(msg)
    err.code = code
    Error.captureStackTrace(err, topFn)
    return err
}


//wptError, 回傳帶code之Error物件(code為WPT_開頭字串, msg為訊息字串)
//  產製API自行拒絕或拋出之錯誤一律為Error物件(有堆疊)並帶WPT_碼, 訊息文字為既有字串; 不得以字串reject或throw
function wptError(code, msg) {
    return mkError(code, msg, wptError)
}


//rejectWpt, 回傳已拒絕之Promise, 拒絕值為帶code之Error物件(同wptError)
function rejectWpt(code, msg) {
    return Promise.reject(mkError(code, msg, rejectWpt))
}


//rmTempFile, 刪除暫存檔(帳本R20), 回傳Promise, resolve布林值: 已刪除(或本即不存在)為true, 仍失敗為false
//  不存在不算失敗; EBUSY、EPERM(Windows下防毒掃描等暫時占用)短重試(opt.retries預設3次, opt.delay預設100ms, 非同步不阻塞事件迴圈);
//  仍失敗只印一行警告(含code與絕對路徑), 不印Error物件(其堆疊框會被下游偵測工具判為建置失敗, 而此時建置實際已成功), 亦不拋錯(不使成功之建置失敗、不覆蓋建置之原始錯誤)
//  路徑於進入時即固定為絕對路徑: 重試等待期間宿主若process.chdir(), 相對路徑會改指他處而刪錯檔或靜默略過
async function rmTempFile(fp, opt = {}) {
    let retries = opt.retries === undefined ? 3 : opt.retries
    let delay = opt.delay === undefined ? 100 : opt.delay
    let abs = path.resolve(fp)
    for (let i = 0; ; i++) {
        try {
            fs.rmSync(abs, { force: true })
            return true
        }
        catch (err) {
            let code = err && err.code
            if ((code === 'EBUSY' || code === 'EPERM') && i < retries) {
                await new Promise((resolve) => setTimeout(resolve, delay))
                continue
            }

            //不引用err.message與err.path: Windows下路徑含非ASCII時為亂碼, 路徑改用已知之絕對路徑
            let syscall = err && err.syscall ? ` syscall[${err.syscall}]` : ''
            console.log(`warning: temp file[${abs}] was not removed: code[${code || (err && err.name)}]${syscall}; the build result is not affected, please remove it manually`)
            return false
        }
    }
}


//KEY_NODE_ENV, 內建替換之鍵(帳本R27): rollupFile內建以process.env.NODE_ENV之值替換此運算式, 使用者之opt.replace不得與之同鍵
const KEY_NODE_ENV = 'process.env.NODE_ENV'


//MSG_INVALID_REPLACE, opt.replace無效之固定訊息(輸入參數之檢測機制V19; 不含傳入之值與鍵, V20), 站點以rejectWpt('WPT_INVALID_REPLACE', MSG_INVALID_REPLACE)拒絕(堆疊首框為呼叫處, 帳本R19)
const MSG_INVALID_REPLACE = 'invalid opt.replace: must be an object of non-empty keys and string values'


//載入時取得之內建(呼叫端其後改寫全域之Object、Function.prototype.toString不影響判定)
const getProto = Object.getPrototypeOf
const getOwnDesc = Object.getOwnPropertyDescriptor
const hasOwn = Object.prototype.hasOwnProperty
const objProto = Object.prototype
const fnToString = Function.prototype.toString
const objSrc = fnToString.call(Object)


//isPlainObject, 是否為一般物件(輸入參數之檢測機制表O1): 原型為Object.prototype或null, 或為他realm之原生Object原型(原型之原型為null, 且自有之constructor為資料屬性、其值為原生之Object函數);
//  只看原型: 不讀Symbol.toStringTag、不寫入受檢物、不呼叫存取器; Proxy依其getPrototypeOf陷阱之結果判定, 判型時拋錯(已撤銷之Proxy)回傳false, 不拋錯
//  與wsemi之isPlainObj(1.9.91起)同判定; 內附之wsemip(1.9.80)尚無此函數, 升級內附wsemip後改用之(帳本R27)
function isPlainObject(v) {
    if (typeof v !== 'object' || v === null) {
        return false
    }
    try {
        let p = getProto(v)
        if (p === null || p === objProto) {
            return true
        }
        if (getProto(p) !== null) {
            return false
        }
        let d = getOwnDesc(p, 'constructor')
        if (d === undefined || !hasOwn.call(d, 'value') || typeof d.value !== 'function') {
            return false
        }
        return fnToString.call(d.value) === objSrc
    }
    catch (err) {
        return false
    }
}


//readOptReplace, 讀取並檢測opt.replace(帳本R27; 輸入參數之檢測機制K3例外: 本選項決定產物內容, 給了而無效即拒絕, 不視為未給), 回傳{ ok, given, values }:
//  未給(opt為undefined或null、鍵為undefined或null)為{ ok: true, given: false }(V5);
//  給了而有效為{ ok: true, given: true, values }, values為新建之一般物件(鍵與值之快照, 呼叫端其後改寫opt不影響, V9、V11), 不含原型鏈;
//  無效為{ ok: false }: 非一般物件、讀取拋錯(存取器、已撤銷之Proxy, V11)、鍵為空字串、鍵為__proto__(外掛以Object.assign複製值表, 此鍵會被當原型設定而靜默遺失)、鍵與內建同(KEY_NODE_ENV)、值非原始字串
//  opt本身: 為一般物件時只讀自有屬性之replace(存取器以opt為this呼叫一次); 非一般物件(類別實例、函數等)沿用本檔其他鍵之讀法(opt.replace, 含繼承者), 不因此改變既有行為
//  同步函數, 不拋錯, 不回顯輸入值(V20)
function readOptReplace(opt) {
    let v
    try {
        if (opt === undefined || opt === null) {
            return { ok: true, given: false }
        }
        if (isPlainObject(opt)) {
            let d = getOwnDesc(opt, 'replace')
            if (d === undefined) {
                return { ok: true, given: false }
            }
            if (hasOwn.call(d, 'get') || hasOwn.call(d, 'set')) {
                v = typeof d.get === 'function' ? d.get.call(opt) : undefined
            }
            else {
                v = d.value
            }
        }
        else {
            v = opt.replace
        }
        if (v === undefined || v === null) {
            return { ok: true, given: false }
        }
        if (!isPlainObject(v)) {
            return { ok: false }
        }
        let values = {}
        for (let k of Object.keys(v)) {
            if (k === '' || k === '__proto__' || k === KEY_NODE_ENV) {
                return { ok: false }
            }
            let x = v[k]
            if (typeof x !== 'string') {
                return { ok: false }
            }
            values[k] = x
        }
        return { ok: true, given: true, values }
    }
    catch (err) {
        return { ok: false }
    }
}


export { wptError, rejectWpt, rmTempFile, KEY_NODE_ENV, MSG_INVALID_REPLACE, isPlainObject, readOptReplace }
