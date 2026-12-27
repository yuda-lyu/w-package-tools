import path from 'path'
import fs from 'fs'
import vm from 'vm'
import assert from 'assert/strict'
import { spawnSync } from 'child_process'
import { createRequire } from 'module'
import rollupFile from '../src/rollupFile.mjs'


//規則帳本R37: 被打包之lodash-es與其原始碼形式(ES模組)同一行為; 產物外層之exports、module不使其改走CommonJS之分支
//  案名標[紅]者於1.1.43會紅, 標[對照]者改前改後皆綠

let fdTmp = './test/_tmp/lodashPatch'
let fdSrc = `${fdTmp}/src`
let fdOut = `${fdTmp}/out`
let req = createRequire(path.resolve(fdOut, 'x.cjs'))

//quiet: 執行期間不印rollup之警告與建置log
let quiet = async (fn) => {
    let ori = { log: console.log, warn: console.warn, error: console.error }
    console.log = console.warn = console.error = () => {}
    try {
        return await fn()
    }
    finally {
        Object.assign(console, ori)
    }
}

let build = (fn, format, opt = {}) => quiet(() => rollupFile({ fn, fdSrc, format, external: [], globals: {}, runin: 'nodejs', bBanner: false, bMinify: false, bLog: false, ...opt }))

let nFile = 0
let save = (code) => {
    let fp = path.resolve(fdOut, `p${++nFile}.cjs`)
    fs.writeFileSync(fp, code, 'utf8')
    return fp
}

//CODE_LODASH: 匯出受該判斷影響之各函數
let CODE_LODASH = ['cloneDeep', 'merge', 'isEqual', 'isBuffer', 'isDate', 'isMap', 'isTypedArray', 'isEmpty'].map((k) => `import ${k} from 'lodash-es/${k}.js'`).join('\n') + '\nexport default { cloneDeep, merge, isEqual, isBuffer, isDate, isMap, isTypedArray, isEmpty }\n'

//bins: 各種位元組值(每次呼叫皆為新物件); 不含BigInt64Array: lodash本不支援(最外層回空物件), 與打包無關
let bins = () => ({
    buffer: Buffer.from([1, 2, 3]),
    bufferPart: Buffer.from([9, 1, 2, 3, 9]).subarray(1, 4),
    u8: new Uint8Array([1, 2, 3]),
    u16: new Uint16Array([1, 2, 3]),
    f64: new Float64Array([1, 2, 3]),
})

//summary: 對一份lodash逐項執行, 回傳可比較之結果; 「改複本之後原值是否改變」以原值之內容呈現
let summary = (L) => {
    let show = (v) => `${v.constructor.name}:${Array.from(v).join(',')}`
    let r = {}
    for (let k of Object.keys(bins())) {
        let v = bins()[k]
        let c = L.cloneDeep(v)
        let text = show(c)
        c[0] = 0
        r[`cloneDeep ${k}`] = [text, show(v)]

        let o = { a: [{ v: bins()[k] }], m: new Map([['x', bins()[k]]]) }
        let d = L.cloneDeep(o)
        d.a[0].v[0] = 0
        d.m.get('x')[0] = 0
        r[`cloneDeep 內層 ${k}`] = [show(o.a[0].v), show(o.m.get('x'))]

        let s = { v: bins()[k] }
        let t = L.merge({}, s)
        let textMerge = show(t.v)
        t.v[0] = 0
        r[`merge ${k}`] = [textMerge, show(s.v)]
    }
    let b = Buffer.from([1, 2])
    let u = new Uint8Array([1, 2])
    r.isEqual = [L.isEqual(b, Buffer.from([1, 2])), L.isEqual(b, u), L.isEqual(u, b), L.isEqual(b, Buffer.from([1, 3]))]
    r.isBuffer = [L.isBuffer(b), L.isBuffer(u)]
    r.isTypedArray = [b, u, new DataView(new ArrayBuffer(1)), [1], { [Symbol.toStringTag]: 'Uint8Array', length: 1 }].map((v) => L.isTypedArray(v))
    r.isDate = [new Date(), { [Symbol.toStringTag]: 'Date' }, 1].map((v) => L.isDate(v))
    r.isMap = [new Map(), { [Symbol.toStringTag]: 'Map' }].map((v) => L.isMap(v))
    r.isEmpty = [Buffer.alloc(0), Buffer.alloc(1), new Uint8Array(0)].map((v) => L.isEmpty(v))
    return r
}


