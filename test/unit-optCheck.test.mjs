import path from 'path'
import fs from 'fs'
import util from 'util'
import assert from 'assert'
import { spawnSync } from 'child_process'
import { pathToFileURL } from 'url'
import w from '../src/wsemip.umd.js'
import addVersion from '../src/addVersion.mjs'
import extractHtml from '../src/extractHtml.mjs'
import genDocsDist from '../src/genDocsDist.mjs'
import genDocsExams from '../src/genDocsExams.mjs'
import parfor from '../src/parfor.mjs'
import rollupCode from '../src/rollupCode.mjs'
import rollupFile from '../src/rollupFile.mjs'
import rollupFiles from '../src/rollupFiles.mjs'
import rollupParfor from '../src/rollupParfor.mjs'
import rollupVueToHtml from '../src/rollupVueToHtml.mjs'
import rollupWorker from '../src/rollupWorker.mjs'
import rollupWorkerCore from '../src/rollupWorkerCore.mjs'


//規格(規則帳本R33; dspec〈輸入參數之檢測機制〉V4、V5、V11、V17、V19、V20):
//①公開入口之opt: undefined、null視為未給; 給了而非一般物件(陣列、函數、類別實例、Map、字串、數字、布林)或不可讀: 有嚴格鍵之入口即拒(同步函數拋出、非同步函數reject), 訊息固定不含傳入之值, 先於任何寫入; 沒有嚴格鍵之入口(parfor、rollupVueToHtml)視為未給
//②只讀自有屬性, 每鍵只取一次; 讀取拋錯之鍵視為未給, 但決定寫入、清空位置之鍵(fdTar、fpTar、fpHtml、fdTarDist)給了而無效或讀取拋錯即拒, 先於任何讀寫與清空
//③鍵值null與undefined皆取預設(不得內插成字串null)
//④addVersion: 版本非三段非負整數即拋錯且不寫檔
//⑤必須參數無效之訊息寫明應為何種, 不含傳入之值(V19、V20)


let fdTmp = path.resolve('./test/_tmp/optCheck')
let fdSrc = path.resolve(fdTmp, 'src')
let fdKeep = path.resolve(fdTmp, 'keep')
let fpFun = path.resolve(fdSrc, 'fun.mjs')
let fpVue = path.resolve(fdSrc, 'App.vue')
let fpWk = path.resolve(fdSrc, 'wk.mjs')
let fpPks = path.resolve(fdSrc, 'package.json')
let posix = (p) => p.replace(/\\/g, '/')

//CANARY: 夾在無效輸入內之標記字串, 訊息與錯誤物件之檢視文字皆不得出現(V20)
const CANARY = 'CANARY-PT1494'

const MSG = 'invalid opt: must be a readable object'

//resultOf: 執行並回傳{ sync, ok, v, e }; sync為是否同步拋出
let resultOf = async (fn) => {
    let pm
    try {
        pm = fn()
    }
    catch (e) {
        return { sync: true, ok: false, e }
    }
    try {
        return { sync: false, ok: true, v: await pm }
    }
    catch (e) {
        return { sync: false, ok: false, e }
    }
}

//quiet: 執行期間收集console輸出
let quiet = async (fn) => {
    let lines = []
    let ori = {}
    for (let k of ['log', 'warn', 'error']) {
        ori[k] = console[k]
        console[k] = (...a) => lines.push(util.format(...a))
    }
    try {
        return { r: await fn(), lines }
    }
    finally {
        Object.assign(console, ori)
    }
}

//snap: 資料夾內全部檔案(相對路徑與內容)
let snap = (fd) => {
    if (!fs.existsSync(fd)) {
        return null
    }
    return fs.readdirSync(fd, { recursive: true }).map(String).sort().map((n) => {
        let fp = path.join(fd, n)
        return [posix(n), fs.statSync(fp).isFile() ? fs.readFileSync(fp, 'utf8') : null]
    })
}

let nOut = 0
let newOut = () => {
    nOut++
    let fd = path.resolve(fdTmp, `out${nOut}`)
    fs.mkdirSync(fd, { recursive: true })
    return fd
}

