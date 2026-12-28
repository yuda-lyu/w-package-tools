import fs from 'fs'
import path from 'path'
import assert from 'assert/strict'
import childRun from './tools/childRun.mjs'


//規格(規則帳本R38): 產製API於進入時即取定工作目錄與各項輸入, 建置途中(await期間)宿主改變工作目錄或改寫所給之陣列、物件, 不影響本次結果
//①相對路徑(來源、輸出、暫存檔)、package.json皆以進入時之工作目錄為準: 產物與未改變者逐位元組相同, 新工作目錄內不多出任何檔, 原工作目錄不留暫存檔
//②陣列與一般物件類之選項(fns、external、globals、mangleReserved、mainFields、funNames、evNames)於進入時複製一層
//③暫存檔位於進入時之工作目錄而檔名每次不同, 故同一工作目錄可同時進行多份建置
//以子行程執行(process.chdir不得用於mocha行程); 呼叫返回後立即改變, 為最早之時點, 其後各階段皆受影響


let root = path.resolve('./test/_tmp/entryFixed')
let hrefSrc = new URL('../src/', import.meta.url).href

let fxs = {
    'package.json': JSON.stringify({ name: 'w-one', version: '1.0.1', author: 'one' }),
    's/a.mjs': 'import ext from \'ext-pkg\'\nexport default async function fun(x) {\n    return ext ? x : x + 1\n}\n',
    's/b.mjs': 'export default (x) => x + 2\n',
    's/c.mjs': 'export default async (x) => x + 3\n',
    's/App.vue': '<template>\n    <div>1</div>\n</template>\n\n<script>\nexport default {}\n</script>\n',
    's/d.mjs': 'import d from \'dirpkg\'\nexport default d\n',
    'node_modules/dirpkg/index.js': 'module.exports = __dirname\n',
    's/e.mjs': 'import v from \'two-main\'\nexport default (reservedName) => reservedName + v\n',
    'node_modules/two-main/package.json': JSON.stringify({ name: 'two-main', version: '1.0.0', main: './m.js', module: './e.js' }),
    'node_modules/two-main/m.js': 'module.exports = \'from-main\'\n',
    'node_modules/two-main/e.js': 'export default \'from-module\'\n',
    's/stub.js': 'var Vue = function() {}; Vue.component = function() {}',
}

let put = (dir, files) => {
    for (let [k, v] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, k)), { recursive: true })
        fs.writeFileSync(path.join(dir, k), v)
    }
}

//putSrc: rollupParfor之樣板以工作目錄內之src取用輔助函數
let putSrc = (dir) => {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true })
    for (let n of ['wpf.umd.js', 'wpf_pmSeries.umd.js']) {
        fs.copyFileSync(path.resolve('./src', n), path.join(dir, 'src', n))
    }
}

//list: 資料夾內之檔(相對路徑 → 內容), 略去原有之夾具; html內之時間戳與回傳碼模式之隨機名一律正規化
let list = (dir) => {
    let r = {}
    for (let n of fs.readdirSync(dir, { recursive: true }).map((s) => s.replaceAll('\\', '/')).sort()) {
        let fp = path.join(dir, n)
        if (fs.statSync(fp).isFile() && !(n in fxs) && !n.startsWith('src/')) {
            r[n] = fs.readFileSync(fp, 'utf8').replace(/umd\.js\?\d+/, 'umd.js?')
        }
    }
    return r
}

