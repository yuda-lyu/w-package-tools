import fs from 'fs'
import path from 'path'
import assert from 'assert/strict'
import rollupCode from '../src/rollupCode.mjs'
import rollupFile from '../src/rollupFile.mjs'
import rollupFiles from '../src/rollupFiles.mjs'
import rollupNodePolyfills from '../src/rollupNodePolyfills.mjs'
import { genBrowserWarning } from '../src/browserFiles.mjs'


//規格(規則帳本R43): 未給runin(預設browser)而產物引用Node內建模組、且打包了依賴之瀏覽器替代檔者, 建置完成後以console.log印一則警告, 列出該等依賴並說明Node套件應給runin: 'nodejs';
//  只引用瀏覽器可用者、未打包替代檔者、已給runin者不印; 兩版內容相同或執行時才擇一之依賴不列; 只警告, 產物與回傳值不變
//規格(規則帳本R30): bNodePolyfill之注入範圍為工作目錄之node_modules, win32不分大小寫, 其餘平台分大小寫


let root = path.resolve('./test/_tmp/browserFiles')
let win = process.platform === 'win32'

//依賴: dep-field以package.json之browser欄位(物件)換檔, dep-main以browser欄位(字串), @s/dep-path以檔名含browser之檔(條件匯出), dep-same沒有替代檔, dep-unused有替代檔而未被用到
let pkg = (o) => JSON.stringify({ version: '1.0.0', ...o })
let files = {
    'package.json': '{}',
    'node_modules/dep-field/package.json': pkg({ name: 'dep-field', main: 'lib/index.js', browser: { './lib/node.js': './lib/web.js', './lib/none.js': false } }),
    'node_modules/dep-field/lib/index.js': `module.exports = require('./node.js')`,
    'node_modules/dep-field/lib/node.js': `module.exports = 'field-node'`,
    'node_modules/dep-field/lib/web.js': `module.exports = 'field-web'`,
    'node_modules/dep-main/package.json': pkg({ name: 'dep-main', main: './node.js', browser: 'web.js' }),
    'node_modules/dep-main/node.js': `module.exports = 'main-node'`,
    'node_modules/dep-main/web.js': `module.exports = 'main-web'`,
    'node_modules/@s/dep-path/package.json': pkg({ name: '@s/dep-path', exports: { '.': { browser: './index.browser.js', default: './index.js' } } }),
    'node_modules/@s/dep-path/index.js': `export default 'path-node'`,
    'node_modules/@s/dep-path/index.browser.js': `export default 'path-web'`,
    'node_modules/dep-same/package.json': pkg({ name: 'dep-same', main: 'index.js' }),
    'node_modules/dep-same/index.js': `module.exports = 'same'`,
    'node_modules/dep-node/package.json': pkg({ name: 'dep-node', main: 'index.js' }),
    'node_modules/dep-node/index.js': `module.exports = require('fs').existsSync`,
    'node_modules/json5/package.json': pkg({ name: 'json5', main: 'lib/index.js', browser: 'dist/index.js' }),
    'node_modules/json5/lib/index.js': `module.exports = 'json5-node'`,
    'node_modules/json5/dist/index.js': `module.exports = 'json5-web'`,
    'node_modules/debug/package.json': pkg({ name: 'debug', main: 'src/index.js', browser: './src/browser.js' }),
    'node_modules/debug/src/index.js': `module.exports = typeof window === 'undefined' ? require('./node.js') : require('./browser.js')`,
    'node_modules/debug/src/node.js': `module.exports = 'debug-node'`,
    'node_modules/debug/src/browser.js': `module.exports = 'debug-web'`,
    'node_modules/dep-bad/package.json': '{ not json',
    'node_modules/dep-bad/index.js': `module.exports = 'bad'`,

    's/field.mjs': `import fs from 'fs'\nimport a from 'dep-field'\nexport default () => [fs.existsSync('.'), a]\n`,
    's/all.mjs': `import path from 'node:path'\nimport a from 'dep-field'\nimport b from 'dep-main'\nimport c from '@s/dep-path'\nimport d from 'dep-same'\nexport default () => [path.sep, a, b, c, d]\n`,
    's/viaDep.mjs': `import f from 'dep-node'\nimport b from 'dep-main'\nexport default () => [f('.'), b]\n`,
    's/dynamic.mjs': `import b from 'dep-main'\nexport default async () => [(await import('http')).METHODS.length, b]\n`,
    's/web.mjs': `import a from 'dep-field'\nimport b from 'dep-main'\nexport default () => [a, b]\n`,
    's/nodeOnly.mjs': `import fs from 'fs'\nimport d from 'dep-same'\nexport default () => [fs.existsSync('.'), d]\n`,
    's/unused.mjs': `import fs from 'fs'\nimport c from '@s/dep-path'\nexport default () => fs.existsSync('.')\n`,
    's/known.mjs': `import fs from 'fs'\nimport j from 'json5'\nexport default () => [fs.existsSync('.'), j]\n`,
    's/both.mjs': `import fs from 'fs'\nimport d from 'debug/src/index.js'\nexport default () => [fs.existsSync('.'), d]\n`,
    's/debugWeb.mjs': `import fs from 'fs'\nimport d from 'debug'\nexport default () => [fs.existsSync('.'), d]\n`,
    's/util.mjs': `import e from 'util'\nimport b from 'dep-main'\nexport default () => [e.inspect(1), b]\n`,
    's/own.browser.mjs': `import fs from 'fs'\nexport default () => fs.existsSync('.')\n`,
    's/badPkg.mjs': `import fs from 'fs'\nimport d from '../node_modules/dep-bad/index.js'\nexport default () => [fs.existsSync('.'), d]\n`,
}

