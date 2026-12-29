import fs from 'fs'
import path from 'path'
import assert from 'assert/strict'
import { fileURLToPath, pathToFileURL } from 'url'
import childRun from './tools/childRun.mjs'


//規格:
//①(規則帳本R41)rollupParfor內附之執行碼一律取自本套件自己之位置, 不看工作目錄: 工作目錄另有同名檔、或未安裝本套件者, 產物皆可用
//②(規則帳本R41)external、globals於合併層同樣有效(與內建之worker_threads合併), 未給者除worker_threads外無其他外部引用;
//  RegExp只比對引用之寫法, 不比中內附執行碼之檔案位置


let root = path.resolve('./test/_tmp/parforBundle')
let fdSrc = fileURLToPath(new URL('../src', import.meta.url))
let seq = 0

let mk = (files = {}) => {
    let dir = path.join(root, `c${++seq}`)
    for (let [k, v] of Object.entries({ 'package.json': '{}', 'core.mjs': 'export default (x) => x * 2\n', ...files })) {
        fs.mkdirSync(path.dirname(path.join(dir, k)), { recursive: true })
        fs.writeFileSync(path.join(dir, k), v)
    }
    return dir
}

//build: 以dir為工作目錄之子行程建置, fd為本套件src之位置, opt為程式碼字串(可含RegExp), 回傳產物內容
let build = (dir, opt = '{}', fd = fdSrc, fn = 'batch.js') => {
    let r = childRun(`
        let f = (await import(process.argv[1])).default
        await f({ name: 'batch', fpSrc: './core.mjs', fpTar: './${fn}', runin: 'nodejs', formatOut: 'umd', bMinify: false, bLog: false, ...(${opt}) })
    `, [pathToFileURL(path.join(fd, 'rollupParfor.mjs')).href], { cwd: dir })
    assert.deepEqual([r.status, r.timedOut], [0, false], r.stderr.slice(-1500))
    return fs.readFileSync(path.join(dir, fn), 'utf8')
}

//exec: 於子行程載入產物並執行, 回傳結果
let exec = (dir, fn = 'batch.js') => {
    let r = childRun(`
        let m = await import(process.argv[1])
        let f = m.default
        let calls = []
        let v = await f([1, 2, 3], { returnResult: true, cb: (r, k) => calls.push([k, r]) })
        console.log(JSON.stringify({ v, calls: calls.length }))
    `, [pathToFileURL(path.join(dir, fn)).href], { cwd: dir })
    assert.deepEqual([r.status, r.timedOut], [0, false], r.stderr.slice(-1500))
    return JSON.parse(r.stdout)
}
let WANT = { v: [2, 4, 6], calls: 3 }

