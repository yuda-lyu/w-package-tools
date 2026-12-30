import path from 'path'
import fs from 'fs'
import vm from 'vm'
import assert from 'assert/strict'
import { rollup } from 'rollup'
import { genBuildCheck } from '../src/buildCheck.mjs'
import rollupFile from '../src/rollupFile.mjs'
import rollupWorkerCore from '../src/rollupWorkerCore.mjs'


//瀏覽器產物(runin為browser且bNodePolyfill)內未匯入即使用、未受守衛之Node全域: 只印警告並列出模組檔與名稱, 不失敗(規則帳本R44)


let fdTmp = path.resolve('./test/_tmp/nodeGlobals')
let fdSrc = `${fdTmp}/src`

let names = ['process', 'global', 'Buffer', 'setImmediate', '__dirname', '__filename']

let fx = {
    //命中
    'useAll.mjs': `export default function where() { return [process.env, global.a, Buffer.from(''), setImmediate(() => {}), __dirname, __filename] }\n`,
    'useTop.mjs': `let cwd = () => process.cwd()\nexport default function where() { return cwd }\n`,
    'useAssign.mjs': `export default function where() { global.wptX = 1; return 1 }\n`,
    'useOtherGuard.mjs': `export default function where() { return typeof Buffer !== 'undefined' ? process.env : null }\n`, //守衛的是別的名稱
    'useOutside.mjs': `export default function where() { if (typeof process !== 'undefined') { return 1 } return process.env }\n`, //守衛分支之外
    'useCatch.mjs': `export default function where() { try { return a.b } catch (e) { return process.env } }\n`, //catch區塊內不受守衛
    'useMulti.mjs': `import { b } from './useMultiB.mjs'\nexport default function where() { return [b(), process.env] }\n`,
    'useMultiB.mjs': `export function b() { return [Buffer.from(''), process.env, process.argv] }\n`,
    'useExt.mjs': `import ext from 'wpt-ext'\nexport default function where() { return [ext, process.env] }\n`,
    //受守衛
    'guardTernary.mjs': `export default function where() { return typeof process !== 'undefined' ? process.env : null }\n`,
    'guardIf.mjs': `export default function where() { if (typeof process === 'object' && process.env) { return process.env.A } return null }\n`,
    'guardAnd.mjs': `export default function where() { return typeof process !== 'undefined' && process.versions }\n`,
    'guardFun.mjs': `let f = null\nif (typeof setImmediate === 'function') { f = (g) => setImmediate(g) }\nexport default function where() { return f }\n`, //守衛分支內所建立之函數
    'guardTypeofOnly.mjs': `export default function where() { return typeof process + typeof Buffer }\n`,
    //try/catch
    'tryCatch.mjs': `export default function where() { try { return process.env.A } catch (e) { return 'fallback' } }\n`,
    //死碼
    'deadBranch.mjs': `export default function where() { if (false) { return process.env } return 1 }\n`,
    'deadUnused.mjs': `import { used } from './deadLib.mjs'\nexport default function where() { return used }\n`,
    'deadLib.mjs': `export let used = 1\nexport function unused() { return process.env }\n`,
    //不是Node全域
    'imported.mjs': `import process from 'process'\nimport { Buffer } from 'buffer'\nexport default function where() { return [typeof process.nextTick, Buffer.from('ab').length] }\n`,
    'importedOther.mjs': `import process from 'process'\nimport { n } from './importedOtherB.mjs'\nexport default function where() { return [typeof process.nextTick, n] }\n`,
    'importedOtherB.mjs': `import process from 'process'\nexport let n = typeof process.nextTick\n`,
    'local.mjs': `export default function where(process = { env: 1 }) { let Buffer = 2; return [process.env, Buffer] }\n`,
    'localTop.mjs': `let process = { env: 5 }\nexport default function where() { return process.env }\n`,
    'member.mjs': `export default function where() { let o = { process: 1, global: 2 }; return [o.process, globalThis.process, { Buffer: 3 }.Buffer, o.global] }\n`,
    //無法以一般程式解析之模組不使建置失敗
    'metaUrl.mjs': `export default function where() { return import.meta.url }\n`,
}

