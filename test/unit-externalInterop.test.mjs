import path from 'path'
import fs from 'fs'
import vm from 'vm'
import assert from 'assert'
import { createRequire, SourceMap } from 'module'
import { rollup } from 'rollup'
import { parseAst } from 'rollup/parseAst'
import commonjs from '@rollup/plugin-commonjs'
import rollupFile from '../src/rollupFile.mjs'
import rollupFiles from '../src/rollupFiles.mjs'
import rollupCode from '../src/rollupCode.mjs'
import rollupWorker from '../src/rollupWorker.mjs'
import rollupParfor from '../src/rollupParfor.mjs'
import rollupVueToHtml from '../src/rollupVueToHtml.mjs'
import { genExternalInterop } from '../src/externalInterop.mjs'
import childRun from './tools/childRun.mjs'


//規則帳本R32: 非es格式之產物以預設匯入引用外部套件時, 取得之物件(或帶__esModule之函數)有default者取其default, 否則取整體;
//  只對原始碼(ES模組)之預設匯入生效, 具名匯入、命名空間匯入與被打包之CommonJS模組之require取得之值不變, 同一外部套件並存兩者時亦然

let fdTmp = './test/_tmp/externalInterop'
let fdSrc = `${fdTmp}/src`
let fdOut = `${fdTmp}/out`
let fdNm = `${fdTmp}/node_modules`

//exts: 外部套件之八種形狀(cjs-fn-es為打包工具把ESM命名空間包成之函數, 取default; cjs-fn-other為未帶__esModule而另掛無關default之函數, 取整體)(各值互異, 看值即知來源); dflt為以預設匯入取得者呼叫(或new)後之期望值, named為具名匯出helper之期望值(null表示該形狀無此具名)
let exts = {
    'ext-esm-fn': { type: 'module', call: 'fn', dflt: 'esm-fn', named: 'esm-fn-helper', code: `export default function esmFn() { return 'esm-fn' }\nexport function helper() { return 'esm-fn-helper' }\n` },
    'ext-esm-class': { type: 'module', call: 'new', dflt: 'esm-class', named: 'esm-class-helper', code: `export default class EsmClass { get() { return 'esm-class' } }\nexport function helper() { return 'esm-class-helper' }\n` },
    'ext-cjs-fn': { type: 'commonjs', call: 'fn', dflt: 'cjs-fn', named: null, code: `module.exports = function cjsFn() { return 'cjs-fn' }\n` },
    'ext-cjs-es-dflt': { type: 'commonjs', call: 'fn', dflt: 'cjs-es-dflt', named: 'cjs-es-dflt-helper', code: `Object.defineProperty(exports, '__esModule', { value: true })\nexports.default = function () { return 'cjs-es-dflt' }\nexports.helper = function () { return 'cjs-es-dflt-helper' }\n` },
    'ext-cjs-es-nodflt': { type: 'commonjs', call: 'prop', dflt: 'cjs-es-nodflt-helper', named: 'cjs-es-nodflt-helper', code: `Object.defineProperty(exports, '__esModule', { value: true })\nexports.helper = function () { return 'cjs-es-nodflt-helper' }\n` },
    'ext-cjs-fn-es': { type: 'commonjs', call: 'fn', dflt: 'cjs-fn-es-dflt', named: 'cjs-fn-es-helper', code: `function whole() { return 'cjs-fn-es-whole' }\nObject.defineProperty(whole, '__esModule', { value: true })\nwhole.default = function () { return 'cjs-fn-es-dflt' }\nwhole.helper = function () { return 'cjs-fn-es-helper' }\nmodule.exports = whole\n` },
    'ext-cjs-fn-other': { type: 'commonjs', call: 'fn', dflt: 'cjs-fn-other-whole', named: 'cjs-fn-other-helper', code: `function whole() { return 'cjs-fn-other-whole' }\nwhole.default = function () { return 'cjs-fn-other-dflt' }\nwhole.helper = function () { return 'cjs-fn-other-helper' }\nmodule.exports = whole\n` },
    'ext-cjs-fn-self': { type: 'commonjs', call: 'fn', dflt: 'cjs-fn-self', named: 'cjs-fn-self-helper', code: `function cjsFnSelf() { return 'cjs-fn-self' }\ncjsFnSelf.helper = function () { return 'cjs-fn-self-helper' }\nmodule.exports = cjsFnSelf\nmodule.exports.default = cjsFnSelf\n` },
}
let extNames = Object.keys(exts)