//run: 執行並收集主控台之輸出(rollup自己之警告亦收入, 以warning:起首者為本套件所印)
let run = async (fn) => {
    let [log, err, warn] = [console.log, console.error, console.warn]
    let lines = []
    console.log = (...a) => lines.push(a.join(' '))
    console.error = () => {}
    console.warn = () => {}
    try {
        let v = await fn()
        return { v, warns: lines.filter((s) => s.startsWith('warning: ')), last: lines[lines.length - 1] }
    }
    finally {
        [console.log, console.error, console.warn] = [log, err, warn]
    }
}
let fdS = path.join(root, 's')
let build = (fn, opt = {}) => run(() => rollupFile({ fn, fdSrc: fdS, format: 'es', bMinify: false, bLog: false, ...opt }))
let MSG = (file, mods, deps) => `warning: [${file}] imports Node built-in module(s) ${mods}, but opt.runin is not given (default 'browser'), so it contains the browser version of: ${deps}; a package running on Node should give opt.runin 'nodejs', and a package only running in browsers can give 'browser' to stop this warning`


describe('未給runin之Node產物含依賴之瀏覽器替代檔時警告(規則帳本R43)', function() {

    this.timeout(180000)

    before(function() {
        fs.rmSync(root, { recursive: true, force: true })
        for (let [k, v] of Object.entries(files)) {
            fs.mkdirSync(path.dirname(path.join(root, k)), { recursive: true })
            fs.writeFileSync(path.join(root, k), v)
        }
    })

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    it('列出全部被換檔之依賴(欄位為物件或字串、檔名含browser、有範圍之套件名)各一次, 沒有替代檔者不列', async function() {
        let r = await build('all.mjs')
        assert.deepEqual(r.warns, [MSG('all.mjs', 'node:path', '@s/dep-path, dep-field, dep-main')])
        assert.match(r.v, /field-web/)
    })

    it('內建模組由依賴匯入、或以動態import()匯入者亦警告', async function() {
        assert.deepEqual((await build('viaDep.mjs')).warns, [MSG('viaDep.mjs', 'fs', 'dep-main')])
        assert.deepEqual((await build('dynamic.mjs')).warns, [MSG('dynamic.mjs', 'http', 'dep-main')])
    })

    it('沒有內建模組、沒有替代檔、替代檔未進產物、只引用瀏覽器亦有同名套件者(util)、本專案自己之檔名含browser: 不警告', async function() {
        for (let fn of ['web.mjs', 'nodeOnly.mjs', 'unused.mjs', 'util.mjs', 'own.browser.mjs']) {
            assert.deepEqual((await build(fn)).warns, [], fn)
        }
    })

    it('兩版內容相同之依賴、兩版皆在產物內而執行時擇一之依賴不列; 只含其瀏覽器版者照列', async function() {
        assert.deepEqual((await build('known.mjs')).warns, [])
        let r = await build('both.mjs')
        assert.ok(r.v.includes('debug-node') && r.v.includes('debug-web'))
        assert.deepEqual(r.warns, [])
        assert.deepEqual((await build('debugWeb.mjs')).warns, [MSG('debugWeb.mjs', 'fs', 'debug')])
    })

    it('已給runin者不警告(browser亦然); 給了而無效者改用預設, 仍警告; bNodePolyfill者不警告', async function() {
        assert.deepEqual((await build('field.mjs', { runin: 'browser' })).warns, [])
        let r = await build('field.mjs', { runin: 'nodejs' })
        assert.deepEqual(r.warns, [])
        assert.match(r.v, /field-node/)
        for (let runin of [undefined, null, 'node']) {
            assert.deepEqual((await build('field.mjs', { runin })).warns, [MSG('field.mjs', 'fs', 'dep-field')], String(runin))
        }
        assert.deepEqual((await build('field.mjs', { bNodePolyfill: true, external: ['fs'] })).warns, [])
    })

    it('依賴之package.json無法解析者不影響建置', async function() {
        let r = await build('badPkg.mjs')
        assert.match(r.v, /'bad'/)
        assert.deepEqual(r.warns, [])
    })

    it('genBrowserWarning: 不須警告者回傳空字串; 沒有程式碼進入產物之依賴檔不算', function() {
        let id = path.join(root, 'node_modules/dep-main/web.js')
        let f = (imports, renderedLength) => genBrowserWarning({ imports, dynamicImports: [], modules: { [id]: { renderedLength } } }, 'x')
        assert.equal(f([], 10), '')
        assert.equal(f(['fs'], 0), '')
        assert.equal(f(['fs'], 1), MSG('x', 'fs', 'dep-main'))
    })

    it('只警告: 產物與給runin為browser者相同;寫檔模式於寫出後才印, 逐檔各一則; rollupCode亦同', async function() {
        let a = await build('field.mjs')
        let b = await build('field.mjs', { runin: 'browser' })
        assert.equal(a.v, b.v)

        let fdTar = path.join(root, 'out')
        let r = await run(() => rollupFiles({ fns: ['field.mjs', 'web.mjs', 'viaDep.mjs'], fdSrc: fdS, fdTar, format: 'es' }))
        assert.deepEqual(r.v, ['finish', 'finish', 'finish'])
        assert.deepEqual(r.warns, [MSG('field.es.mjs', 'fs', 'dep-field'), MSG('viaDep.es.mjs', 'fs', 'dep-main')])
        assert.equal(r.last, r.warns[1]) //在該檔之output之後
        assert.deepEqual(fs.readdirSync(fdTar).filter((s) => s.endsWith('.mjs')).sort(), ['field.es.mjs', 'viaDep.es.mjs', 'web.es.mjs'])

        let code = `import fs from 'fs'\nimport a from ${JSON.stringify(path.join(root, 'node_modules/dep-main/web.js').split(path.sep).join('/'))}\nexport default () => [fs.existsSync('.'), a]\n`
        let o = { name: 'myMod', formatOut: 'es', bLog: false }
        assert.deepEqual((await run(() => rollupCode(code, o))).warns, [MSG('myMod', 'fs', 'dep-main')])
        assert.deepEqual((await run(() => rollupCode(code, { ...o, runin: 'browser' }))).warns, [])
    })

})


