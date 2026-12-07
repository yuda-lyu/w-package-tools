import fs from 'fs'
import path from 'path'
import * as acorn from 'acorn'
import vueParser from 'vue-eslint-parser'
import { isInside, toPosix } from './docsCommon.mjs'


//readmeApi, 內部用(非公開API; 故用//註解而非JSDoc, 以免被jsdoc收進公開文件): modifyReadme之README內API標記區之產生(帳本R28)
//  只讀檔、靜態解析(.mjs、.js用acorn; .vue用vue-eslint-parser), 不import、不執行、不編譯被讀之模組
//  不用vue-template-compiler: 它載入時若所在專案之vue版本不同即拋錯


let reMarkLoose = /<!--\s*wpt:api:(start|end)/
let reMarkLine = /^ {0,3}<!--\s*wpt:api:(start|end)(?:\s+((?:(?!-->).)*?))?\s*-->\s*$/


//findApiBlock, 找出README內之API標記區; 標記須自成一行(圍欄程式碼區塊與行內程式碼內者不算)
//  回傳{ status: 'none' }(無標記)、{ status: 'bad', why }(不成對、重複、不自成一行、起始標記之屬性無法辨識)、
//  或{ status: 'ok', files(null為未給files=), iBeg(區內起點), iEnd(結束標記行行首), eol }
function findApiBlock(content) {
    let marks = []
    let stray = false
    let fence = ''
    let indent = 0 //起始圍欄之縮排; 結束圍欄至多比它多3格
    let reLine = /[^\n]*\n|[^\n]+$/g
    let m
    while ((m = reLine.exec(content)) !== null) {
        let line = m[0]
        let body = line.replace(/\r?\n$/, '').replace(/^\u{FEFF}/u, '')
        let mf = body.match(/^(\s*)(`{3,}|~{3,})(.*)$/) //縮排不限: 清單內之圍欄可縮排4格以上
        if (fence !== '') {
            if (mf && mf[1].length <= indent + 3 && mf[2][0] === fence[0] && mf[2].length >= fence.length && mf[3].trim() === '') {
                fence = ''
            }
            continue
        }
        if (mf && !(mf[2][0] === '`' && mf[3].includes('`'))) {
            indent = mf[1].length
            fence = mf[2]
            continue
        }
        if (!reMarkLoose.test(body.replace(/(`+)[\s\S]*?\1/g, ''))) {
            continue
        }
        let mm = body.match(reMarkLine)
        let attr = mm ? (mm[2] || '') : ''
        if (!mm || (mm[1] === 'end' && attr !== '')) {
            stray = true
            continue
        }
        marks.push({ type: mm[1], attr, beg: m.index, end: m.index + line.length, eol: line.endsWith('\r\n') ? '\r\n' : '\n' })
    }
    if (marks.length === 0 && !stray) {
        return { status: 'none' }
    }
    let begs = marks.filter((v) => v.type === 'start')
    let ends = marks.filter((v) => v.type === 'end')
    if (stray || begs.length !== 1 || ends.length !== 1 || begs[0].beg > ends[0].beg) {
        return { status: 'bad', why: 'are not exactly one start line followed by one end line' }
    }
    let files = null
    if (begs[0].attr !== '') {
        let ma = begs[0].attr.match(/^files=(.*)$/)
        files = ma ? ma[1].split(',').map((v) => v.trim()).filter((v) => v !== '') : null
        //清單項含空白、=或引號者(漏逗號、後接其他屬性、值加引號)視為無法辨識, 不當成不存在之檔而改寫標記區
        if (files === null || files.some((v) => /[\s="']/.test(v))) {
            return { status: 'bad', why: 'have an unknown attribute in the start line (only files= is supported)' }
        }
    }
    return { status: 'ok', files, iBeg: begs[0].end, iEnd: ends[0].beg, eol: begs[0].eol }
}


//matchClose, 自s[i](為open)起找對應之close位置, 引號內之括號不計; 找不到回傳-1
function matchClose(s, i, open, close) {
    let depth = 0
    let quote = ''
    for (let k = i; k < s.length; k++) {
        let c = s[k]
        if (quote !== '') {
            if (c === '\\') {
                k++
            }
            else if (c === quote) {
                quote = ''
            }
        }
        else if (c === '\'' || c === '"' || c === '`') {
            quote = c
        }
        else if (c === open) {
            depth++
        }
        else if (c === close) {
            depth--
            if (depth === 0) {
                return k
            }
        }
    }
    return -1
}


//parseParam, 由@param之內容取名稱, 可選者([name]、[name=預設]、{型別=})加中括號; 無名稱回傳''
function parseParam(text) {
    let s = text.trim()
    let optional = false
    if (s[0] === '{') {
        let j = matchClose(s, 0, '{', '}')
        if (j < 0) {
            return ''
        }
        optional = /=\s*$/.test(s.slice(1, j))
        s = s.slice(j + 1).trim()
    }
    let name = ''
    if (s[0] === '[') {
        let j = matchClose(s, 0, '[', ']')
        let inner = j < 0 ? s.slice(1).split(/\s/)[0] : s.slice(1, j)
        name = inner.split('=')[0].trim()
        optional = true
    }
    else {
        name = s.split(/\s/)[0]
    }
    if (name === '') {
        return ''
    }
    return optional ? `[${name}]` : name
}


//cleanLine, 去除一行說明之Markdown換行(<br>、行尾反斜線、行尾空白); JSDoc行內連結{@link …}改為Markdown寫法(網址者為連結, 其餘只留文字)
function cleanLine(s) {
    let reLink = /\{@link(?:code|plain)?\s+([^}\s|]+)(?:[\s|]+([^}]*?))?\s*\}/g
    return s.replace(reLink, (m, to, text) => (/^https?:\/\//.test(to) && text ? `[${text}](${to})` : (text || to)))
        .replace(/<br\s*\/?>/gi, ' ')
        .trim()
        .replace(/\\+$/, '')
        .trim()
}


//isDocComment, 是否為JSDoc區塊; /***起首者不收
function isDocComment(c) {
    return c.type === 'Block' && c.value.startsWith('*') && !c.value.startsWith('**')
}


//parseDoc, 解析JSDoc區塊, 回傳{ desc(說明第一行), params, tags(標籤名陣列), hidden, pos(區塊起點), vue(@vue-prop與@vue-event) }
function parseDoc(comment) {
    let lines = comment.value.split(/\r?\n/).map((v) => v.replace(/^\s*\*+ ?/, ''))
    let head = []
    let tags = []
    for (let line of lines) {
        let mt = line.match(/^\s*@([A-Za-z]+)(?![A-Za-z])(.*)$/)
        if (mt) {
            tags.push({ tag: mt[1], text: mt[2] })
        }
        else if (tags.length > 0) {
            tags[tags.length - 1].text += `\n${line}`
        }
        else {
            head.push(line)
        }
    }
    let first = (ls) => ls.map(cleanLine).find((v) => v !== '') || ''
    let desc = first(head)
    if (desc === '') {
        let t = tags.find((v) => v.tag === 'description' || v.tag === 'desc')
        desc = t ? first(t.text.split('\n')) : ''
    }
    let params = tags.filter((v) => v.tag === 'param' || v.tag === 'arg' || v.tag === 'argument').map((v) => parseParam(v.text)).filter((v) => v !== '')
    let hidden = tags.some((v) => v.tag === 'private' || v.tag === 'ignore' || (v.tag === 'access' && v.text.trim() === 'private'))
    let vue = tags.filter((v) => v.tag === 'vue')
        .map((v) => v.text.match(/^-(prop|event)(?![\w-])([\s\S]*)$/))
        .filter((v) => v !== null)
        .map((v) => ({ kind: v[1], text: v[2] }))
    return { desc, params, tags: tags.map((v) => v.tag), hidden, pos: comment.start, vue }
}


//parseCode, 解析原始碼, 回傳{ ast, comments, hasTemplate }; .vue取其<script>(位置仍以整個檔案為基準)
function parseCode(fp, code) {
    if (fp.endsWith('.vue')) {
        try {
            let ast = vueParser.parse(code, { ecmaVersion: 'latest', sourceType: 'module' })
            return { ast, comments: ast.comments, hasTemplate: Boolean(ast.templateBody) }
        }
        catch (err) { //訊息不含位置, 補上(同acorn之寫法)
            throw new Error(`${err.message} (${err.lineNumber}:${err.column})`)
        }
    }
    let comments = []
    let ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true, onComment: comments })
    return { ast, comments, hasTemplate: false }
}


