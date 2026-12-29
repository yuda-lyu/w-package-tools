import assert from 'assert/strict'
import { createRequire, syncBuiltinESMExports } from 'module'
import parfor from '../src/parfor.mjs'


//規格(規則帳本R8): src/parfor.mjs之整批落定
//①cb一律等待(可為async): 其Promise完成才計該job完成並派下一個, 全部完成才resolve; cb拋錯或回傳被拒之Promise即整批以該原因reject(不論原因為何值), 不留未處理之拒絕
//②不論成敗, resolve與reject皆在全部worker結束之後
//③jobs於進入時複製(一層), 其後增刪、替換不影響本批
//④失敗之job於results為undefined而非缺項; worker送來非協定之訊息即整批reject


let fpWorker = new URL('./fixtures/parfor_worker.mjs', import.meta.url)
let wt = createRequire(import.meta.url)('worker_threads')

//⑤worker只得送出已派出而未完成之索引, 每個索引只計一次; 其餘(重送、尚未派出)同非協定之訊息
let MSG = 'invalid message from worker: must be an object with k, the index of a job in progress'

let delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

//run: 執行parfor(5秒未落定視為懸置), 回傳{ state, v, e, nLive, unhandled }; nLive為落定當下尚未結束之worker數(未建立者以nMade為0得知)
let run = async (jobs, opt, after = null) => {
    let live = new Set()
    let nMade = 0
    let unhandled = []
    let onUnhandled = (e) => unhandled.push(e)
    let WorkerOri = wt.Worker
    wt.Worker = class extends WorkerOri {
        constructor(...args) {
            super(...args)
            nMade++
            live.add(this)
            this.on('exit', () => live.delete(this))
        }
    }
    syncBuiltinESMExports()
    process.on('unhandledRejection', onUnhandled)
    let t
    try {
        let pm = parfor(fpWorker, jobs, opt)
        if (after) {
            after(live)
        }
        let r = await Promise.race([
            pm.then((v) => ({ state: 'resolve', v, nLive: live.size }), (e) => ({ state: 'reject', e, nLive: live.size })),
            new Promise((resolve) => {
                t = setTimeout(() => resolve({ state: 'hang', nLive: live.size }), 5000)
            }),
        ])
        await delay(150) //其後才到之拒絕亦收入
        return { ...r, nMade, unhandled }
    }
    finally {
        clearTimeout(t)
        process.off('unhandledRejection', onUnhandled)
        wt.Worker = WorkerOri
        syncBuiltinESMExports()
        for (let wk of live) {
            await wk.terminate()
        }
    }
}

//quietErr: 期間內收集console.error(失敗之job會印出)
let quietErr = async (fn) => {
    let lines = []
    let ori = console.error
    console.error = (...a) => lines.push(a.join(' '))
    try {
        return { r: await fn(), lines }
    }
    finally {
        console.error = ori
    }
}