//entries: 全部公開入口; cfg(fd)為可成功執行之設定(fd為輸出夾), call(opt, fd)為呼叫, out(v, fd)為可比較之結果, sync為同步函數, code為拒絕之碼, loose為沒有嚴格鍵之入口(給了而無效之opt視為未給)
let entries = [
    {
        name: 'rollupFile',
        cfg: () => ({ fn: 'fun.mjs', fdSrc, format: 'es', runin: 'nodejs', bBanner: false, bMinify: true, bLog: false }),
        call: (o) => rollupFile(o),
    },
    {
        name: 'rollupFiles',
        cfg: (fd) => ({ fns: ['fun.mjs'], fdSrc, fdTar: fd, format: 'es', runin: 'nodejs', bBanner: false, bMinify: true, bLog: false }),
        call: (o) => rollupFiles(o),
        out: (v, fd) => snap(fd),
    },
    {
        name: 'rollupCode',
        cfg: () => ({ name: 'x', formatIn: 'mjs', formatOut: 'es', runin: 'nodejs', bMinify: true, bLog: false }),
        call: (o) => rollupCode('export default (a) => { let long = a + 1; return long }\n', o),
    },
    {
        name: 'rollupWorker',
        cfg: (fd) => ({ name: 'x', type: 'function', fpSrc: fpFun, fpTar: path.resolve(fd, 'x.mjs'), formatOut: 'es', runin: 'nodejs', bMinify: true, bLog: false }),
        call: (o) => rollupWorker(o),
        out: (v, fd) => snap(fd),
    },
    {
        name: 'rollupWorkerCore',
        cfg: () => ({ name: 'x', type: 'function', fpSrc: fpFun, bReturnCode: true, formatOut: 'es', runin: 'nodejs', bMinify: true, bLog: false }),
        call: (o) => rollupWorkerCore(o),
    },
    {
        name: 'rollupParfor',
        cfg: (fd) => ({ name: 'x', fpSrc: `./${posix(path.relative(process.cwd(), fpFun))}`, fpTar: path.resolve(fd, 'x.mjs'), formatOut: 'es', runin: 'nodejs', bMinify: true, bLog: false }),
        call: (o) => rollupParfor(o),
        out: (v, fd) => snap(fd),
    },
    {
        name: 'rollupVueToHtml',
        cfg: () => ({ title: 'T1', head: '<!-- h1 -->', newVue: '', htmlLang: 'en', globals: {}, external: [] }),
        call: (o, fd) => rollupVueToHtml(posix(fpVue), `${posix(fd)}/app.html`, o),
        out: (v, fd) => fs.readFileSync(path.resolve(fd, 'app.html'), 'utf8').replace(/umd\.js\?\d+/, 'umd.js?'),
        loose: true,
    },
    {
        name: 'extractHtml',
        cfg: (fd) => ({ title: 'T1', head: '<!-- h1 -->', appTmp: '<b>x</b>', fpHtml: path.resolve(fd, 'a.html') }),
        call: (o) => extractHtml(o),
        out: (v, fd) => snap(fd),
    },
    {
        name: 'parfor',
        cfg: () => ({ takeLimit: 1, initData: 10, returnResult: true, cb: null }),
        call: (o) => parfor(pathToFileURL(fpWk), [1, 2, 3], o),
        out: (v) => [String(v)],
        loose: true,
    },
    {
        name: 'genDocsDist',
        cfg: (fd) => ({ fdDist: fdKeep, fdTar: path.resolve(fd, 'dist'), bLog: false, debug: false }),
        call: (o) => genDocsDist(o),
        sync: true,
        code: 'WPT_DOCS_INVALID_OPT',
    },
    {
        name: 'genDocsExams',
        cfg: (fd) => ({ fdSrc: fdKeep, files: null, fdTar: path.resolve(fd, 'ex'), fdDist: path.resolve(fd, 'dist'), fdTarDist: path.resolve(fd, 'docs-dist'), fnPks: fpPks, keepCdn: [], extsText: ['.html'], bInplace: false, bLog: false, debug: false }),
        call: (o) => genDocsExams(o),
        sync: true,
        code: 'WPT_DOCS_INVALID_OPT',
    },
]

//run: 以opt執行入口, 回傳可比較之結果
let run = async (en, mk) => {
    let fd = newOut()
    let { r, lines } = await quiet(() => resultOf(() => en.call(mk(en.cfg(fd)), fd)))
    assert.strict.ok(r.ok, `${en.name}: ${r.e && (r.e.stack || r.e)}\n${lines.join('\n')}`)
    let out = en.out ? en.out(r.v, fd) : r.v
    assert.strict.ok(!Array.isArray(out) || out.length > 0, `${en.name}: 未寫出任何檔`) //兩側皆空亦會相等, 須先確認確有產出
    return out
}

//invalids: 給了而非一般物件或不可讀之opt, 各帶完整之設定與標記
class Opt {
    constructor(o) {
        Object.assign(this, o)
    }
}
let throwing = () => {
    throw new Error(CANARY)
}
let invalids = [
    ['陣列(帶設定鍵)', (o) => Object.assign([CANARY], o)],
    ['空陣列', () => []],
    ['函數(帶設定鍵)', (o) => {
        let f = () => CANARY
        for (let k of Object.keys(o)) {
            Object.defineProperty(f, k, { value: o[k], enumerable: true, configurable: true })
        }
        return f
    }],
    ['類別實例', (o) => new Opt({ ...o, x: CANARY })],
    ['原型為一般物件之物件', (o) => Object.create({ ...o, x: CANARY })],
    ['Map', (o) => new Map([...Object.entries(o), [CANARY, CANARY]])],
    ['Date', () => new Date(0)],
    ['字串', () => CANARY],
    ['空字串', () => ''],
    ['數字', () => 5],
    ['0', () => 0],
    ['布林true', () => true],
    ['布林false', () => false],
    ['已撤銷之Proxy', (o) => {
        let p = Proxy.revocable(o, {})
        p.revoke()
        return p.proxy
    }],
    ['getPrototypeOf陷阱拋錯之Proxy', (o) => new Proxy(o, { getPrototypeOf: throwing })],
]


