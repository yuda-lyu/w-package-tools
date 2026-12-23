import path from 'path'
import fs from 'fs'
import vm from 'vm'
import assert from 'assert'
import { pathToFileURL } from 'url'
import rollupWorker from '../src/rollupWorker.mjs'
import childRun from './tools/childRun.mjs'
import createBrowserSim from './tools/browserSim.mjs'


//規格(規則帳本R34): worker產物之對外物件(工廠模式)派發事件時, 某監聽者拋錯不中斷其餘監聽者、不成為宿主之uncaughtException、不影響呼叫之結果;
//其錯誤交error監聽者({ fun: 'listener', name, msg, args }), 無error監聽者時以console.error只印安全摘要(不含拋出之訊息); 監聽者皆正常時之次數、次序、內容與once之行為不變


let fdTmp = path.resolve('./test/_tmp/workerListener')
let fpSrc = path.resolve(fdTmp, 'fxFac.mjs')
let fdInst = path.resolve(fdTmp, 'inst/node_modules/w-package-tools') //安裝形態之副本

const FX = `import EventEmitter from 'eventemitter3'
function fxFac(n) {
    let ev = new EventEmitter()
    ev.run = async (v) => {
        ev.emit('tick', { v, n })
        return v * 2
    }
    ev.crash = async () => {
        setTimeout(() => {
            throw new Error('crash-x')
        }, 0)
        return new Promise(() => {})
    }
    return ev
}
export default fxFac
`

//body: 於宿主執行之本體(f為產物匯出之工廠函數), 每段回傳可序列化之結果
let bodies = {

    //監聽者正常(基準): 依註冊序、once只一次、只收一個引數
    normal: `
        let ev = f(7)
        let log = []
        ev.on('tick', function () { log.push(['a', arguments.length, arguments[0]]) })
        ev.once('tick', (m) => log.push(['once', m.v]))
        ev.on('tick', (m) => log.push(['b', m.v]))
        let rs = [await ev.run(1), await ev.run(2)]
        ev.terminate()
        return { log, rs }
    `,

    //首個監聽者拋錯, 有error監聽者
    withError: `
        let ev = f(7)
        let log = []
        ev.on('error', (e) => log.push(['error', e.fun, e.name, e.msg.message, e.args]))
        ev.on('tick', () => {
            log.push(['a'])
            throw new Error('boom-SECRET')
        })
        ev.on('tick', (m) => log.push(['b', m.v]))
        let rs = [await ev.run(1), await ev.run(2)]
        ev.terminate()
        return { log, rs }
    `,

    //首個監聽者拋錯, 無error監聽者
    noError: `
        let ev = f(7)
        let log = []
        ev.on('tick', () => {
            log.push(['a'])
            throw new Error('boom-SECRET')
        })
        ev.on('tick', (m) => log.push(['b', m.v]))
        let rs = [await ev.run(1), await ev.run(2)]
        ev.terminate()
        return { log, rs }
    `,

    //error事件之首個監聽者拋錯(worker崩潰): 其餘error監聽者照收, 呼叫中之pending照常reject
    errorListener: `
        let ev = f(7)
        let log = []
        ev.on('error', () => {
            log.push(['a'])
            throw new Error('boom-SECRET')
        })
        ev.on('error', (e) => log.push(['b', String((e && e.message) || e)]))
        let r = await ev.crash().then(() => 'resolve', (e) => 'reject:' + String((e && e.message) || e))
        let r2 = await ev.run(1).then(() => 'resolve', (e) => 'reject')
        return { log, r, r2 }
    `,
}

let opt = { name: 'fxFac', type: 'function', execFunctionByInstance: false, funNames: ['run', 'crash'], evNames: ['tick'], fpSrc, bLog: false }
let fpNode = {}
let fpBrw = ''

//runNode: 於乾淨子程序執行(宿主之uncaughtException即非0結束)
let runNode = (fp, body) => {
    let r = childRun(`
let { pathToFileURL } = require('url')
let f = (await import(pathToFileURL(process.argv[1]).href)).default
let out = await (async () => { ${body} })()
console.log('OUT=' + JSON.stringify(out))
`, [fp], { timeout: 20000 })
    let m = r.stdout.match(/OUT=(.*)/)
    return { out: m ? JSON.parse(m[1]) : null, status: r.status, timedOut: r.timedOut, stderr: r.stderr }
}

