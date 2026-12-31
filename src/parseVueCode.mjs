import _ from 'lodash-es'
import vueParser from 'vue-eslint-parser'
import { analyzeScope } from './buildCheck.mjs'
import { wptError } from './wptCommon.mjs'


//optsBase, 恆輸出之元件選項與未給時之預設值
let optsBase = {
    data: 'function() { return {} }',
    mounted: 'function() { return {} }',
    computed: '{}',
    methods: '{}',
}

//optsMore, 有內容才輸出(extra.options)之元件選項
let optsMore = ['watch', 'props', 'created', 'beforeDestroy']

//optsSkip, 不帶入而不影響頁面之元件選項: components由頁面之installVue註冊, name只供顯示, template由<template>區塊取代
let optsSkip = ['components', 'name', 'template']


//getDeclare, 取<script>最外層之宣告(import、export default除外), 依原文次序; 其餘最外層敘述只於用到這些宣告者(如對其加掛內容)才一併取出, 無關者(如設定window之屬性)不取
function getDeclare(ast, h) {
    let { variables } = analyzeScope(ast, 'module').globalScope.childScopes[0]
    let ids = variables.filter((v) => v.defs.some((d) => d.type !== 'ImportBinding')).flatMap((v) => v.references.map((ref) => ref.identifier))
    let rs = []
    for (let st of ast.body) {
        if (['ImportDeclaration', 'ExportDefaultDeclaration', 'ExportAllDeclaration'].includes(st.type)) {
            continue
        }
        let node = st.type === 'ExportNamedDeclaration' ? st.declaration : st //export const a = 1取其宣告; export { a }無宣告
        if (!node) {
            continue
        }
        let [i0, i1] = node.range
        if (node.type.endsWith('Declaration')) {
            rs.push(h.slice(i0, i1))
        }
        else if (ids.some((id) => id.range[0] >= i0 && id.range[1] <= i1)) {
            rs.push(`;${h.slice(i0, i1)}`) //前加分號: 其間之import等已去除, 以(、[起首者會與前一敘述相接
        }
    }
    return rs.join('\r\n')
}


//isBlank, 元件選項之值是否為空物件、空陣列或無敘述之函數
function isBlank(v) {
    let vs = v.properties ?? v.elements ?? _.get(v, 'body.body')
    return _.isArray(vs) && vs.length === 0
}


//getOptions, 取export default之元件選項, 回傳{ opts: 選項名稱對程式碼, bad: 無法帶入者之名稱 }; 以export { x as default }匯出者亦為無法帶入
function getOptions(ast, h) {
    let opts = {}
    let bad = []
    let st = ast.body.find((v) => v.type === 'ExportDefaultDeclaration' || _.some(v.specifiers, ['exported.name', 'default']))
    if (!st) {
        return { opts, bad }
    }
    let o = _.get(st, 'declaration.type') === 'CallExpression' ? st.declaration.arguments[0] : st.declaration //Vue.extend({ ... })取其引數
    if (!o || o.type !== 'ObjectExpression') {
        return { opts, bad: ['export default (not an object literal)'] }
    }
    for (let p of o.properties) {

        //k, 展開運算與計算鍵無從得知其選項, 以原文表示
        let k = p.type === 'Property' && !p.computed ? p.key.name ?? String(p.key.value) : h.slice(...p.range).split('\r\n')[0]
        if (optsSkip.includes(k)) {
            continue
        }
        if (!(Object.hasOwn(optsBase, k) || optsMore.includes(k)) || p.kind !== 'init') {
            bad.push(k)
            continue
        }
        if (optsMore.includes(k) && isBlank(p.value)) {
            continue //對頁面沒有作用
        }

        //code
        let code = h.slice(...p.value.range)
        if (p.method) {
            code = `${p.value.async ? 'async ' : ''}function${p.value.generator ? '*' : ''}${code}`
        }
        else if (!p.shorthand) {

            //取冒號後至該選項結尾: 語法樹之值不含外加之括號; 冒號以語彙取得, 名稱與冒號間之註解亦可含冒號
            let colon = ast.tokens.find((t) => t.range[0] >= p.key.range[1])
            code = h.slice(colon.range[1], p.range[1])
            if (k !== 'computed' && k !== 'methods') {
                code = code.trimStart() //computed與methods保留冒號後之空白, 使既有頁面逐位元組不變
            }

        }
        opts[k] = code

    }
    return { opts, bad }
}


//parseVueCode, 由vue單檔元件之內容h取得產生單頁所需之各段程式碼; fn為來源檔名, 只用於錯誤訊息
//  回傳之extra須原樣交給extractHtml之opt.extra: { fn, imports: 匯入名稱陣列, declare: 最外層宣告之程式碼, options: 其餘元件選項之程式碼 }(帳本R45)
function parseVueCode(h, fn = '') {

    //強制正規化為CRLF, 先轉LF再轉CRLF, 避免直接轉換使原有CRLF變成'\r\r\n'; 回傳之各段皆以CRLF分列, 與輸入檔之換行無關(呼叫端以'\r\n'切行)
    h = h.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')

    //where, 錯誤訊息內之來源檔名
    fn = _.isString(fn) ? fn : ''
    let where = fn === '' ? '' : `[${fn}]`

    //tmp, 最外層之<template>區塊(內層可另有<template>), 以解析器取其範圍: 以字樣比對者會取到其後<script>、註解內之</template>字樣; parser為false即不解析<script>, 其語法不影響
    let tb = vueParser.parse(h, { parser: false }).templateBody
    if (!tb || !tb.endTag || h.slice(...tb.startTag.range) !== '<template>') {
        throw wptError('WPT_NO_TEMPLATE', 'invalid h: need a <template> block whose start tag is exactly <template>')
    }
    let tmp = h.slice(...tb.range)
    let s = tmp.split('\r\n')
    s = _.drop(s, 2)
    s = _.dropRight(s, 2)
    tmp = s.join('\r\n')
    //console.log('tmp', tmp)

    //ast, <script>之語法樹; 無法解析者取不到宣告與選項, 不得以空內容產出
    let ast
    try {
        ast = vueParser.parse(h, { ecmaVersion: 'latest', sourceType: 'module' })
    }
    catch (err) {
        throw wptError('WPT_VUE_SCRIPT', `invalid h${where}: can not parse <script>: ${err.message} (${err.lineNumber}:${err.column})`)
    }

    //opts
    let { opts, bad } = getOptions(ast, h)
    if (bad.length > 0) {
        throw wptError('WPT_VUE_OPTION', `invalid h${where}: can not bring component option(s) into the page: ${bad.join(', ')}; supported: ${[...Object.keys(optsBase), ...optsMore].join(', ')} (ignored: ${optsSkip.join(', ')})`)
    }
    let { data, mounted, computed, methods } = { ...optsBase, ...opts }

    //extra
    let extra = {
        fn,
        imports: ast.body.filter((st) => st.type === 'ImportDeclaration').flatMap((st) => st.specifiers.map((sp) => sp.local.name)),
        declare: getDeclare(ast, h),
        options: _.pick(opts, optsMore),
    }

    return { tmp, data, mounted, computed, methods, extra }
}


export default parseVueCode