describe('公開入口之opt檢測(規則帳本R33)', function() {

    this.timeout(180000)

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdSrc, { recursive: true })
        fs.mkdirSync(fdKeep, { recursive: true })
        fs.writeFileSync(fpFun, 'export default function fun(a) { let long = a + 1; return long }\n', 'utf8')
        fs.writeFileSync(fpVue, '<template>\n    <div>{{a}}</div>\n</template>\n\n<script>\nexport default {\n    data: function() {\n        return { a: 1 }\n    },\n}\n</script>\n', 'utf8')
        fs.writeFileSync(fpWk, `import { parentPort, workerData } from 'worker_threads'\nparentPort.on('message', ({ k, job }) => {\n    parentPort.postMessage({ k, r: job + workerData })\n})\n`, 'utf8')
        fs.writeFileSync(fpPks, JSON.stringify({ name: 'w-x', version: '1.0.0' }), 'utf8')
        fs.writeFileSync(path.resolve(fdKeep, 'a.js'), 'A', 'utf8')
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    for (let en of entries.filter((en) => en.loose)) {

        it(`${en.name}: 給了而非一般物件或不可讀之opt視為未給(${invalids.length}種), 結果與未給相同`, async function() {
            let want = await run(en, () => undefined)
            assert.strict.notDeepStrictEqual(await run(en, (o) => o), want) //設定確會影響結果, 下列比較才有鑑別力
            for (let [nm, mk] of invalids) {
                assert.strict.deepStrictEqual(await run(en, mk), want, `${en.name}/${nm}`)
            }
        })

    }

    for (let en of entries.filter((en) => !en.loose)) {

        it(`${en.name}: 給了而非一般物件或不可讀之opt即拒(${invalids.length}種), 訊息固定、不含傳入之值, 不動輸出夾內既有檔`, async function() {
            for (let [nm, mk] of invalids) {
                let fd = newOut()
                fs.writeFileSync(path.resolve(fd, 'stale.txt'), 'stale', 'utf8')
                let before = snap(fd)
                let { r, lines } = await quiet(() => resultOf(() => en.call(mk(en.cfg(fd)), fd)))
                let tag = `${en.name}/${nm}`
                //V4: 給了而非一般物件即拒; 同步函數拋出, 非同步函數reject
                assert.strict.ok(!r.ok, `${tag}: 未拒絕`)
                assert.strict.deepStrictEqual(r.sync, en.sync === true, `${tag}: 拋出之通道`)
                assert.strict.ok(r.e instanceof Error, tag)
                assert.strict.deepStrictEqual([r.e.code, r.e.message], [en.code || 'WPT_INVALID_OPT', MSG], tag)
                //V20: 錯誤與主控台皆不含傳入之值
                assert.strict.ok(!util.inspect(r.e).includes(CANARY) && !lines.join('\n').includes(CANARY), tag)
                //V17: 先於任何寫入
                assert.strict.deepStrictEqual(snap(fd), before, tag)
            }
        })

    }

    for (let en of entries) {

        it(`${en.name}: 一般物件、無原型物件之結果相同; 每鍵只取一次; 不讀繼承者; 不改寫呼叫端之opt`, async function() {
            let want = await run(en, (o) => o)
            let norm = (v) => JSON.stringify(v).replace(/out\d+/g, 'out')
            assert.strict.deepStrictEqual(norm(await run(en, (o) => Object.assign(Object.create(null), o))), norm(want))

            //V11: 存取器只呼叫一次, this為opt
            let cnt = {}
            let given = null
            let r = await run(en, (o) => {
                given = {}
                for (let k of Object.keys(o)) {
                    cnt[k] = 0
                    Object.defineProperty(given, k, {
                        enumerable: true,
                        get() {
                            assert.strict.ok(this === given)
                            cnt[k]++
                            return o[k]
                        },
                    })
                }
                return Object.freeze(given)
            })
            assert.strict.deepStrictEqual(norm(r), norm(want))
            assert.strict.deepStrictEqual(Object.entries(cnt).filter(([k, n]) => n !== 1), [], `${en.name}: 取用次數不為1之鍵`)
        })

    }

    it('列舉鍵拋錯之opt(原型可讀)視為不可讀: 經snapOpt之9個入口中7個即拒, 沒有嚴格鍵之2個視為未給', async function() {
        let ens = entries.filter((en) => !en.sync)
        assert.strict.deepStrictEqual([ens.length, ens.filter((en) => en.loose).length], [9, 2])
        for (let en of ens) {
            if (en.loose) {
                assert.strict.deepStrictEqual(await run(en, (o) => new Proxy(o, { ownKeys: throwing })), await run(en, () => undefined), en.name)
                continue
            }
            let fd = newOut()
            let { r, lines } = await quiet(() => resultOf(() => en.call(new Proxy(en.cfg(fd), { ownKeys: throwing }), fd)))
            assert.strict.ok(!r.ok && r.sync === false, en.name)
            assert.strict.deepStrictEqual([r.e.code, r.e.message], ['WPT_INVALID_OPT', MSG], en.name)
            assert.strict.ok(!util.inspect(r.e).includes(CANARY) && !lines.join('\n').includes(CANARY), en.name)
        }
    })

    it('opt為undefined、null視為未給: 有必要參數者以該參數之既有錯誤拒絕, 其餘照常執行', async function() {
        let rows = [
            ['rollupFile', (o) => rollupFile(o), 'WPT_INVALID_FPSRC'],
            ['rollupFiles', (o) => rollupFiles(o), 'WPT_INVALID_FNS'],
            ['rollupCode', (o) => rollupCode('export default 1\n', o), 'WPT_INVALID_NAME'],
            ['rollupWorker', (o) => rollupWorker(o), 'WPT_INVALID_NAME'],
            ['rollupWorkerCore', (o) => rollupWorkerCore(o), 'WPT_INVALID_NAME'],
            ['rollupParfor', (o) => rollupParfor(o), 'WPT_INVALID_NAME'],
            ['extractHtml', (o) => extractHtml(o), null],
            ['rollupVueToHtml', (o) => rollupVueToHtml(posix(fpVue), `${posix(newOut())}/app.html`, o), null],
            ['parfor', (o) => parfor(pathToFileURL(fpWk), [1], o), null],
        ]
        for (let [nm, fn, code] of rows) {
            for (let v of [undefined, null]) {
                let { r } = await quiet(() => resultOf(() => fn(v)))
                assert.strict.deepStrictEqual([r.sync, r.ok ? null : r.e.code], [false, code], `${nm}(${v}): ${r.e && r.e.stack}`)
            }
        }
    })

    it('繼承自Object.prototype之同名屬性不視為設定(只讀自有屬性)', async function() {
        let fd1 = newOut()
        let fd2 = newOut()
        await extractHtml({ fpHtml: path.resolve(fd1, 'a.html') })
        Object.defineProperty(Object.prototype, 'appClass', { value: CANARY, configurable: true, enumerable: false, writable: true }) // eslint-disable-line no-extend-native
        let pm
        try {
            pm = extractHtml({ fpHtml: path.resolve(fd2, 'a.html') }) //內容之組成與寫檔皆於同步段完成
        }
        finally {
            delete Object.prototype.appClass
        }
        await pm
        assert.strict.deepStrictEqual(snap(fd2), snap(fd1))
    })

    it('讀取拋錯之鍵視為未給(K3): rollupFile之bMinify、genDocsDist之bLog', async function() {
        let bad = (o, k) => Object.defineProperty({ ...o }, k, { enumerable: true, get: throwing })
        let o = { fn: 'fun.mjs', fdSrc, format: 'es', runin: 'nodejs', bBanner: false, bLog: false }
        assert.strict.deepStrictEqual(await rollupFile(bad(o, 'bMinify')), await rollupFile(o))
        let { r, lines } = await quiet(() => resultOf(() => genDocsDist(bad({ fdDist: fdKeep, fdTar: path.resolve(newOut(), 'd'), debug: true }, 'bLog'))))
        //K9: debug時說明, 固定詞彙
        assert.strict.deepStrictEqual(r.v && r.v.warnings, ['invalid opt.bLog: must be a boolean, using default'], r.e && r.e.stack)
        assert.strict.ok(lines.length === 2 && !lines.join('\n').includes(CANARY), lines.join('\n'))
    })

    it('rollupWorkerCore: inner程式碼無法轉base64(wsemi之str2b64回空字串)即拒, 不產出空之worker', async function() {
        let real = w.str2b64
        w.str2b64 = () => ''
        let r
        try {
            r = await resultOf(() => rollupWorkerCore({ name: 'x', type: 'function', fpSrc: fpFun, bReturnCode: true, runin: 'nodejs', bLog: false }))
        }
        finally {
            w.str2b64 = real
        }
        assert.strict.deepStrictEqual([r.ok, r.e && r.e.code], [false, 'WPT_WORKER_ENCODE'])
        assert.strict.ok(r.e.message.startsWith('can not encode the worker code to base64: ') && r.e.message.includes('lone surrogate'), r.e.message) //說明原因與處置
    })

})


