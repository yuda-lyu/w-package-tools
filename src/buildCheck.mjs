import fs from 'fs'
import path from 'path'
import { isBuiltin } from 'module'
import * as acorn from 'acorn'
import * as eslintScope from 'eslint-scope'
import wsemip from './wsemip.umd.js'
import { wptError, isPathStr, msgFsState } from './wptCommon.mjs'


//buildCheck, 內部用(非公開API): 建置期檢查(帳本R16、R17、R29、R44)與清空資料夾(帳本R18)
//  R29 匯出形狀: 非es、system格式之入口同時有default與具名匯出即錯誤(產物之module.exports成為{ default, ...具名 }而非default本身); worker之inner除外
//  R16 引用: 產物仍引用之無法解析裸引用(Node內建模組除外, 受try/catch守衛之動態import()只警告)即錯誤; 產物不可能取得內建模組者(iife、瀏覽器且bNodePolyfill)不豁免; commonjs動態require樁之未受守衛呼叫即錯誤; 瀏覽器worker之inner不得引用外部模組(rollupWorkerCore以imports與findFreeRequires判定)
//  R44 瀏覽器產物之Node全域: runin為browser且bNodePolyfill時, 產物內未受守衛之process等全域(polyfill只補node_modules內之.js)只警告
//  R17 import.meta: 非es格式存活之url以外屬性未受守衛即錯誤; umd/cjs之import.meta.url以本檔之墊片(genImportMetaUrl)取代rollup預設者, 墊片所引用之全域不得綁到產物內之宣告(依輸出之實際綁定判定, 壓縮後再判定一次)
//  R18 清空: 非success即拋錯, 暫時性占用與並發刪除自寫重試, 拒絕清空根目錄與cwd(含其上層)
//  rollup依本套件package.json所列之5.x(使用端根目錄另有他版rollup時, npm為本套件另裝於其巢狀node_modules); 用onwarn、moduleParsed、renderStart、resolveImportMeta、intro、renderChunk、chunk.imports、chunk.dynamicImports、chunk.modules之renderedLength、this.getModuleInfo, rollup 4、5皆有


//commonjs外掛(24.x)把require(非字面值)與非呼叫之require參照換成引用此模組之commonjsRequire(未設dynamicRequireTargets時為呼叫即拋Could not dynamically require之樁)
const cjsDynamicModulesId = '\0commonjs-dynamic-modules'
const cjsRequireStub = 'commonjsRequire'

//rollup於非es格式只模擬url, 其餘屬性換成undefined(呼叫則拋錯), 裸import.meta只得{ url }
const metaUrl = 'url'

//umd/cjs之url墊片所引用之全域, 同名宣告在墊片之作用域鏈上即被劫持:
//  rollup於使用import.meta處之各層作用域避讓document、require、URL(同名宣告改名), __filename只於模組頂層避讓(如__filename$1), umd頂層之location與其餘者不避讓; 函數、區塊、迴圈、參數、catch參數之同名宣告不改名, 故依輸出之實際綁定判定, 不依原始碼之宣告
//  process以globalThis.process取得, 不列入: Node端套件常有import process from 'process', 以裸名引用即綁到該匯入而使原可建置者失敗
const shimNames = ['__filename', 'location', 'document', 'globalThis', 'require', 'URL', 'encodeURI', 'encodeURIComponent']

//墊片所用之document.currentScript快照: 只在載入當下有值, 函數內較晚取用者須用快照; 沿用rollup預設墊片之變數名, rollup會使同名宣告避讓
const shimScript = '_documentCurrentScript'
const shimIntro = `var ${shimScript} = typeof document !== 'undefined' ? document.currentScript : null;`

//瀏覽器內不存在之Node全域: 前五者rollup-plugin-node-polyfills只於node_modules內之.js補上, setImmediate一律不補
const nodeGlobals = ['process', 'global', 'Buffer', '__dirname', '__filename', 'setImmediate']


//isNodeBuiltin, Node內建模組(依執行建置之Node之module.isBuiltin, 含node:前綴與子路徑如stream/promises)
//  不可以node:前綴一律視為內建: 不存在之node:xxx會被放行而產物載入即No such built-in module
function isNodeBuiltin(id) {
    return typeof id === 'string' && isBuiltin(id)
}


//isListedExternal, id是否為呼叫端明列於external(陣列元素為字串時全名比對、為RegExp時test, 同rollup之getIdMatcher)
function isListedExternal(id, external) {
    for (let e of external || []) {
        if (typeof e === 'string' && e === id) {
            return true
        }
        if (e instanceof RegExp && id.search(e) !== -1) { //不用test: 帶g旗標者之test隨lastIndex而每次結果不同
            return true
        }
    }
    return false
}


function relId(id) {
    let s = String(id).replace(/^\0/, '')
    return path.isAbsolute(s) ? path.relative(process.cwd(), s).replace(/\\/g, '/') : s
}


//walkKeysSkip, 走訪時略過之欄位: 位置資訊, 與回指上層之parent(走入即無窮遞迴; rollup 5之parent不可列舉, 仍明列以免依賴此細節)
const walkKeysSkip = ['loc', 'range', 'start', 'end', 'parent']

