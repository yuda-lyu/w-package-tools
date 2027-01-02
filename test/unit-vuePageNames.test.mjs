import fs from 'fs'
import path from 'path'
import vm from 'vm'
import assert from 'assert/strict'
import * as cheerio from 'cheerio'
import parseVueCode from '../src/parseVueCode.mjs'
import extractHtml from '../src/extractHtml.mjs'


//規格(規則帳本R45): 由vue單檔元件產生單頁範例時
//①<script>最外層之宣告(import、export default除外)依原文次序帶入頁面, 於頁面內為元件私有, 不與頁面之全域名稱相衝; 沒有者頁面與未帶入時逐位元組相同
//②watch、props、created、beforeDestroy有內容者帶入; components、name、template不帶入亦不拋錯; 其餘選項拋錯, 訊息列來源檔名、選項名稱與所支援者
//③頁面之程式所用到而頁面上沒有之名稱: reject且不寫檔, 訊息列來源檔名與名稱; 頁面上有者(瀏覽器內建、外部程式檔、行內script、opt.globalNames)與以typeof、try守衛者不拋錯
//  轉交extra者只查匯入名稱與Node之全域, 未轉交者以內建名稱表判定


let fdTmp = path.resolve('./test/_tmp/vuePageNames')

//sfc, 範例元件: heads為export default之前各列, opts為元件選項各列, tails為其後各列
let sfc = (heads = [], opts = [], tails = []) => ['<template>', '    <div>', '        <b>{{n}}</b>', '    </div>', '</template>', '', '<script>', ...heads, 'export default {', ...opts.map((s) => `    ${s}`), '}', ...tails, '</script>', ''].join('\n')

let nOut = 0
//gen, 產生頁面並回傳其內容; 給h者經parseVueCode並轉交extra
let gen = async (h, opt = {}, fn = 'AppX.vue') => {
    nOut++
    let fpHtml = path.join(fdTmp, `p${nOut}.html`)
    let { tmp, data, mounted, computed, methods, extra } = parseVueCode(h, fn)
    await extractHtml({ appTmp: tmp, data, mounted, computed, methods, extra, fpHtml, ...opt })
    return fs.readFileSync(fpHtml, 'utf8')
}

//run, 依瀏覽器之次序執行頁面內各行內script, 回傳{ opt: 交給new Vue之設定物件, win: 頁面之全域物件 }
let run = (html, env = {}) => {
    let $ = cheerio.load(html)
    let got = []
    function Vue(o) {
        got.push(o)
    }
    let win = vm.createContext({ Vue, ...env })
    vm.runInContext('var window = globalThis', win)
    for (let e of $('script:not([src])').toArray()) {
        vm.runInContext($(e).text(), win)
    }
    assert.equal(got.length, 1)
    return { opt: got[0], win }
}

//codeOf, 頁面最末之行內script內容
let codeOf = (html) => cheerio.load(html)('body script').last().text()

let rejectOf = async (fn) => {
    try {
        await fn()
    }
    catch (err) {
        return err
    }
    return null
}

//missingOf, 只給程式碼片段之頁面(不經parseVueCode), 回傳所缺之名稱陣列; 沒有缺者為空陣列
let missingOf = async (use, opt = {}) => {
    nOut++
    let fpHtml = path.join(fdTmp, `p${nOut}.html`)
    let err = await rejectOf(() => extractHtml({ data: `function() { ${use} }`, fpHtml, ...opt }))
    assert.equal(fs.existsSync(fpHtml), err === null, use) //有缺即不寫檔
    if (err === null) {
        return []
    }
    assert.equal(err.code, 'WPT_PAGE_UNDEFINED', err.stack)
    return err.names
}