//inSandbox: 以子行程於沙箱資料夾(工作目錄)執行一段ESM程式碼, 其內可用imp(src內之模組名)、fs、path與out(值); 回傳out所收之值
//  為何用子行程: 預設之輸出位置(./docs/dist/等)相對於工作目錄, 於本行程內執行時, 未拒絕者會清空本套件自己之docs
let inSandbox = (dir, code) => {
    let href = new URL('../src/', import.meta.url).href
    let fp = path.resolve(dir, 'run-sandbox.mjs')
    fs.writeFileSync(fp, `import fs from 'fs'
import path from 'path'
let imp = async (n) => (await import(${JSON.stringify(href)} + n)).default
let out = (v) => process.stdout.write('__JSON__' + JSON.stringify(v))
let log = console.log
console.log = () => {}
${code}
`, 'utf8')
    let r = spawnSync(process.execPath, [fp], { cwd: dir, encoding: 'utf8', windowsHide: true, timeout: 150000 })
    fs.rmSync(fp)
    assert.strict.deepStrictEqual(r.status, 0, `${r.stderr}\n${r.stdout.slice(0, 2000)}`)
    return JSON.parse(r.stdout.split('__JSON__')[1])
}
let mkSandbox = (name, files) => {
    let dir = path.resolve(fdTmp, name)
    fs.rmSync(dir, { recursive: true, force: true })
    for (let [k, v] of Object.entries({ 'package.json': JSON.stringify({ name: 'w-x', version: '1.0.0' }), ...files })) {
        fs.mkdirSync(path.dirname(path.resolve(dir, k)), { recursive: true })
        fs.writeFileSync(path.resolve(dir, k), v, 'utf8')
    }
    return dir
}