//addDecl, 將一個宣告語句宣告之名稱記入decls; stmt為其JSDoc所附著之語句, home為宣告處之範圍(解析其值內之名稱用)
function addDecl(decls, stmt, d, home) {
    if ((d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') && d.id) {
        decls.set(d.id.name, { stmt, node: d, value: d, home })
    }
    else if (d.type === 'VariableDeclaration') {
        d.declarations.forEach((v, i) => {
            if (v.id.type === 'Identifier') {
                decls.set(v.id.name, { stmt: i === 0 ? stmt : v, node: v, value: v.init, home })
            }
        })
    }
}


//loadModule, 讀取並解析一個模組, 回傳{ fp, code, ast, comments, hasTemplate, commentsByEnd, decls, imports }; 同一檔只解析一次
function loadModule(ctx, fp) {
    if (ctx.cache.has(fp)) {
        return ctx.cache.get(fp)
    }
    let md = null
    try {
        let code = fs.readFileSync(fp, 'utf8')
        let r = parseCode(fp, code)
        md = { fp, code, ...r, commentsByEnd: new Map(r.comments.map((v) => [v.end, v])), decls: new Map(), imports: new Map() }
    }
    catch (err) {
        ctx.warnings.push(`api source file[${toPosix(path.relative(ctx.fdSrc, fp))}] can not be read or parsed, skipped: ${err.message}`)
    }
    if (md) {
        for (let stmt of md.ast.body) {
            if (stmt.type === 'ImportDeclaration') {
                for (let sp of stmt.specifiers) {
                    if (sp.type === 'ImportDefaultSpecifier') {
                        md.imports.set(sp.local.name, { source: stmt.source.value, imported: 'default' })
                    }
                    else if (sp.type === 'ImportSpecifier') {
                        md.imports.set(sp.local.name, { source: stmt.source.value, imported: sp.imported.name ?? sp.imported.value })
                    }
                }
                continue
            }
            let d = stmt.type === 'ExportNamedDeclaration' || stmt.type === 'ExportDefaultDeclaration' ? stmt.declaration : stmt
            if (d) {
                addDecl(md.decls, stmt, d, md)
            }
        }
    }
    ctx.cache.set(fp, md)
    return md
}


//getDoc, 取緊接於node之前(中間只有空白與註解)之JSDoc區塊並解析; 檔案說明與型別定義(@file、@typedef等)不算
function getDoc(md, node) {
    let i = node.start
    while (true) {
        while (i > 0 && /\s/.test(md.code[i - 1])) {
            i--
        }
        let c = md.commentsByEnd.get(i)
        if (!c) {
            return null
        }
        if (isDocComment(c)) {
            let doc = parseDoc(c)
            return doc.tags.some((v) => ['file', 'fileoverview', 'overview', 'typedef', 'callback'].includes(v)) ? null : doc
        }
        i = c.start
    }
}


//resolveImport, 相對路徑之匯入解析為.mjs或.js檔(reExt可指定他種); 套件匯入、追讀範圍外與其他類型(.vue、.json等)者回傳''
//  追讀範圍依發出匯入之檔: src內之檔只追src內; src外之檔(files=指向之入口與由它追讀者)追套件根(src之上一層)內
function resolveImport(ctx, md, source, reExt = /\.(mjs|js)$/) {
    if (!source.startsWith('./') && !source.startsWith('../')) {
        return ''
    }
    let base = path.resolve(path.dirname(md.fp), source)
    if (!isInside(base, isInside(md.fp, ctx.fdSrc) ? ctx.fdSrc : ctx.fdRoot)) {
        return ''
    }
    //補副檔名後之檔亦須在套件根內(base為套件根自身時, 「套件根.mjs」在套件根之外)
    let fp = [base, `${base}.mjs`, `${base}.js`].find((v) => isInside(v, ctx.fdRoot) && fs.existsSync(v) && fs.statSync(v).isFile())
    if (!fp) {
        ctx.warnings.push(`api source file[${toPosix(path.relative(ctx.fdSrc, base))}] imported by [${toPosix(path.relative(ctx.fdSrc, md.fp))}] was not found, skipped`)
        return ''
    }
    return reExt.test(fp) ? fp : ''
}


//getPatternNames, 參數、宣告或指派之樣式所指之名稱
function getPatternNames(p) {
    if (!p) { //陣列樣式之空位
        return []
    }
    if (p.type === 'Identifier') {
        return [p.name]
    }
    if (p.type === 'AssignmentPattern') {
        return getPatternNames(p.left)
    }
    if (p.type === 'RestElement') {
        return getPatternNames(p.argument)
    }
    if (p.type === 'ArrayPattern') {
        return p.elements.flatMap(getPatternNames)
    }
    if (p.type === 'ObjectPattern') {
        return p.properties.flatMap((v) => getPatternNames(v.type === 'RestElement' ? v : v.value))
    }
    return []
}


//getReturned, 工廠函數回傳之物件: 回傳{ md(函數內之範圍), obj(物件常值) }; 回傳值無法靜態確定為單一物件常值者回傳null
//  須為本體頂層之唯一return(或箭頭式主體), 值為物件常值, 或本體內以物件常值宣告且未重新指派之變數
//  async與generator函數呼叫所得不是該物件, 不算
function getReturned(md, fn) {
    if (!['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(fn?.type) || fn.async || fn.generator) {
        return null
    }
    let scope = { ...md, decls: new Map(md.decls), imports: new Map(md.imports) }
    let hide = (name) => { //函數內宣告之名稱遮蔽外層之同名者
        scope.decls.delete(name)
        scope.imports.delete(name)
    }
    fn.params.flatMap(getPatternNames).forEach(hide)
    let result = (v) => (v?.type === 'ObjectExpression' ? { md: scope, obj: v } : null)
    if (fn.body.type !== 'BlockStatement') { //() => ({ … })
        return result(fn.body)
    }
    //本函數範圍內之節點(不進入內層函數)
    let nodes = findNodes(fn.body, () => true, [], (v) => v.type.includes('Function'))
    nodes.filter((v) => v.type === 'VariableDeclaration' && v.kind === 'var')
        .flatMap((v) => v.declarations.flatMap((d) => getPatternNames(d.id)))
        .forEach(hide)
    for (let stmt of fn.body.body) {
        if (stmt.type === 'VariableDeclaration') {
            stmt.declarations.flatMap((v) => getPatternNames(v.id)).forEach(hide)
        }
        addDecl(scope.decls, stmt, stmt, scope)
    }
    let returns = nodes.filter((v) => v.type === 'ReturnStatement')
    if (returns.length !== 1 || !fn.body.body.includes(returns[0])) {
        return null
    }
    let v = returns[0].argument
    if (v?.type === 'Identifier') {
        let name = v.name
        let d = scope.decls.get(name)
        let reassigned = nodes.some((x) => x.type === 'AssignmentExpression' && getPatternNames(x.left).includes(name))
        v = d?.home === scope && !reassigned ? d.value : null
    }
    return result(v)
}


//findFunction, 依名稱找本模組宣告之函數(含指向它之變數), 回傳{ md(宣告處之範圍), fn(其值) }; 匯入者與未宣告者回傳null
function findFunction(md, name, used = new Set()) {
    let d = md.decls.get(name)
    if (!d || used.has(d)) { //別名互指
        return null
    }
    used.add(d)
    return d.value?.type === 'Identifier' ? findFunction(d.home, d.value.name, used) : { md: d.home, fn: d.value }
}


//findCalled, 值為「以名稱呼叫本模組之函數」(X())者回傳該函數(同findFunction), 否則null
function findCalled(md, value) {
    return value?.type === 'CallExpression' && value.callee.type === 'Identifier' ? findFunction(md, value.callee.name) : null
}


//hasFunTags, JSDoc是否帶函數標籤
function hasFunTags(doc) {
    return Boolean(doc) && doc.tags.some((v) => ['param', 'arg', 'argument', 'returns', 'return', 'function', 'func', 'method'].includes(v))
}


//itemsOfFactory, 工廠函數回傳物件之成員(名稱為「name.鍵」); 回傳值非單一物件常值者與展開中之函數(遞迴)回傳[]
function itemsOfFactory(ctx, md, fn, name, seen) {
    let r = getReturned(md, fn)
    let id = `${md.fp}:${fn?.start}`
    if (!r || ctx.expanding.has(id)) {
        return []
    }
    ctx.expanding.add(id)
    let out = itemsOfMembers(ctx, r.md, r.obj, name, seen)
    ctx.expanding.delete(id)
    return out
}


//itemsOfValue, 由一個值(函數、物件常值、其他運算式)取得表列項目; doc為其JSDoc(可為null)
//  函數類(函數、箭頭函數、類別)有JSDoc即列一項; 無JSDoc之函數而回傳物件者列其成員(名稱「name().鍵」);
//  物件常值展開其成員(只一層); 常值不列; 其他運算式(如立即呼叫產生之函數)於JSDoc帶@param、@returns、@function等函數標籤時列一項,
//  否則呼叫本模組函數(X())而回傳物件者列其成員(名稱「name.鍵」)
function itemsOfValue(ctx, md, value, node, name, doc, seen, bMember) {
    if (doc && doc.hidden) {
        return []
    }
    let item = () => [{ name, params: doc.params, desc: doc.desc, key: `${md.fp}:${node.start}` }]
    let type = value ? value.type : ''
    if (['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression', 'ClassDeclaration', 'ClassExpression'].includes(type)) {
        return doc ? item() : itemsOfFactory(ctx, md, value, `${name}()`, seen)
    }
    if (type === 'ObjectExpression') {
        return bMember ? [] : itemsOfMembers(ctx, md, value, name, seen)
    }
    if (type === 'Identifier') {
        return itemsOfBinding(ctx, md, value.name, name, doc, seen, bMember)
    }
    if (['Literal', 'TemplateLiteral', 'ArrayExpression'].includes(type)) {
        return []
    }
    if (hasFunTags(doc)) {
        return item()
    }
    let f = findCalled(md, value)
    return f ? itemsOfFactory(ctx, f.md, f.fn, name, seen) : []
}


//itemsOfMembers, 物件常值之成員(預設匯出為物件者之公開函數), 名稱為「物件名.鍵」
function itemsOfMembers(ctx, md, obj, name, seen) {
    let out = []
    for (let p of obj.properties) {
        if (p.type !== 'Property' || p.computed || p.kind !== 'init') { //存取子(get/set)不是可呼叫之成員
            continue
        }
        let key = p.key.type === 'Identifier' ? p.key.name : String(p.key.value)
        out.push(...itemsOfValue(ctx, md, p.value, p, `${name}.${key}`, getDoc(md, p), seen, true))
    }
    return out
}


//itemsOfBinding, 由模組內之綁定(宣告或匯入)取得表列項目; docOuter為指向它之匯出或成員上之JSDoc, 綁定本身無JSDoc時才用
function itemsOfBinding(ctx, md, local, name, docOuter, seen, bMember) {
    let d = md.decls.get(local)
    let id = `${md.fp}#${d ? d.node.start : local}#${name}` //以宣告處辨識: 函數內與模組層之同名者是兩個綁定
    if (seen.has(id)) {
        return []
    }
    seen.add(id)
    if (d) {
        return itemsOfValue(ctx, d.home, d.value, d.node, name, getDoc(md, d.stmt) || docOuter, seen, bMember)
    }
    let im = md.imports.get(local)
    if (im) {
        let fp = resolveImport(ctx, md, im.source)
        let sub = fp ? loadModule(ctx, fp) : null
        return sub ? itemsOfExport(ctx, sub, im.imported, name, seen, bMember) : []
    }
    return []
}


//getModuleName, 預設匯出無函數名時以檔名(不含副檔名)為名
function getModuleName(md) {
    return path.basename(md.fp).replace(/\.[^.]*$/, '')
}


//getLocalName, 以模組內之綁定作預設匯出時之名稱: 物件(物件常值, 或呼叫本模組函數所得者)以檔名(成員列為「檔名.鍵」, 即使用端之匯入名;
//  不用obj之類之內部變數名); docOuter為匯出語句上之JSDoc(呼叫結果帶函數標籤者列一項, 仍用變數名)
function getLocalName(md, local, docOuter) {
    let d = md.decls.get(local)
    if (!d) {
        return local
    }
    let bObj = d.value?.type === 'ObjectExpression' || (!hasFunTags(getDoc(md, d.stmt) || docOuter) && findCalled(md, d.value) !== null)
    return bObj ? getModuleName(md) : local
}


//getDefaultName, 預設匯出之函數名
function getDefaultName(md, stmt) {
    let d = stmt.declaration
    if (d.type === 'Identifier') {
        return getLocalName(md, d.name, getDoc(md, stmt))
    }
    return d.id ? d.id.name : getModuleName(md)
}


//itemsOfDefault, 模組之預設匯出語句
function itemsOfDefault(ctx, md, stmt, name, seen, bMember) {
    let d = stmt.declaration
    if (d.type === 'Identifier') {
        return itemsOfBinding(ctx, md, d.name, name, getDoc(md, stmt), seen, bMember)
    }
    return itemsOfValue(ctx, md, d, d, name, getDoc(md, stmt) || getDoc(md, d), seen, bMember)
}


//itemsOfSpecifier, 匯出清單之一項(export { a as b }或export { a as b } from '…'); name未給時依匯出名
function itemsOfSpecifier(ctx, md, stmt, sp, name, seen, bMember) {
    let local = sp.local.name ?? sp.local.value
    let exported = sp.exported.name ?? sp.exported.value
    if (stmt.source) {
        let fp = resolveImport(ctx, md, stmt.source.value)
        let sub = fp ? loadModule(ctx, fp) : null
        if (!sub) {
            return []
        }
        let stmtDef = sub.ast.body.find((v) => v.type === 'ExportDefaultDeclaration')
        let nameFrom = local !== 'default' ? local : (stmtDef ? getDefaultName(sub, stmtDef) : getModuleName(sub))
        return itemsOfExport(ctx, sub, local, name || (exported !== 'default' ? exported : nameFrom), seen, bMember)
    }
    let docOuter = getDoc(md, stmt)
    return itemsOfBinding(ctx, md, local, name || (exported !== 'default' ? exported : getLocalName(md, local, docOuter)), docOuter, seen, bMember)
}


//itemsOfExport, 取模組中名為exportName之匯出
function itemsOfExport(ctx, md, exportName, name, seen, bMember) {
    let id = `${md.fp}!${exportName}!${name}`
    if (seen.has(id)) { //export … from互指之循環
        return []
    }
    seen.add(id)
    for (let stmt of md.ast.body) {
        if (stmt.type === 'ExportDefaultDeclaration' && exportName === 'default') {
            return itemsOfDefault(ctx, md, stmt, name, seen, bMember)
        }
        if (stmt.type !== 'ExportNamedDeclaration') {
            continue
        }
        if (stmt.declaration) {
            let d = stmt.declaration
            let names = d.type === 'VariableDeclaration' ? d.declarations.map((v) => v.id.name) : [d.id.name]
            if (names.includes(exportName)) {
                return itemsOfBinding(ctx, md, exportName, name, null, seen, bMember)
            }
            continue
        }
        let sp = stmt.specifiers.find((v) => (v.exported.name ?? v.exported.value) === exportName)
        if (sp) {
            return itemsOfSpecifier(ctx, md, stmt, sp, name, seen, bMember)
        }
    }
    for (let stmt of md.ast.body) {
        if (stmt.type === 'ExportAllDeclaration' && !stmt.exported && exportName !== 'default') {
            let fp = resolveImport(ctx, md, stmt.source.value)
            let sub = fp ? loadModule(ctx, fp) : null
            let out = sub ? itemsOfExport(ctx, sub, exportName, name, seen, bMember) : []
            if (out.length > 0) {
                return out
            }
        }
    }
    return []
}


//getExportNames, 一個匯出語句(export default、export *以外者)匯出之名稱
function getExportNames(stmt) {
    let d = stmt.declaration
    if (!d) {
        return stmt.specifiers.map((v) => v.exported.name ?? v.exported.value)
    }
    return d.type === 'VariableDeclaration' ? d.declarations.filter((v) => v.id.type === 'Identifier').map((v) => v.id.name) : [d.id.name]
}


//itemsOfModule, 模組之全部匯出, 依匯出語句出現順序; bDefault為false時不含預設匯出(供export * from, 依ESM不轉出default)
function itemsOfModule(ctx, md, bDefault, visited) {
    if (visited.has(md.fp)) {
        return []
    }
    visited.add(md.fp)
    //本模組自行匯出之名稱: export * from之同名者依ESM由它遮蔽
    let own = new Set(md.ast.body.filter((v) => v.type === 'ExportNamedDeclaration').flatMap(getExportNames))
    let out = []
    for (let stmt of md.ast.body) {
        if (stmt.type === 'ExportDefaultDeclaration') {
            if (bDefault) {
                out.push(...itemsOfDefault(ctx, md, stmt, getDefaultName(md, stmt), new Set(), false))
            }
        }
        else if (stmt.type === 'ExportNamedDeclaration') {
            if (stmt.declaration) {
                for (let n of getExportNames(stmt)) {
                    out.push(...itemsOfBinding(ctx, md, n, n, null, new Set(), false))
                }
            }
            else {
                for (let sp of stmt.specifiers) {
                    if (bDefault || (sp.exported.name ?? sp.exported.value) !== 'default') {
                        out.push(...itemsOfSpecifier(ctx, md, stmt, sp, '', new Set(), false))
                    }
                }
            }
        }
        else if (stmt.type === 'ExportAllDeclaration' && !stmt.exported) {
            let fp = resolveImport(ctx, md, stmt.source.value)
            let sub = fp ? loadModule(ctx, fp) : null
            if (sub) {
                //名稱之首段為匯出名(工廠函數之成員為「匯出名().鍵」)
                out.push(...itemsOfModule(ctx, sub, false, visited).filter((v) => !own.has(v.name.split('.')[0].replace(/\(\)$/, ''))))
            }
        }
    }
    return out
}


//getKey, 物件屬性之鍵名
function getKey(p) {
    return p.key.type === 'Identifier' ? p.key.name : String(p.key.value)
}


//getMember, 物件常值中名為name之屬性值; 無者回傳undefined
function getMember(obj, name) {
    return obj.properties.find((v) => v.type === 'Property' && !v.computed && getKey(v) === name)?.value
}


//getOptions, .vue預設匯出之元件選項物件: 物件常值、本檔之變數、或Vue.extend()、defineComponent()等呼叫之第一個引數
//  回傳{ obj(取不到為null), nodes(元件JSDoc可能附著之語句) }
function getOptions(md) {
    let stmt = md.ast.body.find((v) => v.type === 'ExportDefaultDeclaration')
    if (!stmt) {
        return { obj: null, nodes: [] }
    }
    let v = stmt.declaration
    let nodes = [stmt]
    if (v.type === 'Identifier') {
        let d = md.decls.get(v.name)
        v = d?.value
        if (d) {
            nodes.unshift(d.stmt)
        }
    }
    if (v?.type === 'CallExpression') {
        v = v.arguments[0]
    }
    return { obj: v?.type === 'ObjectExpression' ? v : null, nodes }
}


//findNodes, 語法樹內符合test之節點(依原始碼順序); parent為vue-eslint-parser之回指, 不走; skip為true之子節點整棵不走
function findNodes(node, test, out = [], skip = () => false) {
    if (test(node)) {
        out.push(node)
    }
    for (let [k, v] of Object.entries(node)) {
        if (k === 'parent') {
            continue
        }
        for (let x of Array.isArray(v) ? v : [v]) {
            if (x && typeof x.type === 'string' && !skip(x)) {
                findNodes(x, test, out, skip)
            }
        }
    }
    return out
}


//listRegistered, 註冊檔之判定: 預設匯出之install內以*.component('名', X)註冊匯入之綁定X
//  非註冊檔回傳null; 否則回傳所註冊之.vue檔(依註冊順序; 套件、追讀範圍外與非.vue之註冊不列; 範圍見resolveImport)
function listRegistered(ctx, md, obj) {
    let fun = obj ? getMember(obj, 'install') : undefined
    if (fun?.type === 'Identifier') {
        fun = md.decls.get(fun.name)?.value
    }
    if (!fun) {
        return null
    }
    let isReg = (n) => n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed &&
        n.callee.property.name === 'component' && n.arguments[1]?.type === 'Identifier' && md.imports.has(n.arguments[1].name)
    let calls = findNodes(fun, isReg)
    if (calls.length === 0) {
        return null
    }
    return calls.map((v) => resolveImport(ctx, md, md.imports.get(v.arguments[1].name).source, /\.vue$/)).filter((v) => v !== '')
}


//getPropsOptional, 由元件選項之props取各prop是否可不給: 陣列寫法皆可不給; 物件寫法僅「required: true且無default」者必填
//  無法靜態判定者(展開、匯入之變數)不列, 改依@vue-prop之寫法
function getPropsOptional(md, obj) {
    let out = new Map()
    let v = obj ? getMember(obj, 'props') : undefined
    if (v?.type === 'Identifier') {
        v = md.decls.get(v.name)?.value
    }
    if (v?.type === 'ArrayExpression') {
        for (let e of v.elements) {
            out.set(e?.value, true)
        }
    }
    else if (v?.type === 'ObjectExpression') {
        for (let p of v.properties) {
            if (p.type !== 'Property' || p.computed) {
                continue
            }
            let def = p.value.type === 'ObjectExpression' ? p.value : null
            let required = def !== null && getMember(def, 'required')?.value === true && getMember(def, 'default') === undefined
            out.set(getKey(p), !required)
        }
    }
    return out
}


//itemsOfComponent, 一個.vue元件之表列項目(0或1列): 名稱=檔名, 參數=@vue-prop, 說明=元件JSDoc第一行與@vue-event
function itemsOfComponent(ctx, md, obj, nodes) {
    let own = nodes.map((v) => getDoc(md, v)).find((v) => v !== null) || null //元件JSDoc
    let blocks = md.comments.filter(isDocComment).map(parseDoc).filter((v) => v.vue.length > 0)
    //無元件JSDoc時, 說明取選項物件之外(非成員上)帶@vue-*之區塊
    let main = own || blocks.find((v) => !obj || v.pos < obj.start || v.pos >= obj.end) || null
    if (main && main.hidden) {
        return []
    }
    let tags = blocks.flatMap((v) => v.vue)
    let optional = getPropsOptional(md, obj)
    let props = new Map()
    let events = new Set()
    for (let t of tags) {
        let p = parseParam(t.text)
        let name = p.replace(/^\[([\s\S]*)\]$/, '$1')
        if (name === '') {
            continue
        }
        if (t.kind === 'event') {
            events.add(name)
        }
        else if (!props.has(name)) { //有預設值或非必填(@vue-prop寫法或props宣告任一)者加中括號
            props.set(name, p !== name || optional.get(name) === true ? `[${name}]` : name)
        }
    }
    let desc = main ? main.desc : ''
    let text = [desc, events.size > 0 ? `事件:${[...events].join('、')}` : ''].filter((v) => v !== '').join(' ')
    if (text === '' && props.size === 0) {
        ctx.warnings.push(`api component[${toPosix(path.relative(ctx.fdSrc, md.fp))}] has no description, @vue-prop or @vue-event, its row was written as 無公開 API 說明`)
        text = '無公開 API 說明'
    }
    return [{ name: getModuleName(md), params: [...props.values()], desc: text, key: md.fp }]
}


//itemsOfVue, .vue檔之表列項目: 註冊檔(無<template>且install註冊匯入之元件)列所註冊之各元件, 否則本檔為一個元件
function itemsOfVue(ctx, md, visited) {
    if (visited.has(md.fp)) {
        return []
    }
    visited.add(md.fp)
    let { obj, nodes } = getOptions(md)
    let regs = md.hasTemplate ? null : listRegistered(ctx, md, obj)
    if (regs === null) {
        return itemsOfComponent(ctx, md, obj, nodes)
    }
    return regs.flatMap((fp) => {
        let sub = loadModule(ctx, fp)
        return sub ? itemsOfVue(ctx, sub, visited) : []
    })
}


//listEntries, 未給files=時之公開入口: src第一層、檔名不以_起首之.mjs與.vue(依字元碼排序); 示範頁(App、App後接非小寫字母者).vue不算
function listEntries(fdSrc) {
    if (!fs.existsSync(fdSrc) || !fs.statSync(fdSrc).isDirectory()) {
        return []
    }
    return fs.readdirSync(fdSrc, { withFileTypes: true })
        .filter((v) => v.isFile() && !v.name.startsWith('_') && (v.name.endsWith('.mjs') || (v.name.endsWith('.vue') && !/^App(?![a-z])/.test(v.name))))
        .map((v) => v.name)
        .sort()
}


//collectApi, 由公開入口收集表列項目; 回傳{ files(實際讀到之入口), items, warnings }
//  files=之項目相對src, 解析後須在套件根(src之上一層)內才讀
function collectApi(fdSrc, files) {
    let ctx = { fdSrc: path.resolve(fdSrc), cache: new Map(), warnings: [], expanding: new Set() }
    ctx.fdRoot = path.dirname(ctx.fdSrc)
    let names = files === null ? listEntries(ctx.fdSrc) : files
    let read = []
    let items = []
    let keys = new Set()
    for (let name of names) {
        let fp = path.resolve(ctx.fdSrc, name)
        if (!isInside(fp, ctx.fdRoot)) {
            ctx.warnings.push(`api entry file[${name}] is outside the package, skipped`)
            continue
        }
        if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
            ctx.warnings.push(`api entry file[${name}] was not found in ${isInside(fp, ctx.fdSrc) ? 'src' : 'the package'}, skipped`)
            continue
        }
        if (!/\.(mjs|js|vue)$/.test(fp)) {
            ctx.warnings.push(`api entry file[${name}] is not a .mjs, .js or .vue file, skipped`)
            continue
        }
        let md = loadModule(ctx, fp)
        if (!md) {
            continue
        }
        read.push(toPosix(path.relative(ctx.fdSrc, fp)))
        let found = fp.endsWith('.vue') ? itemsOfVue(ctx, md, new Set()) : itemsOfModule(ctx, md, true, new Set())
        for (let item of found) {
            if (!keys.has(item.key)) { //同一函數(同一定義處)、同一元件只列最先出現者
                keys.add(item.key)
                items.push(item)
            }
        }
    }
    return { files: read, items, warnings: [...new Set(ctx.warnings)] }
}


//escapeCell, 表格儲存格: 去換行、|跳脫(前面反斜線為偶數個者補一個, 奇數個者已跳脫)、行內程式碼以外之<改為&lt;(以免被當HTML標籤)
function escapeCell(s) {
    return s.replace(/[\r\n]+/g, ' ')
        .split(/(``[\s\S]*?``|`[^`]*`)/)
        .map((v, i) => (i % 2 === 1 ? v : v.replace(/</g, '&lt;')))
        .join('')
        .replace(/(\\*)\|/g, (m, bs) => `${bs}${bs.length % 2 === 0 ? '\\' : ''}|`)
        .trim()
}


//genApiBlock, 標記區內容(含首尾空行與結尾換行)
function genApiBlock(items, eol) {
    let body = ['無公開 API 說明']
    if (items.length > 0) {
        body = [
            '| 名稱 | 參數 | 說明 |',
            '| --- | --- | --- |',
            ...items.map((v) => `| ${escapeCell(v.name)} | ${escapeCell(v.params.join(', '))} | ${escapeCell(v.desc)} |`),
        ]
    }
    return ['', ...body, ''].join(eol) + eol
}


//applyReadmeApi, 依標記區改寫README內容; 回傳{ content, api: { files, count }, warnings }
function applyReadmeApi(content, fdSrc, fnRM) {
    let res = { content, api: { files: [], count: 0 }, warnings: [] }
    let blk = findApiBlock(content)
    if (blk.status === 'none') {
        return res
    }
    if (blk.status === 'bad') {
        res.warnings.push(`api markers in readme[${fnRM}] ${blk.why}, api block was not changed`)
        return res
    }
    let r = collectApi(fdSrc, blk.files)
    res.warnings.push(...r.warnings)
    if (r.items.length === 0) {
        res.warnings.push(`no public function with JSDoc was found, api block of readme[${fnRM}] was written as 無公開 API 說明`)
    }
    res.api = { files: r.files, count: r.items.length }
    res.content = content.slice(0, blk.iBeg) + genApiBlock(r.items, blk.eol) + content.slice(blk.iEnd)
    return res
}


export { applyReadmeApi }