describe('unit-lodashPatch', function() {
    let expect //原始碼形式之結果

    before(async function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        for (let fd of [fdSrc, fdOut]) {
            fs.mkdirSync(fd, { recursive: true })
        }
        fs.writeFileSync(`${fdSrc}/lc.mjs`, CODE_LODASH, 'utf8')
        fs.writeFileSync(`${fdSrc}/own.mjs`, `import cloneDeep from 'lodash-es/cloneDeep.js'\nexport default { seen: () => typeof exports + ',' + typeof module, clone: cloneDeep }\n`, 'utf8')
        expect = summary((await import('./_tmp/lodashPatch/src/lc.mjs')).default)
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    it('[對照] 原始碼形式: 改複本不影響原值, 種類不變', function() {
        for (let k of Object.keys(bins())) {
            let ori = `${bins()[k].constructor.name}:1,2,3`
            assert.deepEqual(expect[`cloneDeep ${k}`], [ori, ori], k)
            assert.deepEqual(expect[`cloneDeep 內層 ${k}`], [ori, ori], k)
            assert.deepEqual(expect[`merge ${k}`], [ori, ori], k)
        }
    })

    for (let format of ['umd', 'cjs']) {
        for (let bMinify of [false, true]) {
            it(`[紅] ${format}${bMinify ? '(壓縮)' : ''} 產物於Node以require載入: 各函數之結果與原始碼形式相同`, async function() {
                let L = req(save(await build('lc.mjs', format, { bMinify })))
                assert.deepEqual(summary(L), expect)
            })
        }
    }

    it('[對照] umd 產物於沒有 exports、module 之環境(同瀏覽器以script載入)載入: 結果與原始碼形式相同', async function() {
        let code = await build('lc.mjs', 'umd', { runin: 'browser' })
        let g = { Buffer, Uint8Array, Uint16Array, Float64Array, ArrayBuffer, DataView, Map, Set, Date, Symbol, Object, Array, Function, Math, RegExp, Error, TypeError, String, Number }
        g.globalThis = g
        g.self = g
        let keys = new Set(Object.keys(g))
        vm.runInNewContext(code, g)
        let k = Object.keys(g).find((x) => !keys.has(x))
        assert.deepEqual(summary(g[k]), expect)
    })

    it('[紅] 產物不在 node_modules 內時, 複製 Buffer 不印棄用警告, 且不共用記憶體', async function() {
        let fp = save(await build('lc.mjs', 'cjs'))
        let fpRun = path.resolve(fdOut, 'run.cjs')
        fs.writeFileSync(fpRun, `let L = require(${JSON.stringify(fp)})\nlet b = Buffer.from([1, 2, 3])\nlet c = L.cloneDeep({ b }).b\nc[0] = 9\nconsole.log(b[0], c[0], Buffer.isBuffer(c), c.length)\n`, 'utf8')
        let r = spawnSync(process.execPath, [fpRun], { encoding: 'utf8', windowsHide: true, env: { ...process.env, NODE_OPTIONS: '' } })
        assert.equal(r.stderr, '')
        assert.equal(r.stdout.trim(), '1 9 true 3')
    })

    it('[對照] 使用者自己之程式碼仍看得到產物外層之 exports、module', async function() {
        let m = req(save(await build('own.mjs', 'cjs')))
        assert.equal(m.seen(), 'object,object')
    })

    it('錯誤位置之列號不變: 加入之宣告與函數不增列', async function() {
        let { default: lodashPatch } = await import('../src/lodashPatch.mjs')
        let p = lodashPatch()
        for (let f of ['_cloneBuffer.js', '_nodeUtil.js', 'isBuffer.js', '_cloneTypedArray.js']) {
            for (let sep of ['/', '\\']) {
                let code = fs.readFileSync(`./node_modules/lodash-es/${f}`, 'utf8')
                let r = p.transform(code, ['C:', 'x', 'node_modules', 'lodash-es', f].join(sep))
                assert.ok(r !== null && r.code !== code, `${f} 須經處理`)
                assert.equal(r.code.split('\n').length, code.split('\n').length, f)
            }
        }
        //其他檔案不處理: 同名而不在lodash-es內者、虛擬模組、lodash-es內無該判斷者
        let code = 'let a = typeof exports; new typedArray.constructor(b)'
        for (let id of ['C:/x/src/_cloneBuffer.js', 'C:/x/node_modules/other/_cloneTypedArray.js', '\0C:/x/node_modules/lodash-es/isBuffer.js', 'C:/x/node_modules/lodash-es/sub/isBuffer.js']) {
            assert.equal(p.transform(code, id), null, id)
        }
        assert.equal(p.transform('export default 1', 'C:/x/node_modules/lodash-es/get.js'), null)
    })

})