describe('範例頁之最外層宣告、元件選項與名稱檢查(規則帳本R45)', function() {

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdTmp, { recursive: true })
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    describe('最外層之宣告', function() {

        it('parseVueCode: 取const、let、var、function、class與匯出之宣告, 依原文次序; import、export default、匯出清單不取', function() {
            let heads = [
                `import a1 from 'a1'`,
                `const c1 = 1 //c1之說明`,
                `import { a2, x as a3 } from 'a2'`,
                `let c2 = c1 + 1, c3`,
                `function f1() {`,
                `    return c2`,
                `}`,
                `var c4 = [`,
                `    1,`,
                `]`,
                `import * as a4 from 'a4'`,
                `export const c5 = 5`,
                `class K1 {}`,
                `import 'a5'`,
            ]
            let { extra } = parseVueCode(sfc(heads, [], [`async function f2() {}`, `export { c1 }`, `export * from 'a6'`]), 'AppX.vue')
            assert.deepEqual(extra, {
                fn: 'AppX.vue',
                imports: ['a1', 'a2', 'a3', 'a4'],
                declare: ['const c1 = 1', 'let c2 = c1 + 1, c3', 'function f1() {', '    return c2', '}', 'var c4 = [', '    1,', ']', 'const c5 = 5', 'class K1 {}', 'async function f2() {}'].join('\r\n'),
                options: {},
            })
        })

        it('parseVueCode: 其餘最外層敘述只於用到所宣告之名稱者才取(前加分號), 無關者不取', function() {
            let { extra } = parseVueCode(sfc([`let m = {}`, `m.a = 1`, `window.inZone = true`, `console.log('x')`, `;[1, 2].forEach((v) => {`, `    m[v] = v`, `})`]))
            assert.equal(extra.declare, ['let m = {}', ';m.a = 1', ';[1, 2].forEach((v) => {', '    m[v] = v', '})'].join('\r\n'))
        })

        it('parseVueCode: 同列相鄰之敘述各自判定; 以所宣告之名稱結尾而無分號者亦取', function() {
            assert.equal(parseVueCode(sfc([`let m = {}`, `zz1();m.b = 2`])).extra.declare, ['let m = {}', ';m.b = 2'].join('\r\n'))
            assert.equal(parseVueCode(sfc([`let m = {}`, `zz1.k = m`])).extra.declare, ['let m = {}', ';zz1.k = m'].join('\r\n'))
        })

        it('頁面: 有宣告者為嚴格模式, 同元件之模組; 宣告或元件選項內有static區塊者可產生', async function() {
            let h = sfc([`function f1() {`, `    return this === undefined`, `}`, `class K1 {`, `    static { K1.a = 2 }`, `}`], [`data: () => ({ n: f1(), a: K1.a }),`])
            let d = run(await gen(h)).opt.data()
            assert.deepEqual([d.n, d.a], [true, 2])
            assert.equal(run(await gen(sfc([], [`data: () => new (class { static { this.a = 3 } b = 4 })(),`]))).opt.data().b, 4)
        })

        it('parseVueCode: 未給或非字串之來源檔名為空字串; 沒有<script>、沒有宣告者各欄為空', function() {
            let empty = { fn: '', imports: [], declare: '', options: {} }
            assert.deepEqual(parseVueCode(sfc()).extra, empty)
            assert.deepEqual(parseVueCode(sfc(), 5).extra, empty)
            assert.deepEqual(parseVueCode('<template>\n    <div>\n        <b></b>\n    </div>\n</template>\n').extra, empty)
        })

        it('頁面: 元件內取得宣告之值, 次序同原文; 宣告之名稱與頁面全域相同者不相衝, 亦不外漏為全域', async function() {
            let h = sfc([
                `const base = 10`,
                `let next = base + 1`,
                `let list = [3, 1]`,
                `list.push(next)`,
                `let top = 'own-top'`,
                `function twice(v) {`,
                `    return v * 2`,
                `}`,
            ], [
                `data: function() {`,
                `    return { n: twice(next), list, top }`,
                `},`,
                `methods: {`,
                `    get() {`,
                `        return base`,
                `    },`,
                `},`,
            ])
            let { opt, win } = run(await gen(h), { top: 'page-top' })
            let d = opt.data()
            assert.equal(d.n, 22)
            assert.equal(d.list.join(), '3,1,11')
            assert.equal(d.top, 'own-top')
            assert.equal(opt.methods.get(), 10)
            assert.equal(vm.runInContext('top', win), 'page-top')
            assert.equal(vm.runInContext('typeof base + typeof next + typeof twice', win), 'undefinedundefinedundefined')
        })

        it('頁面: installVue不以分號結尾時, 其後之宣告區塊不與其相接', async function() {
            let { opt, win } = run(await gen(sfc([`let a = 7`], [`data: () => ({ a }),`]), { installVue: `window.fn = function() { return 'fn' }` }))
            assert.equal(opt.data().a, 7)
            assert.equal(typeof win.fn, 'function')
        })

        it('沒有宣告與其餘選項者: 轉交extra與未給extra之頁面逐位元組相同, 且程式區塊為既有之寫法', async function() {
            let h = sfc([`import a1 from 'a1'`, `window.inZone = true`], [`components: { a1 },`, `name: 'x',`, `props: {},`, `watch: {},`, `created: function() {},`, `beforeDestroy() {},`, `data() {`, `    return { n: 1 }`, `},`])
            let html = await gen(h, { newVue: 'k: 1' })
            assert.equal(await gen(h, { newVue: 'k: 1', extra: undefined }), html)
            assert.equal(await gen(h, { newVue: 'k: 1', extra: null }), html)
            assert.equal(codeOf(html).trim().replace(/\n {2}/g, '\n'), [
                `//install`,
                ``,
                `//initialize`,
                `new Vue({`,
                `  el: "#app",`,
                `  k: 1,`,
                `  data: function() {`,
                `    return { n: 1 };`,
                `  },`,
                `  mounted: function() {`,
                `    return {};`,
                `  },`,
                `  computed: {},`,
                `  methods: {}`,
                `});`,
            ].join('\n'))
        })

    })

    describe('元件選項', function() {

        it('watch、props、created、beforeDestroy有內容者帶入頁面, 各種函數寫法皆可', async function() {
            let h = sfc([], [
                `props: ['p1'],`,
                `watch: {`,
                `    n: { deep: true, handler() { return 'w' } },`,
                `},`,
                `data() { return { n: 1 } },`,
                `async created() { return 'c' },`,
                `beforeDestroy: () => 'b',`,
                `async mounted() { return 'm' },`,
                `'computed' : { k() { return 'k' } },`,
                `methods : { *g() { yield 'g' } },`,
            ])
            let { extra } = parseVueCode(h)
            assert.deepEqual(Object.keys(extra.options).sort(), ['beforeDestroy', 'created', 'props', 'watch'])
            let { opt } = run(await gen(h))
            assert.equal(opt.props.join(), 'p1')
            assert.equal(opt.watch.n.handler() + opt.watch.n.deep, 'wtrue')
            assert.equal(opt.data().n, 1)
            assert.equal(await opt.created(), 'c')
            assert.equal(opt.beforeDestroy(), 'b')
            assert.equal(await opt.mounted(), 'm')
            assert.equal(opt.computed.k(), 'k')
            assert.equal([...opt.methods.g()].join(), 'g')
        })

        it('computed、methods保留冒號後之空白(既有頁面之文字不變)', function() {
            let r = parseVueCode(sfc([], [`computed: { a: 1 },`, `methods:{ b: 2 },`]))
            assert.deepEqual([r.computed, r.methods], [' { a: 1 }', '{ b: 2 }'])
            assert.equal(parseVueCode(sfc([], [`methods :  { b: 2 },`])).methods, '  { b: 2 }')
        })

        it('值外加括號者連同括號取出; 名稱與冒號間之註解含冒號者不誤認', async function() {
            let h = sfc([`let c1 = 1`], [
                `data: (c1, function() { return { n: c1 } }),`,
                `computed /* a: b */ : { k() { return 'k' } },`,
                `methods: ({ g() { return 'g' } }),`,
                `mounted /* a: b */ : (() => 'm'),`,
                `watch:({ n() { return 'w' } }),`,
            ])
            let r = parseVueCode(h)
            assert.deepEqual([r.data, r.computed, r.methods, r.mounted, r.extra.options.watch], ['(c1, function() { return { n: c1 } })', ` { k() { return 'k' } }`, ` ({ g() { return 'g' } })`, `(() => 'm')`, `({ n() { return 'w' } })`])
            let { opt } = run(await gen(h))
            assert.equal(opt.data().n + opt.computed.k() + opt.methods.g() + opt.mounted() + opt.watch.n(), '1kgmw')
        })

        it('產生器函數、簡寫、Vue.extend之引數', function() {
            assert.equal(parseVueCode(sfc([], [`*data() { yield 1 },`])).data, 'function*() { yield 1 }')
            assert.equal(parseVueCode(sfc([], [`async data() { return 1 },`])).data, 'async function() { return 1 }')
            assert.equal(parseVueCode(sfc([], [`async *data() { yield 1 },`])).data, 'async function*() { yield 1 }')
            let r = parseVueCode(sfc([`let methods = { a: 1 }`], [`methods,`]))
            assert.deepEqual([r.methods, r.extra.declare], ['methods', 'let methods = { a: 1 }'])
            let h = sfc([], [`data: 1,`]).replace('export default {', 'export default Vue.extend({').replace('\n}\n</script>', '\n})\n</script>')
            assert.ok(h.includes('Vue.extend({'))
            assert.equal(parseVueCode(h).data, '1')
        })

        it('不支援之選項: 拋錯, 訊息列來源檔名、全部選項名稱與所支援者', function() {
            assert.throws(() => parseVueCode(sfc([], [`mixins: [],`, `data: 1,`, `filters: {},`]), 'AppX.vue'), {
                code: 'WPT_VUE_OPTION',
                message: 'invalid h[AppX.vue]: can not bring component option(s) into the page: mixins, filters; supported: data, mounted, computed, methods, watch, props, created, beforeDestroy (ignored: components, name, template)',
            })
            for (let [o, name] of [[`toString() {},`, 'toString'], [`...base,`, '...base'], [`['data']: 1,`, `['data']: 1`], [`get data() { return 1 },`, 'data'], [`'my-opt': 1,`, 'my-opt'], [`1: 1,`, '1'], [`...{\n        data: 1,\n    },`, '...{']]) {
                assert.throws(() => parseVueCode(sfc([], [o])), (err) => err.code === 'WPT_VUE_OPTION' && err.message.startsWith(`invalid h: can not bring component option(s) into the page: ${name}; supported`), o)
            }
        })

        it('export default不是物件常值: 拋錯, 不以空內容產出', function() {
            for (let s of ['export default opt', 'export default Vue.extend()', 'export default function() {}', 'export { opt as default }', 'let a = 1\nexport { a, opt as default }']) {
                let h = `<template>\n<div>\n</div>\n</template>\n<script>\nlet opt = {}\n${s}\n</script>\n`
                assert.throws(() => parseVueCode(h, 'AppX.vue'), (err) => err.code === 'WPT_VUE_OPTION' && err.message.includes('[AppX.vue]') && err.message.includes('not an object literal'), s)
            }
        })

        it('<script>語法有誤: 拋錯, 訊息含來源檔名與位置', function() {
            assert.throws(() => parseVueCode(sfc([], [`data: ((((`]), 'AppX.vue'), (err) => err.code === 'WPT_VUE_SCRIPT' && /^invalid h\[AppX\.vue\]: can not parse <script>: .+ \(10:0\)$/.test(err.message))
        })

    })

    describe('頁面上沒有之名稱', function() {

        it('匯入之套件於頁面沒有對應之全域: reject且不寫檔, 訊息列來源檔名與名稱, 錯誤物件附names', async function() {
            let h = sfc([`import get from 'x/get'`, `import { a2 } from 'x'`, `let mk = () => a2(1)`], [`data() { return { n: get(1) } },`, `methods: { a() { return get(mk()) } },`])
            let fpHtml = path.join(fdTmp, 'none.html')
            let err = await rejectOf(() => gen(h, { fpHtml }))
            assert.ok(err instanceof Error)
            assert.equal(err.code, 'WPT_PAGE_UNDEFINED')
            assert.equal(err.message, 'names used but not defined in page[AppX.vue]: a2, get; load them in opt.head, or list them in opt.globalNames if the page does have them')
            assert.deepEqual(err.names, ['a2', 'get'])
            assert.equal(fs.existsSync(fpHtml), false)
        })

        it('五段程式、宣告與其餘選項內之名稱皆檢查', async function() {
            for (let o of [`data: () => zz1,`, `mounted() { zz1() },`, `computed: { a: () => zz1 },`, `methods: { a: () => zz1 },`, `watch: { a: () => zz1 },`, `props: { a: zz1 },`, `created() { zz1() },`, `beforeDestroy() { zz1() },`]) {
                assert.deepEqual((await rejectOf(() => gen(sfc([`import zz1 from 'x'`], [o])))).names, ['zz1'], o)
            }
            assert.deepEqual((await rejectOf(() => gen(sfc([`import zz1 from 'x'`, `let a = zz1`])))).names, ['zz1'])
            assert.deepEqual((await rejectOf(() => gen(sfc([`import zz1 from 'x'`, `class A { static { zz1() } }`])))).names, ['zz1']) //static區塊: 作用域分析器以fallback走訪之節點
        })

        it('匯入而未用到、只用於不帶入之處(components、無關之最外層敘述)、被同名之區域變數或參數遮蔽、只作屬性名稱: 不列', async function() {
            for (let [heads, opts] of [
                [[], []],
                [['zz1()'], ['components: { zz1 },', `name: 'zz1',`]],
                [[], ['data() { let zz1 = 1; return zz1 },', 'methods: { a: (zz1) => zz1 },']],
                [[], ['data() { return { zz1: this.zz1 } },', 'methods: { zz1() {} },']],
                [['class A { static { let zz1 = 1; A.a = zz1 } }'], []],
                [[], ['methods: { a(zz1) { return eval("1") + zz1 } },']], //含直接eval之函數內仍認得參數
            ]) {
                assert.ok(await gen(sfc([`import zz1 from 'x'`, ...heads], opts)), heads.concat(opts).join())
            }
        })

        it('轉交extra者: 不是匯入之名稱為執行環境之全域而不列(含內建名稱表上沒有之瀏覽器介面), 惟瀏覽器必無之Node全域照列', async function() {
            assert.ok(await gen(sfc([], ['data: () => [showOpenFilePicker, EyeDropper, webkitURL],'])))
            assert.deepEqual((await rejectOf(() => gen(sfc([], ['data: () => [process, global, Buffer, __dirname, __filename, setImmediate, require],'])))).names, ['process', 'global', 'Buffer', '__dirname', '__filename', 'setImmediate', 'require'])
            assert.ok(await gen(sfc([], [`data: () => typeof process === 'undefined' ? 1 : process.env,`])))
            assert.ok(await gen(sfc([], ['data: () => process.env,']), { head: '<script>let process={}</script>' }))
        })

        it('未轉交extra者: 內建名稱表上沒有之瀏覽器介面會被列出, 可列於opt.globalNames', async function() {
            assert.deepEqual(await missingOf('return showOpenFilePicker'), ['showOpenFilePicker'])
            assert.deepEqual(await missingOf('return showOpenFilePicker', { globalNames: ['showOpenFilePicker'] }), [])
        })

        it('未轉交extra者亦檢查; 來源檔名未知時訊息以輸出檔名、標題表示', async function() {
            let h = sfc([`const c1 = 1`], [`data: () => c1,`])
            let { extra, tmp, ...codes } = parseVueCode(h, 'AppX.vue')
            let err = await rejectOf(() => extractHtml({ ...codes, fpHtml: path.join(fdTmp, 'my-page.html') }))
            assert.deepEqual([err.names, err.message.includes('page[my-page.html]')], [['c1'], true])
            err = await rejectOf(() => extractHtml({ ...codes, title: 'my-title' }))
            assert.deepEqual([err.names, err.message.includes('page[my-title]')], [['c1'], true])
        })

        it('匯入名稱與瀏覽器內建名稱相同: 頁面取到的是內建者, 仍列為沒有', async function() {
            let h = sfc([`import name from 'x/name'`, `import { event as Map } from 'x'`], [`data: () => ({ n: name, m: new Map() }),`])
            assert.deepEqual((await rejectOf(() => gen(h))).names, ['name', 'Map'])
            assert.ok(await gen(h, { globalNames: ['name', 'Map'] }))
            assert.deepEqual(await missingOf('return [name, new Map()]'), []) //非匯入者為內建名稱
        })

        it('瀏覽器與JavaScript內建名稱、區域變數、參數、屬性名稱: 不列', async function() {
            for (let use of [
                'return [window, document, location, setTimeout, fetch, URL, Blob, FileReader, console, navigator, localStorage]',
                'return [Promise, Symbol, structuredClone, BigInt, globalThis, Object, Array, undefined, NaN, Vue]',
                'let a1 = 1; return ((b1) => a1 + b1 + arguments.length)(2)',
                'return this.zz1.zz2({ zz3: 1 })',
                'try { a() } catch (e1) { return e1 } function a() {}',
            ]) {
                assert.deepEqual(await missingOf(use), [], use)
            }
            //Node之全域不是瀏覽器內建
            assert.deepEqual(await missingOf('return [process, Buffer, require]'), ['process', 'Buffer', 'require'])
        })

        it('以typeof判斷、於try區塊內使用者: 不列; 其餘照列', async function() {
            for (let use of [`return typeof zz1`, `if (typeof zz1 !== 'undefined') { return zz1 }`, `return typeof zz1 === 'function' && zz1()`, `if (typeof zz1 !== 'undefined') { return () => zz1 }`, `try { return zz1 } catch (err) {}`]) {
                assert.deepEqual(await missingOf(use), [], use)
            }
            for (let use of [`try {} catch (err) { return zz1 }`, `try { return () => zz1 } catch (err) {}`, `return typeof zz1 + zz1`, `return typeof zz2 === 'function' && zz1()`]) {
                assert.deepEqual(await missingOf(use), ['zz1'], use)
            }
        })

        it('名稱含$者: 以typeof判斷者不列; 判斷的是以其起首之另一名稱者照列', async function() {
            for (let [use, names] of [
                [`if (typeof $ !== 'undefined') { return $(1) }`, []],
                [`return typeof z$1 === 'function' && z$1()`, []],
                [`return typeof $zz1 === 'function' && $()`, ['$']],
            ]) {
                assert.deepEqual(await missingOf(use), names, use)
            }
        })

        it('對名為self、window、globalThis之區域變數設定屬性: 不視為頁面之全域, 照列', async function() {
            for (let use of ['let self = this; self.zz1 = zz1()', '((window) => { window.zz1 = zz1() })({})', 'let globalThis = {}; globalThis.zz1 = zz1']) {
                assert.deepEqual(await missingOf(use), ['zz1'], use)
            }
            let h = sfc([`import zz1 from 'x'`], ['mounted() {', '    let self = this', '    self.zz1 = zz1()', '},'])
            assert.deepEqual((await rejectOf(() => gen(h))).names, ['zz1'])
        })

        it('程式內之eslint註解不影響判定', async function() {
            for (let use of ['/* global zz1 */ return zz1', '/* eslint-disable */ return zz1', 'return zz1 // eslint-disable-line\n']) {
                assert.deepEqual(await missingOf(use), ['zz1'], use)
            }
        })

        it('多次使用者只列一次, 依首次出現之次序', async function() {
            assert.deepEqual(await missingOf('return [zz2, zz1, zz2, zz1, zz3]'), ['zz2', 'zz1', 'zz3'])
        })

        it('外部程式檔: 以去除版本、.umd、.min等之主檔名為其全域名稱; vue為Vue, lodash為_', async function() {
            for (let [src, name] of [
                ['https://cdn.host.example/npm/lodash/lodash.min.js', '_'],
                ['https://cdn.host.example/npm/lodash@4.17.21/lodash.js', '_'],
                ['../dist/zz1.umd.js', 'zz1'],
                ['zz1.js', 'zz1'],
                ['./zz1.umd.min.js?v=1.2#h', 'zz1'],
                ['https://cdn.host.example/zz1@1.2.3', 'zz1'],
                ['https://host.example/interp2.wk.umd.js', 'interp2.wk'],
                ['zz1.global.prod.mjs', 'zz1'],
            ]) {
                let head = `<script src="${src}"></script>`
                let bId = /^\w+$/.test(name)
                assert.deepEqual(await missingOf(`return [${bId ? name : 'interp2'}, zz9]`, { head }), bId ? ['zz9'] : ['interp2', 'zz9'], src)
            }
            assert.deepEqual(await missingOf('return lodash', { head: `<script src="lodash.min.js"></script>` }), ['lodash'])
        })

        it('外部程式檔: 註解內、屬性不是src、nomodule、type不是一般程式者不計; 各種屬性寫法皆可', async function() {
            for (let head of [
                `<!-- <script src="zz1.js"></script> -->`,
                `<script _src="zz1.js"></script>`,
                `<script data-src="zz1.js"></script>`,
                `<script nomodule src="zz1.js"></script>`,
                `<script type="module" src="zz1.js"></script>`,
                `<script type="text/x-template" src="zz1.js"></script>`,
                `<link href="zz1.js">`,
            ]) {
                assert.deepEqual(await missingOf('return zz1', { head }), ['zz1'], head)
            }
            for (let head of [
                `<script src='zz1.js'></script>`,
                `<script src=zz1.js></script>`,
                `<SCRIPT async SRC = "zz1.js" title="a>b"></SCRIPT >`,
                `<script type="text/javascript" src="zz1.js"></script>`,
                `<script type="" src="zz1.js"></script>`,
                `<script type src="zz1.js"></script>`,
                `<script type="application/ecmascript" src="zz1.js"></script>`,
                `<!-- a --><script src="zz1.js"></script><!-- b -->`,
            ]) {
                assert.deepEqual(await missingOf('return zz1', { head }), [], head)
            }
        })

        it('行內script: 最外層宣告、未宣告即賦值、對window等之屬性賦值者為有; 函數內之宣告、語法有誤而不執行者不計', async function() {
            for (let code of [`let zz1=window['a-b']`, `const zz1 = 1`, `var zz1`, `function zz1() {}`, `class zz1 {}`, `zz1 = 1`, `window.zz1 = 1`, `window['zz1'] = 1`, `(function() { globalThis.zz1 = 1 })()`, `self.zz1 = 1`]) {
                assert.deepEqual(await missingOf('return zz1', { head: `<script>${code}</script>` }), [], code)
            }
            for (let code of [`(function() { let zz1 = 1 })()`, `let zz1 = ((`, `other.zz1 = 1`, `window[zz1] = 1`, `window.a.zz1 = 1`, `console.log(zz1)`]) {
                assert.deepEqual(await missingOf('return zz1', { head: `<script>${code}</script>` }), ['zz1'], code)
            }
            assert.deepEqual(await missingOf('return zz1', { installVue: 'let zz1 = 1' }), [])
        })

        it('行內script: 嚴格模式內(\'use strict\'之程式或函數、class本體)對未宣告名稱之賦值不會建立全域變數, 不計; 非嚴格模式之函數內賦值照計', async function() {
            for (let code of [
                `'use strict'; zz1 = 1`,
                `(function() { 'use strict'; zz1 = 1 })()`,
                `(function() { 'use strict'; (() => { zz1 = 1 })() })()`,
                `(function() { 'use strict'; { [zz1] = [1] } })()`,
                `class A { f() { zz1 = 1 } }`,
                `class A { static { zz1 = 1 } }`,
                `class A { x = (zz1 = 1) }`,
                `let A = class { f() { return () => { for (zz1 of [1]) {} } } }`,
            ]) {
                assert.deepEqual(await missingOf('return zz1', { head: `<script>${code}</script>` }), ['zz1'], code)
            }
            for (let code of [
                `(function() { zz1 = 1 })()`,
                `(function() { 1; 'use strict'; zz1 = 1 })()`,
                `(function() { 'use strict'; window.zz1 = 1 })()`,
                `'use strict'; var zz1 = 1`,
                `(function() { 'use strict'; zz1 = 1 })(); zz1 = 2`,
                `class A {} zz1 = 1`,
            ]) {
                assert.deepEqual(await missingOf('return zz1', { head: `<script>${code}</script>` }), [], code)
            }
        })

        it('opt.globalNames所列者為有; 不是陣列者視為未給', async function() {
            assert.deepEqual(await missingOf('return [zz1, zz2]', { globalNames: ['zz1'] }), ['zz2'])
            for (let globalNames of [null, undefined, 'zz1', { zz1: 1 }, 5]) {
                assert.deepEqual(await missingOf('return zz1', { globalNames }), ['zz1'], String(globalNames))
            }
        })

        it('以opt.procHtml處理後之內容判定: 換成字串者不列, 換入者照列', async function() {
            let h = sfc([`import { icon1 } from 'x'`], [`data: () => ({ i: icon1 }),`])
            assert.deepEqual((await rejectOf(() => gen(h))).names, ['icon1'])
            let { opt } = run(await gen(h, { procHtml: (s) => s.replace('icon1', `'M0'`) }))
            assert.equal(opt.data().i, 'M0')
            assert.deepEqual(await missingOf('return 1', { procHtml: (s) => s.replace('return 1', 'return zz1') }), ['zz1'])
        })

        it('頁面程式之語法有誤: reject(WPT_PAGE_SYNTAX)且不寫檔', async function() {
            let fpHtml = path.join(fdTmp, 'bad.html')
            let err = await rejectOf(() => extractHtml({ data: '((((', fpHtml }))
            assert.deepEqual([err.code, err.message.startsWith('can not parse the script of page[bad.html]: '), fs.existsSync(fpHtml)], ['WPT_PAGE_SYNTAX', true, false])
            assert.match(err.message, /: Unexpected token \(\d+:\d+\)$/) //含解析器之原因與位置
        })

        it('opt.extra各欄可省: 空物件之頁面與未給者逐位元組相同, 有缺者之訊息以輸出檔名表示', async function() {
            let fpHtml = path.join(fdTmp, 'part.html')
            await extractHtml({ data: '() => 1', fpHtml })
            let html = fs.readFileSync(fpHtml, 'utf8')
            await extractHtml({ data: '() => 1', extra: {}, fpHtml })
            assert.equal(fs.readFileSync(fpHtml, 'utf8'), html)
            let err = await rejectOf(() => extractHtml({ data: '() => process', extra: {}, fpHtml }))
            assert.ok(err.message.startsWith('names used but not defined in page[part.html]: process;'), err.message)
        })

        it('opt.extra給了而形狀不符、讀取拋錯: reject(WPT_INVALID_EXTRA)且不寫檔', async function() {
            let ok = { fn: 'a', imports: ['a'], declare: 'let a = 1', options: { watch: '{}' } }
            let fpHtml = path.join(fdTmp, 'extra.html')
            await extractHtml({ extra: ok, fpHtml })
            await extractHtml({ extra: {}, fpHtml })
            fs.rmSync(fpHtml)
            let thrower = {
                get declare() {
                    throw new Error('x')
                },
            }
            for (let extra of [5, 'a', [], [ok], () => ok, new Map(), { ...ok, fn: 1 }, { ...ok, fn: null }, { ...ok, imports: 'a' }, { ...ok, imports: [1] }, { ...ok, declare: null }, { ...ok, declare: ['a'] }, { ...ok, options: 'a' }, { ...ok, options: ['a'] }, { ...ok, options: { watch: {} } }, thrower]) {
                let err = await rejectOf(() => extractHtml({ extra, fpHtml }))
                assert.deepEqual([err?.code, err?.message, fs.existsSync(fpHtml)], ['WPT_INVALID_EXTRA', 'invalid opt.extra: must be the extra object returned from parseVueCode', false])
            }
        })

    })

})