//walkAst, 深度優先走訪ESTree節點, fn(node, parents)回傳false則不進入子節點
//  須以for...in列舉: rollup 5之info.ast(moduleParsed、getModuleInfo)為延遲建立之語法樹, 節點自有鍵只有start與end, type與子節點欄位皆在原型上, 以Object.keys走訪只得根節點而使各檢查漏擋或誤擋(帳本R16、R17)
function walkAst(ast, fn) {
    let parents = []
    let visit = (node) => {
        if (!node || typeof node.type !== 'string') {
            return
        }
        if (fn(node, parents) === false) {
            return
        }
        parents.push(node)
        for (let k in node) {
            if (walkKeysSkip.includes(k)) {
                continue
            }
            let v = node[k]
            if (Array.isArray(v)) {
                for (let c of v) {
                    visit(c)
                }
            }
            else if (v && typeof v.type === 'string') {
                visit(v)
            }
        }
        parents.pop()
    }
    visit(ast)
}

const funTypes = ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']

//inTryBlock, node是否位於同一函數內之try區塊(不含catch、finally; 跨函數邊界之try不算)
function inTryBlock(node, parents) {
    for (let i = parents.length - 1; i >= 0; i--) {
        let p = parents[i]
        if (funTypes.includes(p.type)) {
            return false
        }
        if (p.type === 'TryStatement' && node.start >= p.block.start && node.end <= p.block.end) {
            return true
        }
    }
    return false
}

//isTestContext, node(運算式)之值只被判斷(typeof、條件、邏輯左運算元、相等比較)或其後續取用為可選鏈
function isTestContext(node, parent) {
    if (!parent) {
        return false
    }
    if (parent.type === 'UnaryExpression' && parent.operator === 'typeof') {
        return true
    }
    if ((parent.type === 'IfStatement' || parent.type === 'ConditionalExpression' || parent.type === 'WhileStatement' || parent.type === 'DoWhileStatement') && parent.test === node) {
        return true
    }
    if (parent.type === 'LogicalExpression' && parent.left === node) {
        return true
    }
    if (parent.type === 'BinaryExpression' && ['==', '===', '!=', '!=='].includes(parent.operator)) {
        return true
    }
    if (parent.type === 'MemberExpression' && parent.object === node && parent.optional) {
        return true
    }
    if (parent.type === 'CallExpression' && parent.callee === node && parent.optional) {
        return true
    }
    return false
}


//getMetaUses, 模組內各import.meta之取用分類:
//  member[P]: 以字面屬性P取用者是否有受守衛者(只判斷存在、或後續為可選鏈); 存活之P(url以外)在模組內無任何受守衛之取用即視為必壞
//  bare: 非以字面屬性取用者: safe(只判斷存在)、destructure(解構, 取出之屬性名; rest記為'...')、unsafe(別名、傳遞、計算屬性非字串常值等)
//  writes: 被寫入(賦值、遞增減、delete)之字面屬性; 非es格式下url被換成墊片運算式、其他被換成undefined, 寫入即無效左值或對undefined賦值
function getMetaUses(ast) {
    let guarded = {}
    let bare = []
    let writes = []
    walkAst(ast, (node, parents) => {
        if (!(node.type === 'MetaProperty' && node.meta && node.meta.name === 'import')) {
            return true
        }
        let parent = parents[parents.length - 1]
        if (parent && parent.type === 'MemberExpression' && parent.object === node && (!parent.computed || (parent.property.type === 'Literal' && typeof parent.property.value === 'string'))) {
            let p = parent.computed ? parent.property.value : parent.property.name
            let gp = parents[parents.length - 2]
            if (gp && ((gp.type === 'AssignmentExpression' && gp.left === parent) || (gp.type === 'UpdateExpression' && gp.argument === parent) || (gp.type === 'UnaryExpression' && gp.operator === 'delete' && gp.argument === parent))) {
                writes.push(p)
            }
            else if (isTestContext(parent, gp)) {
                guarded[p] = true
            }
            return false
        }
        if (isTestContext(node, parent)) {
            bare.push({ kind: 'safe' })
        }
        else if (parent && parent.type === 'VariableDeclarator' && parent.init === node && parent.id.type === 'ObjectPattern') {
            let props = parent.id.properties.map((p) => {
                if (p.type === 'RestElement') {
                    return '...'
                }
                if (!p.computed && p.key.type === 'Identifier') {
                    return p.key.name
                }
                if (p.key.type === 'Literal' && typeof p.key.value === 'string') {
                    return p.key.value
                }
                return '[computed]'
            })
            bare.push({ kind: 'destructure', props })
        }
        else {
            bare.push({ kind: 'unsafe' })
        }
        return false
    })
    return { guarded, bare, writes }
}


//getStubRefs, 模組內commonjsRequire(樁)之參照分類: guardedCalls(try區塊內之呼叫, 呼叫失敗被接住)、bad(未受守衛之呼叫與非呼叫之參照; typeof只判斷不計)
function getStubRefs(ast) {
    let local = null
    for (let st of ast.body) {
        if (st.type === 'ImportDeclaration' && st.source.value === cjsDynamicModulesId) {
            for (let sp of st.specifiers) {
                if (sp.type === 'ImportSpecifier' && sp.imported.name === cjsRequireStub) {
                    local = sp.local.name
                }
            }
        }
    }
    let r = { guardedCalls: 0, bad: 0 }
    if (!local) {
        return r
    }
    walkAst(ast, (node, parents) => {
        if (node.type === 'ImportDeclaration') {
            return false
        }
        if (node.type !== 'Identifier' || node.name !== local) {
            return true
        }
        let parent = parents[parents.length - 1]
        if (parent && parent.type === 'MemberExpression' && parent.property === node && !parent.computed) {
            return true
        }
        if (parent && (parent.type === 'Property' && parent.key === node && !parent.computed)) {
            return true
        }
        if (parent && parent.type === 'UnaryExpression' && parent.operator === 'typeof') {
            return true
        }
        if (parent && parent.type === 'CallExpression' && parent.callee === node && inTryBlock(parent, parents)) {
            r.guardedCalls++
            return true
        }
        r.bad++
        return true
    })
    return r
}