//refs: 產物之外部引用(umd以require、es以from), 排除字串內之inner(base64)與成員呼叫(內附lodash偵測環境用之x.require('util'), x恆為false)
let refs = (c) => [...new Set([...c.matchAll(/(?<![\w$.])require\((['"])([^'"]+)\1\)|^\s*(?:import|export)\b[^'"\n]*(['"])([^'"\n]+)\3/gm)].map((m) => m[2] ?? m[4]))].sort()

//inner: 產物內以base64存放之worker程式碼(runin為nodejs者一份), 其外部引用須另行檢查: 引用建置機路徑者於建置機上照樣可執行
let inner = (c) => {
    let ms = [...c.matchAll(/(["'`])([A-Za-z0-9+/=]{2000,})\1/g)]
    assert.equal(ms.length, 1)
    return Buffer.from(ms[0][2], 'base64').toString('utf8')
}


describe('rollupParfor: 內附執行碼之位置與合併層之external(規則帳本R41)', function() {

    this.timeout(180000)

    let plain = ''

    before(function() {
        fs.rmSync(root, { recursive: true, force: true })
    })

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    it('工作目錄未安裝本套件: 可建置, 結果正確; 只引用worker_threads', function() {
        let dir = mk()
        plain = build(dir)
        assert.deepEqual(exec(dir), WANT)
        assert.deepEqual(refs(plain), ['worker_threads'])
    })

    it('工作目錄之src內另有同名檔: 不採用, 產物與沒有該檔者相同', function() {
        let other = `throw new Error('other file')\n`
        let dir = mk({ 'src/wpf.umd.js': other, 'src/wpf_pmSeries.umd.js': other })
        let c = build(dir)
        assert.deepEqual(exec(dir), WANT)
        assert.equal(c.includes('other file'), false)
        let strip = (s) => s.replace(/temp[A-Za-z0-9]{32}/gi, 'temp') //未壓縮者之變數名含暫存檔之隨機id
        assert.ok(strip(c) === strip(plain))
        assert.ok(plain.length > 50000)
    })

    it('安裝於工作目錄之node_modules者: 建置與結果相同; 路徑含空白、$與單引號者亦同', function() {
        for (let sub of ['', `a b$&'c`]) {
            let dir = path.join(mk(), sub)
            fs.mkdirSync(dir, { recursive: true })
            fs.writeFileSync(path.join(dir, 'package.json'), '{}')
            fs.writeFileSync(path.join(dir, 'core.mjs'), 'export default (x) => x * 2\n')
            let fdInst = path.join(dir, 'node_modules/w-package-tools')
            fs.cpSync(fdSrc, path.join(fdInst, 'src'), { recursive: true })
            fs.writeFileSync(path.join(fdInst, 'package.json'), '{ "name": "w-package-tools", "version": "0.0.0" }')
            for (let opt of ['{}', '{ external: [/node_modules/] }']) {
                let c = build(dir, opt, path.join(fdInst, 'src'))
                assert.deepEqual(exec(dir), WANT, sub + opt)
                assert.deepEqual([refs(c), refs(inner(c))], [['worker_threads'], ['worker_threads']], sub + opt)
            }
        }
    })

    it('external列出之套件於合併層亦不打包: es為匯入、umd為require與globals所給之全域變數; 內建之worker_threads仍在', function() {
        let dir = mk()
        let c = build(dir, `{ formatOut: 'es', external: ['eventemitter3'] }`, fdSrc, 'batch.mjs')
        assert.deepEqual(refs(c), ['eventemitter3', 'worker_threads'])
        assert.deepEqual(exec(dir, 'batch.mjs'), WANT)

        c = build(dir, `{ external: ['eventemitter3'], globals: { eventemitter3: 'TheEmitter' } }`)
        assert.deepEqual(refs(c), ['eventemitter3', 'worker_threads'])
        assert.deepEqual(exec(dir), WANT)
        let head = c.slice(0, 1200)
        assert.match(head, /\bglobal\.TheEmitter\b/)
        assert.match(head, /\bglobal\.worker_threads\b/)
    })

    it('external給RegExp: 比中引用寫法者不打包; 比中內附執行碼或暫存檔之位置者不生效, 產物不含建置時之路徑', function() {
        let dir = mk()
        let c = build(dir, `{ external: [/^eventemitter3$/] }`)
        assert.deepEqual(refs(c), ['eventemitter3', 'worker_threads'])
        assert.deepEqual(exec(dir), WANT)

        c = build(dir, `{ external: [/wpf|-tar\\\\.|[\\\\/]src[\\\\/]/] }`) //-tar.為合併層所引用之暫存檔名
        assert.deepEqual([refs(c), refs(inner(c))], [['worker_threads'], ['worker_threads']])
        assert.deepEqual(exec(dir), WANT)
    })

    it('external、globals給了而非陣列、物件: 視為未給', function() {
        let dir = mk()
        let c = build(dir, `{ external: 'eventemitter3', globals: 'x' }`)
        assert.deepEqual(refs(c), ['worker_threads'])
        assert.deepEqual(exec(dir), WANT)
    })

})
