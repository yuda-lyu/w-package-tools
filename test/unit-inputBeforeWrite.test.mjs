import fs from 'fs'
import path from 'path'
import vm from 'vm'
import assert from 'assert/strict'
import childRun from './tools/childRun.mjs'
import getReadme from '../src/getReadme.mjs'
import rollupCode from '../src/rollupCode.mjs'
import rollupFile from '../src/rollupFile.mjs'
import rollupFiles from '../src/rollupFiles.mjs'
import rollupVueToHtml from '../src/rollupVueToHtml.mjs'
import rollupWorkerCore from '../src/rollupWorkerCore.mjs'


//規格:
//①(規則帳本R39)全部輸入檢測先於清空、建立資料夾: 輸入無效時輸出夾內既有之檔不變, 不存在之輸出夾不建立
//②(規則帳本R39)來源檔(依實際位置, 連結解開後)位於將清空之輸出夾內即拒, 不清空
//③(規則帳本R33)rollupCode之name只作模組名: 不可作檔名之字元不影響建置; formatIn非英數字串視為未給
//④rollupWorkerCore之keepFnames、mangleReserved內外層皆套用
//⑤getReadme之lines不論CRLF或LF皆逐列切分


let root = path.resolve('./test/_tmp/inputBeforeWrite')
let win = process.platform === 'win32'
let seq = 0

let put = (dir, files) => {
    for (let [k, v] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, k)), { recursive: true })
        fs.writeFileSync(path.join(dir, k), v)
    }
}
let mk = (files) => {
    let dir = path.join(root, `c${++seq}`)
    put(dir, files)
    return dir
}
let snap = (dir) => Object.fromEntries(fs.readdirSync(dir, { recursive: true }).map(String).sort().map((n) => [n.replaceAll('\\', '/'), fs.statSync(path.join(dir, n)).isFile() ? fs.readFileSync(path.join(dir, n), 'utf8') : null]))
let rejOf = (pm) => pm.then((v) => ({ ok: true, v }), (e) => ({ ok: false, code: e.code, msg: e.message, fpSrc: e.fpSrc }))