//runApi: 於c1呼叫api, change為'chdir'時於呼叫返回後立即改變工作目錄至c2, 為'mutate'時改寫所給之陣列與物件; 回傳{ r, c1, c2 }
let runApi = (id, api, args, change) => {
    let dir = path.join(root, `${id}-${change}`)
    let [c1, c2] = ['c1', 'c2'].map((n) => path.join(dir, n))
    put(c1, fxs)
    put(c2, { 'package.json': '{ w-two' }) //不可解析: 任一階段誤以新工作目錄讀取即失敗(只給不同內容者, 於不用到其內容之階段看不出)
    putSrc(c1)
    let r = childRun(`
let [href, argsJson, change, c2] = process.argv.slice(1)
let f = (await import(href)).default
let args = JSON.parse(argsJson)
let pm = f(...args)
if (change === 'chdir') {
    process.chdir(c2)
}
if (change === 'mutate') {
    for (let o of args) {
        for (let v of Object.values(o !== null && typeof o === 'object' ? o : {})) {
            if (Array.isArray(v)) {
                v.length = 0
                v.push('changed-after-call')
            }
            else if (v !== null && typeof v === 'object') {
                for (let k of Object.keys(v)) {
                    v[k] = 'changedAfterCall'
                }
            }
        }
    }
}
let r = await pm.then((v) => ({ ok: true, v }), (e) => ({ ok: false, code: e.code, msg: e.message }))
process.stdout.write('__JSON__' + JSON.stringify(r))
`, [hrefSrc + api, JSON.stringify(args), change, c2], { cwd: c1 })
    assert.equal(r.status, 0, r.stderr.slice(0, 2000))
    return { r: JSON.parse(r.stdout.split('__JSON__')[1]), c1: list(c1), c2: list(c2) }
}

let ext = { external: ['ext-pkg'], globals: { 'ext-pkg': 'extPkg' } }

//rows: [案名, 模組, 引數, 應產出之檔(null為回傳程式碼), 產物應含之文字(證明該選項確有作用)]
let rows = [
    ['rollupFile(回傳程式碼)', 'rollupFile.mjs', [{ fn: 'a.mjs', fdSrc: './s', ...ext, bLog: false }], null],
    ['rollupFile(fpSrc、寫檔)', 'rollupFile.mjs', [{ fpSrc: './s/a.mjs', fdTar: './out', ...ext, bLog: false }], ['out/a.umd.js', 'out/a.umd.js.map'], [['out/a.umd.js', 'extPkg']]],
    ['rollupFile(bNodePolyfill)', 'rollupFile.mjs', [{ fn: 'd.mjs', fdSrc: './s', runin: 'browser', bNodePolyfill: true, bMinify: false, bSourcemap: false, bLog: false }], null],
    ['rollupFiles', 'rollupFiles.mjs', [{ fns: ['a.mjs', 'b.mjs'], fdSrc: './s', fdTar: './out', ...ext, bLog: false }], ['out/a.umd.js', 'out/a.umd.js.map', 'out/b.umd.js', 'out/b.umd.js.map']],
    ['rollupFiles(mainFields、mangleReserved)', 'rollupFiles.mjs', [{ fns: ['b.mjs', 'e.mjs'], fdSrc: './s', fdTar: './out', mainFields: ['main', 'module'], mangleReserved: ['reservedName'], bLog: false }], ['out/b.umd.js', 'out/b.umd.js.map', 'out/e.umd.js', 'out/e.umd.js.map'], [['out/e.umd.js', 'from-main'], ['out/e.umd.js', 'reservedName']]],
    ['rollupFiles(bNodePolyfill)', 'rollupFiles.mjs', [{ fns: ['b.mjs', 'd.mjs'], fdSrc: './s', fdTar: './out', runin: 'browser', bNodePolyfill: true, bMinify: false, bSourcemap: false, bLog: false }], ['out/b.umd.js', 'out/d.umd.js'], [['out/d.umd.js', '/node_modules/dirpkg']]],
    ['rollupCode', 'rollupCode.mjs', [fxs['s/a.mjs'], { name: 'demo', ...ext, bLog: false }], null],
    ['rollupWorkerCore', 'rollupWorkerCore.mjs', [{ name: 'demo', type: 'object', funNames: ['fun'], fpSrc: './s/a.mjs', fpTar: './o.mjs', runin: 'nodejs', ...ext, bLog: false }], ['o.mjs']],
    ['rollupWorker', 'rollupWorker.mjs', [{ name: 'demo', type: 'function', execFunctionByInstance: false, funNames: ['go'], evNames: ['tick'], fpSrc: './s/c.mjs', fpTar: './o.mjs', bLog: false }], ['o.mjs']],
    ['rollupParfor', 'rollupParfor.mjs', [{ name: 'demo', fpSrc: './s/a.mjs', fpTar: './o.mjs', runin: 'nodejs', ...ext, bLog: false }], ['o.mjs']],
    ['rollupVueToHtml', 'rollupVueToHtml.mjs', ['./s/App.vue', './out/app.html', {}], ['out/app.html', 'out/app.umd.js', 'out/app.umd.js.map']],
    ['rollupVueToHtml(bInline)', 'rollupVueToHtml.mjs', ['./s/App.vue', './out/app.html', { bInline: true, fpVue: './s/stub.js' }], ['out/app.html']],
]


