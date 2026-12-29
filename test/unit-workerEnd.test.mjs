import fs from 'fs'
import path from 'path'
import vm from 'vm'
import assert from 'assert/strict'
import { createRequire } from 'module'
import { Worker } from 'worker_threads'
import rollupWorkerCore from '../src/rollupWorkerCore.mjs'


//規格(規則帳本R42): 每次呼叫新建worker之產物(type為function且execFunctionByInstance、type為object且execObjectFunsByInstance)於Node端失敗時, 該次之worker結束後才以原錯誤拒絕,
//  故逐次等待之連續呼叫不累積未結束之worker; 成功者與公開之terminate不變, 瀏覽器端無從得知worker何時結束而不等


let root = path.resolve('./test/_tmp/workerEnd')
let load = createRequire(import.meta.url)

//mkHost: 載入umd產物並記錄其建立之worker; live為尚未結束者
let mkHost = (code) => {
    let live = new Set()
    let made = 0
    let ends = []
    class Tracked extends Worker {
        constructor(...args) {
            super(...args)
            made++
            live.add(this)
            ends.push(new Promise((resolve) => {
                this.once('exit', () => {
                    live.delete(this)
                    resolve()
                })
            }))
        }
    }
    let module = { exports: {} }
    vm.runInNewContext(code, { module, exports: module.exports, Buffer, console, require: (id) => (id === 'worker_threads' ? { Worker: Tracked } : load(id)) })
    return { f: module.exports, live, made: () => made, end: () => Promise.all(ends) }
}

let src = `
export default (x) => {
    if (x === 'throw') {
        throw new Error('fun-boom')
    }
    if (x === 'exit') {
        process.exit(3)
    }
    if (x === 'crash') {
        setTimeout(() => {
            throw new Error('late-boom')
        }, 0)
        return new Promise(() => {})
    }
    return x
}
`

//失敗之起因 → [引數, 拒絕值之文字]
let kinds = {
    引數無法複製: [() => {}, /could not be cloned/],
    函數拋錯: ['throw', /^(Error: )?fun-boom$/],
    worker自行退出: ['exit', /^worker exit, code\[3\]$/],
    worker未捕捉錯誤: ['crash', /late-boom/],
}


describe('每次呼叫新建worker之產物: 失敗時等該次worker結束才拒絕(規則帳本R42)', function() {

    this.timeout(180000)

    let codes = {}

    before(async function() {
        fs.rmSync(root, { recursive: true, force: true })
        fs.mkdirSync(root, { recursive: true })
        fs.writeFileSync(path.join(root, 'fun.mjs'), src)
        fs.writeFileSync(path.join(root, 'obj.mjs'), src.replace('export default', 'let go =') + '\nexport default { go }\n')
        fs.writeFileSync(path.join(root, 'fac.mjs'), 'export default () => ({ go: (x) => x })\n')
        let o = { name: 'x', formatOut: 'umd', runin: 'nodejs', bReturnCode: true, bMinify: false, bLog: false }
        codes.fun = await rollupWorkerCore({ ...o, type: 'function', fpSrc: path.join(root, 'fun.mjs') })
        codes.obj = await rollupWorkerCore({ ...o, type: 'object', funNames: ['go'], fpSrc: path.join(root, 'obj.mjs') })
        codes.fac = await rollupWorkerCore({ ...o, type: 'function', execFunctionByInstance: false, funNames: ['go'], fpSrc: path.join(root, 'fac.mjs') })
    })

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    for (let [mode, get] of [['fun', (h) => h.f], ['obj', (h) => h.f.go]]) {
        for (let [kind, [arg, want]] of Object.entries(kinds)) {
            it(`${mode}: ${kind}, 拒絕時該次worker已結束, 拒絕值為原錯誤`, async function() {
                let h = mkHost(codes[mode])
                let nLives = []
                for (let i = 0; i < 4; i++) {
                    let e = await get(h)(arg).then(() => 'resolved', (err) => err)
                    nLives.push(h.live.size)
                    assert.match(e && e.message !== undefined ? e.message : String(e), want)
                }
                assert.deepEqual([nLives, h.made()], [[0, 0, 0, 0], 4])
            })
        }

        it(`${mode}: 成功者照常回傳, worker其後結束; 同時進行之他次呼叫不受失敗者影響`, async function() {
            let h = mkHost(codes[mode])
            let f = get(h)
            let rs = await Promise.allSettled([f(1), f('throw'), f(2), f(() => {}), f(undefined)])
            assert.deepEqual(rs.map((r) => (r.status === 'fulfilled' ? r.value : 'rejected')), [1, 'rejected', 2, 'rejected', undefined])
            await h.end()
            assert.deepEqual([h.live.size, h.made()], [0, 5])
        })
    }

    it('worker建立失敗: 以原錯誤拒絕, 不懸置', async function() {
        for (let mode of ['fun', 'obj']) {
            let module = { exports: {} }
            class Bad {
                constructor() {
                    throw new Error('ctor-boom')
                }
            }
            vm.runInNewContext(codes[mode], { module, exports: module.exports, Buffer, console, require: (id) => (id === 'worker_threads' ? { Worker: Bad } : load(id)) })
            let f = mode === 'fun' ? module.exports : module.exports.go
            assert.equal((await f(1).then(() => null, (e) => e)).message, 'ctor-boom')
        }
    })

    it('工廠模式: 公開之terminate仍無回傳值, 呼叫後worker結束', async function() {
        let h = mkHost(codes.fac)
        let o = h.f()
        assert.equal(await o.go(5), 5)
        assert.equal(o.terminate(), undefined)
        await h.end()
        assert.equal(h.live.size, 0)
    })

})
