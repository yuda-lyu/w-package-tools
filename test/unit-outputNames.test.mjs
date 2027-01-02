import fs from 'fs'
import path from 'path'
import assert from 'assert/strict'
import rollupCode from '../src/rollupCode.mjs'
import rollupFile from '../src/rollupFile.mjs'
import rollupFiles from '../src/rollupFiles.mjs'
import rollupWorker from '../src/rollupWorker.mjs'
import rollupWorkerCore from '../src/rollupWorkerCore.mjs'


//規格:
//①(規則帳本R40)rollupFiles於清空輸出夾與建置之前先算出全部輸出檔, 有相同者(不分大小寫, 各平台一致)即拒並列出相撞之入口, 輸出夾內既有之檔不變; 未給輸出夾(回傳程式碼)與rollupFile單檔者不受影響
//②(規則帳本R40)hookNameDist於一次呼叫中每個入口只執行一次
//③(規則帳本R40)各檔之建置不收到整份入口清單
//④(規則帳本R14)rollupCode之暫存檔名以UTF-8計不超過150位元組(含副檔名), 不切斷字元; formatIn過長者視為未給


let root = path.resolve('./test/_tmp/outputNames')
let seq = 0

let mk = (names) => {
    let dir = path.join(root, `c${++seq}`)
    fs.mkdirSync(path.join(dir, 's'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'out'), { recursive: true })
    names.forEach((n, i) => fs.writeFileSync(path.join(dir, 's', n), `export default 'value-${i}'\n`))
    fs.writeFileSync(path.join(dir, 'out', 'keep.txt'), 'keep')
    return { fdSrc: path.join(dir, 's'), fdTar: path.join(dir, 'out') }
}
let ls = (fd) => fs.readdirSync(fd).sort()
let rejOf = (pm) => pm.then((v) => ({ ok: true, v }), (e) => ({ ok: false, code: e.code, msg: e.message, duplicates: e.duplicates, isErr: e instanceof Error }))
let base = { format: 'es', bSourcemap: false, bMinify: false, bBanner: false, bLog: false }
let MSG = (s) => `invalid opt.fns: the output files of ${s} are the same (case-insensitive), rename the source files or give different names by opt.hookNameDist`