//runBrw: 以vm模擬瀏覽器執行
let runBrw = async (fp, body) => {
    let sim = createBrowserSim()
    let f = sim.load(fs.readFileSync(fp, 'utf8'), 'fxFac')
    return vm.compileFunction(`return (async () => { ${body} })()`, ['f', 'setTimeout'])(f, setTimeout)
}


describe('worker產物之事件監聽者拋錯(規則帳本R34)', function() {

    this.timeout(180000)

    before(async function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdTmp, { recursive: true })
        fs.writeFileSync(fpSrc, FX, 'utf8')
        fs.cpSync('./src', path.resolve(fdInst, 'src'), { recursive: true })
        fs.copyFileSync('./package.json', path.resolve(fdInst, 'package.json'))
        let o = opt
        for (let [k, cfg] of [['es', { formatOut: 'es' }], ['umd', { formatOut: 'umd', bMinify: false }]]) {
            fpNode[k] = path.resolve(fdTmp, `n.${k === 'es' ? 'mjs' : 'umd.js'}`)
            await rollupWorker({ ...o, ...cfg, runin: 'nodejs', fpTar: fpNode[k] })
        }
        fpBrw = path.resolve(fdTmp, 'b.umd.js')
        await rollupWorker({ ...o, formatOut: 'umd', runin: 'browser', fpTar: fpBrw })
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    let wantNormal = { log: [['a', 1, { v: 1, n: 7 }], ['once', 1], ['b', 1], ['a', 1, { v: 2, n: 7 }], ['b', 2]], rs: [2, 4] }

    for (let k of ['es', 'umd']) {

        it(`nodejs(${k}): 監聽者皆正常時之次數、次序、內容與once不變`, function() {
            let r = runNode(fpNode[k], bodies.normal)
            assert.strict.deepStrictEqual([r.out, r.status, r.stderr], [wantNormal, 0, ''])
        })

        it(`nodejs(${k}): 首個監聽者拋錯, 其餘監聽者照收、呼叫照常resolve、宿主不中止, 錯誤交error監聽者`, function() {
            let r = runNode(fpNode[k], bodies.withError)
            //R34: 錯誤監聽者收{ fun, name, msg, args }, args為該事件之引數
            let err = (v) => ['error', 'listener', 'tick', 'boom-SECRET', [{ v, n: 7 }]]
            assert.strict.deepStrictEqual(r.out, { log: [['a'], err(1), ['b', 1], ['a'], err(2), ['b', 2]], rs: [2, 4] }, r.stderr)
            assert.strict.deepStrictEqual([r.status, r.stderr], [0, ''])
        })

        it(`nodejs(${k}): 無error監聽者時只於stderr印安全摘要(不含拋出之訊息), 其餘照常`, function() {
            let r = runNode(fpNode[k], bodies.noError)
            assert.strict.deepStrictEqual([r.out, r.status], [{ log: [['a'], ['b', 1], ['a'], ['b', 2]], rs: [2, 4] }, 0], r.stderr)
            assert.strict.deepStrictEqual(r.stderr.split('[wsemi w-package-tools worker] listener threw').length - 1, 2, r.stderr)
            assert.strict.ok(!r.stderr.includes('SECRET'), r.stderr)
        })

        it(`nodejs(${k}): error事件之首個監聽者拋錯, 其餘error監聽者照收、pending照常reject、其後呼叫立即reject、宿主不中止`, function() {
            let r = runNode(fpNode[k], bodies.errorListener)
            assert.strict.deepStrictEqual([r.out, r.status], [{ log: [['a'], ['b', 'crash-x']], r: 'reject:crash-x', r2: 'reject' }, 0], r.stderr)
        })

    }

    it('browser(vm模擬): 監聽者皆正常時不變; 首個監聽者拋錯時其餘照收、呼叫照常resolve, 錯誤交error監聽者', async function() {
        assert.strict.deepStrictEqual(JSON.parse(JSON.stringify(await runBrw(fpBrw, bodies.normal))), wantNormal)
        let r = JSON.parse(JSON.stringify(await runBrw(fpBrw, bodies.withError)))
        let err = (v) => ['error', 'listener', 'tick', 'boom-SECRET', [{ v, n: 7 }]]
        assert.strict.deepStrictEqual(r, { log: [['a'], err(1), ['b', 1], ['a'], err(2), ['b', 2]], rs: [2, 4] })
    })

    //R34: 內附之派發函數以文字內嵌, 使用者之external以正規式比中套件安裝位置或其檔名時, 產物仍自足: 不引用建置機之絕對路徑, 可載入、可呼叫
    //  使用端安裝本套件時內附檔位於node_modules下, 於本庫內執行則不在該夾下, 故以安裝形態之副本(before所建)建置
    for (let [i, ext] of [/node_modules/, /evEmit/].entries()) {

        for (let k of ['es', 'umd']) {

            it(`nodejs(${k}): external為[${ext}]時產物不含本機路徑, 可載入、可呼叫, 監聽者拋錯照樣隔離`, async function() {
                let fp = path.resolve(fdTmp, `x${i}.${k === 'es' ? 'mjs' : 'umd.js'}`)
                let rollupWorkerInst = (await import(pathToFileURL(path.resolve(fdInst, 'src/rollupWorker.mjs')).href)).default
                await rollupWorkerInst({ ...opt, formatOut: k, bMinify: false, runin: 'nodejs', external: [ext], fpTar: fp })
                let c = fs.readFileSync(fp, 'utf8')
                assert.strict.deepStrictEqual(c.match(/["'`][A-Za-z]:[\\/][^"'`]*/g), null)
                assert.strict.ok(!/wpf_evEmit\.umd\.js/.test(c), c.slice(0, 500))
                let r = runNode(fp, bodies.withError)
                let err = (v) => ['error', 'listener', 'tick', 'boom-SECRET', [{ v, n: 7 }]]
                assert.strict.deepStrictEqual([r.out, r.status, r.stderr], [{ log: [['a'], err(1), ['b', 1], ['a'], err(2), ['b', 2]], rs: [2, 4] }, 0, ''])
            })

        }

    }

    it('browser(vm模擬): 頁面有define.amd與同名全域時, 只由產物本身登記一次模組, 內嵌之派發函數不登記、不寫入亦不改用全域', async function() {
        let sim = createBrowserSim()
        sim.load(`var defs = []; var define = function () { defs.push([].slice.call(arguments)) }; define.amd = {}; var evEmit = 'USER1'; var wpf_evEmit = 'USER2'; var keys0 = Object.keys(window).concat('keys0')`, 'defs')
        let defs = sim.load(fs.readFileSync(fpBrw, 'utf8'), 'defs')
        assert.strict.deepStrictEqual(defs.length, 1)
        let f = defs[0][defs[0].length - 1]()
        let r = JSON.parse(JSON.stringify(await vm.compileFunction(`return (async () => { ${bodies.withError} })()`, ['f', 'setTimeout'])(f, setTimeout)))
        assert.strict.deepStrictEqual(r.rs, [2, 4])
        assert.strict.deepStrictEqual(r.log.filter((v) => v[0] === 'error').length, 2)
        let st = sim.load(`var st = [defs.length, evEmit, wpf_evEmit, Object.keys(window).filter(function (k) { return keys0.indexOf(k) < 0 && k !== 'st' }).join()]`, 'st')
        assert.strict.deepStrictEqual([...st], [1, 'USER1', 'USER2', ''])
    })

    it('browser(vm模擬): 頁面有同名之module全域時, 內嵌之派發函數不改寫它, 產物照樣可用', async function() {
        let sim = createBrowserSim()
        sim.load(`var module = { exports: { user: 1 } }`, 'module') //無exports全域, 故產物本身亦不走CommonJS分支
        let f = sim.load(fs.readFileSync(fpBrw, 'utf8'), 'fxFac')
        let r = await vm.compileFunction(`return (async () => { ${bodies.withError} })()`, ['f', 'setTimeout'])(f, setTimeout)
        assert.strict.deepStrictEqual([...r.rs], [2, 4])
        assert.strict.deepStrictEqual(sim.load('var mk = JSON.stringify(module)', 'mk'), '{"exports":{"user":1}}')
    })

})