describe('決定寫入、清空位置之選項為嚴格(規則帳本R33; 輸入參數之檢測機制§11)', function() {

    this.timeout(180000)

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    //rows: 入口之全部嚴格鍵 → 拒絕之碼
    let rows = {
        'rollupFile.fdTar': 'WPT_INVALID_OPT',
        'rollupFiles.fdTar': 'WPT_INVALID_OPT',
        'rollupWorker.fpTar': 'WPT_INVALID_FPTAR',
        'rollupWorkerCore.fpTar': 'WPT_INVALID_FPTAR',
        'rollupParfor.fpTar': 'WPT_INVALID_FPTAR',
        'extractHtml.fpHtml': 'WPT_INVALID_OPT',
        'genDocsDist.fdTar': 'WPT_DOCS_INVALID_OPT',
        'genDocsExams.fdTar': 'WPT_DOCS_INVALID_OPT',
        'genDocsExams.fdTarDist': 'WPT_DOCS_INVALID_OPT',
    }
    let got = null

    before(function() {
        let dir = mkSandbox('strict', {
            'src/fun.mjs': 'export default function fun(a) { return a + 1 }\n',
            'dist/a.js': 'A',
            'docs/dist/stale.js': 'stale',
            'docs/examples/stale.html': '<a href="../../dist/a.js">x</a>',
            'examples/x.html': '<script src="../dist/a.js"></script>',
        })
        let snap0 = snap(dir)
        let res = inSandbox(dir, `
let base = {
    rollupFile: { fn: 'fun.mjs', fdSrc: './src', format: 'es', runin: 'nodejs', bLog: false },
    rollupFiles: { fns: ['fun.mjs'], fdSrc: './src', format: 'es', runin: 'nodejs', bLog: false },
    rollupWorker: { name: 'x', type: 'function', fpSrc: './src/fun.mjs', runin: 'nodejs', bLog: false },
    rollupWorkerCore: { name: 'x', type: 'function', fpSrc: './src/fun.mjs', runin: 'nodejs', bLog: false },
    rollupParfor: { name: 'x', fpSrc: './src/fun.mjs', runin: 'nodejs', bLog: false },
    extractHtml: { title: 'T' },
    genDocsDist: { bLog: false },
    genDocsExams: { bLog: false },
}
let vals = {
    '空字串': '', '數字': 5, '0': 0, true: true, false: false, '物件': { '${CANARY}': 1 }, '陣列': ['${CANARY}'],
    '函數': () => '${CANARY}', '字串之包裝物件': new String('${CANARY}'), '含NUL': '${CANARY}\\0x',
}
let res = []
for (let row of ${JSON.stringify(Object.keys(rows))}) {
    let [name, key] = row.split('.')
    let fn = await imp(name + '.mjs')
    let opts = Object.entries(vals).map(([k, v]) => [k, { ...base[name], [key]: v }])
    opts.push(['讀取拋錯', Object.defineProperty({ ...base[name] }, key, { enumerable: true, get: () => { throw new Error('${CANARY}') } })])
    let p = Proxy.revocable({}, {})
    p.revoke()
    opts.push(['已撤銷之Proxy', { ...base[name], [key]: p.proxy }])
    for (let [nm, o] of opts) {
        try {
            await fn(o)
            res.push([row, nm, 'ok'])
        }
        catch (e) {
            res.push([row, nm, e.code, e.message, String(e.stack).includes('${CANARY}')])
        }
    }
}
out(res)`)
        got = { res, before: snap0, after: snap(dir) }
    })

    for (let [row, code] of Object.entries(rows)) {
        it(`${row}: 給了而無效(空字串、非字串、包裝物件、含NUL、讀取拋錯、不可讀)即以${code}拒絕, 訊息固定、不含傳入之值`, function() {
            let rs = got.res.filter((v) => v[0] === row)
            assert.strict.deepStrictEqual(rs.length, 12)
            for (let r of rs) {
                //§11: 不得視為未給而改用預設之位置; V19、V20
                assert.strict.deepStrictEqual(r.slice(2), [code, `invalid opt.${row.split('.')[1]}: must be a non-empty string`, false], r.slice(0, 2).join('/'))
            }
        })
    }

    it('上列全部拒絕皆先於任何寫入與清空: 工作目錄內(含預設之docs/dist、docs/examples)之檔逐一不變', function() {
        assert.strict.deepStrictEqual(got.after, got.before)
    })

    it('null、undefined為未給: rollupFile、rollupFiles為回傳程式碼模式, extractHtml不寫檔; rollupWorkerCore於bReturnCode為true時不使用fpTar', async function() {
        fs.mkdirSync(fdSrc, { recursive: true })
        fs.writeFileSync(fpFun, 'export default function fun(a) { let long = a + 1; return long }\n', 'utf8')
        let o = { fdSrc, format: 'es', runin: 'nodejs', bBanner: false, bLog: false }
        let want = await rollupFile({ ...o, fn: 'fun.mjs' })
        assert.strict.ok(want.includes('export{'), want)
        for (let v of [null, undefined]) {
            assert.strict.deepStrictEqual(await rollupFile({ ...o, fn: 'fun.mjs', fdTar: v }), want)
            assert.strict.deepStrictEqual(await rollupFiles({ ...o, fns: ['fun.mjs'], fdTar: v }), [want])
        }
        //rollupCode一律回傳程式碼, 呼叫端之opt帶fdTar(有效)者亦不寫檔
        let fdNo = path.resolve(fdTmp, 'no-such-out')
        let code = await rollupCode('export default 1\n', { name: 'x', formatIn: 'mjs', formatOut: 'es', runin: 'nodejs', bLog: false, fdTar: fdNo })
        assert.strict.deepStrictEqual([code.startsWith('export default') || code.includes('export{'), fs.existsSync(fdNo)], [true, false], code)
        let wk = { name: 'x', type: 'function', fpSrc: fpFun, bReturnCode: true, runin: 'nodejs', bLog: false }
        for (let v of [undefined, null, '', 5]) {
            assert.strict.deepStrictEqual(typeof await rollupWorkerCore({ ...wk, fpTar: v }), 'string')
        }
    })

})