//useDflt: 各形狀以預設匯入X取值之運算式
let useDflt = (call, X) => {
    if (call === 'new') {
        return `new ${X}().get()`
    }
    if (call === 'prop') {
        return `${X}.helper()`
    }
    return `${X}()`
}

let req = createRequire(path.resolve(fdOut, 'x.cjs')) //自產物所在解析, 外部套件由fdNm取得

//quiet: 執行期間不印rollup之警告與建置log
let quiet = async (fn) => {
    let ori = { log: console.log, warn: console.warn, error: console.error }
    console.log = console.warn = console.error = () => {}
    try {
        return await fn()
    }
    finally {
        Object.assign(console, ori)
    }
}

let writeSrc = (name, code) => {
    fs.writeFileSync(`${fdSrc}/${name}`, code, 'utf8')
    return name
}

//build: 以回傳程式碼模式建置fdSrc內之入口
let build = (fn, format, external, opt = {}) => quiet(() => rollupFile({ fn, fdSrc, format, external, globals: Object.fromEntries(external.filter((e) => typeof e === 'string').map((e) => [e, e.replace(/-/g, '_')])), runin: 'nodejs', bBanner: false, bMinify: false, bLog: false, ...opt }))

//load: 產物寫成.cjs後於Node以require載入
let nLoad = 0
let load = (code) => {
    let fp = path.resolve(fdOut, `p${++nLoad}.cjs`)
    fs.writeFileSync(fp, code, 'utf8')
    return req(fp)
}

let formats = ['umd', 'cjs']


