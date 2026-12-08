import path from 'path'
import fs from 'fs'
import vm from 'vm'
import assert from 'assert'
import { createRequire } from 'module'
import { pathToFileURL } from 'url'
import rollupFile from '../src/rollupFile.mjs'
import rollupFiles from '../src/rollupFiles.mjs'
import rollupCode from '../src/rollupCode.mjs'
import rollupWorkerCore from '../src/rollupWorkerCore.mjs'
import rollupWorker from '../src/rollupWorker.mjs'
import rollupParfor from '../src/rollupParfor.mjs'
import rollupVueToHtml from '../src/rollupVueToHtml.mjs'


//規則帳本R29: 非es(且非system)格式之入口同時有default與具名匯出即建置失敗(rollup只警告MIXED_EXPORTS,
//  而產物之module.exports(iife之全域)成為{ default, ...具名 }, 建構子變成物件); 只有default、只有具名、無匯出與es格式照常; worker之inner除外


//run: 執行並攔截其間之console輸出(rollup之警告、建置log), 回傳settle結果與輸出
let run = async (fn) => {
    let logs = []
    let ori = { log: console.log, warn: console.warn, error: console.error }
    let push = (...args) => {
        logs.push(args.map((a) => (typeof a === 'string' ? a : String((a && a.message) || a))).join(' '))
    }
    console.log = push
    console.warn = push
    console.error = push
    let res
    try {
        res = await fn().then((v) => ({ state: 'resolve', v }), (e) => ({ state: 'reject', e }))
    }
    finally {
        Object.assign(console, ori)
    }
    return { res, logs }
}

let msgOf = (e) => String((e && e.message) || e)
let codeOf = (e) => (e && (e.pluginCode || e.code)) || ''

let req = createRequire(import.meta.url)

let fdTmp = './test/_tmp/mixedExports'
let fdSrc = `${fdTmp}/src`
let fdOut = `${fdTmp}/out`

//libs: 被入口引用者(各值互異, 看值即知來源)
let libs = {
    'libC.mjs': `export const libC1 = 31\nexport function libC2() { return 32 }\n`,
    'libE.mjs': `export const libE1 = 51\n`,
    'dfltF.mjs': `export default function DfltF() { return 'dflt-F' }\n`,
    'libM.mjs': `export default function LibM() { return 'lib-M' }\nexport const libM1 = 41\n`,
}

//mixed: 同時有default與具名匯出之入口; named為預期列於訊息之匯出名, dfltRet為呼叫default之回傳值
let mixed = {
    mixedConst: { ext: 'mjs', named: ['KINDS', 'helperA'], dfltRet: 'A', code: `export default function CtorA() { return 'A' }\nexport const KINDS = ['k1']\nexport function helperA() { return 11 }\n` },
    mixedAs: { ext: 'mjs', named: ['extraB'], dfltRet: 'B', code: `function CtorB() { return 'B' }\nconst extraB = 12\nexport { CtorB as default, extraB }\n` },
    mixedStar: { ext: 'mjs', named: ['libC1', 'libC2'], dfltRet: 'C', code: `export default function CtorC() { return 'C' }\nexport * from './libC.mjs'\n` },
    mixedStarExt: { ext: 'mjs', named: [`* from 'path'`], dfltRet: 'D', code: `export default function CtorD() { return 'D' }\nexport * from 'path'\n` },
    mixedNsAs: { ext: 'mjs', named: ['nsE'], dfltRet: 'E', code: `export default function CtorE() { return 'E' }\nexport * as nsE from './libE.mjs'\n` },
    mixedReDef: { ext: 'mjs', named: ['libC1'], dfltRet: 'dflt-F', code: `export { default } from './dfltF.mjs'\nexport { libC1 } from './libC.mjs'\n` },
}

//single: 只有default、只有具名、無匯出、CommonJS原始碼(commonjs外掛只交出default)之入口; shape為載入產物之module.exports形狀
//  prop為default上應保留之屬性, effect為執行產物後全域應有之值(無匯出者之副作用); dynMix之混用模組只被動態引用, 非入口之匯出
let single = {
    dynMix: { ext: 'mjs', shape: 'function', code: `export default () => import('./libM.mjs')\n` },
    onlyDef: { ext: 'mjs', shape: 'function', code: `export default function OnlyDef() { return 'only-default' }\n` },
    onlyDefRe: { ext: 'mjs', shape: 'function', code: `export { default } from './dfltF.mjs'\n` },
    onlyNamed: { ext: 'mjs', shape: 'object:onlyN1,onlyN2', code: `export const onlyN1 = 21\nexport function onlyN2() { return 22 }\n` },
    onlyStar: { ext: 'mjs', shape: 'object:libC1,libC2', code: `export * from './libC.mjs'\n` },
    noExport: { ext: 'mjs', shape: 'object:', effect: 'ran', code: `globalThis.__wpt1018 = 'ran'\n` },
    cjsFnProp: { ext: 'js', shape: 'function', prop: ['helper', 71], code: `module.exports = function CjsCtor() { return 'cjs' }\nmodule.exports.helper = 71\n` },
    cjsProps: { ext: 'js', shape: 'object:cjsP,cjsQ', code: `exports.cjsP = 61\nexports.cjsQ = 62\n` },
}

