import fs from 'fs'
import path from 'path'
import util from 'util'
import vm from 'vm'
import assert from 'assert/strict'
import { createRequire } from 'module'
import { pathToFileURL } from 'url'
import rollupFile from '../src/rollupFile.mjs'
import rollupFiles from '../src/rollupFiles.mjs'


//規格(規則帳本R46): rollupFiles於runin為'nodejs'時
//①打包時遇到之Node內建模組(fs、node:fs、fs/promises等寫法, 含被打包之相依所引用者)視同列於external, 產物與手列者相同, 不印警告
//②全域名稱為去除node:之模組名稱; 列於opt.external或opt.globals者以所列為準
//③runin為'browser'(含未給)、format為'iife'者, 與rollupFile直接呼叫者, 行為不變


let fdTmp = path.resolve('./test/_tmp/nodeBuiltin')
let fdSrc = path.join(fdTmp, 'src')
let req = createRequire(path.join(fdTmp, 'x.cjs'))

//src: 各種寫法; 相依dep-cjs為被打包之CommonJS, 以require引用
let src = `import fs from 'fs'
import nfs, { existsSync } from 'node:fs'
import { readFile } from 'fs/promises'
import * as np from 'node:path'
import { default as zlib } from 'zlib'
import dep from 'dep-cjs'
export { EventEmitter } from 'events'
export let run = async (fp) => [fs === nfs, existsSync(fp), String(await readFile(fp)).trim(), np.basename(fp), typeof zlib.gzipSync, dep(), typeof (await import('node:os')).cpus]
`
let ids = ['fs', 'node:fs', 'fs/promises', 'node:path', 'zlib', 'os', 'util', 'node:os', 'events']
let globals = Object.fromEntries(ids.map((id) => [id, id.replace('node:', '')]))
let hand = { external: ids, globals }

//quiet, 執行期間收集主控台輸出
let quiet = async (fn) => {
    let lines = []
    let ori = {}
    for (let k of ['log', 'warn', 'error']) {
        ori[k] = console[k]
        console[k] = (...a) => lines.push(util.format(...a))
    }
    try {
        return { r: await fn(), text: lines.join('\n') }
    }
    finally {
        Object.assign(console, ori)
    }
}

//build, 回傳程式碼模式之產物與主控台文字
let build = async (opt, fn = rollupFiles) => {
    let base = { fdSrc, runin: 'nodejs', bBanner: false, bMinify: false, bLog: false }
    let o = fn === rollupFiles ? { fns: 'a.mjs' } : { fn: 'a.mjs' }
    let { r, text } = await quiet(() => fn({ ...base, ...o, ...opt }))
    return { code: Array.isArray(r) ? r[0] : r, text }
}