//getDynImportSites, 模組內以字面值source動態import()之各處是否受守衛(try區塊內、.catch或.then(ok, onRejected))
function getDynImportSites(ast, source) {
    let sites = []
    walkAst(ast, (node, parents) => {
        if (node.type !== 'ImportExpression') {
            return true
        }
        let s = node.source
        let v = s.type === 'Literal' ? s.value : (s.type === 'TemplateLiteral' && s.expressions.length === 0 ? s.quasis[0].value.cooked : null)
        if (v !== source) {
            return true
        }
        let p1 = parents[parents.length - 1]
        let p2 = parents[parents.length - 2]
        let byPromise = p1 && p1.type === 'MemberExpression' && p1.object === node && !p1.computed && p2 && p2.type === 'CallExpression' && p2.callee === p1 &&
            (p1.property.name === 'catch' || (p1.property.name === 'then' && p2.arguments.length >= 2))
        sites.push(inTryBlock(node, parents) || byPromise)
        return true
    })
    return sites
}


//genImportMetaUrl, umd與cjs之import.meta.url之值(運算式字串), 取代rollup之預設墊片: 預設者先判有無document, Node內已有全域document(測試環境、伺服端渲染)時求得錯的位置或拋ERR_INVALID_URL
//  Node端: 有__filename(由外層CommonJS提供, 包裝函數內可見)即以其求得檔案網址, 不看document與location
//    runin為nodejs: 以Node之url模組轉換
//    runin為browser: 產物可能再經webpack、vite打包, 其__filename為打包工具所給之假值, 故另須確為Node(process.versions.node)或沒有瀏覽器全域; 不寫require('url'), 否則webpack 5找不到url而建置失敗;
//      故自行轉換: 磁碟代號(含長路徑前綴\\?\)、網路分享(\\主機\分享)、posix三種路徑, 所得經fileURLToPath還原皆與Node之pathToFileURL相同
//  其餘(script標籤、importScripts、new Function等沒有__filename者): 同rollup之預設墊片
//  不用?.等新語法: 掛鉤之回傳值不經babel轉譯
function genImportMetaUrl(format, runin, fileName) {
    let bUmd = format === 'umd'
    let cond = `typeof __filename === 'string'`
    let url = `require('u' + 'rl').pathToFileURL(__filename).href`
    if (runin !== 'nodejs') {
        cond += ` && (typeof document === 'undefined'${bUmd ? ` && typeof location === 'undefined'` : ''} || typeof globalThis === 'object' && globalThis.process && globalThis.process.versions && typeof globalThis.process.versions.node === 'string')`
        url = `'file:' + encodeURI(__filename.charAt(0) === '/' ? '//' + __filename : __filename.replace(/\\\\/g, '/').replace(/^\\/\\/\\?\\/UNC\\//i, '//').replace(/^(\\/\\/\\?\\/)?(?=[a-z]:)/i, '///')).replace(/[?#]/g, encodeURIComponent)`
    }
    let web = `(${shimScript} && ${shimScript}.tagName.toUpperCase() === 'SCRIPT' && ${shimScript}.src || new URL(${JSON.stringify(fileName)}, document.baseURI).href)`
    return `(${cond} ? ${url} : ${bUmd ? `typeof document === 'undefined' ? location.href : ` : ''}${web})`
}


//isShimFileUrl, node是否為墊片之Node端分支(genImportMetaUrl之兩種url), 壓縮前後皆同形; 其值不被使用者(如if (import.meta)), 壓縮器只留有副作用之部分, 自行轉換者即少了'file:' +
function isShimFileUrl(node) {
    if (node.type === 'BinaryExpression') {
        return node.operator === '+' && node.left.type === 'Literal' && node.left.value === 'file:'
    }
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && !node.callee.computed && node.callee.property.name === 'replace') {
        let a = node.arguments[0]
        return Boolean(a && a.regex && a.regex.pattern === '[?#]')
    }
    let call = node.type === 'MemberExpression' && !node.computed && node.property.name === 'href' ? node.object : {}
    return call.type === 'CallExpression' && call.callee.type === 'MemberExpression' && !call.callee.computed && call.callee.property.name === 'pathToFileURL'
}

//findShims, 輸出中之url墊片: 以`new URL('<產物檔名>', document.baseURI)`為錨點, 往外至另一分支為檔案網址(isShimFileUrl)之條件運算式; 只有單獨之pathToFileURL(__filename)者為使用者自己之呼叫, 不是墊片
//  回傳{ shims: 條件運算式節點之陣列, nLost: 有錨點而找不到其條件運算式者之個數 }
function findShims(ast, fileName) {
    let shims = []
    let nLost = 0
    walkAst(ast, (node, parents) => {
        if (node.type !== 'NewExpression' || node.arguments.length !== 2) {
            return true
        }
        let [a, b] = node.arguments
        if (a.type !== 'Literal' || a.value !== fileName || b.type !== 'MemberExpression' || b.computed || b.property.name !== 'baseURI') {
            return true
        }
        let shim = parents.findLast((p) => p.type === 'ConditionalExpression' && (isShimFileUrl(p.consequent) || isShimFileUrl(p.alternate)))
        if (shim) {
            shims.push(shim)
        }
        else {
            nLost++
        }
        return true
    })
    return { shims, nLost }
}

