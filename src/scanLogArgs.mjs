import fs from 'fs'
import path from 'path'
import { Linter } from 'eslint'


//只用Node內建模組與eslint(含其SourceCode.ast與visitorKeys, 不引用間接帶入之解析器), 不匯入本套件其餘檔案: 供測試單獨匯入(規則帳本R48)
//
//只認名稱, 不追蹤變數來源, 下列掃不到, 由呼叫端之測試另行核對:
//  先存入他名之變數再放入引數者(let x = err.message; srLog.info({ x }))
//  以別名呼叫者(let l = srLog; l.info(...)), 由findEscapes列出
//  以參數或物件屬性轉交之srLog, 接收端仍名為srLog者才掃到
//  資料列主鍵(.id)等不以名稱判定者, 由siteKeys列出鍵名


//LEVELS, srLog之寫入函數名稱
let LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'log']

//SUMMARY_CALLS, 摘要類處置函數: 輸出只有形狀、摘要、遮罩或名單內之鍵, 不含引數內容, 其引數不再檢查
let SUMMARY_CALLS = ['getDiagBriefErr', 'getDiagShape', 'maskDiagToken', 'maskKv', 'logResKey', 'logMsgKey', 'logKey']

//SANITIZE_CALLS, 清理類處置函數: 只單行化、限長、遮憑證樣式, 輸出仍含引數內容, 其引數照常檢查(如logText(err.message)仍為違規)
let SANITIZE_CALLS = ['logText', 'maskDiagText', 'maskDiagCtrl', 'maskDiagHttpUrl']

//RAW_NAMES, 個資與憑證之原值
let RAW_NAMES = ['email', 'name', 'password', 'token']

//RAW_PROPS, 違規之屬性名: 錯誤原文、原始錯誤, 與個資及憑證之原值; 其他err起首者(如errCode、errType)為摘要欄位, 不列
let RAW_PROPS = ['message', 'e', 'err', 'error', ...RAW_NAMES]


//isErrName, 是否為原始錯誤之變數名
function isErrName(nm) {
    return nm === 'e' || nm === 'error' || nm === 'err' || /^err[A-Z0-9_]/.test(nm)
}


//parse, 解析原始碼, 回{ ast, sourceCode, visitorKeys }; 語法錯誤即拋錯(code為'WPT_PARSE_FAILED')
function parse(code) {
    let linter = new Linter()
    let msgs = linter.verify(code, { parserOptions: { ecmaVersion: 'latest', sourceType: 'module' } })
    let m = msgs.find((v) => v.fatal)
    if (m) {
        throw Object.assign(new Error(`parse failed: ${m.message} (line ${m.line})`), { code: 'WPT_PARSE_FAILED' })
    }
    let sourceCode = linter.getSourceCode()
    return { ast: sourceCode.ast, sourceCode, visitorKeys: sourceCode.visitorKeys }
}


//walk, 深度優先走訪, fn(node, parent)回false者不進其子樹
function walk(node, visitorKeys, fn, parent = null) {
    if (fn(node, parent) === false) {
        return
    }
    for (let k of visitorKeys[node.type]) {
        for (let c of [node[k]].flat()) {
            if (c && typeof c.type === 'string') {
                walk(c, visitorKeys, fn, node)
            }
        }
    }
}


//isIdent, 是否為指定名稱之識別字
function isIdent(n, name) {
    return !!n && n.type === 'Identifier' && n.name === name
}


//getPropName, 成員取用之屬性名稱, 無從得知者為空字串
function getPropName(n) {
    if (n.computed) {
        return n.property.type === 'Literal' ? String(n.property.value) : ''
    }
    return n.property.type === 'Identifier' ? n.property.name : ''
}


//isSite, 是否為寫入站點: srLog.<level>(...)、srLog[...](...)、logError(...)
function isSite(n) {
    if (n.type !== 'CallExpression') {
        return false
    }
    let c = n.callee
    if (isIdent(c, 'logError')) {
        return true
    }
    return c.type === 'MemberExpression' && isIdent(c.object, 'srLog') && (c.computed || LEVELS.includes(getPropName(c)))
}


//scanCode, 掃描一份原始碼, 回{ sites, findings }: sites為站點數, findings為[{ line, kind, text }]
function scanCode(code) {
    let { ast, sourceCode, visitorKeys } = parse(code)
    let sites = 0
    let findings = []

    //inspect, 檢查站點之引數子樹
    let inspect = (root) => walk(root, visitorKeys, (n, parent) => {
        let hit = (kind) => {
            findings.push({ line: n.loc.start.line, kind, text: sourceCode.getText(n) })
            return false
        }
        if (n.type === 'CallExpression' && n.callee.type === 'Identifier') {
            if (SUMMARY_CALLS.includes(n.callee.name)) {
                return false
            }
            if (n.callee.name === 'getErrorMessage') {
                return hit('getErrorMessage()')
            }
        }
        if (n.type === 'ConditionalExpression') { //條件只用於判斷而不寫入, 只檢查兩個分支
            inspect(n.consequent)
            inspect(n.alternate)
            return false
        }
        if (n.type === 'MemberExpression') {
            let nm = getPropName(n)
            if (RAW_PROPS.includes(nm)) {
                return hit(`.${nm}`)
            }
            if (n.computed) { //方括號內之運算式照常檢查
                return true
            }
            inspect(n.object) //點號後為屬性名而非變數
            return false
        }
        if (n.type === 'Identifier') {
            let bKey = parent?.type === 'Property' && parent.key === n && !parent.computed && parent.value !== n //物件之鍵名不算, 只算值
            if (!bKey && RAW_NAMES.includes(n.name)) {
                return hit(`identifier ${n.name}`)
            }
            if (!bKey && isErrName(n.name)) {
                return hit('raw error variable')
            }
        }
        return true
    })

    walk(ast, visitorKeys, (n) => { //引數內之巢狀站點亦計入
        if (isSite(n)) {
            sites++
            n.arguments.forEach(inspect)
        }
    })
    return { sites, findings }
}