describe('rollupFiles: 自動列入Node內建模組(規則帳本R46)', function() {

    this.timeout(180000)

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        for (let [f, c] of [
            ['src/a.mjs', src],
            ['src/b.mjs', `import os from 'os'\nexport default () => typeof os.cpus\n`],
            ['src/c.mjs', `import fs from 'fs'\nexport default () => typeof fs.readFileSync\n`],
            ['src/d.mjs', `import x from 'node:not-exist'\nexport default () => x\n`],
            ['src/node_modules/dep-cjs/package.json', '{"name":"dep-cjs","version":"1.0.0","main":"index.js"}'],
            ['src/node_modules/dep-cjs/index.js', `let os = require('os')\nlet { inspect } = require('util')\nmodule.exports = () => typeof os.cpus + typeof inspect\n`],
            ['src/node_modules/events/package.json', '{"name":"events","version":"1.0.0","main":"index.js"}'],
            ['src/node_modules/events/index.js', `exports.EventEmitter = 'from-package'\n`],
        ]) {
            fs.mkdirSync(path.dirname(path.join(fdTmp, f)), { recursive: true })
            fs.writeFileSync(path.join(fdTmp, f), c)
        }
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    for (let format of ['umd', 'cjs', 'es']) {

        it(`${format}: 不列與手列之產物相同, 無警告, 執行結果正確`, async function() {
            let a = await build({ format })
            let h = await build({ format, ...hand })
            assert.equal(a.code, h.code)
            assert.doesNotMatch(a.text, /No name was provided|could not be resolved|treating it as an external/)
            let ext = format === 'es' ? 'mjs' : 'cjs'
            let fp = path.join(fdTmp, `out-${format}.${ext}`)
            fs.writeFileSync(fp, a.code)
            let m = format === 'es' ? await import(pathToFileURL(fp).href) : req(fp)
            let fpT = path.join(fdTmp, 't.txt')
            fs.writeFileSync(fpT, 'text1\n')
            assert.deepEqual(await m.run(fpT), [true, true, 'text1', 't.txt', 'function', 'functionfunction', 'function'])
            assert.equal(m.EventEmitter, req('node:events').EventEmitter) //有同名套件時仍為內建模組
        })

    }

    it('壓縮、附sourcemap之寫檔模式, 多個入口: 各檔皆與手列者相同', async function() {
        let files = async (name, opt) => {
            let fdTar = path.join(fdTmp, name)
            await quiet(() => rollupFiles({ fns: ['a.mjs', 'b.mjs', 'c.mjs'], fdSrc, fdTar, runin: 'nodejs', ...opt }))
            return Object.fromEntries(fs.readdirSync(fdTar).sort().map((f) => [f, fs.readFileSync(path.join(fdTar, f), 'utf8')]))
        }
        let a = await files('w1', {})
        let h = await files('w2', hand)
        assert.deepEqual(Object.keys(a), ['a.umd.js', 'a.umd.js.map', 'b.umd.js', 'b.umd.js.map', 'c.umd.js', 'c.umd.js.map'])
        assert.deepEqual(a, h)
    })

    it('umd之全域名稱: 去除node:之模組名稱, 以<script>載入之環境提供同名全域即可取得', async function() {
        let { code } = await build({ format: 'umd', fns: 'c.mjs' })
        let win = vm.createContext({ fs: { readFileSync: 5 } })
        vm.runInContext(code, win)
        assert.equal(vm.runInContext('c()', win), 'number')
        let g = (await build({ format: 'umd' })).code.split('\n').slice(0, 5).join('\n')
        for (let s of ['global.fs', 'global["fs/promises"]', 'global.path', 'global.events']) {
            assert.ok(g.includes(s), `${s}\n${g}`)
        }
    })

    it('手列者優先: globals所給之名稱照用(不論是否列於external); 只列於external而未給名稱者由rollup決定, 同rollupFile', async function() {
        for (let opt of [{ globals: { fs: 'MyFs' } }, { globals: { fs: 'MyFs' }, external: ['fs'] }]) {
            let { code } = await build({ format: 'umd', fns: 'c.mjs', ...opt })
            assert.match(code, /global\.MyFs/)
        }
        let o = { format: 'umd', external: ['fs', /^node:/] }
        let a = await build({ ...o, fns: 'c.mjs' })
        let b = await build({ ...o, fn: 'c.mjs' }, rollupFile)
        assert.equal(a.code, b.code)
        assert.match(a.text, /No name was provided for external module "fs"/)
    })

    it('runin為browser(含未給): 產物與警告同rollupFile, 不自動列入', async function() {
        for (let runin of ['browser', undefined]) {
            for (let format of ['umd', 'es']) {
                let a = await build({ runin, format, fns: 'b.mjs' })
                let b = await build({ runin, format, fn: 'b.mjs' }, rollupFile)
                assert.equal(a.code, b.code, `${runin} ${format}`)
                assert.equal(a.text, b.text, `${runin} ${format}`)
                assert.match(a.text, /os/)
            }
        }
    })

    it('format為iife: 產物不可能取得內建模組, 未手列者照舊失敗, 手列者照舊通過', async function() {
        await assert.rejects(build({ format: 'iife', fns: 'b.mjs' }), { code: 'PLUGIN_ERROR', pluginCode: 'WPT_BUILTIN_UNAVAILABLE' })
        let { code } = await build({ format: 'iife', fns: 'b.mjs', external: ['os'], globals: { os: 'MyOs' } })
        assert.match(code, /\(MyOs\)/)
    })

    it('不存在之node:模組: 不視為內建, 照舊失敗', async function() {
        await assert.rejects(build({ fns: 'd.mjs' }), (err) => /node:not-exist/.test(err.message))
    })

})