//checkShims, 解析輸出並核對各墊片所引用之全域: 回傳{ n: 墊片個數, nLost, hits: 被綁走者之說明 }
//  墊片內之識別字除currentScript之快照(須有宣告)外, 皆須為shimNames所列且未綁到產物內之宣告; 壓縮器改綁時會一併改名, 故名稱不在表內者亦為被綁走
function checkShims(code, fileName) {
    let ast = parseScript(code)
    let sm = analyzeScope(ast)
    let { shims, nLost } = findShims(ast, fileName)
    let scripts = shims.map((shim) => {
        let name = ''
        walkAst(shim, (node) => {
            if (node.type === 'MemberExpression' && !node.computed && node.property.name === 'tagName') {
                name = node.object.name
            }
            return true
        })
        return name
    })
    let hits = []
    for (let ref of sm.scopes.flatMap((sc) => sc.references)) {
        let { name, range } = ref.identifier
        let i = shims.findIndex((shim) => range[0] >= shim.start && range[1] <= shim.end)
        if (i < 0) {
            continue
        }
        let v = ref.resolved || sm.globalScope.set.get(name) //cjs沒有包裝函數, 其最外層宣告於eslint-scope不作靜態解析(resolved為null), 須另查
        if (name === scripts[i] ? v : (!v && shimNames.includes(name))) {
            continue
        }
        let d = v && v.defs[0]
        hits.push(`${name}(${d ? `${d.type} at output line ${d.name.loc.start.line}` : 'not declared'})`)
    }
    return { n: shims.length, nLost, hits: [...new Set(hits)] }
}

//  sourceType為module供解析單一模組之程式碼(es格式者含import.meta), 其餘為整個產物
function parseScript(code, sourceType = 'script') {
    return acorn.parse(code, { ecmaVersion: 'latest', sourceType, ranges: true, locations: true, allowReturnOutsideFunction: true, allowHashBang: true })
}

function analyzeScope(ast, sourceType = 'script') {
    //fallback: 遇eslint-scope不認得之新語法節點(如static {})時逐鍵走訪, 不因分析器版本而使合法建置失敗; 略過回指上層之parent(vue-eslint-parser之節點有之, 走入即無窮遞迴)
    //ignoreEval: 本檢查為純語彙之同名綁定判定, 直接eval使作用域成為動態時仍須查到語彙宣告(否則漏擋)
    return eslintScope.analyze(ast, { ecmaVersion: 2022, sourceType, fallback: (node) => Object.keys(node).filter((k) => k !== 'parent'), ignoreEval: true })
}


//guardedByTypeof, node是否位於以typeof <name>為條件之分支內(條件式之consequent/alternate、if之分支、&&或||之右運算元)
//  bCrossFun: 是否跨函數邊界; 守衛分支內所建立之函數, 其守衛成立才存在
//  name可含$(如jquery之$): 於正規式須跳脫, 且$不屬\w, 其後不能以\b判斷名稱已結束; 改用(?!\w)者, 對以\w結尾之名稱(Node全域)與\b同義
function guardedByTypeof(name, node, parents, code, bCrossFun = false) {
    let re = new RegExp(`typeof\\s+${name.replaceAll('$', '\\$&')}(?!\\w)`)
    let hasTypeof = (n) => n && re.test(code.slice(n.start, n.end))
    for (let i = parents.length - 1; i >= 0; i--) {
        let p = parents[i]
        if (funTypes.includes(p.type) && !bCrossFun) {
            return false
        }
        let inside = (n) => n && node.start >= n.start && node.end <= n.end
        if ((p.type === 'ConditionalExpression' || p.type === 'IfStatement') && !inside(p.test) && hasTypeof(p.test)) {
            return true
        }
        if (p.type === 'LogicalExpression' && inside(p.right) && hasTypeof(p.left)) {
            return true
        }
    }
    return false
}


//findFreeRefs, 程式碼中未宣告而未受守衛之參照: 排除typeof判斷、以typeof <該名稱>為條件之分支與try區塊內者, 回傳[{ name, line }]
function findFreeRefs(code, names, { sourceType, bCrossFun } = {}) {
    if (!names.some((name) => code.includes(name))) {
        return []
    }
    let ast = parseScript(code, sourceType)
    let sm = analyzeScope(ast, sourceType)
    let free = new Set(sm.globalScope.through.map((ref) => ref.identifier).filter((v) => names.includes(v.name) && !sm.globalScope.set.has(v.name)).map((v) => v.range[0]))
    let refs = []
    walkAst(ast, (node, parents) => {
        if (node.type === 'Identifier' && names.includes(node.name) && free.has(node.start)) {
            let parent = parents[parents.length - 1]
            if (!(parent && parent.type === 'UnaryExpression' && parent.operator === 'typeof') && !inTryBlock(node, parents) && !guardedByTypeof(node.name, node, parents, code, bCrossFun)) {
                refs.push({ name: node.name, line: node.loc.start.line })
            }
        }
        return true
    })
    return refs
}

//findFreeRequires, cjs輸出中未宣告之require參照(瀏覽器worker內無require), 回傳各參照之行號
function findFreeRequires(code) {
    return findFreeRefs(code, ['require']).map((v) => v.line)
}

//findNodeGlobals, 產物內未受守衛之Node全域(nodeGlobals), 回傳[{ id, names }]
//  逐模組以tree-shaking後之程式碼判定; 模組內未宣告者可能為他模組之頂層宣告(如由polyfill匯入之process), 故再以整個產物確認確為全域: rollup使頂層宣告避讓產物所用之全域, 兩者不會同名並存
//  無法解析者略過: 本項只供警告, 語法不合者由其後之壓縮或載入回報
function findNodeGlobals(code, modules, format) {
    let find = (c, sourceType) => {
        try {
            return new Set(findFreeRefs(c, nodeGlobals, { sourceType, bCrossFun: true }).map((v) => v.name))
        }
        catch (err) {
            return new Set()
        }
    }
    let r = Object.entries(modules).filter(([, m]) => m.renderedLength > 0).map(([id, m]) => ({ id, names: [...find(m.code, 'module')] })).filter((v) => v.names.length > 0)
    if (r.length === 0) {
        return []
    }
    let all = find(code, format === 'es' ? 'module' : 'script')
    return r.map((v) => ({ ...v, names: v.names.filter((name) => all.has(name)) })).filter((v) => v.names.length > 0)
}