describe('產製API於進入時取定工作目錄與輸入(規則帳本R38)', function() {

    this.timeout(180000)

    before(function() {
        fs.rmSync(root, { recursive: true, force: true })
    })

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    rows.forEach(([name, api, args, want, texts = []], i) => {

        //mutate: 有陣列、物件類選項者才適用
        let changes = args.some((o) => o !== null && typeof o === 'object' && Object.values(o).some((v) => typeof v === 'object')) ? ['chdir', 'mutate'] : ['chdir']

        it(`${name}: 呼叫後${changes.includes('mutate') ? '改變工作目錄, 或改寫所給之陣列與物件' : '改變工作目錄'}, 結果與未改變者相同, 不留暫存檔`, function() {
            let base = runApi(i, api, args, 'none')
            assert.equal(base.r.ok, true, JSON.stringify(base.r))
            assert.deepEqual(Object.keys(base.c1), want === null ? [] : want)
            assert.deepEqual(base.c2, {})
            for (let [fn, s] of texts) {
                assert.ok(base.c1[fn].includes(s), `${fn} ${s}`)
            }
            if (want === null) {
                assert.ok(typeof base.r.v === 'string' && base.r.v.length > 20)
            }
            for (let change of changes) {
                assert.deepEqual(runApi(i, api, args, change), base, change)
            }
        })

    })

    it('rollupWorker、rollupParfor: 同一工作目錄同時建置兩份, 暫存檔名互不相同, 產物與分別建置者相同, 不留暫存檔', function() {
        let dir = path.join(root, 'both')
        put(dir, fxs)
        putSrc(dir)
        let r = childRun(`
let fs = (await import('fs')).default
let path = (await import('path')).default
let temps = []
let ori = fs.writeFileSync
fs.writeFileSync = (fp, ...args) => {
    if (path.basename(fp).startsWith('temp-')) {
        temps.push(path.basename(fp))
    }
    return ori(fp, ...args)
}
let r = []
for (let api of ['rollupWorker', 'rollupParfor']) {
    let f = (await import(process.argv[1] + api + '.mjs')).default
    let build = (n, tar) => f({ name: 'demo', type: 'function', fpSrc: './s/' + n + '.mjs', fpTar: './' + tar, runin: 'nodejs', bLog: false })
    await build('b', 'b1.js')
    await build('c', 'c1.js')
    temps = []
    await Promise.all([build('b', 'b2.js'), build('c', 'c2.js')])
    let codes = ['b1', 'c1', 'b2', 'c2'].map((n) => fs.readFileSync('./' + n + '.js', 'utf8'))
    r.push({ api, nTemp: temps.length, nDiff: new Set(temps).size, same: [codes[0] === codes[2], codes[1] === codes[3], codes[0] === codes[1]] })
}
process.stdout.write('__JSON__' + JSON.stringify(r))
`, [hrefSrc], { cwd: dir })
        assert.equal(r.status, 0, r.stderr.slice(0, 2000))
        for (let v of JSON.parse(r.stdout.split('__JSON__')[1])) {
            assert.ok(v.nTemp >= 4, `${v.api} ${v.nTemp}`)
            assert.deepEqual([v.nDiff, v.same], [v.nTemp, [true, true, false]], v.api)
        }
        assert.deepEqual(Object.keys(list(dir)), ['b1.js', 'b2.js', 'c1.js', 'c2.js'])
    })

})