describe('rollupVueToHtml之輸入與輸出位置(規則帳本R33)', function() {

    this.timeout(180000)

    let vue = '<template>\n    <div>1</div>\n</template>\n\n<script>\nexport default {}\n</script>\n'
    let win = process.platform === 'win32'
    let mk = (name) => mkSandbox(name, { 'src/App.vue': vue, 'App.vue': vue, 'aaa.txt': 'a', 'zzz.txt': 'z' })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    it('tar不含資料夾(\'app.html\')時輸出夾為工作目錄而非根目錄: 以替身記錄建立、清空、寫入之位置(不動磁碟); 清空工作目錄被拒而不刪任何檔', function() {
        let dir = mk('vue1')
        let before = snap(dir)
        let r = inSandbox(dir, `
let w = await imp('wsemip.umd.js')
let fn = await imp('rollupVueToHtml.mjs')
let calls = []
let rec = (k) => (p) => {
    calls.push([k, path.relative(process.cwd(), path.resolve(p)) || '.'])
    return { success: 'ok' }
}
w.fsCreateFolder = rec('create')
w.fsCleanFolder = rec('clean')
fs.writeFileSync = rec('write')
fs.mkdirSync = rec('mkdir')
fs.rmSync = rec('rm')
let e = null
try {
    await fn('./src/App.vue', 'app.html')
}
catch (err) {
    e = err
}
out({ calls, code: e && e.code, msg: e && e.message })`)
        assert.strict.deepStrictEqual(r.calls, [['create', '.']])
        assert.strict.deepStrictEqual(r.code, 'WPT_CLEAN_FOLDER')
        assert.strict.ok(r.msg.includes('refuse to clean'), r.msg)
        assert.strict.deepStrictEqual(snap(dir), before)
    })

    it('src不含資料夾、以反斜線分隔之src與tar(Windows)皆寫到正確之資料夾, 產物與正斜線寫法相同; 其他檔不變', function() {
        let dir = mk('vue2')
        let before = snap(dir)
        let rows = [['./src/App.vue', './out1/app.html'], ['App.vue', 'out2/app.html'], ['src/App.vue', 'out3/app.htm']]
        if (win) {
            rows.push(['.\\src\\App.vue', 'out4\\app.html'], ['src\\App.vue', `${dir}\\out5\\app.html`])
        }
        inSandbox(dir, `
let fn = await imp('rollupVueToHtml.mjs')
for (let [a, b] of ${JSON.stringify(rows)}) {
    await fn(a, b)
}
out(1)`)
        let js = fs.readFileSync(path.resolve(dir, 'out1/app.umd.js'), 'utf8')
        rows.forEach((r, i) => {
            let fd = path.resolve(dir, `out${i + 1}`)
            assert.strict.deepStrictEqual(fs.readdirSync(fd).sort(), ['app.html', 'app.umd.js', 'app.umd.js.map'], r.join(' → '))
            assert.strict.deepStrictEqual(fs.readFileSync(path.resolve(fd, 'app.umd.js'), 'utf8'), js, r.join(' → '))
            fs.rmSync(fd, { recursive: true })
        })
        assert.strict.deepStrictEqual(snap(dir), before)
    })

    it('tar之檔名只去副檔名, 不截斷: 含點、連字號、保留字等者皆寫出同名之html與js, 頁面以可執行之寫法取得元件; 合法識別字者寫法不變', function() {
        let dir = mk('vue4')
        let rows = {
            'app.html': ['app', 'app', 'app'],
            '$a_1.html': ['$a_1', '$a_1', '$a_1'],
            '元件.html': ['元件', '元件', '元件'],
            'my-app.html': ['my-app', 'my-app', 'window["my-app"]'],
            'my.app.html': ['my.app', 'my.app', 'window["my"]["app"]'],
            'a-1.b.c-2.html': ['a-1.b.c-2', 'a-1.b.c-2', 'window["a-1"]["b"]["c-2"]'],
            'class.html': ['class', 'class', 'window["class"]'],
            '1app.html': ['1app', '1app', 'window["1app"]'],
            'a,b.html': ['a,b', 'a,b', 'window["a,b"]'],
            'x #1%20&y.html': ['x #1%20&y', 'x%20%231%2520%26y', 'window["x #1%20&y"]'],
        }
        inSandbox(dir, `
let fn = await imp('rollupVueToHtml.mjs')
for (let [i, n] of ${JSON.stringify(Object.keys(rows))}.entries()) {
    await fn('./src/App.vue', './n' + i + '/' + n)
}
out(1)`)
        Object.values(rows).forEach(([name, url, ref], i) => {
            let fd = path.resolve(dir, `n${i}`)
            assert.strict.deepStrictEqual(fs.readdirSync(fd).sort(), [`${name}.html`, `${name}.umd.js`, `${name}.umd.js.map`], name)
            let h = fs.readFileSync(path.resolve(fd, `${name}.html`), 'utf8')
            assert.strict.deepStrictEqual([/<script src="([^"]+)\.umd\.js\?\d+"/.exec(h)[1], /Vue\.component\('w-app',(.*)\)/.exec(h)[1]], [url, ref], name)
        })
    })

    it('src、tar給了而無效即拒(WPT_INVALID_FPSRC、WPT_INVALID_FPTAR), 訊息固定、不含傳入之值, 先於任何寫入與清空', function() {
        let dir = mk('vue3')
        fs.mkdirSync(path.resolve(dir, 'out'))
        fs.writeFileSync(path.resolve(dir, 'out/stale.txt'), 's', 'utf8')
        let before = snap(dir)
        let types = `['', 5, null, { a: '${CANARY}' }, ['${CANARY}'], '${CANARY}\\0.html']`
        let r = inSandbox(dir, `
let fn = await imp('rollupVueToHtml.mjs')
let res = []
let run = async (tag, ...a) => {
    try {
        await fn(...a)
        res.push([tag, 'ok'])
    }
    catch (e) {
        res.push([tag, e.code, e.message])
    }
}
for (let v of ${types}) {
    await run('src', v, './out/app.html')
    await run('tar', './src/App.vue', v)
}
for (let v of ['./out/', 'out\\\\', './out/sub/', './out/.html', './out/..']) {
    await run('name', './src/App.vue', v)
}
out(res)`)
        let want = { src: ['WPT_INVALID_FPSRC', 'invalid src: must be a non-empty string'], tar: ['WPT_INVALID_FPTAR', 'invalid tar: must be a non-empty string'], name: ['WPT_INVALID_FPTAR', 'invalid tar: must be a path of an html file'] }
        assert.strict.deepStrictEqual(r.length, 17)
        for (let [tag, ...v] of r) {
            assert.strict.deepStrictEqual(v, want[tag], tag)
        }
        assert.strict.deepStrictEqual(snap(dir), before)
    })

})