describe('全部輸入檢測先於清空與建立資料夾(規則帳本R39)', function() {

    this.timeout(180000)

    let src = { 's/a.mjs': 'export default () => 1\n', 's/b.mjs': 'export default () => 2\n', 'out/keep.txt': 'k' }

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    it('rollupFiles: fns無效(空字串、非字串、含NUL、空容器)即拒, 輸出夾內既有之檔不變; 回傳程式碼模式亦拒', async function() {
        let dir = mk(src)
        let before = snap(dir)
        let bads = ['', '\0', 123, null, undefined, [], {}, [''], [123], [null], ['a.mjs', ''], ['a.mjs', '\0'], { a: 123 }, { a: 'a.mjs', b: '' }]
        for (let fns of bads) {
            for (let fdTar of [path.join(dir, 'out'), null]) {
                let r = await rejOf(rollupFiles({ fns, fdSrc: path.join(dir, 's'), fdTar, bLog: false }))
                assert.deepEqual(r, { ok: false, code: 'WPT_INVALID_FNS', msg: 'invalid opt.fns: need a file name string or an array of file name strings', fpSrc: undefined }, JSON.stringify([fns, fdTar === null]))
            }
        }
        assert.deepEqual(snap(dir), before)
    })

    it('rollupFiles: 來源夾、任一來源檔不存在即拒, 輸出夾內既有之檔不變; 訊息與碼同rollupFile', async function() {
        let dir = mk(src)
        let before = snap(dir)
        let fdTar = path.join(dir, 'out')
        let rows = [
            [{ fns: ['a.mjs', 'none.mjs'], fdSrc: path.join(dir, 's') }, { code: 'WPT_INVALID_FPSRC', msg: 'invalid opt.fn: must be an existing file in opt.fdSrc', fpSrc: path.join(dir, 's/none.mjs') }],
            [{ fns: 'a.mjs', fdSrc: path.join(dir, 'none') }, { code: 'WPT_INVALID_FDSRC', msg: `invalid opt.fdSrc[${path.join(dir, 'none')}]: not a folder`, fpSrc: undefined }],
            [{ fns: 'a.mjs', fpSrc: path.join(dir, 'none.mjs') }, { code: 'WPT_INVALID_FPSRC', msg: 'invalid opt.fpSrc: must be an existing file', fpSrc: path.join(dir, 'none.mjs') }],
        ]
        for (let [o, want] of rows) {
            assert.deepEqual(await rejOf(rollupFiles({ ...o, fdTar, bLog: false })), { ok: false, ...want })
            assert.deepEqual(await rejOf(rollupFile({ ...o, fn: Array.isArray(o.fns) ? 'none.mjs' : o.fns, bLog: false })), { ok: false, ...want })
        }
        assert.deepEqual(snap(dir), before)
    })

    it('rollupFiles: 來源檔位於輸出夾內(同一夾、輸出夾為其上層、經連結、大小寫不同)即拒, 不清空', async function() {
        let dir = mk({ ...src, 'out/sub/a.mjs': 'export default () => 1\n' })
        fs.symlinkSync(path.join(dir, 'out'), path.join(dir, 'lnkSrc'), 'junction') //fdSrc本身為連結者不收(WPT_INVALID_FDSRC), 其上層可為連結
        try {
            let before = snap(dir)
            let rows = [
                [path.join(dir, 'out/sub'), path.join(dir, 'out/sub')],
                [path.join(dir, 'out/sub'), path.join(dir, 'out')],
                [path.join(dir, 'lnkSrc/sub'), path.join(dir, 'out')],
            ]
            if (win) {
                rows.push([path.join(dir, 'out/sub'), path.join(dir, 'OUT')])
            }
            for (let [fdSrc, fdTar] of rows) {
                let r = await rejOf(rollupFiles({ fns: 'a.mjs', fdSrc, fdTar, bLog: false }))
                assert.deepEqual(r, { ok: false, code: 'WPT_CLEAN_FOLDER', msg: `can not clean folder[${fdTar}]: source file[${path.join(fdSrc, 'a.mjs')}] is inside it`, fpSrc: undefined })
            }
            assert.deepEqual(snap(dir), before)
        }
        finally {
            fs.rmdirSync(path.join(dir, 'lnkSrc'))
        }
    })

    it('rollupFiles: 輸出夾位於來源夾內而不含來源檔者為有效用法(預設fdSrc為./、輸出至./dist), 照常清空後產出; 物件容器照常', async function() {
        let dir = mk({ ...src, 's/dist/old.txt': 'o' })
        assert.deepEqual(await rollupFiles({ fns: { x: 'a.mjs' }, fdSrc: path.join(dir, 's'), fdTar: path.join(dir, 's/dist'), bSourcemap: false, bLog: false }), ['finish'])
        assert.deepEqual(fs.readdirSync(path.join(dir, 's/dist')), ['a.umd.js'])
    })

    it('工作目錄本身為連結而未給fdSrc: rollupFile、rollupFiles照常(不因工作目錄為連結而視為無效)', function() {
        let dir = mk({ 'real/package.json': '{"name":"w-x","version":"1.0.0"}', 'real/s/a.mjs': 'export default () => 1\n' })
        fs.symlinkSync(path.join(dir, 'real'), path.join(dir, 'lnk'), 'junction')
        try {
            let r = childRun(`
let [f, fs] = [(await import(process.argv[1])).default, (await import(process.argv[2])).default]
let rs = [await f({ fn: 's/a.mjs', fdTar: './o1', bLog: false }), await fs({ fns: 's/a.mjs', fdTar: './o2', bLog: false })]
process.stdout.write('__JSON__' + JSON.stringify(rs))
`, ['rollupFile.mjs', 'rollupFiles.mjs'].map((s) => new URL(`../src/${s}`, import.meta.url).href), { cwd: path.join(dir, 'lnk') })
            assert.equal(r.status, 0, r.stderr.slice(0, 2000))
            assert.deepEqual(JSON.parse(r.stdout.split('__JSON__')[1]), ['finish', ['finish']])
            assert.deepEqual(Object.keys(snap(path.join(dir, 'real'))).filter((s) => /^o\d\//.test(s)), ['o1/a.umd.js', 'o1/a.umd.js.map', 'o2/a.umd.js', 'o2/a.umd.js.map'])
        }
        finally {
            fs.rmdirSync(path.join(dir, 'lnk'))
        }
    })

    it('rollupVueToHtml: 來源檔位於輸出夾內即拒, 不清空', async function() {
        let dir = mk({ 'out/App.vue': '<template>\n    <div>1</div>\n</template>\n', 'out/keep.txt': 'k' })
        let before = snap(dir)
        let r = await rejOf(rollupVueToHtml(path.join(dir, 'out/App.vue'), path.join(dir, 'out/app.html')))
        assert.deepEqual([r.ok, r.code], [false, 'WPT_CLEAN_FOLDER'])
        assert.deepEqual(snap(dir), before)
    })

    it('rollupFile: 輸入無效(fdSrc、fn、fpSrc)或hookNameDist拋錯時不建立輸出夾; 有效時建立(含多層)', async function() {
        let dir = mk(src)
        let fdTar = path.join(dir, 'new/deep')
        let base = { fn: 'a.mjs', fdSrc: path.join(dir, 's'), fdTar, bSourcemap: false, bLog: false }
        let hook = () => {
            throw new Error('hook-boom')
        }
        let codes = []
        for (let o of [{ fdSrc: path.join(dir, 'none') }, { fn: 'none.mjs' }, { fn: 5 }, { fpSrc: path.join(dir, 'none.mjs') }, { hookNameDist: hook }]) {
            let r = await rejOf(rollupFile({ ...base, ...o }))
            codes.push(r.code || r.msg)
            assert.equal(fs.existsSync(path.join(dir, 'new')), false, codes.at(-1))
        }
        assert.deepEqual(codes, ['WPT_INVALID_FDSRC', 'WPT_INVALID_FPSRC', 'WPT_INVALID_FPSRC', 'WPT_INVALID_FPSRC', 'hook-boom'])
        assert.equal(await rollupFile(base), 'finish')
        assert.deepEqual(fs.readdirSync(fdTar), ['a.umd.js'])
    })

})


describe('rollupCode之name與formatIn(規則帳本R33)', function() {

    this.timeout(180000)

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    //names: 模組名 → umd之全域取值路徑(含不可作檔名之字元、含點、過長者)
    let long = 'n'.repeat(300)
    let names = { 'demo': ['demo'], '@s/p': ['@s/p'], 'a/b': ['a/b'], 'a\\b': ['a\\b'], 'a:b': ['a:b'], '../up': null, 'a*?"<>|b': ['a*?"<>|b'], 'a\tb': ['a\tb'], 'ns.mod': ['ns', 'mod'], [long]: [long] }

    it('name含不可作檔名之字元或過長: 照常建置, umd以原名稱掛載, 工作目錄(及其上層)不留任何檔', function() {
        let dir = mk({ 'w/package.json': '{"name":"w-x","version":"1.0.0"}' })
        let r = childRun(`
let f = (await import(process.argv[1])).default
let res = {}
for (let name of JSON.parse(process.argv[2])) {
    res[name] = await f('export default () => 7', { name, bLog: false }).then((v) => v, (e) => 'ERR ' + e.code + ' ' + e.message)
}
process.stdout.write('__JSON__' + JSON.stringify(res))
`, [new URL('../src/rollupCode.mjs', import.meta.url).href, JSON.stringify(Object.keys(names))], { cwd: path.join(dir, 'w') })
        assert.equal(r.status, 0, r.stderr.slice(0, 2000))
        let res = JSON.parse(r.stdout.split('__JSON__')[1])
        for (let [name, keys] of Object.entries(names)) {
            assert.equal(res[name].startsWith('ERR '), false, `${name.slice(0, 20)}: ${res[name].slice(0, 200)}`)
            if (keys !== null) {
                let ctx = vm.createContext({})
                vm.runInContext(res[name], ctx)
                assert.equal(keys.reduce((o, k) => o[k], vm.runInContext('this', ctx))(), 7, name.slice(0, 20))
            }
        }
        assert.deepEqual(Object.keys(snap(dir)), ['w', 'w/package.json'])
    })

    it('暫存檔名: 由每次不同之亂數、name(不可作檔名之字元代以_、至多64字)與formatIn組成, 位於工作目錄', function() {
        let dir = mk({ 'package.json': '{"name":"w-x","version":"1.0.0"}' })
        let r = childRun(`
let fs = (await import('fs')).default
let path = (await import('path')).default
let f = (await import(process.argv[1])).default
let fps = []
let ori = fs.writeFileSync
fs.writeFileSync = (fp, ...args) => {
    fps.push([path.relative(process.cwd(), path.dirname(fp)), path.basename(fp)])
    return ori(fp, ...args)
}
for (let [name, formatIn] of [['甲a/b:c.d-1', undefined], ['x' + 'n'.repeat(80), 'mjs'], ['demo', 'js'], ['demo', 'js']]) {
    await f('export default () => 7', { name, formatIn, bLog: false })
}
process.stdout.write('__JSON__' + JSON.stringify(fps))
`, [new URL('../src/rollupCode.mjs', import.meta.url).href], { cwd: dir })
        assert.equal(r.status, 0, r.stderr.slice(0, 2000))
        let fps = JSON.parse(r.stdout.split('__JSON__')[1])
        let ms = fps.map(([, n]) => /^temp-([A-Za-z0-9]{16,})-(.+)$/.exec(n))
        assert.ok(ms.every((m) => m !== null), JSON.stringify(fps))
        assert.deepEqual(ms.map((m) => m[2]), ['甲a_b_c.d-1.js', `x${'n'.repeat(63)}.mjs`, 'demo.js', 'demo.js'])
        assert.deepEqual([new Set(ms.map((m) => m[1])).size, fps.map(([d]) => d)], [4, ['', '', '', '']])
    })

    it('formatIn非英數字串視為未給(預設js), 不留任何檔; 既有可用者(mjs、json等副檔名)照常', async function() {
        let dir = mk({ 'package.json': '{"name":"w-x","version":"1.0.0"}' })
        let r = childRun(`
let f = (await import(process.argv[1])).default
let res = []
for (let formatIn of [undefined, null, '', 'js', 'mjs', 'a/b', 'a:b', '../x', 5, {}, [], true]) {
    res.push(await f('export default () => 7', { name: 'x', formatIn, bLog: false }).then((v) => v, (e) => 'ERR ' + e.code + ' ' + e.message))
}
res.push(await f('[123456]', { name: 'x', formatIn: 'json', bLog: false }).then((v) => v, (e) => 'ERR ' + e.code + ' ' + e.message))
process.stdout.write('__JSON__' + JSON.stringify(res))
`, [new URL('../src/rollupCode.mjs', import.meta.url).href], { cwd: dir })
        assert.equal(r.status, 0, r.stderr.slice(0, 2000))
        let res = JSON.parse(r.stdout.split('__JSON__')[1])
        let json = res.pop()
        assert.deepEqual([...new Set(res)], [res[0]])
        assert.equal(res[0].startsWith('ERR '), false, res[0])
        assert.equal(json.startsWith('ERR '), false, json)
        assert.match(json, /\[123456\]/)
        assert.deepEqual(Object.keys(snap(dir)), ['package.json'])
    })

})


describe('rollupWorkerCore之keepFnames與mangleReserved', function() {

    this.timeout(180000)

    let dir

    before(function() {
        dir = mk({ 's/a.mjs': 'function innerUserFunction(x) {\n    return x + 1\n}\nexport default async function fun(x) {\n    return innerUserFunction(x)\n}\n' })
    })

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    //outer之函數名與變數名: 取自外層包裝之範本(wrapWorker), 壓縮後預設改名
    let build = (o) => rollupWorkerCore({ name: 'demo', type: 'function', fpSrc: path.join(dir, 's/a.mjs'), bReturnCode: true, runin: 'nodejs', formatOut: 'es', bLog: false, ...o })
    let hasOuter = (c) => c.includes('wrapWorker')

    it('keepFnames為true時外層之函數名亦保留; 未給或false時不保留, 兩者相同', async function() {
        let c0 = await build({})
        assert.equal(hasOuter(c0), false)
        assert.equal(await build({ keepFnames: false }), c0)
        assert.equal(hasOuter(await build({ keepFnames: true })), true)
    })

    it('mangleReserved所列名稱於外層亦保留; 未給或空陣列時相同', async function() {
        let c0 = await build({})
        assert.equal(await build({ mangleReserved: [] }), c0)
        assert.equal(hasOuter(await build({ mangleReserved: ['wrapWorker'] })), true)
    })

})


describe('getReadme之lines與README之範例', function() {

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    it('CRLF、LF與混用之檔皆逐列切分, 列內不含行尾字元; content為原文', function() {
        let dir = mk({ 'crlf.md': 'a\r\nb\r\n\r\nc', 'lf.md': 'a\nb\n\nc', 'mix.md': 'a\r\nb\n\r\nc', 'one.md': 'a', 'empty.md': '' })
        for (let n of ['crlf.md', 'lf.md', 'mix.md']) {
            let r = getReadme(path.join(dir, n))
            assert.deepEqual(r.lines, ['a', 'b', '', 'c'], n)
            assert.equal(r.content, fs.readFileSync(path.join(dir, n), 'utf8'))
        }
        assert.deepEqual([getReadme(path.join(dir, 'one.md')).lines, getReadme(path.join(dir, 'empty.md')).lines], [['a'], ['']])
    })

    it('README之安裝範例: rollupCode之呼叫帶第一引數codeSrc, 依所寫之引數形式可執行', async function() {
        let c = fs.readFileSync('./README.md', 'utf8')
        let m = /^rollupCode\((.*?)\)(?: \/\/.*)?$/m.exec(c)
        assert.equal(m && m[1], 'codeSrc, {...}')
        let code = await rollupCode('export default 1', { name: 'demo', bLog: false })
        assert.ok(code.includes('demo'))
    })

    it('rollupParfor之JSDoc與README所列選項與實作一致: 只列function, 不列被覆寫或不採用之選項', function() {
        let c = fs.readFileSync('./src/rollupParfor.mjs', 'utf8')
        let keys = [...c.matchAll(/^ \* @param \{\w+\} \[?opt\.(\w+)/gm)].map((m) => m[1])
        for (let k of ['funNames', 'nameDistType', 'hookNameDist', 'execFunctionByInstance', 'execObjectFunsByInstance']) {
            assert.equal(keys.includes(k), false, k)
        }
        assert.match(c, /@param \{String\} \[opt\.type='function'\]/)
        let row = fs.readFileSync('./README.md', 'utf8').split(/\r?\n/).find((s) => s.startsWith('| rollupParfor |'))
        assert.deepEqual([...row.matchAll(/opt\.(\w+)/g)].map((m) => m[1]), keys)
    })

})