//genBuildCheck, 供rollupFileCore: 回傳{ onwarn, plugin, pluginMin }, onwarn記錄rollup之UNRESOLVED_IMPORT(照常輸出警告), plugin(須置於terser之前)於renderChunk依產物判定, 不通過即this.error(RollupError); pluginMin(須置於terser之後)對壓縮後之產物再核對一次墊片
//  cfg: { external(呼叫端明列之external陣列), runin, bNodePolyfill, workerInner(rollupWorkerCore之inner: 'nodejs'或'browser', 一般建置為null; inner另有R16③、R17③之檢查且不受R29) }
function genBuildCheck(cfg = {}) {
    let unresolved = new Map() //source -> Set(importer)
    let survivors = {} //module id -> Set(存活之屬性名, 裸用為'(bare)')
    let stubUsers = {} //module id -> getStubRefs
    let nShims = 0 //本次產出所給之墊片個數
    let shimLost = null //壓縮前核對墊片時之nLost, null為本次產出不須核對

    //failShim, 墊片被綁走時之錯誤(壓縮前後共用)
    let failShim = (ctx, fmt, hits, when) => {
        ctx.error({ code: 'WPT_IMPORT_META_SHIM', message: `[w-package-tools] import.meta.url in format[${fmt}] is emulated by a shim that references the globals ${shimNames.join('/')}, but ${when} ${hits.join(', ')}, so the shim binds to that declaration (TDZ or wrong value at runtime); rename the declaration in the sources (including bundled dependencies)` })
    }

    let onwarn = (warning, warn) => {
        if (warning.code === 'UNRESOLVED_IMPORT' && typeof warning.exporter === 'string') {
            if (!unresolved.has(warning.exporter)) {
                unresolved.set(warning.exporter, new Set())
            }
            unresolved.get(warning.exporter).add(warning.id)
        }
        warn(warning)
    }

    let plugin = {
        name: 'wpt-build-check',
        renderStart() {
            nShims = 0
            shimLost = null
        },
        intro() {
            return nShims > 0 ? shimIntro : '' //rollup於各模組產出後才取intro; 掛鉤自行給值時rollup不宣告此快照
        },
        moduleParsed(info) {
            if (info.ast && info.importedIds.includes(cjsDynamicModulesId)) {
                stubUsers[info.id] = getStubRefs(info.ast)
            }
        },
        resolveImportMeta(prop, { moduleId, format, chunkId }) {
            //rollup只對tree-shaking後存活之import.meta呼叫此掛鉤(帶屬性名, 裸用或非常值之計算屬性為null), 故死碼內之取用不誤擋; 回傳null交還rollup之預設(url以外之屬性為undefined, 其餘格式之url照舊; worker之inner不得使用url, R17③)
            if (!survivors[moduleId]) {
                survivors[moduleId] = new Set()
            }
            survivors[moduleId].add(prop === null ? '(bare)' : prop)
            if (cfg.workerInner || (format !== 'umd' && format !== 'cjs') || (prop !== null && prop !== metaUrl)) {
                return null
            }
            nShims++
            let url = genImportMetaUrl(format, cfg.runin, chunkId)
            return prop === null ? `({ url: ${url} })` : url
        },
        renderChunk(code, chunk, outputOptions) {
            let fmt = outputOptions.format
            let rendered = (id) => chunk.modules[id] && chunk.modules[id].renderedLength > 0
            let staticIds = new Set(chunk.imports)
            let ids = new Set([...chunk.imports, ...chunk.dynamicImports])
            let fail = (code, message) => {
                this.error({ code, message: `[w-package-tools] ${message}` })
            }

            //R29: 入口同時有default與具名匯出, 非es、system格式下rollup以named模式輸出且只警告MIXED_EXPORTS, 產物之module.exports(iife之全域)成為{ default, ...具名 }, default(常為建構子)須經.default取得
            //  判定條件同rollup之getExportMode; chunk.exports以'*<模組id>'表示外部模組之export *; worker之inner由外層以CommonJS包裝取用其匯出(帳本R7), 不在此限
            if (!cfg.workerInner && fmt !== 'es' && fmt !== 'system' && chunk.exports.length > 1 && chunk.exports.includes('default')) {
                let named = chunk.exports.filter((n) => n !== 'default').map((n) => (n.startsWith('*') ? `* from '${n.slice(1)}'` : n))
                fail('WPT_MIXED_EXPORTS', `entry[${relId(chunk.facadeModuleId)}] has a default export and named exports: ${named.join(', ')}; in format[${fmt}] the value the product exports (module.exports, iife global or amd module value) then becomes an object { default, ... } instead of the default export, which breaks require() and <script> usage; keep only the default export in the entry: move the named exports to another module, or attach them as properties of the default export`)
            }

            //R16③: rollupWorkerCore之瀏覽器inner, worker內無require: 不得引用任何外部模組(含Node內建模組與列於external者), 亦不得有未受守衛之free require
            //  於import.meta之檢查之後執行(inner使用import.meta.url時其墊片含require, 須先以R17③之訊息回報)
            let checkBrowserInner = () => {
                if (cfg.workerInner !== 'browser') {
                    return
                }
                if (ids.size > 0) {
                    fail('WPT_WORKER_EXTERNAL', `inner of runin[browser] worker can not import external modules (a browser worker has no require): ${[...ids].join(', ')}`)
                }
                let lns = []
                try {
                    lns = findFreeRequires(code)
                }
                catch (err) {
                    fail('WPT_CHECK_PARSE', `can not analyze the inner of runin[browser] worker: ${err.message}`)
                }
                if (lns.length > 0) {
                    fail('WPT_WORKER_EXTERNAL', `inner of runin[browser] worker uses require (a browser worker has no require) at inner output line(s) ${lns.join(', ')}`)
                }
            }

            //R16①: 產物仍引用之無法解析裸引用(被tree-shaking移除者不擋), Node內建模組除外; 只以動態import()引用且各處皆受守衛(選用相依)者只警告
            for (let [source, importers] of unresolved) {
                if (!ids.has(source) || isNodeBuiltin(source)) {
                    continue
                }
                let guarded = false
                if (!staticIds.has(source)) {
                    let sites = []
                    for (let imp of importers) {
                        let info = this.getModuleInfo(imp)
                        if (info && info.ast) {
                            sites.push(...getDynImportSites(info.ast, source))
                        }
                    }
                    guarded = sites.length > 0 && sites.every((b) => b)
                }
                let where = [...importers].map(relId).join(', ')
                if (guarded) {
                    this.warn({ code: 'WPT_UNRESOLVED_OPTIONAL', message: `[w-package-tools] "${source}" (imported by ${where}) can not be resolved; it is only imported by guarded dynamic import() (optional dependency) and is kept as external` })
                    continue
                }
                fail('UNRESOLVED_IMPORT', `"${source}" is imported by ${where}, but could not be resolved, so the product fails at runtime; if it is provided by the consumer at runtime, list it in opt.external (full id, or a RegExp for subpaths)`)
            }

            //R16①之例外: 產物不可能取得Node內建模組者(iife以全域識別子傳入external; 瀏覽器且bNodePolyfill時polyfill未涵蓋者成為瀏覽器內之require)不豁免, 明列於external者除外
            if (fmt === 'iife' || (cfg.runin === 'browser' && cfg.bNodePolyfill === true)) {
                let bad = [...ids].filter((id) => isNodeBuiltin(id) && !isListedExternal(id, cfg.external))
                if (bad.length > 0) {
                    fail('WPT_BUILTIN_UNAVAILABLE', `Node built-in module(s) ${bad.join(', ')} can not be obtained by a ${fmt === 'iife' ? 'format[iife]' : 'runin[browser] with bNodePolyfill'} product; list them in opt.external explicitly if they are provided at runtime`)
                }
            }

            //R16②: commonjs動態require樁(呼叫即拋Could not dynamically require), 須樁在產物內; try區塊內之呼叫只警告(失敗被接住), typeof只判斷不計
            if (rendered(cjsDynamicModulesId)) {
                let bad = []
                let soft = []
                for (let [id, r] of Object.entries(stubUsers)) {
                    if (!rendered(id)) {
                        continue
                    }
                    if (r.bad > 0) {
                        bad.push(id)
                    }
                    else if (r.guardedCalls > 0) {
                        soft.push(id)
                    }
                }
                if (bad.length > 0) {
                    fail('WPT_DYNAMIC_REQUIRE', `require() with a non-literal argument (or a non-call reference to require) is replaced by @rollup/plugin-commonjs with a stub that always throws "Could not dynamically require", in module(s): ${bad.map(relId).join(', ')}; use a literal require, obtain require via createRequire of the Node 'module' builtin, or list the containing package in opt.external`)
                }
                if (soft.length > 0) {
                    this.warn({ code: 'WPT_DYNAMIC_REQUIRE_GUARDED', message: `[w-package-tools] require() with a non-literal argument inside try is replaced by a stub that always throws (the catch branch always runs), in module(s): ${soft.map(relId).join(', ')}` })
                }
            }

            //R44: 瀏覽器產物內未受守衛之Node全域, 只警告; 只查bNodePolyfill者(已表明供瀏覽器使用), 未開者含大量以預設runin建置之Node端套件, 使用process為正常
            if (cfg.runin === 'browser' && cfg.bNodePolyfill === true) {
                let gs = findNodeGlobals(code, chunk.modules, fmt)
                if (gs.length > 0) {
                    this.warn({ code: 'WPT_NODE_GLOBAL', message: `[w-package-tools] Node global(s) used without import do not exist in browsers, and bNodePolyfill does not provide them here, so running that code throws ReferenceError: ${gs.map((v) => `${v.names.join(', ')} in module[${relId(v.id)}]`).join('; ')}; import them (e.g. import process from 'process', import { Buffer } from 'buffer') or guard them with typeof` })
                }
            }

            //R17: import.meta(只看存活者); es與system原樣保留import.meta, 不檢查
            let used = Object.keys(survivors).filter(rendered)
            if (used.length === 0 || ((fmt === 'es' || fmt === 'system') && !cfg.workerInner)) {
                checkBrowserInner()
                return null
            }
            for (let id of used) {
                let props = [...survivors[id]]
                let info = this.getModuleInfo(id)
                let mu = info && info.ast ? getMetaUses(info.ast) : { guarded: {}, bare: [], writes: [] }
                let bad = props.filter((p) => p !== metaUrl && p !== '(bare)' && !mu.guarded[p])
                bad.push(...mu.writes.filter((p) => props.includes(p)).map((p) => `${p}(write)`))
                let mUrl = props.includes(metaUrl) //本模組是否取得url(含經別名、解構)
                if (props.includes('(bare)')) {
                    for (let b of mu.bare) {
                        if (b.kind === 'unsafe') {
                            bad.push('(alias or other non-literal access)')
                            mUrl = true
                        }
                        else if (b.kind === 'destructure') {
                            bad.push(...b.props.filter((p) => p !== metaUrl).map((p) => `{ ${p} }`))
                            if (b.props.includes(metaUrl)) {
                                mUrl = true
                            }
                        }
                    }
                }
                bad = [...new Set(bad)]
                if (bad.length > 0) {
                    fail('WPT_IMPORT_META_PROP', `module[${relId(id)}] uses import.meta ${bad.join(', ')} without a guard, which rollup replaces with undefined (only url is emulated) in format[${fmt}]; use fileURLToPath(import.meta.url) or createRequire(import.meta.url).resolve(), guard it (typeof, ??, ?.), or build with format es`)
                }
                //R17③: worker之inner以eval(nodejs)或blob(browser)執行而無模組位置, url於nodejs為以cwd組成之錯值、於browser為require未定義
                if (cfg.workerInner && mUrl) {
                    fail('WPT_WORKER_IMPORT_META', `module[${relId(id)}] uses import.meta.url inside worker, which is unavailable: the inner runs from eval(nodejs) or blob(browser) without a module URL`)
                }
            }

            checkBrowserInner()

            //R17②: umd/cjs之url墊片劫持; 只取用import.meta本身(如typeof import.meta)而未取url者亦產生墊片, 故以本次產出有無墊片決定是否核對, 沒有者不解析
            if (nShims === 0) {
                return null
            }
            let r = null
            try {
                r = checkShims(code, chunk.fileName)
            }
            catch (err) {
                fail('WPT_CHECK_PARSE', `can not analyze the output for the import.meta.url shim: ${err.message}`)
            }
            if (r.n < nShims) {
                //fail-closed: 所給之墊片須逐處找到, 其結構被他外掛或rollup改版改變時不可靜默略過
                fail('WPT_IMPORT_META_SHIM_UNKNOWN', `import.meta.url is used in format[${fmt}] but ${nShims - r.n} of its ${nShims} shim(s) can not be found in the output, so they can not be checked`)
            }
            if (r.hits.length > 0) {
                failShim(this, fmt, r.hits, 'the bundle declares')
            }
            shimLost = r.nLost
            return null
        },
    }

    //pluginMin, R17②之壓縮後核對: terser把預設參數內之全域參照改綁到函數本體之同名var(未壓縮時正確), 只在壓縮後才看得到
    //  墊片可能因死碼移除而變少, 故不比個數; 錨點仍在而認不出墊片者(多於壓縮前)即無從核對, 同樣失敗
    let pluginMin = {
        name: 'wpt-build-check-min',
        renderChunk(code, chunk, outputOptions) {
            if (shimLost === null) {
                return null
            }
            let r = null
            try {
                r = checkShims(code, chunk.fileName)
            }
            catch (err) {
                this.error({ code: 'WPT_CHECK_PARSE', message: `[w-package-tools] can not analyze the minified output for the import.meta.url shim: ${err.message}` })
            }
            if (r.nLost > shimLost) {
                this.error({ code: 'WPT_IMPORT_META_SHIM_UNKNOWN', message: `[w-package-tools] import.meta.url is used in format[${outputOptions.format}] but the minifier changed the shape of its shim, so it can not be checked` })
            }
            if (r.hits.length > 0) {
                failShim(this, outputOptions.format, r.hits, 'the minifier rebinds it to a declaration of the same name:')
            }
            return null
        },
    }

    return { onwarn, plugin, pluginMin }
}