describe('bNodePolyfill之注入範圍(規則帳本R30)', function() {

    let fd = path.join(path.resolve('./'), 'AbcDir')
    let code = 'export default process.env.X'
    let hit = (cwd, id) => rollupNodePolyfills(cwd).transform.call({ parse: () => ({ type: 'Program', body: [] }), warn: () => {} }, code, id) !== null
    let id = path.join(fd, 'node_modules', 'pkg', 'index.js')

    it('工作目錄之node_modules內之.js在範圍內; 他處、同名起首之他資料夾、非.js不在', function() {
        assert.equal(hit(fd, id), true)
        assert.equal(hit(fd, path.join(fd, 'src', 'index.js')), false)
        assert.equal(hit(fd, path.join(fd, 'node_modules2', 'pkg', 'index.js')), false)
        assert.equal(hit(fd, path.join(fd, 'node_modules', 'pkg', 'index.mjs')), false)
        assert.equal(hit(fd, `\0${id}`), false)
    })

    it('以/分隔之路徑(他外掛所給之模組位置)同樣在範圍內', function() {
        assert.equal(hit(fd, id.split(path.sep).join('/')), true)
        assert.equal(hit(fd, path.join(fd, 'src', 'index.js').split(path.sep).join('/')), false)
    })

    it('路徑只差大小寫(磁碟代號、資料夾): win32視為同一資料夾, 其餘平台為不同資料夾', function() {
        assert.equal(hit(fd.toLowerCase(), id), win)
        assert.equal(hit(fd, id.replace('AbcDir', 'ABCDIR')), win)
        assert.equal(hit(fd, `${id[0].toLowerCase()}${id.slice(1)}`), true)
        assert.equal(hit(`${fd[0].toLowerCase()}${fd.slice(1)}`, id), true)
    })

})