describe('必須參數之檢測(規則帳本R33; V19、V20)', function() {

    this.timeout(180000)

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdSrc, { recursive: true })
        fs.writeFileSync(fpWk, `import { parentPort } from 'worker_threads'\nparentPort.on('message', ({ k, job }) => {\n    parentPort.postMessage({ k, r: job + 1 })\n})\n`, 'utf8')
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    //settled: 於時限內落定之結果, 未落定(懸置)回傳null
    let settled = async (fn) => {
        let t
        let r = await Promise.race([resultOf(fn), new Promise((resolve) => {
            t = setTimeout(resolve, 20000, null)
        })])
        clearTimeout(t)
        return r
    }

    it('parfor: jobs非陣列即拒(不懸置), fpWorker非字串或URL即拒; 訊息固定、不含傳入之值', async function() {
        let url = pathToFileURL(fpWk)
        for (let v of [undefined, null, 5, CANARY, { a: CANARY }, { length: 1, 0: 1 }, new Map([[CANARY, 1]]), new Float64Array(1), () => CANARY]) {
            let r = await settled(() => parfor(url, v, { returnResult: true }))
            assert.strict.ok(r, `jobs[${Object.prototype.toString.call(v)}]: 未落定`)
            assert.strict.deepStrictEqual([r.ok, r.e && r.e.code, r.e && r.e.message], [false, 'WPT_INVALID_JOBS', 'invalid jobs: must be an array'])
        }
        for (let v of [undefined, null, '', 5, { a: CANARY }, [CANARY], `${CANARY}\0`]) {
            let r = await settled(() => parfor(v, [1]))
            assert.strict.deepStrictEqual([r.ok, r.e && r.e.code, r.e && r.e.message], [false, 'WPT_INVALID_FPWORKER', 'invalid fpWorker: must be a non-empty string or a URL object'])
        }
        //有效者照舊: 絕對路徑字串、URL、空陣列
        assert.strict.deepStrictEqual(await parfor(fpWk, [1, 2], { returnResult: true }), [2, 3])
        assert.strict.deepStrictEqual(await parfor(url, [1, 2], { returnResult: true }), [2, 3])
        assert.strict.deepStrictEqual([await parfor(url, [], { returnResult: true }), await parfor(url, [])], [[], undefined])
    })

    it('rollupCode: codeSrc非字串即拒, 不留暫存檔; 訊息不含傳入之值', async function() {
        let ls = () => fs.readdirSync('.').filter((n) => n.startsWith('temp-'))
        let before = ls()
        for (let v of [undefined, null, 123, { a: CANARY }, [CANARY], Buffer.from(CANARY)]) {
            let r = await resultOf(() => rollupCode(v, { name: 'x', bLog: false }))
            assert.strict.deepStrictEqual([r.ok, r.e && r.e.code, r.e && r.e.message], [false, 'WPT_INVALID_CODESRC', 'invalid codeSrc: must be a string'])
        }
        assert.strict.deepStrictEqual(ls(), before)
    })

    it('rollupFile: fn未給或非路徑字串即拒並指出opt.fn; 檔不存在者訊息不含路徑, 絕對路徑另置於錯誤物件之fpSrc欄位', async function() {
        for (let v of [null, undefined, '', 123, { a: CANARY }, [CANARY], `${CANARY}\0.mjs`]) {
            let r = await resultOf(() => rollupFile({ fn: v, fdSrc, bLog: false }))
            assert.strict.deepStrictEqual([r.ok, r.e && r.e.code, r.e && r.e.message], [false, 'WPT_INVALID_FPSRC', 'invalid opt.fn: must be a non-empty string'])
        }
        let r1 = await resultOf(() => rollupFile({ fn: `${CANARY}.mjs`, fdSrc, bLog: false }))
        assert.strict.deepStrictEqual([r1.e.code, r1.e.message, r1.e.fpSrc], ['WPT_INVALID_FPSRC', 'invalid opt.fn: must be an existing file in opt.fdSrc', path.resolve(fdSrc, `${CANARY}.mjs`)])
        let fpNo = `./${posix(path.relative(process.cwd(), fdSrc))}/no.mjs`
        let r2 = await resultOf(() => rollupFile({ fpSrc: fpNo, bLog: false }))
        assert.strict.deepStrictEqual([r2.e.code, r2.e.message, r2.e.fpSrc], ['WPT_INVALID_FPSRC', 'invalid opt.fpSrc: must be an existing file', path.resolve(fpNo)])
    })

})