//isCwdOrAbove, 既存之fd是否即cwd或其上層: 以檔案系統之識別(dev與ino)與cwd各層逐一比對, 與路徑之寫法無關(\\?\、\\.\、網路分享、8.3短名、磁碟區GUID; 字串比較判不出者, 帳本R18)
//  cwd經連結進入時, 其實際位置之各層上層亦比對; fd不存在回false(無可清之物), 其餘取不到者拋出原fs錯誤, 由呼叫端拒絕
function isCwdOrAbove(fd) {
    let getId = (p) => {
        let st = fs.statSync(p, { bigint: true })
        return `${st.dev}:${st.ino}`
    }
    let id
    try {
        id = getId(fd)
    }
    catch (err) {
        if (err.code === 'ENOENT' || err.code === 'ENOTDIR') { //ENOTDIR為上層是檔案(posix), 同為不存在
            return false
        }
        throw err
    }
    let cwd = process.cwd()
    for (let p of [cwd, fs.realpathSync.native(cwd)]) {
        for (let up = null; up !== p; p = path.dirname(p)) {
            if (getId(p) === id) {
                return true
            }
            up = p
        }
    }
    return false
}


//cleanFolderStrict, 清空資料夾(不存在則建立): 非success即拋錯
//  拒絕: 非字串或空字串、根目錄、cwd與其上層(如由錯誤之路徑算出'/'時不得清空整個磁碟)、目標本身為連結(以內附wsemi之fsGetEntryKind判定, 含lstat回報為資料夾之掛載點型目錄連結, 帳本R18); 種類判不出(無權限、取不到實際路徑或列舉上層失敗, ENOENT除外)者無法證明位於原處, 亦拒絕
//  重試: EBUSY、EPERM(Windows下被占用之資料夾)、ENOTEMPTY、ENOENT(並發清空同一資料夾時項目已被他方刪除); Node之fs.rmSync之maxRetries於Windows對EPERM不生效(v24.19.0實測), 故自寫迴圈; 等待以wsemi之delay同步模式(呼叫端cleanFolder為同步API)
//  錯誤: 一律為帶WPT_CLEAN_FOLDER碼之Error(含種類判定失敗者), 訊息以已知之絕對路徑、code、syscall(wsemi回報之錯誤只留code, 無syscall)與嘗試次數組成, 不引用Node fs錯誤之message與path(Windows下路徑含非ASCII時為亂碼), cause為原錯誤(帳本R19④)
//  比較: 根目錄、cwd與其上層之比較於win32不分大小寫(檔案系統不分大小寫, 如磁碟機代號c:與C:, 字串相等不等於同一目錄); 字串判為無關者另以isCwdOrAbove依檔案系統之識別比對, 識別取不到即拒絕
//  來源: opt.fpsSrc(選配)為本次建置之來源檔絕對路徑陣列, 任一位於fd之內(路徑字串, 或連結解開後之實際位置)即拒絕, 否則清空會刪掉來源; 實際位置取不到者無從證明, 亦拒絕(帳本R39)
//  w為清空所用之wsemi(只用fsCleanFolder, 測試以替身注入); 種類判定、位置判定與等待固定用內附之wsemi, 不隨注入改變
function cleanFolderStrict(w, fd, opt = {}) {
    let retries = opt.retries === undefined ? 10 : opt.retries
    let delay = opt.delay === undefined ? 300 : opt.delay
    let valid = isPathStr(fd) && fd.trim() !== ''
    let showFd = () => {
        try {
            return String(fd)
        }
        catch (err) {
            return Object.prototype.toString.call(fd) //無原型物件等無法轉字串者
        }
    }
    let abs = valid ? path.resolve(fd) : showFd()
    let fail = (msg, cause) => {
        let err = wptError('WPT_CLEAN_FOLDER', `can not clean folder[${abs}]: ${msg}`)
        if (cause !== undefined) {
            err.cause = cause
        }
        return err
    }

    //describe, Error之原因文字: 狀態不合者(msgFsState)為其固定訊息(不附嘗試次數, 同以字串回報者); 其餘有code者以code與syscall(與嘗試次數)組成, 不引用message; 無code者(非fs錯誤, 如wsemi內部之TypeError)其message不含fs路徑亂碼, 保留之
    let describe = (e, n) => {
        let msg = msgFsState(e)
        if (msg !== '') {
            return msg
        }
        let at = n > 0 ? ` attempts[${n}]` : ''
        if (e.code) {
            return `code[${e.code}]${e.syscall ? ` syscall[${e.syscall}]` : ''}${at}`
        }
        return `${e.name}: ${e.message}${at}`
    }
    if (!valid) {
        throw fail('path must be a non-empty string')
    }
    let norm = (p) => (process.platform === 'win32' ? p.toLowerCase() : p)
    let nAbs = norm(abs)
    let nCwd = norm(process.cwd())
    let bUp = nAbs === norm(path.parse(abs).root) || nAbs === nCwd || nCwd.startsWith(nAbs.endsWith(path.sep) ? nAbs : nAbs + path.sep)
    if (!bUp) {
        try {
            bUp = isCwdOrAbove(abs) //他種寫法指向cwd或其上層
        }
        catch (err) {
            throw fail(describe(err, 0), err) //識別取不到, 無法證明不是cwd或其上層
        }
    }
    if (bUp) {
        throw fail(`refuse to clean the filesystem root, the current working directory or its ancestor (${abs})`)
    }
    let kind = wsemip.fsGetEntryKind(abs)
    if (kind.error !== undefined && kind.error.code !== 'ENOENT') { //ENOENT為判定途中目標已被他方移除(並發), 照常續行; error為字串者(如路徑含NUL)無code, 亦拒絕
        throw fail(kind.error instanceof Error ? describe(kind.error, 0) : String(kind.error), kind.error)
    }
    if (kind.success === 'link') {
        throw fail('target is a symbolic link or junction, not a folder')
    }
    for (let fp of opt.fpsSrc ?? []) {
        let [realFd, realFp] = [wsemip.fsRealPath(abs), wsemip.fsRealPath(fp)]
        if (realFd === null || realFp === null) {
            throw fail(`the real location of it or source file[${fp}] can not be resolved`)
        }
        if (wsemip.isPathInside(abs, fp) || wsemip.isPathInside(realFd, realFp)) {
            throw fail(`source file[${fp}] is inside it`)
        }
    }
    let last = null
    let attempts = 0
    for (let i = 0; i <= retries; i++) {
        if (i > 0) {
            wsemip.delay(delay, { useSync: true })
        }
        attempts++
        let r
        try {
            r = w.fsCleanFolder(fd)
        }
        catch (err) {
            r = err //wsemip 1.9.16之清空前檢查(lstat等)失敗會直接拋出, 1.9.17起改回傳{ error }(不可達); 兩種形狀同等判定是否重試, 此分支刻意保留
        }
        if (r && !(r instanceof Error) && r.success !== undefined) {
            return r
        }
        last = r instanceof Error ? r : (r && r.error)
        let code = last && last.code
        if (code !== 'EBUSY' && code !== 'EPERM' && code !== 'ENOTEMPTY' && code !== 'ENOENT') {
            break
        }
    }
    throw fail(last instanceof Error ? describe(last, attempts) : String(last), last) //wsemip以字串回報者(引數無效; 1.9.127以前含狀態不合, 如invalid fd: must be a folder or not exist)為wsemi自撰文字, 無路徑
}


export { nodeGlobals, isNodeBuiltin, isListedExternal, walkAst, parseScript, analyzeScope, findFreeRefs, findFreeRequires, genBuildCheck, cleanFolderStrict }