//siteKeys, 各站點之物件字面值引數之鍵名, 回[{ line, event, keys, spread }]: event為鍵event之字串字面值(無則''), keys為字面鍵名(含event), spread為true者有鍵名無從得知(展開、計算鍵、引數非物件字面值)
function siteKeys(code) {
    let { ast, visitorKeys } = parse(code)
    let out = []
    walk(ast, visitorKeys, (n) => {
        if (!isSite(n)) {
            return
        }
        let o = n.arguments.find((a) => a.type === 'ObjectExpression')
        let rec = { line: n.loc.start.line, event: '', keys: [], spread: !o }
        for (let p of o ? o.properties : []) {
            if (p.type !== 'Property' || p.computed) {
                rec.spread = true
                continue
            }
            let k = p.key.type === 'Identifier' ? p.key.name : String(p.key.value)
            rec.keys.push(k)
            if (k === 'event' && p.value.type === 'Literal' && typeof p.value.value === 'string') {
                rec.event = p.value.value
            }
        }
        out.push(rec)
    })
    return out
}


//findEscapes, srLog逸出站點掃描之處, 回[{ line, kind, text }]: 別名(let l = srLog、l = srLog、let { info } = srLog)與非呼叫式之取用(srLog.info作回調或存入變數)
//  以參數或物件屬性轉交(f(srLog)、{ srLog })與型別檢查(isfun(srLog.warn))不算
function findEscapes(code) {
    let { ast, sourceCode, visitorKeys } = parse(code)
    let out = []
    walk(ast, visitorKeys, (n, parent) => {
        let hit = (kind) => out.push({ line: n.loc.start.line, kind, text: sourceCode.getText(n) })
        if (n.type === 'VariableDeclarator' && isIdent(n.init, 'srLog')) {
            hit('alias (declarator)')
        }
        else if (n.type === 'AssignmentExpression' && isIdent(n.right, 'srLog')) {
            hit('alias (assignment)')
        }
        else if (n.type === 'MemberExpression' && isIdent(n.object, 'srLog')) {
            let bCall = parent?.type === 'CallExpression' && (parent.callee === n || isIdent(parent.callee, 'isfun'))
            if (!bCall) {
                hit('non-call member of srLog')
            }
        }
    })
    return out
}


//listMjs, 遞迴列出root下之rel內全部.mjs, 為相對於root之路徑, 以/分隔, 已排序
function listMjs(root, rel) {
    let out = []
    for (let ent of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
        let r = `${rel}/${ent.name}`
        if (ent.isDirectory()) {
            out.push(...listMjs(root, r))
        }
        else if (ent.name.endsWith('.mjs')) {
            out.push(r)
        }
    }
    return out.sort()
}


/**
 * 測試用：掃描資料夾內全部.mjs之伺服器日誌呼叫，找出直接寫入錯誤原文、個資或憑證原值之引數，供各專案之守門測試斷言
 *
 * 站點：srLog.level(...)（level為fatal、error、warn、info、debug、trace、log）、srLog[...](...)與logError(...)，以名稱認定
 *
 * 引數內之下列各項為違規：getErrorMessage(...)之呼叫、讀取.message、名為email、name、password、token之變數或屬性、名為e、err、error之變數或屬性、名為err起首（如errX、err_1）之變數；屬性以點號或方括號（字面值）取用者相同；其他err起首之屬性（如.errCode、.errType等摘要欄位）、物件之鍵名與條件運算式之條件不算
 *
 * 摘要類函數（SUMMARY_CALLS）之引數不檢查，清理類函數（SANITIZE_CALLS）之引數照常檢查；只認名稱而不追蹤變數來源
 *
 * 同檔另匯出：scanCode(code)掃描一份原始碼，回傳{ sites, findings }；siteKeys(code)列出各站點之鍵名；findEscapes(code)列出以別名等方式使掃描看不到之處；parse(code)解析原始碼，回傳{ ast, sourceCode, visitorKeys }；listMjs(root, rel)列出全部.mjs；以及SUMMARY_CALLS與SANITIZE_CALLS兩份名稱陣列
 *
 * @param {String} root 輸入專案根目錄字串
 * @param {String} rel 輸入欲掃描之資料夾字串，相對於root，以/分隔，例如'server'
 * @returns {Object} 回傳物件{ files }，files為Map，鍵為相對於root之檔案路徑，值為{ sites, findings }：sites為站點數，findings為違規陣列，每筆為{ line, kind, text }；資料夾不存在或檔案語法錯誤時拋錯
 * @example
 *
 * import scanLogArgs, { scanCode } from 'w-package-tools/src/scanLogArgs.mjs'
 *
 * console.log(scanCode(`srLog.error({ event: 'save', msg: err.message })`))
 * // => { sites: 1, findings: [ { line: 1, kind: '.message', text: 'err.message' } ] }
 *
 * let { files } = scanLogArgs('./', 'server')
 * for (let [file, { findings }] of files) {
 *     console.log(file, findings)
 * }
 *
 */
function scanLogArgs(root, rel) {
    let files = new Map()
    for (let f of listMjs(root, rel)) {
        files.set(f, scanCode(fs.readFileSync(path.join(root, f), 'utf8')))
    }
    return { files }
}


export { SUMMARY_CALLS, SANITIZE_CALLS, parse, scanCode, siteKeys, findEscapes, listMjs }


export default scanLogArgs
