import path from 'path'
import w from './wsemip.umd.js'
import { wptError, MSG_INVALID_OPT, isPathStr, msgOptPath, msgFsState } from './wptCommon.mjs'


//docsCommon, 內部用(非公開API; 故用//註解而非JSDoc, 以免被jsdoc收進公開文件): genDocsExams、genDocsDist與readmeApi共用之路徑、檔案走訪與opt讀取(帳本R21、R24)
//  判定與檔案操作皆由內附之wsemi供給(不自寫), 本檔只留引數次序、回傳形狀與錯誤形式之轉接


//toPosix, 路徑分隔轉為/(重複之分隔字元收合, 尾端之分隔字元去除)
function toPosix(s) {
    return w.getClearPathName(s, { sep: '/' }).path
}


//isInside, child是否等於或位於parent之內(只判路徑字串, Windows下不分大小寫; 以分段判定跳出, 名稱以'..'起首之子項如'..foo'在內, 他磁碟在外, 帳本R26)
function isInside(child, parent) {
    return w.isPathInside(parent, child, { includeSelf: true })
}


//reasonOf, 檔案操作之原錯誤於訊息內之寫法: 狀態不合者(msgFsState)為其固定訊息, 其餘有code者為code[…], 無碼者為其文字
function reasonOf(error) {
    return msgFsState(error) || (error.code ? `code[${error.code}]` : String(error))
}


//withFsError, 附上檔案操作之原錯誤: code沿用原錯誤碼(無碼者維持err之WPT_碼), cause為原錯誤, 回傳err
function withFsError(err, error) {
    if (error.code) {
        err.code = error.code
    }
    err.cause = error
    return err
}


//walk, 遞迴列出資料夾內檔案(相對posix路徑, 各層依名稱排序, 資料夾內之檔位於該資料夾之次序); 連結(符號連結、junction, 含lstat回報為資料夾之掛載點型)不跟進, 記入skipped
//  fd本身可為連結(如dist為junction): fsTreeFolder不收連結為起點, 故走訪其實際位置, 輸出之路徑仍以fd起算
//  排序鍵以\0接合各段: \0小於任何可用於檔名之字元, 故等同逐段比較
//  列舉失敗(如子夾無讀取權限)即拋錯: wsemi之Error只留原錯誤之code, 不含路徑, 訊息以走訪之資料夾與code組成, code沿用原fs錯誤碼, cause為原錯誤(同copyFile)
function walk(fd, skipped) {
    let fdReal = w.fsRealPath(fd) ?? fd
    let vs
    try {
        vs = w.fsTreeFolder(fdReal, { useLinkKind: true, useLinkKindUnknown: true })
    }
    catch (error) {
        throw withFsError(wptError('WPT_DOCS_READ', `can not read folder[${fd}] or its subfolders: ${reasonOf(error)}`), error)
    }
    let items = vs.map((v) => {
        let rel = path.relative(fdReal, v.path)
        return { key: rel.split(path.sep).join('\0'), rel, fp: path.join(fd, rel), bFolder: v.isFolder, bLink: v.linkKind !== 'none' }
    })
    items.sort((a, b) => (a.key < b.key ? -1 : 1)) //同一資料夾內之相對路徑不重複, 無相等者
    let out = []
    for (let it of items) {
        if (it.bLink) {
            skipped.push(it.fp)
        }
        else if (!it.bFolder) {
            out.push(toPosix(it.rel))
        }
    }
    return out
}


//copyFile, 複製檔案(自動建立上層資料夾), 失敗即拋錯
//  wsemi之fsCopyFile以{ error }回報, 其Error只留原錯誤之code, 不含路徑: 訊息以已知之兩路徑與code組成, code沿用原fs錯誤碼(如EBUSY; 無碼者為WPT_DOCS_COPY), cause為原回報值
function copyFile(fpSrc, fpTar) {
    let { error } = w.fsCopyFile(fpSrc, fpTar)
    if (error !== undefined) {
        throw withFsError(wptError('WPT_DOCS_COPY', `can not copy file[${fpSrc}] to [${fpTar}]: ${reasonOf(error)}`), error)
    }
}


//readOpt, 讀取opt(規格輸入參數之檢測機制V4、V11、K3、K9; 帳本R33): opt為undefined或null視為未給; 給了而非一般物件(字串、數字、布林、陣列、函數、類別實例、Map)或不可讀拋WPT_DOCS_INVALID_OPT;
//  只讀自有屬性且每鍵只取一次(wsemi之getOptReader); 各鍵為undefined或null取預設, 給了而型別不符或讀取拋錯者視為未給、改用預設(不拋錯), opt.debug為true時於msgs說明(固定詞彙, 不含傳入之值; 不用getOptReader之警告, 其走主控台且每行程只一次)
//  pathOpt為K3例外(規格§11): 決定寫入、清空位置之鍵給了而無效(非路徑字串、讀取拋錯)即拋WPT_DOCS_INVALID_OPT, 不改用預設之位置
//  回傳{ msgs, readKey, strOpt, arrOpt, bolOpt, pathOpt }; strOpt須為非空字串, arrOpt須為非空字串陣列, bolOpt須為布林; readKey(鍵, 預設, 檢查函數, 種類說明)供各函數處理特殊鍵(如fdSrc可為空字串)時使用
function readOpt(opt) {
    let rd = w.getOptReader('w-package-tools', opt)
    if (rd.opt === 'invalid' || rd.opt === 'unreadable') {
        throw wptError('WPT_DOCS_INVALID_OPT', MSG_INVALID_OPT)
    }
    let msgs = []
    let isValid = (k, check) => {
        try {
            return rd.status(k) === 'given' && check(rd.read(k))
        }
        catch (err) {
            return false //值本身不可讀(如已撤銷之Proxy)
        }
    }
    let readKey = (k, def, check, desc) => {
        if (rd.status(k) === 'absent') {
            return def
        }
        if (isValid(k, check)) {
            return rd.read(k)
        }
        if (rd.debug) {
            msgs.push(`invalid opt.${k}: must be ${desc}, using default`)
        }
        return def
    }
    let strOpt = (k, def) => readKey(k, def, (v) => typeof v === 'string' && v !== '', 'a non-empty string')
    let arrOpt = (k, def) => readKey(k, def, (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x !== ''), 'an array of non-empty strings')
    let bolOpt = (k, def) => readKey(k, def, (v) => typeof v === 'boolean', 'a boolean')
    let pathOpt = (k, def) => {
        let st = rd.status(k)
        if (st === 'absent') {
            return def
        }
        if (st !== 'given' || !isPathStr(rd.read(k))) {
            throw wptError('WPT_DOCS_INVALID_OPT', msgOptPath(k))
        }
        return rd.read(k)
    }
    return { msgs, readKey, strOpt, arrOpt, bolOpt, pathOpt }
}


export { toPosix, isInside, walk, copyFile, readOpt, reasonOf, withFsError }