describe('鍵值為null取預設(規則帳本R33)', function() {

    this.timeout(180000)

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdSrc, { recursive: true })
        fs.writeFileSync(fpVue, '<template>\n    <div>1</div>\n</template>\n\n<script>\nexport default {}\n</script>\n', 'utf8')
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    it('extractHtml: 16個鍵逐一給null、undefined, 與未給之檔案相同; 全給null亦同; 不含字串null', async function() {
        let keys = ['htmlLang', 'title', 'head', 'appTag', 'appClass', 'appStyle', 'appTmp', 'installVue', 'newVue', 'data', 'mounted', 'computed', 'methods', 'extra', 'globalNames', 'procHtml']
        let html = async (o) => {
            let fp = path.resolve(newOut(), 'a.html')
            await extractHtml({ ...o, fpHtml: fp })
            return fs.readFileSync(fp, 'utf8')
        }
        let want = await html({})
        assert.strict.ok(want.includes('lang="zh-tw"') && !/\bnull\b/.test(want), want)
        for (let k of keys) {
            for (let v of [null, undefined]) {
                assert.strict.deepStrictEqual(await html({ [k]: v }), want, `${k}: ${v}`)
            }
        }
        assert.strict.deepStrictEqual(await html(Object.fromEntries(keys.map((k) => [k, null]))), want)
        //各預設值(JSDoc所載): 逐鍵明給者與未給者相同
        let dflts = { htmlLang: 'zh-tw', title: '', head: '', appTag: 'div', appClass: '', appStyle: '', appTmp: '', installVue: '', newVue: '', data: 'function(){return {}}', mounted: 'function(){}', computed: '{}', methods: '{}', extra: null, globalNames: [], procHtml: null }
        assert.strict.deepStrictEqual(Object.keys(dflts), keys)
        assert.strict.deepStrictEqual(await html(dflts), want)
        //fpHtml未給或為null: 不寫檔
        let fps = []
        let real = fs.writeFileSync
        fs.writeFileSync = (p) => fps.push(p)
        try {
            for (let o of [undefined, {}, { fpHtml: null }]) {
                assert.strict.deepStrictEqual(await extractHtml(o), undefined)
            }
        }
        finally {
            fs.writeFileSync = real
        }
        assert.strict.deepStrictEqual(fps, [])
        //有效值照用
        let c = await html({ title: 'T1', htmlLang: 'en', appClass: '', procHtml: (h) => h.replace('T1', 'T2') })
        assert.strict.ok(c.includes('<title>T2</title>') && c.includes('lang="en"'), c)
    })

    it('rollupVueToHtml: 6個鍵全給null、undefined, 與未給之html相同; 不含字串null', async function() {
        let keys = ['htmlLang', 'title', 'head', 'newVue', 'globals', 'external']
        let html = async (o) => {
            let fd = newOut()
            await quiet(() => rollupVueToHtml(posix(fpVue), `${posix(fd)}/app.html`, o))
            return fs.readFileSync(path.resolve(fd, 'app.html'), 'utf8').replace(/umd\.js\?\d+/, 'umd.js?')
        }
        let want = await html({})
        assert.strict.ok(want.includes('lang="zh-tw"') && !/\bnull\b/.test(want), want)
        for (let v of [null, undefined]) {
            assert.strict.deepStrictEqual(await html(Object.fromEntries(keys.map((k) => [k, v]))), want, String(v))
        }
        //各預設值(JSDoc所載): 逐鍵明給者與未給者相同
        assert.strict.deepStrictEqual(await html({ htmlLang: 'zh-tw', title: '', head: '', newVue: '', globals: {}, external: [] }), want)
    })


})


describe('addVersion之版本檢測(規則帳本R33)', function() {

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdTmp, { recursive: true })
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    let fp = path.resolve(fdTmp, 'package.json')

    it('有效版本: 第3段加1並寫檔(2格縮排之JSON), 主控台印now version', async function() {
        for (let [v, want] of [['1.0.0', '1.0.1'], ['1.1.41', '1.1.42'], ['0.0.9', '0.0.10'], ['12.34.099', '12.34.100'], ['1.0.9007199254740990', '1.0.9007199254740991']]) {
            fs.writeFileSync(fp, JSON.stringify({ name: 'x', version: v, z: [1] }), 'utf8')
            let { r, lines } = await quiet(() => resultOf(() => addVersion(fp)))
            assert.strict.deepStrictEqual([r.ok, r.v, lines], [true, undefined, [`now version: ${want}`]], v)
            assert.strict.deepStrictEqual(fs.readFileSync(fp, 'utf8'), JSON.stringify({ name: 'x', version: want, z: [1] }, null, 2), v)
        }
    })

    it('版本非三段非負整數即同步拋WPT_INVALID_VERSION, 檔案逐位元組不變、主控台無輸出、訊息不含原值', async function() {
        let bads = ['1.0', '1', '', '1.0.0.0', '1.0.x', '1.0.', '.0.1', '1..1', '1.0.0-beta.1', '1.0.0+5', '1.0.1e3', '1.0.0x1', '-1.0.0', '1.0.-1', '1.0.1.5', ' 1.0.0', '1.0.0 ', '1.0.0\n', 'v1.0.0', '1.a.0', 'a.0.1', '1.0.9007199254740991', '1.0.99999999999999999999999', 1, 1.5, true, null, undefined, [1, 0, 0], ['1.0.0'], {}]
        for (let v of bads) {
            fs.writeFileSync(fp, JSON.stringify({ name: 'x', version: v }), 'utf8')
            let before = fs.readFileSync(fp, 'utf8')
            let { r, lines } = await quiet(() => resultOf(() => addVersion(fp)))
            let tag = JSON.stringify(v)
            assert.strict.deepStrictEqual([r.ok, r.sync], [false, true], `${tag}: 未拋錯, 寫出${fs.readFileSync(fp, 'utf8')}`)
            assert.strict.deepStrictEqual([r.e.code, r.e.message], ['WPT_INVALID_VERSION', 'invalid version: must be three non-negative integers separated by dots'], tag)
            assert.strict.deepStrictEqual([fs.readFileSync(fp, 'utf8'), lines], [before, []], tag)
        }
    })

})
