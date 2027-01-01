import fs from 'fs'
import path from 'path'
import w from './wsemip.umd.js'


//wptCommon, 內部用(非公開API; 故用//註解而非JSDoc, 以免被jsdoc收進公開文件): 帶WPT_碼之Error物件、暫存檔清理與opt之讀取(帳本R19、R20、R27、R33)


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


//rejectWpt, 回傳已拒絕之Promise, 拒絕值為帶code之Error物件(同wptError); fields(選配)為另附之結構欄位(如路徑, 不寫進訊息, 輸入參數之檢測機制V20⑥)
function rejectWpt(code, msg, fields = {}) {
    return Promise.reject(Object.assign(mkError(code, msg, rejectWpt), fields))
}


//rmTempFile, 刪除暫存檔(帳本R20), 回傳Promise, resolve布林值: 已刪除(或本即不存在)為true, 仍失敗為false
//  不存在不算失敗; EBUSY、EPERM、EACCES(Windows下防毒掃描等暫時占用)短重試(opt.retries預設3次, opt.delay預設100ms, 非同步不阻塞事件迴圈);
//  仍失敗只印一行警告(含code與絕對路徑), 不印Error物件(其堆疊框會被下游偵測工具判為建置失敗, 而此時建置實際已成功), 亦不拋錯(不使成功之建置失敗、不覆蓋建置之原始錯誤)
//  路徑於進入時即固定為絕對路徑: 重試等待期間宿主若process.chdir(), 相對路徑會改指他處而刪錯檔或靜默略過
//  刻意自寫(不用wsemi之fsDeleteFile): 其錯誤只留code而無syscall, 且無「非同步重試、失敗只警告」之組合, 改用後仍須保留本函數之全部流程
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
            if ((code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') && i < retries) {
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


//MSG_INVALID_OPT, 公開入口之opt無效之固定訊息(輸入參數之檢測機制V19; 不含傳入之值, V20): 經snapOpt之msg由站點拒絕, 同步之genDocs*經docsCommon之readOpt拋出
const MSG_INVALID_OPT = 'invalid opt: must be a readable object'


//isPathStr, 是否可為路徑: 非空之原始字串且不含NUL(含NUL者Node之fs一律拋錯); 寫入、清空目標之檢測皆經此函數(帳本R33)
function isPathStr(v) {
    return typeof v === 'string' && v !== '' && !v.includes('\0')
}


//msgOptPath, 決定寫入、清空位置之選項給了而無效(或必須而未給)之固定訊息(輸入參數之檢測機制V19; 不含傳入之值, V20)
function msgOptPath(k) {
    return `invalid opt.${k}: must be a non-empty string`
}


//msgFsState, 內附wsemi之檔案函數以帶code之Error回報「狀態不合」時之固定訊息(如invalid fd: must be a folder or not exist; wsemi自撰文字, 不含路徑), 非此類者為空字串, 由呼叫端以code組成(帳本R19④)
//  只認有code且以「invalid <參數>: 」起首者: Node原生錯誤之message含路徑(Windows下含非ASCII時為亂碼), 不得引用
function msgFsState(error) {
    return error.code && /^invalid [^\s:]+: /.test(error.message) ? error.message : ''
}


//KEYS_COPY, 值為陣列或一般物件、於建置途中逐次取用之鍵: 快照時複製一層(帳本R38), 呼叫端於呼叫後增刪、改寫所給之陣列或物件不影響本次結果; 不含parfor之initData(原值交worker, 結構化複製)與replace(readOptReplace自建快照)
const KEYS_COPY = ['fns', 'funNames', 'evNames', 'globals', 'external', 'mangleReserved', 'mainFields']


//copyValue, 複製一層: 陣列與一般物件回傳新建者, 其餘(字串、函數、類別實例等)原樣
function copyValue(v) {
    if (Array.isArray(v)) {
        return [...v]
    }
    return w.isPlainObj(v) ? { ...v } : v
}


//snapOpt, 公開入口讀取opt(帳本R33; 輸入參數之檢測機制V4、V11), 回傳{ ok, opt, msg }, 入口其後只用回傳之opt:
//  opt為undefined或null視為未給, 為{ ok: true, opt: {} }; 給了而非一般物件(陣列、函數、類別實例、Map、字串、數字、布林)或不可讀(已撤銷之Proxy、列舉鍵拋錯)為{ ok: false, opt: {}, msg }: 有嚴格鍵之入口由站點拒絕, 沒有者(parfor、rollupVueToHtml)取其空物件而視為未給(V4)
//  一般物件(原型為Object.prototype或null, 含他realm之原生Object)取其全部自有字串鍵之快照(無原型之物件, 其後以任何寫法取鍵皆不及於Object.prototype): 經wsemi之getOptReader, 每鍵只取一次; 其後呼叫端改寫opt不影響
//  KEYS_COPY之鍵另複製一層(帳本R38)
//  讀取拋錯之鍵(含複製途中拋錯, 如已撤銷之Proxy)視為未給(K3); replace例外, 以false代之(非物件, 於readOptReplace判為無效): 該鍵給了而無效須拒絕, 不得視為未給(帳本R27)
//  paths為決定寫入、清空位置之鍵(K3例外, 規格§11): undefined、null為未給; 給了而非路徑字串(isPathStr)或讀取拋錯即為{ ok: false }, 不得視為未給而改寫、清空預設之位置
//  同步函數, 不拋錯
function snapOpt(opt, paths = []) {
    let r = Object.create(null)
    let bad = (msg) => ({ ok: false, opt: Object.create(null), msg })
    let rd = w.getOptReader('w-package-tools', opt)
    if (rd.opt === 'invalid' || rd.opt === 'unreadable') {
        return bad(MSG_INVALID_OPT)
    }
    if (rd.opt === 'object') {
        let ks
        try {
            ks = Object.getOwnPropertyNames(opt)
        }
        catch (err) {
            return bad(MSG_INVALID_OPT)
        }
        for (let k of paths) {
            let st = rd.status(k)
            if (st === 'unreadable' || (st === 'given' && !isPathStr(rd.read(k)))) {
                return bad(msgOptPath(k))
            }
        }
        for (let k of ks) {
            if (rd.status(k) !== 'unreadable') {
                try {
                    r[k] = KEYS_COPY.includes(k) ? copyValue(rd.read(k)) : rd.read(k)
                }
                catch (err) {
                    //複製途中拋錯, 視為未給
                }
            }
            else if (k === 'replace') {
                r[k] = false
            }
        }
    }
    return { ok: true, opt: r }
}


//KEY_NODE_ENV, 內建替換之鍵(帳本R27): rollupFile內建以process.env.NODE_ENV之值替換此運算式, 使用者之opt.replace不得與之同鍵
const KEY_NODE_ENV = 'process.env.NODE_ENV'


//MSG_INVALID_REPLACE, opt.replace無效之固定訊息(輸入參數之檢測機制V19; 不含傳入之值與鍵, V20), 站點以rejectWpt('WPT_INVALID_REPLACE', MSG_INVALID_REPLACE)拒絕(堆疊首框為呼叫處, 帳本R19)
const MSG_INVALID_REPLACE = 'invalid opt.replace: must be an object of non-empty keys and string values'


//readOptReplace, 檢測opt.replace(帳本R27; 輸入參數之檢測機制K3例外: 本選項決定產物內容, 給了而無效即拒絕, 不視為未給), opt須為snapOpt之快照, 回傳{ ok, given, values }:
//  未給(鍵為undefined或null)為{ ok: true, given: false }(V5);
//  給了而有效為{ ok: true, given: true, values }, values為新建之一般物件(鍵與值之快照, 呼叫端其後改寫不影響, V9、V11), 不含原型鏈;
//  無效為{ ok: false }: 非一般物件(以wsemi之isPlainObj判定)、讀取拋錯(存取器、已撤銷之Proxy, V11)、鍵為空字串、鍵為__proto__(外掛以Object.assign複製值表, 此鍵會被當原型設定而靜默遺失)、鍵與內建同(KEY_NODE_ENV)、值非原始字串
//  同步函數, 不拋錯, 不回顯輸入值(V20)
function readOptReplace(opt) {
    let v = opt.replace
    if (v === undefined || v === null) {
        return { ok: true, given: false }
    }
    try {
        if (!w.isPlainObj(v)) {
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


export { wptError, rejectWpt, rmTempFile, MSG_INVALID_OPT, isPathStr, msgOptPath, msgFsState, snapOpt, KEY_NODE_ENV, MSG_INVALID_REPLACE, readOptReplace }