describe('rollupFiles: 輸出檔相同之入口於清空前即拒(規則帳本R40)', function() {

    this.timeout(180000)

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    it('kebabCase後同名: 拒絕並列出相撞之入口, 輸出夾內既有之檔不變', async function() {
        let d = mk(['parseCSV.mjs', 'parse-csv.mjs', 'other.mjs'])
        for (let fns of [['parseCSV.mjs', 'parse-csv.mjs'], ['parse-csv.mjs', 'other.mjs', 'parseCSV.mjs']]) {
            let g = fns.filter((s) => s !== 'other.mjs')
            let r = await rejOf(rollupFiles({ ...base, ...d, fns, nameDistType: 'kebabCase' }))
            assert.deepEqual(r, { ok: false, code: 'WPT_DUPLICATE_OUTPUT', msg: MSG(`[${g.join(', ')}]`), duplicates: [g], isErr: true })
            assert.deepEqual(ls(d.fdTar), ['keep.txt'])
        }
    })

    it('副檔名不同而主檔名相同、只差大小寫、hookNameDist回傳相同名稱、同一檔列兩次: 皆拒; 多組相撞者逐組列出', async function() {
        let d = mk(['a.mjs', 'a.js', 'b.mjs', 'b.js', 'c.mjs'])
        let rows = [
            [{ fns: ['a.mjs', 'a.js'] }, [['a.mjs', 'a.js']]],
            [{ fns: ['a.mjs', 'b.mjs'], hookNameDist: (name) => (name === 'a' ? 'Main' : 'main') }, [['a.mjs', 'b.mjs']]],
            [{ fns: ['a.mjs', 'b.mjs', 'c.mjs'], hookNameDist: () => 'main' }, [['a.mjs', 'b.mjs', 'c.mjs']]],
            [{ fns: ['a.mjs', 'b.mjs'], hookNameDist: (name) => (name === 'a' ? 'main' : 'x/../main') }, [['a.mjs', 'b.mjs']]],
            [{ fns: ['c.mjs', 'c.mjs'] }, [['c.mjs', 'c.mjs']]],
            [{ fns: ['a.mjs', 'b.mjs', 'c.mjs', 'b.js', 'a.js'] }, [['a.mjs', 'a.js'], ['b.mjs', 'b.js']]],
            [{ fns: { x: 'a.mjs', y: 'a.js' } }, [['a.mjs', 'a.js']]],
        ]
        for (let [o, want] of rows) {
            let r = await rejOf(rollupFiles({ ...base, ...d, ...o }))
            assert.deepEqual([r.ok, r.code, r.duplicates, r.msg], [false, 'WPT_DUPLICATE_OUTPUT', want, MSG(want.map((g) => `[${g.join(', ')}]`).join(', '))], JSON.stringify(o.fns))
            assert.deepEqual(ls(d.fdTar), ['keep.txt'])
        }
    })

    it('不分大小寫之比對同Windows之檔案系統(逐字元): 詞尾之Σ與σ為同一檔而拒, 與ς為不同檔而照常建置', async function() {
        let d = mk(['a.mjs', 'b.mjs'])
        let run = (m, n) => rejOf(rollupFiles({ ...base, ...d, fns: ['a.mjs', 'b.mjs'], hookNameDist: (name) => (name === 'a' ? m : n) }))
        let r = await run('ΑΣ_x', 'ασ_x')
        assert.deepEqual([r.ok, r.code, r.duplicates], [false, 'WPT_DUPLICATE_OUTPUT', [['a.mjs', 'b.mjs']]])
        assert.deepEqual(ls(d.fdTar), ['keep.txt'])
        r = await run('ΑΣ_x', 'ας_x')
        assert.equal(r.ok, true, r.msg)
        assert.deepEqual(ls(d.fdTar), ['ΑΣ_x.es.mjs', 'ας_x.es.mjs'])
    })

    it('輸出名稱皆不同者照常建置: hookNameDist每個入口只執行一次, 引數為名稱、主檔名、檔名; 陣列與物件容器皆依各入口之名稱輸出', async function() {
        for (let kind of ['array', 'object']) {
            let d = mk(['parseCSV.mjs', 'toText.mjs'])
            let calls = []
            let fns = kind === 'array' ? ['parseCSV.mjs', 'toText.mjs'] : { p: 'parseCSV.mjs', t: 'toText.mjs' }
            await rollupFiles({
                ...base,
                ...d,
                fns,
                nameDistType: 'kebabCase',
                hookNameDist: (...args) => {
                    calls.push(args)
                    return `${args[0]}-${calls.length}` //每次執行結果不同: 只執行一次時檢查所用之名稱即輸出之名稱
                },
            })
            assert.deepEqual(calls, [['parse-csv', 'parseCSV', 'parseCSV.mjs'], ['to-text', 'toText', 'toText.mjs']], kind)
            assert.deepEqual(ls(d.fdTar), ['parse-csv-1.es.mjs', 'to-text-2.es.mjs'], kind)
            assert.ok(fs.readFileSync(path.join(d.fdTar, 'parse-csv-1.es.mjs'), 'utf8').includes('value-0'), kind)
            assert.ok(fs.readFileSync(path.join(d.fdTar, 'to-text-2.es.mjs'), 'utf8').includes('value-1'), kind)
        }
    })

    it('hookNameDist拋錯: 於清空前即以該錯誤拒絕, 輸出夾內既有之檔不變', async function() {
        let d = mk(['a.mjs', 'b.mjs'])
        let err = new Error('hook-boom')
        let r = await rollupFiles({
            ...base,
            ...d,
            fns: ['a.mjs', 'b.mjs'],
            hookNameDist: (name) => {
                if (name === 'b') {
                    throw err
                }
                return name
            },
        }).then(() => null, (e) => e)
        assert.ok(r === err)
        assert.deepEqual(ls(d.fdTar), ['keep.txt'])
    })

    it('未給輸出夾(回傳程式碼): 名稱相同者仍各自回傳, 不拒', async function() {
        let d = mk(['a.mjs', 'a.js'])
        let r = await rollupFiles({ ...base, fdSrc: d.fdSrc, fns: ['a.mjs', 'a.js'] })
        assert.deepEqual(r.map((c) => c.match(/value-\d/)[0]), ['value-0', 'value-1'])
    })

    it('rollupFile單檔: 輸出名稱與既有檔相同者照常覆寫', async function() {
        let d = mk(['a.mjs', 'a.js'])
        for (let [fn, v] of [['a.mjs', 'value-0'], ['a.js', 'value-1']]) {
            assert.equal(await rollupFile({ ...base, ...d, fn }), 'finish')
            assert.ok(fs.readFileSync(path.join(d.fdTar, 'a.es.mjs'), 'utf8').includes(v))
        }
    })

    it('hookNameDist之第三引數: 以fpSrc給來源檔而無fn者為空字串', async function() {
        let d = mk(['a.mjs'])
        let calls = []
        await rollupFile({
            ...base,
            fpSrc: path.join(d.fdSrc, 'a.mjs'),
            fdTar: d.fdTar,
            hookNameDist: (...args) => {
                calls.push(args)
                return args[0]
            },
        })
        assert.deepEqual(calls, [['a', 'a', '']])
    })

    it('rollupWorker與rollupWorkerCore之hookNameDist: 以其回傳值為umd之全域名稱, 引數為經nameDistType處理之名稱、主檔名、檔名; 未給或非函數者不採用', async function() {
        let d = mk(['addOne.mjs'])
        fs.writeFileSync(path.join(d.fdSrc, 'addOne.mjs'), 'export default (n) => n + 1\n')
        for (let [k, fun] of [['rollupWorker', rollupWorker], ['rollupWorkerCore', rollupWorkerCore]]) {
            for (let [nameDistType, name] of [[null, 'addOne'], ['kebabCase', 'add-one']]) {
                for (let [hook, want] of [[null, name], ['hookedName', name], [() => 'hookedName', 'hookedName']]) {
                    let calls = []
                    let bFun = typeof hook === 'function'
                    let hookNameDist = bFun
                        ? (...args) => {
                            calls.push(args)
                            return hook()
                        }
                        : hook
                    let fpTar = path.join(d.fdTar, 'addOne.wk.umd.js')
                    await fun({ ...base, name: 'addOne', type: 'function', fpSrc: path.join(d.fdSrc, 'addOne.mjs'), fpTar, formatOut: 'umd', runin: 'browser', nameDistType, hookNameDist })
                    let msg = `${k} ${nameDistType} ${bFun ? 'function' : hook}`
                    let m = /global(?:\.(\w+)|\["([\w-]+)"\]) = factory\(/.exec(fs.readFileSync(fpTar, 'utf8'))
                    assert.equal(m && (m[1] || m[2]), want, msg)
                    assert.equal(calls.length > 0, bFun, msg)
                    for (let args of calls) {
                        assert.deepEqual(args, [name, 'addOne', 'addOne.mjs'], msg)
                    }
                }
            }
        }
    })

    it('輸出之副檔名: 未給ext者es為mjs、其餘為js; ext只收js與mjs, 其他視為js', async function() {
        let d = mk(['a.mjs'])
        for (let [o, want] of [
            [{ format: 'es' }, 'a.es.mjs'],
            [{ format: 'umd' }, 'a.umd.js'],
            [{ format: 'es', ext: 'js' }, 'a.es.js'],
            [{ format: 'umd', ext: 'mjs' }, 'a.umd.mjs'],
            [{ format: 'es', ext: 'ts' }, 'a.es.js'],
        ]) {
            await rollupFiles({ ...base, ...d, fns: ['a.mjs'], ...o })
            assert.deepEqual(ls(d.fdTar), [want], JSON.stringify(o))
        }
    })

    it('replace以呼叫當下之快照供各檔使用: 建置途中改寫所給之物件, 後面之檔仍同前面之檔', async function() {
        let d = mk(['a.mjs', 'b.mjs', 'c.mjs'])
        let fns = ls(d.fdSrc)
        for (let fn of fns) {
            fs.writeFileSync(path.join(d.fdSrc, fn), 'export default __THE_VALUE__\n')
        }
        let replace = { __THE_VALUE__: `'first'` }
        let pm = rollupFiles({ ...base, ...d, fns, replace })
        replace.__THE_VALUE__ = `'second'`
        await pm
        assert.deepEqual(ls(d.fdTar).map((fn) => fs.readFileSync(path.join(d.fdTar, fn), 'utf8').match(/first|second/)[0]), ['first', 'first', 'first'])
    })

    it('各檔之建置不收到整份入口清單: 清單之複製次數不隨入口數增加', async function() {
        let ori = Array.prototype[Symbol.iterator]
        let ns = []
        for (let n of [2, 6]) {
            let names = Array.from({ length: n }, (_, i) => `entry${i}.mjs`)
            let d = mk(names)
            let k = 0
            Array.prototype[Symbol.iterator] = function() { // eslint-disable-line no-extend-native
                if (this.length === n && this[0] === 'entry0.mjs') {
                    k++
                }
                return ori.call(this)
            }
            try {
                await rollupFiles({ ...base, ...d, fns: names })
            }
            finally {
                Array.prototype[Symbol.iterator] = ori // eslint-disable-line no-extend-native
            }
            assert.equal(ls(d.fdTar).length, n)
            ns.push(k)
        }
        assert.ok(ns[0] > 0)
        assert.equal(ns[0], ns[1])
    })

})


describe('rollupCode: 暫存檔名之長度(規則帳本R14)', function() {

    this.timeout(180000)

    //tempOf, 建置一段程式並取得所寫之暫存檔名
    let tempOf = async (opt) => {
        let ori = fs.writeFileSync
        let fps = []
        fs.writeFileSync = (fp, ...args) => {
            fps.push(path.basename(String(fp)))
            return ori(fp, ...args)
        }
        let code
        try {
            code = await rollupCode('export default 7', { format: 'es', formatOut: 'es', bMinify: false, bLog: false, ...opt })
        }
        finally {
            fs.writeFileSync = ori
        }
        assert.equal(fps.length, 1)
        assert.match(code, /7/)
        assert.equal(fs.existsSync(path.resolve(fps[0])), false)
        let m = fps[0].match(/^temp-[0-9a-zA-Z]+-(.*)\.([^.]*)$/su)
        return { bytes: Buffer.byteLength(fps[0]), name: m[1], ext: m[2] }
    }

    it('名稱以多位元組字元組成且很長: 檔名不超過150位元組, 為完整字元之前段', async function() {
        for (let c of ['a', '字', '\u{20000}', 'é']) {
            let r = await tempOf({ name: c.repeat(200) })
            assert.ok(r.bytes <= 150, `${r.bytes}`)
            assert.ok([...r.name].every((s) => s === c), JSON.stringify(r.name))
            assert.ok([...r.name].length >= 20, `${[...r.name].length}`) //仍足以辨識
        }
        //混用不同位元組數者: 停在放不下之字元, 不跳過而取其後者
        let s = 'a'.repeat(40) + '字'.repeat(20) + 'b'.repeat(40)
        let r = await tempOf({ name: s })
        assert.ok(s.startsWith(r.name) && r.bytes <= 150)
        //恰為150位元組者可用: 3位元組字元之前補0至2個1位元組字元, 其一恰好用滿
        let ns = []
        for (let k of [0, 1, 2]) {
            ns.push((await tempOf({ name: 'a'.repeat(k) + '字'.repeat(60) })).bytes)
        }
        assert.deepEqual(ns.sort(), [148, 149, 150])
    })

    it('未超過者與改前相同: 至多64字, 其中不可作檔名之字元代以底線', async function() {
        assert.equal((await tempOf({ name: 'a'.repeat(100) })).name, 'a'.repeat(64))
        assert.equal((await tempOf({ name: '測試 a:b/c' })).name, '測試_a_b_c')
    })

    it('formatIn至多16字: 超過者視為未給(js); 其餘照所給', async function() {
        assert.equal((await tempOf({ name: 'x', formatIn: 'a'.repeat(300) })).ext, 'js')
        assert.equal((await tempOf({ name: 'x', formatIn: 'a'.repeat(17) })).ext, 'js')
        assert.equal((await tempOf({ name: 'x', formatIn: 'mjs' })).ext, 'mjs')
        let r = await tempOf({ name: '\u{20000}'.repeat(200), formatIn: 'a'.repeat(16) })
        assert.equal(r.ext, 'a'.repeat(16))
        assert.ok(r.bytes <= 150, `${r.bytes}`)
    })

})