describe('parfor之整批落定(規則帳本R8)', function() {

    this.timeout(60000)

    it('async cb: 全部完成才resolve, 同時進行之cb數不超過takeLimit; resolve時全部worker已結束', async function() {
        let nNow = 0
        let nMax = 0
        let ends = []
        let r = await run([0, 1, 2, 3, 4, 5].map((v) => ({ v })), {
            takeLimit: 2,
            cb: async (v, k) => {
                nNow++
                nMax = Math.max(nMax, nNow)
                await delay(30)
                nNow--
                ends.push([k, v])
            },
        })
        assert.deepEqual([r.state, r.v, r.nMade, r.nLive], ['resolve', undefined, 2, 0])
        assert.deepEqual(ends.sort((a, b) => a[0] - b[0]), [[0, 0], [1, 2], [2, 4], [3, 6], [4, 8], [5, 10]])
        assert.equal(nMax <= 2, true, `同時${nMax}個`)
    })

    for (let [name, cb, want] of [
        ['回傳被拒之Promise', () => Promise.reject(new Error('cb-async-boom')), 'cb-async-boom'],
        ['async函數稍後拋錯', async () => {
            await delay(20)
            throw new Error('cb-late-boom')
        }, 'cb-late-boom'],
        ['同步拋錯', () => {
            throw new Error('cb-sync-boom')
        }, 'cb-sync-boom'],
    ]) {
        it(`cb: ${name}, 整批以該錯誤reject, 沒有未處理之拒絕; reject時全部worker已結束`, async function() {
            let r = await run([{ v: 1 }, { v: 2 }, { v: 3 }], { takeLimit: 2, cb })
            assert.deepEqual([r.state, r.e && r.e.message, r.nMade, r.nLive, r.unhandled.length], ['reject', want, 2, 0, 0])
        })
    }

    it('cb以undefined、null、空字串為拒絕原因: 仍為reject, 不當成完成', async function() {
        for (let reason of [undefined, null, '']) {
            for (let cb of [() => Promise.reject(reason), () => {
                throw reason
            }]) {
                let r = await run([{ v: 1 }, { v: 2 }], { takeLimit: 1, cb })
                assert.deepEqual([r.state, r.e, r.nLive], ['reject', reason, 0], String(reason))
            }
        }
    })

    it('已因他項失敗而reject後, 尚在進行之cb其後被拒亦不成為未處理之拒絕, 不再呼叫cb', async function() {
        let calls = []
        let r = await run([{ v: 1 }, { v: 2 }, { v: 3 }, { v: 4 }], {
            takeLimit: 2,
            cb: (v, k) => {
                calls.push(k)
                return delay(calls.length === 1 ? 100 : 10).then(() => {
                    throw new Error(`boom-${calls.length}`)
                })
            },
        })
        assert.deepEqual([r.state, r.e.message, r.nLive, r.unhandled.length, calls.length], ['reject', 'boom-2', 0, 0, 2])
    })

    it('worker中途退出、job無法複製而reject時, 其餘worker亦已結束', async function() {
        let busy = { v: 1, busy: 300 }
        let r = await run([busy, { v: 2, exit0: true }, busy], { takeLimit: 3 })
        assert.deepEqual([r.state, r.e.message.includes('code 0'), r.nMade, r.nLive], ['reject', true, 3, 0])
        r = await run([busy, { v: 2, f: () => 1 }], { takeLimit: 2 })
        assert.deepEqual([r.state, /could not be cloned/.test(String(r.e)), r.nMade, r.nLive], ['reject', true, 2, 0])
    })

    it('呼叫後增刪、替換jobs: 結果為進入當時之內容', async function() {
        let jobs = [{ v: 1 }, { v: 2 }, { v: 3 }]
        let r = await run(jobs, { takeLimit: 1, returnResult: true }, () => {
            jobs[1] = { v: 100 }
            jobs.length = 2
            jobs.push({ v: 200 }, { v: 300 })
        })
        assert.deepEqual([r.state, r.v], ['resolve', [2, 4, 6]])
    })

    it('失敗之job於results為undefined而非缺項(可逐項走訪)', async function() {
        let { r, lines } = await quietErr(() => run([{ v: 1, bad: true }, { v: 2 }], { takeLimit: 1, returnResult: true }))
        assert.deepEqual([r.state, 0 in r.v, r.v.map((x) => x === undefined), r.v[1]], ['resolve', true, [true, false], 4])
        assert.equal(lines.length, 1)
        assert.match(lines[0], /^parfor: job 0 失敗/)

        //失敗者為末位時, 長度仍為工作數
        let r2 = (await quietErr(() => run([{ v: 1 }, { v: 2, bad: true }, { v: 3, bad: true }], { takeLimit: 1, returnResult: true }))).r
        assert.deepEqual([r2.state, r2.v.length, [0, 1, 2].map((k) => k in r2.v), r2.v[0]], ['resolve', 3, [true, true, true], 2])
    })

    it('worker之結果於宿主端反序列化失敗(messageerror): 整批以該錯誤reject, 不懸置', async function() {
        //真實情形該則結果不會送達; 於worker尚在處理時代為發出該事件
        let err = new Error('messageerror-in-host')
        let r = await run([{ v: 1, busy: 1500 }], { takeLimit: 1 }, (live) => [...live][0].emit('messageerror', err))
        assert.deepEqual([r.state, r.e === err, r.nMade, r.nLive], ['reject', true, 1, 0])
    })

    it('worker送來非協定之訊息(非物件、無k、k不在範圍內): 整批reject並帶碼, 不懸置、不呼叫cb', async function() {
        for (let raw of [null, undefined, 5, 'x', { r: 1 }, { k: -1, r: 1 }, { k: 2, r: 1 }, { k: 0.5, r: 1 }, { k: '0', r: 1 }]) {
            let nCb = 0
            let r = await run([{ v: 1, raw: [raw] }, { v: 2, raw: [raw] }], {
                takeLimit: 1,
                returnResult: true,
                cb: () => {
                    nCb++
                },
            })
            let label = JSON.stringify([raw])
            assert.deepEqual([r.state, r.e && r.e.code, r.nLive, nCb], ['reject', 'WPT_PARFOR_MESSAGE', 0, 0], label)
            assert.equal(r.e.message, MSG, label)
        }
    })

    //重複計入時完成數先到齊: 其餘job之結果遺漏而整批仍成功
    for (let [name, jobs, takeLimit, wantCb] of [
        ['重送已完成之索引', [{ v: 1, raws: [{ k: 0, r: 'a' }, { k: 0, r: 'b' }] }, { v: 2, busy: 200 }], 1, [[0, 'a']]],
        ['重送已回報失敗之索引', [{ v: 1, raws: [{ k: 0, err: 'e' }, { k: 0, r: 'b' }] }, { v: 2, busy: 200 }], 1, [[0, undefined]]],
        ['送出尚未派出之索引', [{ v: 1, raws: [{ k: 2, r: 'a' }] }, { v: 2 }, { v: 3 }], 1, []],
    ]) {
        it(`${name}: 整批以WPT_PARFOR_MESSAGE拒絕, 不當成另一個job完成`, async function() {
            let calls = []
            let { r } = await quietErr(() => run(jobs, { takeLimit, returnResult: true, cb: (v, k) => calls.push([k, v]) }))
            assert.deepEqual([r.state, r.e && r.e.code, r.e && r.e.message, r.nLive, r.unhandled.length], ['reject', 'WPT_PARFOR_MESSAGE', MSG, 0, 0])
            assert.deepEqual(calls, wantCb)
        })
    }

    it('同一索引於其cb尚未完成時重送: 拒絕, 該job之cb只呼叫一次', async function() {
        let calls = []
        let r = await run([{ v: 1, raws: [{ k: 0, r: 'a' }, { k: 0, r: 'b' }] }, { v: 2, busy: 200 }], {
            takeLimit: 2,
            returnResult: true,
            cb: async (v, k) => {
                calls.push([k, v])
                await delay(100)
            },
        })
        assert.deepEqual([r.state, r.e && r.e.code, r.nLive, r.unhandled.length], ['reject', 'WPT_PARFOR_MESSAGE', 0, 0])
        assert.deepEqual(calls, [[0, 'a']])
    })

    it('一個worker先後送出兩個已派出之索引: 各計一次, 其餘照常完成', async function() {
        //takeLimit為2: 索引0、1同時派出, 由持有0者代為送出1; 持有1者其後不再送出
        let r = await run([{ v: 1, raws: [{ k: 0, r: 'a' }, { k: 1, r: 'b' }] }, { v: 2, raws: [] }, { v: 3 }, { v: 4 }], { takeLimit: 2, returnResult: true })
        assert.deepEqual([r.state, r.v, r.nLive], ['resolve', ['a', 'b', 6, 8], 0])
    })

})