//vueFx: .vue入口(<script>之匯出即入口匯出)
let vueFx = {
    vueMixed: `<template>\n    <div>x</div>\n</template>\n<script>\nexport const vueK = 81\nexport default { name: 'vm' }\n</script>\n`,
    vueDefault: `<template>\n    <div>x</div>\n</template>\n<script>\nexport default { name: 'vd' }\n</script>\n`,
    vueNoScript: `<template>\n    <div>y</div>\n</template>\n`,
}

let external = ['path']
let globals = { path: 'path' }

let writeFx = () => {
    fs.rmSync(fdTmp, { recursive: true, force: true })
    fs.mkdirSync(fdSrc, { recursive: true })
    for (let [k, v] of Object.entries(libs)) {
        fs.writeFileSync(`${fdSrc}/${k}`, v, 'utf8')
    }
    for (let [k, v] of Object.entries({ ...mixed, ...single })) {
        fs.writeFileSync(`${fdSrc}/${k}.${v.ext}`, v.code, 'utf8')
    }
    for (let [k, v] of Object.entries(vueFx)) {
        fs.writeFileSync(`${fdSrc}/${k}.vue`, v, 'utf8')
    }
}
let clearFx = () => {
    fs.rmSync(fdTmp, { recursive: true, force: true })
}

//outExt: rollupFile之產物副檔名(es預設mjs, 其餘預設js; 別名esm須明給ext)
let outExt = (format, ext) => (ext || (format === 'es' ? 'mjs' : 'js'))

//build: 以rollupFile建置; mode為'file'(寫檔模式)或'code'(回傳程式碼模式)
let build = async (name, ext, format, mode, opt = {}) => {
    let id = `${name}_${format}_${mode}${opt.bMinify ? '_min' : ''}` //產物名即umd、iife之全域名, 須為合法識別子
    let fdTar = `${fdOut}/${id}`
    fs.rmSync(fdTar, { recursive: true, force: true })
    let o = {
        fn: `${name}.${ext}`,
        fdSrc,
        format,
        hookNameDist: () => id,
        bMinify: false,
        bSourcemap: false,
        bBanner: false,
        bLog: false,
        external,
        globals,
        ...opt,
    }
    if (mode === 'file') {
        o.fdTar = fdTar
    }
    let r = await run(() => rollupFile(o))
    r.id = id
    r.fp = path.resolve(fdTar, `${id}.${format}.${outExt(format, opt.ext)}`)
    return r
}

//loadCode: 以CommonJS或iife之方式於隔離之vm執行回傳程式碼, 交出module.exports或全域
let loadCode = (code, format, name) => {
    if (format === 'iife') {
        let ctx = vm.createContext({ path })
        vm.runInContext(`${code}\n;globalThis.__out = typeof ${name} === 'undefined' ? undefined : ${name}`, ctx) //無任何匯出時rollup不宣告全域
        return ctx.__out
    }
    let md = { exports: {} }
    let fn = vm.runInThisContext(`(function(module, exports, require) {${code}\n})`)
    fn(md, md.exports, req)
    return md.exports
}

//effectOf: 於隔離之vm執行產物, 交出無匯出入口之副作用
let effectOf = (code) => {
    let ctx = vm.createContext({ module: { exports: {} }, exports: {}, require: req, path })
    vm.runInContext(code, ctx)
    return ctx.__wpt1018
}

//shapeOf: 跨vm之物件不以instanceof判別
let shapeOf = (m) => {
    if (typeof m === 'function') {
        return 'function'
    }
    return `object:${Object.keys(m || {}).sort().join(',')}`
}