describe('unit-externalInterop', function() {

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        for (let fd of [fdSrc, fdOut]) {
            fs.mkdirSync(fd, { recursive: true })
        }
        for (let [name, e] of Object.entries(exts)) {
            fs.mkdirSync(`${fdNm}/${name}`, { recursive: true })
            fs.writeFileSync(`${fdNm}/${name}/package.json`, JSON.stringify({ name, version: '0.0.1', type: e.type, main: 'index.js', exports: './index.js' }), 'utf8')
            fs.writeFileSync(`${fdNm}/${name}/index.js`, e.code, 'utf8')
        }
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    describe('預設匯入: 八種外部套件形狀, 於Node以require載入產物後實際呼叫', function() {
        for (let format of formats) {
            for (let name of extNames) {
                it(`${format}: import X from '${name}'`, async function() {
                    let { call, dflt } = exts[name]
                    let fn = writeSrc(`dflt-${name}.mjs`, `import X from '${name}'\nexport default () => ${useDflt(call, 'X')}\n`)
                    let code = await build(fn, format, [name])
                    assert.strictEqual(load(code)(), dflt)
                })
            }
        }
    })

    describe('預設匯入之他種寫法: 同取default', function() {
        let forms = {
            'import { default as X }': `import { default as X } from 'ext-esm-fn'\nexport default () => X()\n`,
            'import { "default" as X }': `import { "default" as X } from 'ext-esm-fn'\nexport default () => X()\n`,
            'export { default } from': `export { default } from 'ext-esm-fn'\n`,
            'export { default as ... } from(只有具名匯出之入口)': `export { default as pick } from 'ext-esm-fn'\n`,
        }
        for (let format of formats) {
            for (let [k, src] of Object.entries(forms)) {
                it(`${format}: ${k}`, async function() {
                    let code = await build(writeSrc('form.mjs', src), format, ['ext-esm-fn'])
                    let r = load(code)
                    let f = typeof r === 'function' ? r : r.pick
                    assert.strictEqual(f(), 'esm-fn')
                })
            }
        }
        it('external以RegExp給定者亦同', async function() {
            let code = await build(writeSrc('form.mjs', `import X from 'ext-esm-fn'\nexport default () => X()\n`), 'cjs', [/^ext-/])
            assert.strictEqual(load(code)(), 'esm-fn')
        })
        it('預設匯入位於被入口引用之另一模組者亦同', async function() {
            writeSrc('dep.mjs', `import X from 'ext-esm-class'\nexport let get = () => new X().get()\n`)
            let code = await build(writeSrc('form.mjs', `import { helper } from 'ext-esm-class'\nimport { get } from './dep.mjs'\nexport default () => [helper(), get()]\n`), 'umd', ['ext-esm-class'])
            assert.deepStrictEqual(load(code)(), ['esm-class-helper', 'esm-class'])
        })
        it('壓縮(bMinify)之產物亦同', async function() {
            let code = await build(writeSrc('form.mjs', `import X from 'ext-esm-class'\nexport default () => new X().get()\n`), 'umd', ['ext-esm-class'], { bMinify: true })
            assert.strictEqual(load(code)(), 'esm-class')
        })
    })

    describe('具名、命名空間、預設＋具名同時匯入', function() {
        for (let format of formats) {
            for (let name of extNames) {
                let { call, dflt, named } = exts[name]
                if (named !== null) {
                    it(`${format}: import { helper } from '${name}'`, async function() {
                        let code = await build(writeSrc('named.mjs', `import { helper } from '${name}'\nexport default () => helper()\n`), format, [name])
                        assert.strictEqual(load(code)(), named)
                    })
                    it(`${format}: import * as ns from '${name}'`, async function() {
                        let code = await build(writeSrc('ns.mjs', `import * as ns from '${name}'\nexport default () => ns.helper()\n`), format, [name])
                        assert.strictEqual(load(code)(), named)
                    })
                    it(`${format}: import X, { helper } from '${name}'`, async function() {
                        let code = await build(writeSrc('both.mjs', `import X, { helper } from '${name}'\nexport default () => [${useDflt(call, 'X')}, helper()]\n`), format, [name])
                        assert.deepStrictEqual(load(code)(), [dflt, named])
                    })
                    it(`${format}: import X, * as ns from '${name}'`, async function() {
                        let code = await build(writeSrc('dns.mjs', `import X, * as ns from '${name}'\nexport default () => [${useDflt(call, 'X')}, ns.helper()]\n`), format, [name])
                        assert.deepStrictEqual(load(code)(), [dflt, named])
                    })
                }
            }
        }
    })

    describe('被打包之CommonJS模組以require引用外部套件: 取得整體而不取default(同Node之require)', function() {
        //被打包之CommonJS模組自外部套件取具名成員; 外部套件同時有default時, 若一律取default則具名成員消失
        for (let name of ['ext-esm-fn', 'ext-cjs-es-dflt', 'ext-cjs-fn-self']) {
            it(`require('${name}').helper()`, async function() {
                writeSrc('dep.cjs', `var e = require('${name}')\nmodule.exports = function () { return [e.helper(), typeof e.default] }\n`)
                let code = await build(writeSrc('cjsreq.mjs', `import dep from './dep.cjs'\nexport default () => dep()\n`), 'cjs', [name])
                assert.deepStrictEqual(load(code)(), [exts[name].named, 'function'])
            })
        }
    })

    describe('同一外部套件並存「原始碼之預設匯入」與「被打包CommonJS之require」: 前者取default, 後者仍得整體', function() {
        let dep = (name) => `var e = require('${name}')\nmodule.exports = function () { return [typeof e, typeof e.default, e.helper()] }\n`
        //external給字串全名、錨定與未錨定之正規式(未錨定者亦會比中commonjs外掛之虛擬識別字)
        for (let [k, toExt] of [['字串', (n) => n], ['錨定之正規式', () => /^ext-/], ['未錨定之正規式', (n) => new RegExp(n)], ['帶g旗標之正規式', () => /ext-/g]]) {
            for (let format of formats) {
                it(`${format}: external為${k}`, async function() {
                    for (let name of ['ext-esm-fn', 'ext-cjs-es-dflt', 'ext-cjs-fn-es']) {
                        writeSrc('dep2.cjs', dep(name))
                        let code = await build(writeSrc('mix.mjs', `import X from '${name}'\nimport dep from './dep2.cjs'\nexport default () => [X(), ...dep()]\n`), format, [toExt(name)])
                        assert.deepStrictEqual(load(code)(), [exts[name].dflt, name === 'ext-cjs-fn-es' ? 'function' : 'object', 'function', exts[name].named], name)
                    }
                })
            }
        }
        it('預設匯入未被使用者, require仍得整體', async function() {
            writeSrc('dep2.cjs', dep('ext-esm-fn'))
            writeSrc('unusedDep.mjs', `import X from 'ext-esm-fn'\nexport let a = 1\nexport let b = () => X\n`)
            for (let format of formats) {
                let code = await build(writeSrc('mix.mjs', `import dep from './dep2.cjs'\nimport { a } from './unusedDep.mjs'\nexport default () => [a, ...dep()]\n`), format, ['ext-esm-fn'])
                assert.deepStrictEqual(load(code)(), [1, 'object', 'function', 'esm-fn-helper'])
            }
        })
    })

    describe('相對路徑與絕對路徑之外部模組', function() {
        let extCode = (v) => `Object.defineProperty(exports, '__esModule', { value: true })\nexports.default = function () { return '${v}' }\nexports.helper = function () { return '${v}-helper' }\n`
        let fdRel = path.resolve(fdSrc, 'rel')
        //[案名, 入口內容, external]; 產物須與入口同層, 相對路徑才可解析
        let cases = {
            '字串, 外部與引用處同層': [`import X, { helper } from './ext.cjs'\nexport default () => [X(), helper()]\n`, ['./ext.cjs'], ['top', 'top-helper']],
            '字串, 外部在子夾': [`import X from './lib/ext.cjs'\nexport default () => X()\n`, ['./lib/ext.cjs'], 'lib'],
            '字串, 引用處在子夾': [`import { g } from './sub/a.mjs'\nexport default () => g()\n`, ['../ext.cjs'], 'top'],
            '正規式, 外部在子夾': [`import X from './lib/ext.cjs'\nexport default () => X()\n`, [/ext\.cjs$/], 'lib'],
            '正規式, 引用處在子夾': [`import { g } from './sub/a.mjs'\nexport default () => g()\n`, [/ext\.cjs$/], 'top'],
            '正規式只比中解析後之位置': [`import X from './lib/ext.cjs'\nexport default () => X()\n`, [/rel[\\/]lib[\\/]ext/], 'lib'],
            '絕對路徑字串': [`import { g } from './sub/a.mjs'\nimport X from './lib/ext.cjs'\nexport default () => [g(), X()]\n`, [path.resolve(fdRel, 'ext.cjs'), path.resolve(fdRel, 'lib/ext.cjs')], ['top', 'lib']],
            '同名檔, 另一檔由被打包之CommonJS取整體': [`import X from './lib/ext.cjs'\nimport dep from './dep.cjs'\nexport default () => [X(), dep()]\n`, [/ext\.cjs$/], ['lib', 'top-helper']],
        }
        before(function() {
            for (let [f, c] of Object.entries({ 'ext.cjs': extCode('top'), 'lib/ext.cjs': extCode('lib'), 'sub/a.mjs': `import X from '../ext.cjs'\nexport let g = () => X()\n`, 'dep.cjs': `var e = require('./ext.cjs')\nmodule.exports = function () { return e.helper() }\n` })) {
                fs.mkdirSync(path.dirname(path.join(fdRel, f)), { recursive: true })
                fs.writeFileSync(path.join(fdRel, f), c, 'utf8')
            }
        })
        for (let format of formats) {
            for (let [k, [src, external, expected]] of Object.entries(cases)) {
                it(`${format}: ${k}`, async function() {
                    fs.writeFileSync(path.join(fdRel, 'main.mjs'), src, 'utf8')
                    let code = await build('main.mjs', format, external, { fdSrc: fdRel, globals: {} })
                    assert.ok(/require\('\.\/(lib\/)?ext\.cjs'\)/.test(code), code) //以相對路徑引用
                    if (!/require\$\$0/.test(code)) { //被打包之CommonJS以相對路徑require外部檔者, commonjs外掛交出絕對路徑(帳本R32已知限制), 不在此檢查
                        assert.ok(!code.includes('externalInterop'), code) //不含夾具(建置機)路徑
                    }
                    let fp = path.join(fdRel, `o${++nLoad}.cjs`)
                    fs.writeFileSync(fp, code, 'utf8')
                    assert.deepStrictEqual(req(fp)(), expected)
                })
            }
        }
        it('使用端自己之檔名為wpf*.umd.js者: 不當成本套件之內附執行碼, 正規式比中其位置即為外部(帳本R41)', async function() {
            fs.writeFileSync(path.join(fdRel, 'lib/wpf-user.umd.js'), `module.exports = function () { return 'user' }\n`, 'utf8')
            fs.writeFileSync(path.join(fdRel, 'main.mjs'), `import X from './lib/wpf-user.umd.js'\nexport default () => X()\n`, 'utf8')
            let code = await build('main.mjs', 'cjs', [/rel[\\/]lib[\\/]wpf-user/], { fdSrc: fdRel, globals: {} })
            assert.ok(/require\('\.\/lib\/wpf-user\.umd\.js'\)/.test(code), code)
        })
    })

    describe('使用端再以rollup＋commonjs打包本產物: 預設匯出函數之靜態成員仍在', function() {
        it('外部為ESM套件而被一併打包', async function() {
            let fdE = `${fdNm}/ext-esm-static`
            fs.mkdirSync(fdE, { recursive: true })
            fs.writeFileSync(`${fdE}/index.mjs`, `function F() { return 'static-call' }\nF.stat = () => 'static-member'\nexport default F\nexport let helper = 1\n`, 'utf8')
            let code = await build(writeSrc('lib.mjs', `import X from 'ext-esm-static'\nexport default () => [X(), X.stat()]\n`), 'umd', ['ext-esm-static'])
            let fpLib = path.resolve(fdOut, 'lib.umd.js')
            fs.writeFileSync(fpLib, code, 'utf8')
            let fpC = path.resolve(fdOut, 'consumer.js')
            fs.writeFileSync(fpC, `import lib from './lib.umd.js'\nexport default () => lib()\n`, 'utf8')
            let bundle = await rollup({ input: fpC, plugins: [{ name: 'r', resolveId: (id) => id === 'ext-esm-static' ? path.resolve(`${fdE}/index.mjs`) : null }, commonjs()], onwarn() {} })
            let { output } = await bundle.generate({ format: 'cjs', exports: 'default' })
            assert.deepStrictEqual(load(output[0].code)(), ['static-call', 'static-member'])
        })
    })

    describe('取值時點、載入順序與全域名稱', function() {
        it('於使用時才取default: 載入後外部套件之default改變即得新值', async function() {
            let code = await build(writeSrc('late.mjs', `import X from 'ext-late'\nexport default () => X()\n`), 'cjs', ['ext-late'])
            let m = { exports: {} }
            let e = { __esModule: true, default: () => 'early' }
            vm.runInNewContext(code, { module: m, exports: m.exports, require: () => e })
            e.default = () => 'late'
            assert.strictEqual(m.exports(), 'late')
        })
        it('內部模組循環引用: 先執行之模組於頂層呼叫用到外部預設匯入之函數', async function() {
            writeSrc('cyc1.mjs', `import X from 'ext-esm-fn'\nimport { v } from './cyc2.mjs'\nexport function f() { return X() }\nexport default () => v\n`)
            writeSrc('cyc2.mjs', `import { f } from './cyc1.mjs'\nexport let v = 'top:' + f()\n`)
            let code = await build(writeSrc('cyc.mjs', `export { default } from './cyc1.mjs'\n`), 'cjs', ['ext-esm-fn'])
            assert.strictEqual(load(code)(), 'top:esm-fn')
        })
        it('內部模組互相以預設匯入引用而external為正規式: 建置會結束', async function() {
            writeSrc('mut1.mjs', `import Y from './mut2.mjs'\nimport X from 'ext-esm-fn'\nexport default function m1(k) { return k ? X() : Y(1) }\n`)
            writeSrc('mut2.mjs', `import Z from './mut1.mjs'\nexport default function m2(k) { return 'm2:' + Z(k) }\n`)
            let code = await build('mut1.mjs', 'cjs', [/^ext-/])
            assert.strictEqual(load(code)(), 'm2:esm-fn')
        })
        it('正規式只比中套件之require入口而import入口不是外部模組者, 照常打包且預設匯入不變', async function() {
            let fdE = `${fdNm}/ext-dual`
            fs.mkdirSync(fdE, { recursive: true })
            fs.writeFileSync(`${fdE}/package.json`, JSON.stringify({ name: 'ext-dual', version: '0.0.1', exports: { import: './i.mjs', require: './r.cjs' } }), 'utf8')
            fs.writeFileSync(`${fdE}/i.mjs`, `export default { default: 'inner', v: 'dual-import' }\n`, 'utf8')
            fs.writeFileSync(`${fdE}/r.cjs`, `module.exports = 'dual-require'\n`, 'utf8')
            let code = await build(writeSrc('dual.mjs', `import X from 'ext-dual'\nexport default () => X.v\n`), 'cjs', [/r\.cjs$/])
            assert.strictEqual(load(code)(), 'dual-import')
            assert.ok(!/require\(/.test(code), code)
        })
        //umd未給globals時, rollup以匯入名稱(轉出者以套件名)推得全域變數名: 改經虛擬模組後不得改變
        for (let [k, src, name] of [
            ['匯入名稱', `import Foo from 'ext-esm-fn'\nexport default () => Foo()\n`, 'Foo'],
            ['{ default as }', `import { default as Bar } from 'ext-esm-fn'\nexport default () => Bar()\n`, 'Bar'],
            ['轉出者為套件名', `export { default } from 'ext-esm-fn'\n`, 'extEsmFn'],
            ['轉出者之套件名為保留字', `export { default } from 'package'\n`, '_package'],
            ['轉出者之套件名為數字起首', `export { default } from '7zip'\n`, '_7zip'],
        ]) {
            it(`umd未給globals之全域名稱: ${k}`, async function() {
                let code = await build(writeSrc('guess.mjs', src), 'umd', ['ext-esm-fn', 'package', '7zip'], { globals: {} })
                assert.ok(code.includes(`global.guess = factory(global.${name}))`), code.slice(0, 600))
            })
        }
        it('匯入屬性(with)與原敘述相同, 不使rollup警告屬性不一致', async function() {
            let msgs = []
            let ori = console.warn
            console.warn = (...a) => msgs.push(a.join(' '))
            try {
                let code = await rollupFile({ fn: writeSrc('attr.mjs', `import X, { a as b } from 'ext-json' with { type: 'json' }\nexport default () => [X, b]\n`), fdSrc, format: 'cjs', external: ['ext-json'], runin: 'nodejs', bBanner: false, bMinify: false, bLog: false })
                assert.ok(/getExternalDefault/.test(code), code)
            }
            finally {
                console.warn = ori
            }
            assert.deepStrictEqual(msgs, [])
        })
    })

    describe('sourcemap與既有程式碼之位置', function() {

        it('產物之位置對應回原始碼之列與欄, sources只有原始碼且不含虛擬模組', async function() {
            let src = `import X, {\n    helper,\n} from 'ext-esm-fn'\nimport Y from 'ext-cjs-fn'\n\nexport default function () {\n    return [X(), helper(), Y(), 'MARK']\n}\n`
            let fdTar = `${fdTmp}/outMap`
            await quiet(() => rollupFile({ fn: writeSrc('mapped.mjs', src), fdSrc, fdTar, format: 'cjs', external: ['ext-esm-fn', 'ext-cjs-fn'], runin: 'nodejs', bBanner: false, bMinify: false, bSourcemap: true, bLog: false }))
            let code = fs.readFileSync(`${fdTar}/mapped.cjs.js`, 'utf8')
            let txt = fs.readFileSync(`${fdTar}/mapped.cjs.js.map`, 'utf8')
            let map = JSON.parse(txt)
            assert.deepStrictEqual(map.sources, ['../src/mapped.mjs'])
            assert.ok(!/wpt-external|externalInterop/.test(txt + code), txt)
            let lines = code.split('\n')
            let r = lines.findIndex((l) => l.includes(`'MARK'`))
            let e = new SourceMap(map).findEntry(r, lines[r].indexOf(`'MARK'`))
            assert.deepStrictEqual([e.originalLine, e.originalColumn], [6, src.split('\n')[6].indexOf(`'MARK'`)])
        })

        //handle: 直接呼叫外掛之transform(external為字串, 不需解析)
        let handle = async (code) => {
            let r = await genExternalInterop({ external: ['e1', 'e2'], format: 'cjs' }).plugin.transform.handler.call({ parse: parseAst }, code, 'x.mjs')
            if (r !== null) {
                assert.strictEqual(r.map, null) //沿用既有sourcemap, 故既有程式碼之位置不得改變
                parseAst(r.code)
            }
            return r === null ? null : r.code
        }
        //posOf: 標記所在之列與欄
        let posOf = (code, mark) => {
            let i = code.indexOf(mark)
            assert.ok(i >= 0, code)
            let before = code.slice(0, i).split(/\r\n|[\n\r\u2028\u2029]/)
            return [before.length, before[before.length - 1].length]
        }
        let codes = {
            '同列其後有程式碼': `import X from 'e1'; MARK1(X)\nMARK2()\n`,
            '無空白之單列(壓縮碼)': `import X from"e1";import{a,default as Y,b}from"e2";export{default}from"e1";MARK1(X,Y,a,b);MARK2()`,
            '跨列而末列其後有程式碼': `import X, {\n    a, // 註解\n    b as c\n} from 'e1'; MARK1(X, a, c)\nMARK2()\n`,
            '跨列而其後為註解': `import {\n    default as X\n} from 'e1' //註解\nMARK1(X)\nMARK2()\n`,
            'CRLF': `import X, {\r\n    a\r\n} from 'e1'\r\nMARK1(X, a)\r\nMARK2()\r\n`,
            '末尾為無換行之註解': `import X from 'e1'; MARK1(X); MARK2() //註解`,
        }
        for (let [k, code] of Object.entries(codes)) {
            it(`既有程式碼之列與欄不變: ${k}`, async function() {
                let out = await handle(code)
                for (let m of ['MARK1', 'MARK2']) {
                    assert.deepStrictEqual(posOf(out, m), posOf(code, m), out)
                }
                assert.ok(!/import X from\s*['"]e1/.test(out), out)
            })
        }
        it('不涉及外部套件之預設匯入、語法錯誤者不改動', async function() {
            assert.strictEqual(await handle(`import X from 'other'\nimport { a } from 'e1'\nexport * from 'e2'\nexport * as n from 'e2'\nX(a)\n`), null)
            assert.strictEqual(await handle(`import X from 'e1'\nlet = = 1\n`), null)
        })
    })

    describe('無預設匯入者不附互通輔助函數, 產物不變', function() {
        //輔助函數getExternalDefault只在有預設匯入時出現
        let srcs = {
            '具名匯入': `import { helper } from 'ext-esm-fn'\nexport default () => helper()\n`,
            '命名空間匯入': `import * as ns from 'ext-esm-fn'\nexport default () => ns.helper()\n`,
            '僅副作用匯入': `import 'ext-esm-fn'\nexport default () => 1\n`,
            '具名轉出': `export { helper } from 'ext-esm-fn'\n`,
            '動態匯入': `export default () => import('ext-esm-fn')\n`,
        }
        for (let format of ['umd', 'cjs', 'iife', 'amd', 'es']) {
            for (let [k, src] of Object.entries(srcs)) {
                it(`${format}: ${k}`, async function() {
                    let code = await build(writeSrc('nodflt.mjs', src), format, ['ext-esm-fn'])
                    assert.ok(code.indexOf('ext-esm-fn') >= 0 || format === 'iife', code)
                    assert.ok(!/getExternalDefault|Compat/.test(code), code)
                })
            }
        }
        it('es格式之預設匯入原樣保留, 不附輔助函數', async function() {
            let code = await build(writeSrc('dflt.mjs', `import X from 'ext-esm-fn'\nexport default () => X()\n`), 'es', ['ext-esm-fn'])
            assert.ok(/import X from 'ext-esm-fn'/.test(code), code)
            assert.ok(!/getExternalDefault|nterop/.test(code), code)
        })
        it('同一產物內只有以預設匯入引用之外部套件附輔助函數', async function() {
            let code = await build(writeSrc('two.mjs', `import X from 'ext-esm-fn'\nimport * as ns from 'ext-cjs-es-dflt'\nexport default () => [X(), ns.helper()]\n`), 'cjs', ['ext-esm-fn', 'ext-cjs-es-dflt'])
            assert.strictEqual(code.match(/getExternalDefault\(/g).length, 2, code) //定義1、取用1(只有ext-esm-fn)
            assert.deepStrictEqual(load(code)(), ['esm-fn', 'cjs-es-dflt-helper'])
        })
        it('預設匯入未被使用者: 只留外部套件之載入, 不附輔助函數', async function() {
            let code = await build(writeSrc('unused.mjs', `import X from 'ext-esm-fn'\nexport default () => 1\n`), 'cjs', ['ext-esm-fn'])
            let code2 = await build(writeSrc('unused.mjs', `import 'ext-esm-fn'\nexport default () => 1\n`), 'cjs', ['ext-esm-fn'])
            assert.strictEqual(code, code2)
        })
        for (let format of ['esm', 'module', 'system', 'systemjs']) {
            it(`${format}格式之預設匯入亦不附輔助函數`, async function() {
                let code = await build(writeSrc('dflt.mjs', `import X from 'ext-esm-fn'\nexport default () => X()\n`), format, ['ext-esm-fn'])
                assert.ok(/ext-esm-fn/.test(code) && !/getExternalDefault/.test(code), code)
            })
        }
    })

    describe('瀏覽器全域用法: umd、iife以全域變數取得外部套件', function() {

        //runAsScript: 以<script>方式(無module、exports、define)執行, 回傳全域物件
        let runAsScript = (code, g = {}) => {
            let ctx = vm.createContext(g)
            ctx.self = ctx
            ctx.window = ctx
            vm.runInContext(code, ctx)
            return ctx
        }

        for (let format of ['umd', 'iife']) {
            it(`${format}: 全域為函數本身、為{ default }命名空間者皆取得可用之值`, async function() {
                let code = await build(writeSrc('glob.mjs', `import X from 'ext-esm-fn'\nexport default () => X()\n`), format, ['ext-esm-fn'])
                assert.strictEqual(runAsScript(code, { ext_esm_fn: () => 'g-fn' }).glob(), 'g-fn')
                assert.strictEqual(runAsScript(code, { ext_esm_fn: { default: () => 'g-ns' } }).glob(), 'g-ns')
            })
        }
        it('umd: 該全域不存在而程式未用到者, 載入不拋錯且其餘功能可用', async function() {
            let code = await build(writeSrc('glob.mjs', `import X from 'ext-esm-fn'\nexport default (b) => b ? X() : 'unused'\n`), 'umd', ['ext-esm-fn'])
            let g = runAsScript(code)
            assert.strictEqual(g.glob(false), 'unused')
            assert.throws(() => g.glob(true), /is not a function/)
        })
        it('umd: 該全域為null者, 載入不拋錯', async function() {
            let code = await build(writeSrc('glob.mjs', `import X from 'ext-esm-fn'\nexport default (b) => b ? X() : 'unused'\n`), 'umd', ['ext-esm-fn'])
            assert.strictEqual(runAsScript(code, { ext_esm_fn: null }).glob(false), 'unused')
        })
        it('amd: 相依以命名空間物件交付者取其default', async function() {
            let code = await build(writeSrc('glob.mjs', `import X from 'ext-esm-fn'\nexport default () => X()\n`), 'amd', ['ext-esm-fn'])
            let r = null
            let define = (deps, f) => {
                r = f({ default: () => 'amd-dflt' })
            }
            vm.runInNewContext(code, { define })
            assert.strictEqual(r(), 'amd-dflt')
        })
    })

    describe('各產出路徑皆套用', function() {

        it('rollupCode', async function() {
            let code = await quiet(() => rollupCode(`import X from 'ext-esm-class'\nexport default () => new X().get()\n`, { name: 'viaCode', formatOut: 'cjs', external: ['ext-esm-class'], runin: 'nodejs', bLog: false }))
            assert.strictEqual(load(code)(), 'esm-class')
        })

        it('rollupFiles', async function() {
            let fn = writeSrc('viaFiles.mjs', `import X from 'ext-esm-class'\nexport default () => new X().get()\n`)
            let fdTar = `${fdTmp}/outFiles` //rollupFiles會先清空fdTar, 不與他案共用
            await quiet(() => rollupFiles({ fns: [fn], fdSrc, fdTar, format: 'umd', external: ['ext-esm-class'], globals: { 'ext-esm-class': 'EsmClass' }, runin: 'nodejs', bSourcemap: false, bLog: false }))
            assert.strictEqual(load(fs.readFileSync(`${fdTar}/viaFiles.umd.js`, 'utf8'))(), 'esm-class')
        })

        for (let [k, fun] of [['rollupWorker', rollupWorker], ['rollupParfor', rollupParfor]]) {
            it(`${k}: runin[nodejs]之worker內以預設匯入引用外部套件`, async function() {
                let name = `via${k}`
                let fpSrc = `${fdSrc}/${name}.mjs`
                let fpTar = `${fdOut}/${name}.cjs`
                fs.writeFileSync(fpSrc, `import X from 'ext-esm-class'\nasync function ${name}(p) {\n    return new X().get() + ':' + p\n}\nexport default ${name}\n`, 'utf8')
                await quiet(() => fun({ name, type: 'function', funNames: [name], fpSrc, fpTar, runin: 'nodejs', formatOut: 'umd', external: ['ext-esm-class'], bLog: false }))
                let call = k === 'rollupWorker' ? `f('w1')` : `f(['w1'], { returnResult: true }).then((r) => r[0])`
                //worker內之require自工作目錄解析, 故於夾具夾執行
                let r = childRun(`let f = require(process.argv[1])\nconsole.log('R=' + await ${call})`, [path.resolve(fpTar)], { cwd: path.resolve(fdTmp) })
                assert.strictEqual(r.stdout.trim(), 'R=esm-class:w1', r.stderr)
                assert.strictEqual(r.status, 0)
            })
        }

        it('rollupVueToHtml: 元件以預設匯入引用列於external之全域函式庫', async function() {
            let fpSrc = `${fdSrc}/ViaHtml.vue`
            let fdTar = `${fdTmp}/outHtml` //rollupVueToHtml經rollupFiles清空輸出資料夾, 不與他案共用
            fs.writeFileSync(fpSrc, `<template>\n    <div>{{v}}</div>\n</template>\n<script>\nimport X from 'ext-esm-fn'\nexport default { data: () => ({ v: X() }) }\n</script>\n`, 'utf8')
            await quiet(() => rollupVueToHtml(fpSrc, `${fdTar}/viaHtml.html`, { title: 't', external: ['ext-esm-fn'], globals: { 'ext-esm-fn': 'ExtEsmFn' } }))
            let code = fs.readFileSync(`${fdTar}/viaHtml.umd.js`, 'utf8')
            let g = { ExtEsmFn: { default: () => 'g-html' } }
            g.self = g
            vm.runInNewContext(code, g)
            assert.strictEqual(g.viaHtml.data().v, 'g-html')
        })

    })

})
