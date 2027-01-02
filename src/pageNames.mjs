import { Linter } from 'eslint'
import { analyzeScope, findFreeRefs, nodeGlobals, parseScript, walkAst } from './buildCheck.mjs'


//pageNames, 內部用(非公開API): 單頁範例之程式所用到而頁面上沒有之名稱(帳本R45), 供extractHtml於寫檔前檢查
//  頁面之名稱來源: ①JavaScript與瀏覽器之內建名稱 ②外部程式檔所掛之全域名稱, 由檔名推得(getSrcName) ③各行內程式之最外層宣告, 與其對window等之屬性設定 ④呼叫端明列者(opt.globalNames)
//  須為瀏覽器所見之內容(已經opt.procHtml處理者): 元件之原始碼與頁面不同, 如圖示之匯入名稱於頁面已換成字串


//reScript, 依序取得註解與script標籤: 註解須一併比對, 其內之script標籤不執行
let reScript = /<!--[\s\S]*?-->|<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/script\s*>/gi

//reAttr, 標籤內之屬性, 名稱逐字相同才算(_src不是src)
let reAttr = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g

//srcNames, 全域名稱與檔名不同之外部程式檔
let srcNames = { vue: 'Vue', lodash: '_' }

//winNames, 指向頁面全域之名稱
let winNames = ['window', 'globalThis', 'self']


//getScripts, 取得頁面內會執行之一般script, 回傳[{ src, code }], src為外部程式檔之網址(行內者為null); type為module等非一般程式與瀏覽器不執行之nomodule者不計
function getScripts(html) {
    let rs = []
    for (let [, tag, code] of html.matchAll(reScript)) {
        if (tag === undefined) {
            continue //註解
        }
        let attrs = {}
        for (let [, name, v1, v2, v3] of tag.matchAll(reAttr)) {
            attrs[name.toLowerCase()] = v1 ?? v2 ?? v3 ?? ''
        }
        if ('nomodule' in attrs || !/^(?:$|.*(?:java|ecma)script)/i.test(attrs.type ?? '')) {
            continue
        }
        rs.push({ src: attrs.src ?? null, code })
    }
    return rs
}


//getSrcName, 由外部程式檔之網址推得其全域名稱: 去除版本、.umd與.min等字樣後之主檔名(自有套件與本套件之umd產物皆以主檔名為全域名稱), 不同者見srcNames
function getSrcName(src) {
    let name = src.split(/[?#]/)[0].split('/').pop().replace(/(.)@.*$/, '$1').replace(/(?:\.(?:umd|min|prod|global))*(?:\.m?js)?$/i, '')
    return Object.hasOwn(srcNames, name) ? srcNames[name] : name
}


//getOwnNames, 行內程式提供給頁面之全域名稱: 最外層宣告, 未宣告即賦值者(一般script會建立全域變數), 與window.x = ...、window['x'] = ...
//  嚴格模式('use strict'之程式或函數, class本體)內對未宣告名稱賦值為ReferenceError而不建立全域變數, 不計
//  window等須為頁面之全域者, 同名之區域變數不計(如元件內常見之let self = this; self.x = x(), 是對元件設定屬性)
function getOwnNames(ast) {
    let { globalScope } = analyzeScope(ast)
    let names = globalScope.variables.map((v) => v.name)
    names.push(...globalScope.through.filter((ref) => ref.isWriteOnly() && !ref.from.isStrict).map((ref) => ref.identifier.name))
    let wins = globalScope.through.map((ref) => ref.identifier).filter((id) => winNames.includes(id.name))
    walkAst(ast, (node) => {
        let t = node.type === 'AssignmentExpression' ? node.left : null
        if (t && t.type === 'MemberExpression' && wins.includes(t.object)) {
            names.push(t.computed ? t.property.value : t.property.name)
        }
        return true
    })
    return names
}


//hasNewVue, 是否為建立vue實例之程式
function hasNewVue(ast) {
    let b = false
    walkAst(ast, (node) => {
        b = b || (node.type === 'NewExpression' && node.callee.name === 'Vue')
        return !b
    })
    return b
}


//findUndefs, 程式內未宣告而非內建之名稱
function findUndefs(code) {
    let ms = new Linter().verify(code, { parserOptions: { ecmaVersion: 'latest' }, env: { browser: true, es2024: true }, rules: { 'no-undef': 'error' } }, { allowInlineConfig: false })
    return ms.map((m) => /^'(.+)' is not defined\.$/.exec(m.message)?.[1]).filter(Boolean)
}


//findMissingNames, 回傳建立vue實例之行內程式所用到而頁面上沒有之名稱陣列(依首次出現之次序); 該程式無法解析者拋出SyntaxError
//  imports為元件之匯入名稱陣列, 已知者只查匯入名稱與Node之全域: 元件內之名稱不是匯入、宣告(已帶入)即為執行環境之全域, 不以內建名稱表判定才不會誤擋表上沒有之較新瀏覽器介面(如showOpenFilePicker);
//    與內建名稱相同之匯入(如import name)頁面會取到內建者, 亦列為沒有
//  imports未知(null)者以內建名稱表判定(findUndefs), 表上沒有之瀏覽器介面須由globalNames列出
//  以typeof或try守衛者不計(同帳本R44): 作者已處理沒有該名稱之情形
function findMissingNames(html, { imports = null, globalNames = [] } = {}) {
    let has = new Set(globalNames)
    let codes = []
    for (let { src, code } of getScripts(html)) {
        if (src !== null) {
            has.add(getSrcName(src))
            continue
        }
        let ast
        try {
            ast = parseScript(code)
        }
        catch (err) {
            if (/\bnew\s+Vue\b/.test(code)) {
                throw err
            }
            continue //該段於瀏覽器整段不執行, 不提供名稱
        }
        getOwnNames(ast).forEach((name) => has.add(name))
        if (hasNewVue(ast)) {
            codes.push(code)
        }
    }

    let missing = codes.flatMap((code) => {
        let names = (imports === null ? findUndefs(code) : [...imports, ...nodeGlobals, 'require']).filter((name) => !has.has(name))
        return findFreeRefs(code, names, { bCrossFun: true }).map((ref) => ref.name)
    })
    return [...new Set(missing)]
}


export { findMissingNames }