describe('匯出形狀類: 非es格式之入口同時有default與具名匯出即建置失敗(規則帳本R29)', function() {

    before(writeFx)

    after(clearFx)

    it('umd、cjs、iife: 混用入口(export const、as default、export *、export * from外部、export * as、轉出default)寫檔模式皆reject且不產出', async function() {
        for (let [name, f] of Object.entries(mixed)) {
            for (let format of ['umd', 'cjs', 'iife']) {
                let { res, fp } = await build(name, f.ext, format, 'file')
                //R29: format非es之入口同時有default與具名匯出即建置失敗
                assert.strict.deepStrictEqual(res.state, 'reject', `${name} ${format}`)
                assert.strict.deepStrictEqual(codeOf(res.e), 'WPT_MIXED_EXPORTS', `${name} ${format}: ${msgOf(res.e)}`)
                //R29: 不通過即不產出
                assert.strict.deepStrictEqual(fs.existsSync(fp), false, `${name} ${format}: ${fp}`)
            }
        }
    })

    it('回傳程式碼模式: 混用入口於umd、cjs、iife皆reject(不回傳壞形狀之程式碼)', async function() {
        for (let [name, f] of Object.entries(mixed)) {
            for (let format of ['umd', 'cjs', 'iife']) {
                let { res } = await build(name, f.ext, format, 'code')
                //R29: 回傳程式碼模式同寫檔模式
                assert.strict.deepStrictEqual(res.state, 'reject', `${name} ${format}`)
                assert.strict.deepStrictEqual(codeOf(res.e), 'WPT_MIXED_EXPORTS', `${name} ${format}: ${msgOf(res.e)}`)
            }
        }
    })

    it('訊息含入口檔名、全部具名匯出名、format與改法(入口只留default; 具名者移至另一模組或掛在default物件上), 匯出名清單不含default', async function() {
        for (let [name, f] of Object.entries(mixed)) {
            let { res } = await build(name, f.ext, 'umd', 'file')
            let msg = msgOf(res.e)
            //R29: 訊息列入口檔名
            assert.strict.ok(msg.includes(`${name}.${f.ext}`), msg)
            assert.strict.ok(msg.includes('format[umd]'), msg)
            //R29: 訊息列具名匯出名(清單緊接於「named exports:」之後, 以分號結束; default不列入)
            let m = msg.match(/named exports: ([^;]*);/)
            assert.strict.ok(m, msg)
            assert.strict.deepStrictEqual(m[1].split(', ').sort(), [...f.named].sort(), msg)
            //R29: 訊息指出改法
            assert.strict.ok(msg.includes('keep only the default export'), msg)
            assert.strict.ok(msg.includes('another module'), msg)
            assert.strict.ok(msg.includes('properties of the default'), msg)
        }
    })

    it('壓縮時亦reject(檢查先於terser); amd與別名commonjs(rollup正規化為cjs)亦reject', async function() {
        for (let [format, opt] of [['umd', { bMinify: true }], ['amd', {}], ['commonjs', {}]]) {
            let { res } = await build('mixedConst', 'mjs', format, 'code', opt)
            //R29: 凡rollup以named模式輸出而default須經.default取得之格式
            assert.strict.deepStrictEqual(res.state, 'reject', `${format} ${JSON.stringify(opt)}`)
            assert.strict.deepStrictEqual(codeOf(res.e), 'WPT_MIXED_EXPORTS', msgOf(res.e))
        }
    })

    it('.vue入口之<script>同時有default與具名匯出亦reject', async function() {
        let { res } = await build('vueMixed', 'vue', 'umd', 'code')
        //R29: 入口匯出形狀之判定不分副檔名
        assert.strict.deepStrictEqual(res.state, 'reject')
        assert.strict.deepStrictEqual(codeOf(res.e), 'WPT_MIXED_EXPORTS', msgOf(res.e))
        assert.strict.ok(msgOf(res.e).includes('vueK'), msgOf(res.e))
    })

    it('.vue入口只有default(含無<script>者)照常: 轉譯器產生之export *自虛擬模組不算具名匯出, module.exports為元件本身', async function() {
        for (let [name, nm] of [['vueDefault', 'vd'], ['vueNoScript', undefined]]) {
            for (let format of ['umd', 'cjs']) {
                let { res } = await build(name, 'vue', format, 'code')
                //R29: 只有default者照常通過
                assert.strict.deepStrictEqual(res.state, 'resolve', `${name} ${format}: ${res.e && msgOf(res.e)}`)
                let m = loadCode(res.v, format, name)
                assert.strict.deepStrictEqual(typeof m.render, 'function', `${name} ${format}`)
                assert.strict.deepStrictEqual(m.name, nm, `${name} ${format}`)
                assert.strict.deepStrictEqual('default' in m, false, `${name} ${format}`)
            }
        }
    })

    it('format es(與別名esm): 混用入口照常建置, 產物之default與具名匯出皆可用', async function() {
        for (let format of ['es', 'esm']) {
            for (let [name, f] of Object.entries(mixed)) {
                let { res, fp } = await build(name, f.ext, format, 'file', { ext: 'mjs' })
                //R29: format為es者不擋
                assert.strict.deepStrictEqual(res.state, 'resolve', `${name} ${format}: ${res.e && msgOf(res.e)}`)
                let m = await import(pathToFileURL(fp).href)
                assert.strict.deepStrictEqual(m.default(), f.dfltRet, `${name} ${format}`)
                for (let n of f.named) {
                    if (!n.startsWith('*')) {
                        assert.strict.ok(n in m, `${name} ${format}: ${n}`)
                    }
                }
            }
            let r = await build('mixedConst', 'mjs', format, 'code')
            assert.strict.deepStrictEqual(r.res.state, 'resolve', r.res.e && msgOf(r.res.e))
        }
    })

    it('只有default、只有具名、無匯出、CommonJS原始碼: umd、cjs、iife之寫檔與回傳程式碼模式皆照常, 產物形狀如原(default為函數本身)', async function() {
        for (let [name, f] of Object.entries(single)) {
            for (let format of ['umd', 'cjs', 'iife']) {
                for (let mode of ['file', 'code']) {
                    let { res, fp, id } = await build(name, f.ext, format, mode)
                    //R29: 只有具名匯出(無default)或只有default者照常通過
                    assert.strict.deepStrictEqual(res.state, 'resolve', `${name} ${format} ${mode}: ${res.e && msgOf(res.e)}`)
                    let code = mode === 'file' ? fs.readFileSync(fp, 'utf8') : res.v
                    let m = loadCode(code, format, id)
                    assert.strict.deepStrictEqual(shapeOf(m), f.shape, `${name} ${format} ${mode}`)
                    if (f.prop) {
                        assert.strict.deepStrictEqual(m[f.prop[0]], f.prop[1], `${name} ${format} ${mode}`)
                    }
                    if (f.effect) {
                        assert.strict.deepStrictEqual(effectOf(code), f.effect, `${name} ${format} ${mode}`)
                    }
                }
            }
        }
    })

    it('format system(與別名systemjs): 混用入口照常建置(原樣保留匯出, 不併成一個物件)', async function() {
        for (let format of ['system', 'systemjs']) {
            let { res } = await build('mixedConst', 'mjs', format, 'code')
            //R29: format為system者不擋
            assert.strict.deepStrictEqual(res.state, 'resolve', `${format}: ${res.e && msgOf(res.e)}`)
            assert.strict.ok(res.v.includes('System.register('), res.v)
        }
    })

    it('.json入口: 頂層鍵屬合法識別子者為具名匯出, 併default即reject; 無此類鍵者照常', async function() {
        fs.writeFileSync(`${fdSrc}/jsonNamed.json`, `{ "jsonK": 1, "j-x": 2 }\n`, 'utf8')
        fs.writeFileSync(`${fdSrc}/jsonOnlyDef.json`, `{ "j-y": 3, "default": 4 }\n`, 'utf8')
        let r1 = await build('jsonNamed', 'json', 'umd', 'code')
        //R29: 判定依入口實際匯出, 不分副檔名
        assert.strict.deepStrictEqual(r1.res.state, 'reject')
        assert.strict.deepStrictEqual(codeOf(r1.res.e), 'WPT_MIXED_EXPORTS', msgOf(r1.res.e))
        assert.strict.ok(msgOf(r1.res.e).includes('named exports: jsonK;'), msgOf(r1.res.e))
        let r2 = await build('jsonOnlyDef', 'json', 'umd', 'code')
        assert.strict.deepStrictEqual(r2.res.state, 'resolve', r2.res.e && msgOf(r2.res.e))
        assert.strict.deepStrictEqual(Object.keys(loadCode(r2.res.v, 'umd', r2.id)).sort(), ['default', 'j-y'])
    })

    it('rollupFiles: fns含混用入口即reject, 混用者不產出', async function() {
        let fdTar = `${fdOut}/files`
        let { res } = await run(() => rollupFiles({ fns: ['onlyDef.mjs', 'mixedConst.mjs'], fdSrc, fdTar, bLog: false }))
        //R29: 各產製入口皆經rollupFileCore, 一處生效
        assert.strict.deepStrictEqual(res.state, 'reject')
        assert.strict.deepStrictEqual(codeOf(res.e), 'WPT_MIXED_EXPORTS', msgOf(res.e))
        assert.strict.deepStrictEqual(fs.existsSync(`${fdTar}/mixedConst.umd.js`), false)
        assert.strict.deepStrictEqual(fs.existsSync(`${fdTar}/onlyDef.umd.js`), true) //先於混用者建置之檔照常
    })

    it('rollupVueToHtml: .vue同時有default與具名匯出即reject, js與html皆不產出', async function() {
        let fdTar = `${fdOut}/vueToHtml`
        let { res } = await run(() => rollupVueToHtml(`${fdSrc}/vueMixed.vue`, `${fdTar}/app.html`))
        //R29: 經rollupFiles建置, 同受檢查
        assert.strict.deepStrictEqual(res.state, 'reject')
        assert.strict.deepStrictEqual(codeOf(res.e), 'WPT_MIXED_EXPORTS', msgOf(res.e))
        assert.strict.deepStrictEqual(fs.existsSync(`${fdTar}/app.umd.js`), false)
        assert.strict.deepStrictEqual(fs.existsSync(`${fdTar}/app.html`), false)
    })

    it('rollupCode: 程式碼同時有default與具名匯出即reject(訊息含模組名與匯出名); es格式與只有default照常', async function() {
        let code = `export default function f() { return 91 }\nexport const extraCode = 92\n`
        let r1 = await run(() => rollupCode(code, { name: 'codeMixed', formatIn: 'mjs', bLog: false }))
        //R29: rollupCode之程式碼即入口
        assert.strict.deepStrictEqual(r1.res.state, 'reject')
        assert.strict.deepStrictEqual(codeOf(r1.res.e), 'WPT_MIXED_EXPORTS', msgOf(r1.res.e))
        assert.strict.ok(msgOf(r1.res.e).includes('codeMixed'), msgOf(r1.res.e))
        assert.strict.ok(msgOf(r1.res.e).includes('extraCode'), msgOf(r1.res.e))
        let r2 = await run(() => rollupCode(code, { name: 'codeMixedEs', formatIn: 'mjs', formatOut: 'es', bLog: false }))
        assert.strict.deepStrictEqual(r2.res.state, 'resolve', r2.res.e && msgOf(r2.res.e))
        let r3 = await run(() => rollupCode(`export default 93\n`, { name: 'codeOnlyDef', formatIn: 'mjs', bLog: false }))
        assert.strict.deepStrictEqual(r3.res.state, 'resolve', r3.res.e && msgOf(r3.res.e))
        assert.strict.deepStrictEqual(loadCode(r3.res.v, 'umd', 'codeOnlyDef'), 93)
    })

    it('worker之inner除外(使用者原始碼之default與具名匯出由外層包裝處理): rollupWorkerCore(nodejs與browser)照常; rollupWorker之產物可用; rollupParfor照常', async function() {
        let fpSrc = path.resolve(fdSrc, 'mixedWorker.mjs')
        fs.writeFileSync(fpSrc, `export const verW = '9'\nexport default async function mixedWorker(p) { return 'mixed-worker:' + p }\n`, 'utf8')
        for (let runin of ['nodejs', 'browser']) {
            let r = await run(() => rollupWorkerCore({ name: 'mixedWorker', type: 'function', fpSrc, bReturnCode: true, runin, bLog: false }))
            //R29之例外: workerInner以第二參數識別, 不經公開opt
            assert.strict.deepStrictEqual(r.res.state, 'resolve', `${runin}: ${r.res.e && msgOf(r.res.e)}`)
        }
        let fpTar = path.resolve(fdOut, 'worker', 'mixedWorker.wk.umd.js')
        fs.mkdirSync(path.dirname(fpTar), { recursive: true })
        let r2 = await run(() => rollupWorker({ name: 'mixedWorker', type: 'function', fpSrc, fpTar, formatOut: 'umd', runin: 'nodejs', bLog: false }))
        assert.strict.deepStrictEqual(r2.res.state, 'resolve', r2.res.e && msgOf(r2.res.e))
        let wk = req(fpTar)
        assert.strict.deepStrictEqual(await wk('x'), 'mixed-worker:x')
        //rollupParfor之最終入口為其產生之程式碼, 使用者模組之具名匯出不在入口
        let fpPf = path.resolve(fdOut, 'worker', 'mixedParfor.pf.umd.js')
        let r3 = await run(() => rollupParfor({ name: 'mixedParfor', fpSrc, fpTar: fpPf, formatOut: 'umd', runin: 'nodejs', bLog: false }))
        assert.strict.deepStrictEqual(r3.res.state, 'resolve', r3.res.e && msgOf(r3.res.e))
        assert.strict.deepStrictEqual(typeof req(fpPf), 'function')
    })

})