//build, 建置並回傳本項之警告與產物路徑
let build = async (c, opt = {}) => {
    let logs = []
    let ori = { log: console.log, warn: console.warn, error: console.error }
    console.log = console.warn = console.error = (...args) => logs.push(args.map((a) => String((a && a.message) || a)).join(' '))
    let format = opt.format || 'umd'
    try {
        await rollupFile({ fn: `${c}.mjs`, fdSrc, fdTar: `${fdTmp}/out`, hookNameDist: () => c, format, runin: 'browser', bNodePolyfill: true, bMinify: false, bSourcemap: false, bBanner: false, bLog: false, ...opt })
    }
    finally {
        Object.assign(console, ori)
    }
    return { warns: logs.filter((s) => s.includes('Node global(s) used without import')), fp: `${fdTmp}/out/${c}.${format}.${format === 'es' ? 'mjs' : 'js'}` }
}

//itemsOf, 自警告取出各模組與名稱
let itemsOf = (warn) => [...warn.matchAll(/((?:\w+, )*\w+) in module\[([^\]]+)\]/g)].map((m) => ({ names: m[1].split(', ').sort(), id: m[2] }))


describe('瀏覽器產物直接使用Node全域: 只警告(規則帳本R44)', function() {
    this.timeout(180000)

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdSrc, { recursive: true })
        for (let [k, v] of Object.entries(fx)) {
            fs.writeFileSync(`${fdSrc}/${k}`, v, 'utf8')
        }
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    it('命中: 六個名稱皆列出, 警告指明模組檔, 照常產出', async function() {
        let r = await build('useAll')
        assert.equal(r.warns.length, 1)
        assert.deepEqual(itemsOf(r.warns[0]), [{ names: [...names].sort(), id: 'test/_tmp/nodeGlobals/src/useAll.mjs' }])
        assert.ok(fs.existsSync(r.fp))
    })

    it('命中: 頂層函數內、指派、守衛別的名稱、守衛分支之外、catch區塊內', async function() {
        for (let [c, name] of [['useTop', 'process'], ['useAssign', 'global'], ['useOtherGuard', 'process'], ['useOutside', 'process'], ['useCatch', 'process']]) {
            let r = await build(c)
            assert.equal(r.warns.length, 1, c)
            assert.deepEqual(itemsOf(r.warns[0]), [{ names: [name], id: `test/_tmp/nodeGlobals/src/${c}.mjs` }], c)
        }
    })

    it('命中: 多個模組逐一列出, 同名只列一次; 壓縮與各格式皆警告', async function() {
        for (let opt of [{}, { bMinify: true }, { format: 'cjs' }, { format: 'es' }, { format: 'iife' }]) {
            let r = await build('useMulti', opt)
            assert.equal(r.warns.length, 1, JSON.stringify(opt))
            assert.deepEqual(itemsOf(r.warns[0]).sort((a, b) => a.id.localeCompare(b.id)), [
                { names: ['process'], id: 'test/_tmp/nodeGlobals/src/useMulti.mjs' },
                { names: ['Buffer', 'process'], id: 'test/_tmp/nodeGlobals/src/useMultiB.mjs' },
            ], JSON.stringify(opt))
        }
        //es產物帶有外部之import敘述者亦警告
        let r = await build('useExt', { format: 'es', external: ['wpt-ext'] })
        assert.match(fs.readFileSync(r.fp, 'utf8'), /import .+ from 'wpt-ext'/)
        assert.deepEqual(r.warns.map(itemsOf), [[{ names: ['process'], id: 'test/_tmp/nodeGlobals/src/useExt.mjs' }]])
    })

    it('命中者於瀏覽器執行該處即ReferenceError(以vm模擬), 即警告所指之後果', async function() {
        let r = await build('useTop')
        let ctx = vm.createContext({})
        vm.runInContext(fs.readFileSync(r.fp, 'utf8'), ctx)
        assert.throws(() => ctx.useTop()(), (e) => e.name === 'ReferenceError' && e.message.includes('process'))
    })

    it('受typeof守衛者(三元、if、&&、守衛分支內所建立之函數、只以typeof判斷)不警告', async function() {
        for (let c of ['guardTernary', 'guardIf', 'guardAnd', 'guardFun', 'guardTypeofOnly']) {
            assert.deepEqual((await build(c)).warns, [], c)
        }
    })

    it('try區塊內者不警告', async function() {
        assert.deepEqual((await build('tryCatch')).warns, [])
    })

    it('死碼(恆假之分支、未被使用之匯出)不警告', async function() {
        for (let c of ['deadBranch', 'deadUnused']) {
            assert.deepEqual((await build(c)).warns, [], c)
        }
    })

    it('不是Node全域者不警告: 由polyfill匯入(各格式)、參數與區域變數、頂層同名宣告、物件屬性、globalThis.process、import.meta.url之墊片', async function() {
        for (let c of ['imported', 'importedOther', 'local', 'localTop', 'member', 'metaUrl']) {
            for (let format of ['umd', 'cjs', 'es']) {
                assert.deepEqual((await build(c, { format })).warns, [], `${c} ${format}`)
            }
        }
        let ctx = vm.createContext({})
        vm.runInContext(fs.readFileSync((await build('imported')).fp, 'utf8'), ctx)
        assert.equal(JSON.stringify(ctx.imported()), '["function",2]')
    })

    it('只於runin為browser且bNodePolyfill時檢查: 未開bNodePolyfill、runin為nodejs皆不警告', async function() {
        for (let opt of [{ bNodePolyfill: false }, { bNodePolyfill: false, runin: undefined }, { runin: 'nodejs' }]) {
            assert.deepEqual((await build('useAll', opt)).warns, [], JSON.stringify(opt))
        }
    })

    it('產物無法解析者(他外掛改寫之結果)不警告亦不因本項失敗, 留待其後之壓縮或載入回報', async function() {
        let warns = []
        let bc = genBuildCheck({ runin: 'browser', bNodePolyfill: true })
        let bundle = await rollup({
            input: `${fdSrc}/useTop.mjs`,
            plugins: [{ name: 't-break', renderChunk: (code) => `${code}\nlet = ;\n` }, bc.plugin],
            onwarn: (w) => warns.push(w.pluginCode || w.code),
        })
        let { code } = (await bundle.generate({ format: 'umd', name: 'useTop' })).output[0]
        await bundle.close()
        assert.ok(code.includes('process.cwd()') && code.includes('let = ;'))
        assert.deepEqual(warns, [])
    })

    it('瀏覽器worker之inner亦檢查', async function() {
        fs.writeFileSync(`${fdSrc}/wk.mjs`, `export default async function where() { return process.env }\n`, 'utf8')
        let logs = []
        let ori = { log: console.log, warn: console.warn }
        console.log = console.warn = (...args) => logs.push(args.map((a) => String((a && a.message) || a)).join(' '))
        try {
            await rollupWorkerCore({ name: 'wk', type: 'function', fpSrc: `${fdSrc}/wk.mjs`, fpTar: `${fdTmp}/out/wk.js`, runin: 'browser', bNodePolyfill: true, bMinify: false, bLog: false })
        }
        finally {
            Object.assign(console, ori)
        }
        let warns = logs.filter((s) => s.includes('Node global(s) used without import'))
        assert.equal(warns.length, 1)
        assert.deepEqual(itemsOf(warns[0]), [{ names: ['process'], id: 'test/_tmp/nodeGlobals/src/wk.mjs' }])
    })
})
