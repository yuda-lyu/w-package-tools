import path from 'path'
import fs from 'fs'
import util from 'util'
import assert from 'assert'
import rollupFile from '../src/rollupFile.mjs'
import rollupFiles from '../src/rollupFiles.mjs'
import rollupCode from '../src/rollupCode.mjs'
import rollupParfor from '../src/rollupParfor.mjs'
import childRun from './tools/childRun.mjs'


//規格(規則帳本R27; dspec〈輸入參數之檢測機制〉V4丙、V5、V11、V17、V19、V20、K3例外):
//rollupFile、rollupFiles、rollupCode之opt.replace: 一般物件, 鍵為原始碼(含被打包之相依)內之運算式字串、值為替換後之程式碼字串, 經@rollup/plugin-replace(preventAssignment)與內建之process.env.NODE_ENV並存;
//①給定鍵於產物中被替換 ②未給(undefined、null)時產物與未有此選項時逐位元組相同 ③賦值左側不被改寫 ④給了而無效即reject(固定訊息、不含傳入之值、先於任何寫檔或清空)
//⑤與內建同鍵reject; rollupParfor不支援(不轉傳, 給了無效值亦不reject)


let fdTmp = path.resolve('./test/_tmp/rollupReplace')
let fdSrc = path.resolve(fdTmp, 'src')
let fdOut = path.resolve(fdTmp, 'out')

//MSG: 固定之拒絕訊息(V19)
const MSG = 'invalid opt.replace: must be an object of non-empty keys and string values'

//CANARY: 夾在無效輸入內之標記字串, 訊息與錯誤物件之檢視文字皆不得出現(V20)
const CANARY = 'CANARY-PT808'

const MAIN = `import dep from './dep.mjs'
import cjs from './depcjs.js'

process.env.PT808_SET = 'v'
let a = process.env.PT808_A
let ab = process.env.PT808_AB
let len = process.env.PT808_LEN.length
let set = process.env.PT808_SET
let same = process.env.PT808_SET == 'v'
let dev = __PT808_DEV__
let ty = typeof window
let ne = process.env.NODE_ENV

export default { a, ab, len, set, same, dev, ty, ne, dep, cjs }
`

const DEP = `export default { d: process.env.PT808_A + '|dep' }
`

const DEPCJS = `module.exports = { c: process.env.PT808_A + '|cjs' }
`

//外掛之選項名皆為替換項之鍵時, 原始碼內以同名識別字寫成之陣列
const OPTS = `export default [include, exclude, delimiters, sourceMap, sourcemap, preventAssignment, objectGuards, values]
`

const REPLACE = {
    'process.env.PT808_A': '"A-VAL"',
    'process.env.PT808_AB': '"AB-VAL"',
    'process.env.PT808_LEN': '"LEN-VAL"',
    'process.env.PT808_SET': '"SET-VAL"',
    '__PT808_DEV__': 'false',
    'typeof window': '"undefined"',
}

//opt: 讀本地夾具之rollupFile基本設定
let base = (o = {}) => ({ fn: 'main.mjs', fdSrc, format: 'es', runin: 'nodejs', bMinify: false, bSourcemap: false, bLog: false, ...o })

//rej: 取得reject之錯誤物件, 未reject即令測試失敗
async function rej(pm) {
    try {
        await pm
    }
    catch (err) {
        return err
    }
    assert.strict.fail('應reject而未reject')
}

//withEnv: 於指定之process.env.NODE_ENV下執行(其後還原)
async function withEnv(v, fn) {
    let had = Object.prototype.hasOwnProperty.call(process.env, 'NODE_ENV')
    let old = process.env.NODE_ENV
    if (v === undefined) {
        delete process.env.NODE_ENV
    }
    else {
        process.env.NODE_ENV = v
    }
    try {
        return await fn()
    }
    finally {
        if (had) {
            process.env.NODE_ENV = old
        }
        else {
            delete process.env.NODE_ENV
        }
    }
}

//mkCwd: 建立隔離之cwd(產製API讀cwd之package.json), 回傳絕對路徑
function mkCwd(name) {
    let fd = path.resolve(fdTmp, 'cwd', name)
    fs.rmSync(fd, { recursive: true, force: true })
    fs.mkdirSync(fd, { recursive: true })
    fs.writeFileSync(path.resolve(fd, 'package.json'), JSON.stringify({ name: 'x', version: '0.0.0', author: 'a' }), 'utf8')
    return fd
}


describe('rollupFile、rollupFiles、rollupCode之opt.replace(規則帳本R27)', function() {

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdSrc, { recursive: true })
        fs.mkdirSync(fdOut, { recursive: true })
        fs.writeFileSync(path.resolve(fdSrc, 'main.mjs'), MAIN, 'utf8')
        fs.writeFileSync(path.resolve(fdSrc, 'dep.mjs'), DEP, 'utf8')
        fs.writeFileSync(path.resolve(fdSrc, 'depcjs.js'), DEPCJS, 'utf8')
        fs.writeFileSync(path.resolve(fdSrc, 'opts.mjs'), OPTS, 'utf8')
        fs.writeFileSync(path.resolve(fdSrc, 'other.mjs'), `export default process.env.PT808_A + '|other'\n`, 'utf8')
        fs.writeFileSync(path.resolve(fdSrc, 'plusEq.mjs'), `process.env.PT808_A += 'x'\nexport default 1\n`, 'utf8')
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })


    describe('①給定鍵於產物中被替換(含被打包之相依, 與內建NODE_ENV並存)', function() {

        it('主模組、ESM相依、CJS相依內之運算式皆被替換, 產物不含原運算式', async function() {
            let code = await rollupFile(base({ replace: REPLACE }))
            assert.strict.ok(/["']A-VAL["']/.test(code), '主模組之PT808_A應被替換')
            assert.strict.ok(/["']AB-VAL["']/.test(code), 'PT808_AB應被替換(不與較短之PT808_A混淆)')
            assert.strict.ok(/["']A-VAL["']\s*\+\s*["']\|dep["']/.test(code), 'ESM相依內之PT808_A應被替換')
            assert.strict.ok(/["']A-VAL["']\s*\+\s*["']\|cjs["']/.test(code), 'CJS相依內之PT808_A應被替換')
            assert.strict.ok(!code.includes('process.env.PT808_A'), '不得殘留PT808_A(含AB)之原運算式')
            assert.strict.ok(/["']undefined["']/.test(code), 'typeof window應被替換')
            assert.strict.ok(!code.includes('typeof window'), '不得殘留typeof window')
            assert.strict.ok(!code.includes('__PT808_DEV__'), '不得殘留__PT808_DEV__')
            assert.strict.ok(/dev\s*=\s*false/.test(code), '__PT808_DEV__應被替換為false')
        })

        it('與內建之process.env.NODE_ENV並存: NODE_ENV仍以其值替換, 自訂之鍵亦替換', async function() {
            let code = await withEnv('pt808env', () => rollupFile(base({ replace: REPLACE })))
            assert.strict.ok(/["']pt808env["']/.test(code), 'NODE_ENV應仍被替換為其值')
            assert.strict.ok(!code.includes('process.env.NODE_ENV'), '不得殘留process.env.NODE_ENV')
            assert.strict.ok(/["']A-VAL["']/.test(code), '自訂之鍵亦應被替換')
        })

        it('識別字為界: 鍵後緊接「.」之運算式不替換(process.env.PT808_LEN.length)', async function() {
            let code = await rollupFile(base({ replace: REPLACE }))
            assert.strict.ok(/["']A-VAL["']/.test(code), '前提: 替換表確實生效(他處之鍵已被替換)')
            assert.strict.ok(code.includes('process.env.PT808_LEN.length'), '後方緊接.者不替換(外掛之識別字界線)')
            assert.strict.ok(!code.includes('LEN-VAL'), '不得以PT808_LEN之值替換其.length之前綴')
        })

        it('外掛之選項名(include、exclude、delimiters、sourceMap、sourcemap、preventAssignment、objectGuards、values)作為鍵時為替換項, 不被當外掛選項', async function() {
            let rep = {}
            for (let k of ['include', 'exclude', 'delimiters', 'sourceMap', 'sourcemap', 'preventAssignment', 'objectGuards', 'values']) {
                rep[k] = JSON.stringify('R-' + k)
            }
            let code = await rollupFile(base({ fn: 'opts.mjs', replace: rep }))
            for (let k of Object.keys(rep)) {
                assert.strict.ok(code.includes(`R-${k}`), `鍵${k}應被替換`)
                assert.strict.ok(!new RegExp(`\\b${k}\\b`).test(code.replace(new RegExp(`R-${k}`, 'g'), '')), `不得殘留識別字${k}`)
            }
        })

        it('寫檔模式(fdTar)之產物亦被替換', async function() {
            let fdTar = path.resolve(fdOut, 'write')
            let r = await rollupFile(base({ replace: REPLACE, fdTar }))
            assert.strict.strictEqual(r, 'finish')
            let code = fs.readFileSync(path.resolve(fdTar, 'main.es.mjs'), 'utf8')
            assert.strict.ok(/["']A-VAL["']/.test(code) && !code.includes('process.env.PT808_A'))
        })

        it('壓縮(bMinify)與umd格式下仍被替換', async function() {
            let code = await rollupFile(base({ replace: REPLACE, format: 'umd', bMinify: true, runin: 'browser' }))
            assert.strict.ok(code.includes('A-VAL') && code.includes('AB-VAL'), '壓縮後應含替換值')
            assert.strict.ok(!code.includes('PT808_A') && !code.includes('PT808_AB'), '壓縮後不得殘留原運算式')
        })

        it('rollupFiles: 各檔皆套用替換表(寫檔模式)', async function() {
            let fdTar = path.resolve(fdOut, 'files')
            await rollupFiles({ fns: ['main.mjs', 'other.mjs'], fdSrc, fdTar, format: 'es', runin: 'nodejs', bMinify: false, bSourcemap: false, bLog: false, replace: REPLACE })
            let c1 = fs.readFileSync(path.resolve(fdTar, 'main.es.mjs'), 'utf8')
            let c2 = fs.readFileSync(path.resolve(fdTar, 'other.es.mjs'), 'utf8')
            assert.strict.ok(/["']A-VAL["']/.test(c1) && !c1.includes('process.env.PT808_A'))
            assert.strict.ok(/["']A-VAL["']/.test(c2) && !c2.includes('process.env.PT808_A'), '第二個檔亦應被替換')
        })

        it('rollupFiles: 回傳程式碼模式(未給fdTar)亦套用', async function() {
            let rs = await rollupFiles({ fns: ['main.mjs', 'other.mjs'], fdSrc, format: 'es', runin: 'nodejs', bMinify: false, bLog: false, replace: REPLACE })
            assert.strict.strictEqual(rs.length, 2)
            for (let c of rs) {
                assert.strict.ok(/["']A-VAL["']/.test(c) && !c.includes('process.env.PT808_A'))
            }
        })

        it('rollupCode: 程式碼中之運算式被替換', async function() {
            let code = await rollupCode(`export default process.env.PT808_A + '|code'\n`, { name: 'x', formatIn: 'mjs', formatOut: 'es', runin: 'nodejs', bMinify: false, bLog: false, replace: { 'process.env.PT808_A': '"A-VAL"' } })
            assert.strict.ok(/["']A-VAL["']/.test(code) && !code.includes('process.env.PT808_A'))
        })

        it('無原型之一般物件(Object.create(null))與他例之空字串值皆為有效: 空字串值表示刪除該運算式', async function() {
            let rep = Object.create(null)
            rep['/*PT808_DEL*/'] = ''
            let src = path.resolve(fdSrc, 'del.mjs')
            fs.writeFileSync(src, `export default [1, 2 /*PT808_DEL*/]\n`, 'utf8')
            let c0 = await rollupFile(base({ fn: 'del.mjs' }))
            assert.strict.ok(c0.includes('PT808_DEL'), '對照: 未替換時標記存在')
            let code = await rollupFile(base({ fn: 'del.mjs', replace: rep }))
            assert.strict.ok(!code.includes('PT808_DEL'), '值為空字串者刪除該運算式')
        })

        it('非一般物件之opt(類別實例, 原型上之replace)沿用既有讀法: rollupFile、rollupFiles、rollupCode皆套用', async function() {
            class Opt {
                constructor(o) {
                    Object.assign(this, o)
                }

                get replace() {
                    return REPLACE
                }
            }
            let c1 = await rollupFile(new Opt(base()))
            assert.strict.ok(/["']A-VAL["']/.test(c1), 'rollupFile')
            let rs = await rollupFiles(new Opt({ fns: ['other.mjs'], fdSrc, format: 'es', runin: 'nodejs', bMinify: false, bLog: false }))
            assert.strict.ok(/["']A-VAL["']/.test(rs[0]), 'rollupFiles')
            let c3 = await rollupCode(`export default process.env.PT808_A\n`, new Opt({ name: 'x', formatIn: 'mjs', formatOut: 'es', runin: 'nodejs', bMinify: false, bLog: false }))
            assert.strict.ok(/["']A-VAL["']/.test(c3), 'rollupCode')
        })

        it('非一般物件之opt給了無效之replace亦reject(同一般物件)', async function() {
            class Opt {
                constructor(o) {
                    Object.assign(this, o)
                }

                get replace() {
                    return { [CANARY]: 1 }
                }
            }
            let e = await rej(rollupFile(new Opt(base())))
            assert.strict.strictEqual(e.message, MSG)
        })

    })


    describe('②未給(undefined、null)時產物與未有此選項時逐位元組相同', function() {

        let formats = ['es', 'umd', 'iife', 'cjs']

        for (let format of formats) {
            for (let bMinify of [true, false]) {
                it(`rollupFile format ${format} × bMinify ${bMinify}: replace未給、undefined、null、{}、Object.create(null)、不命中之鍵之產物皆相同`, async function() {
                    let o = { format, bMinify, runin: format === 'cjs' ? 'nodejs' : 'browser' }
                    let c0 = await rollupFile(base(o))
                    assert.strict.ok(typeof c0 === 'string' && c0.length > 0)
                    let cases = [
                        ['undefined', undefined],
                        ['null', null],
                        ['{}', {}],
                        ['Object.create(null)', Object.create(null)],
                        ['不命中之鍵', { 'process.env.PT808_NONE': '1' }],
                    ]
                    for (let [name, v] of cases) {
                        let c = await rollupFile(base({ ...o, replace: v }))
                        assert.strict.ok(c === c0, `replace為${name}之產物應與未給者逐位元組相同`)
                    }
                })
            }
        }

        it('未給時內建之process.env.NODE_ENV仍被替換(env未設時為undefined字面值, 設定時為其值)', async function() {
            let c1 = await withEnv('pt808env', () => rollupFile(base()))
            assert.strict.ok(/ne\s*=\s*["']pt808env["']/.test(c1))
            assert.strict.ok(!c1.includes('process.env.NODE_ENV'))
            let c2 = await withEnv(undefined, () => rollupFile(base()))
            assert.strict.ok(!c2.includes('process.env.NODE_ENV'), 'env未設時仍替換(以undefined)')
        })

        it('rollupFiles與rollupCode: replace未給、undefined、null、{}之產物相同', async function() {
            let fo = { fns: ['main.mjs', 'other.mjs'], fdSrc, format: 'umd', runin: 'browser', bMinify: true, bLog: false }
            let r0 = await rollupFiles(fo)
            for (let v of [undefined, null, {}]) {
                let r = await rollupFiles({ ...fo, replace: v })
                assert.strict.deepStrictEqual(r, r0)
            }
            let co = { name: 'x', formatIn: 'mjs', formatOut: 'es', runin: 'nodejs', bLog: false }
            let src2 = `export default process.env.PT808_A + '|' + process.env.NODE_ENV\n`
            let k0 = await rollupCode(src2, co)
            for (let v of [undefined, null, {}]) {
                let k = await rollupCode(src2, { ...co, replace: v })
                assert.strict.strictEqual(k, k0)
            }
        })

        it('呼叫端之opt不被改寫(replace原物件與其值不變)', async function() {
            let rep = { 'process.env.PT808_A': '"A-VAL"' }
            let o = base({ replace: rep })
            let snap = JSON.stringify(o)
            await rollupFile(o)
            assert.strict.strictEqual(JSON.stringify(o), snap)
            assert.strict.deepStrictEqual(Object.keys(o), Object.keys(JSON.parse(snap)))
            let fo = { fns: ['other.mjs'], fdSrc, format: 'es', runin: 'nodejs', bLog: false, replace: rep }
            let snapF = JSON.stringify(fo)
            await rollupFiles(fo)
            assert.strict.strictEqual(JSON.stringify(fo), snapF)
        })

    })


    describe('③賦值左側不被改寫(preventAssignment)', function() {

        it('process.env.PT808_SET = 之左側原樣保留, 同檔其他讀取之處被替換, 比較(==)之運算式被替換', async function() {
            let code = await rollupFile(base({ replace: REPLACE }))
            assert.strict.ok(/process\.env\.PT808_SET\s*=\s*['"]v['"]/.test(code), '賦值左側應原樣保留')
            assert.strict.ok(/set\s*=\s*["']SET-VAL["']/.test(code), '讀取之處應被替換')
            assert.strict.ok(/same\s*=\s*["']SET-VAL["']\s*==\s*['"]v['"]/.test(code), '比較式之左側應被替換')
        })

        it('複合賦值(+=)不在外掛保護內: 被替換後成為無效之賦值目標而建置失敗(不靜默產出錯誤之碼)', async function() {
            await rej(rollupFile(base({ fn: 'plusEq.mjs', replace: { 'process.env.PT808_A': '"A-VAL"' } })))
        })

    })


    //無效輸入表: 每項為 { name, make(基礎opt) => 帶無效replace之opt }
    let invalids = []
    let addInv = (name, v) => invalids.push({ name, make: (o) => ({ ...o, replace: v }) })
    addInv('陣列(含鍵值)', [CANARY])
    addInv('空陣列', [])
    addInv('字串', CANARY)
    addInv('數字', 1)
    addInv('布林true', true)
    addInv('布林false', false)
    addInv('函數', () => CANARY)
    addInv('Map', new Map([[CANARY, CANARY]]))
    addInv('Date', new Date(0))
    addInv('包裝字串物件', new String(CANARY)) // eslint-disable-line no-new-wrappers
    addInv('類別實例', new (class C {
        constructor() {
            this['process.env.PT808_A'] = CANARY
        }
    })())
    addInv('原型為一般物件之物件', Object.create({ [CANARY]: CANARY }))
    addInv('鍵為空字串', { '': CANARY })
    addInv('鍵為空字串(與有效項並存)', { 'process.env.PT808_A': '"x"', '': CANARY })
    addInv('值為數字', { [CANARY]: 1 })
    addInv('值為null', { [CANARY]: null })
    addInv('值為undefined', { [CANARY]: undefined })
    addInv('值為布林', { [CANARY]: true })
    addInv('值為物件', { [CANARY]: {} })
    addInv('值為陣列', { [CANARY]: [CANARY] })
    addInv('值為函數', { [CANARY]: () => CANARY })
    addInv('值為包裝字串物件', { [CANARY]: new String(CANARY) }) // eslint-disable-line no-new-wrappers
    addInv('值為Symbol', { [CANARY]: Symbol(CANARY) })
    addInv('值為BigInt', { [CANARY]: 10n })
    addInv('有效項與無效值並存', { 'process.env.PT808_A': '"x"', [CANARY]: 1 })
    addInv('鍵為__proto__(外掛以Object.assign複製會靜默遺失)', JSON.parse(`{"__proto__":"${CANARY}"}`))
    addInv('已撤銷之Proxy', (() => {
        let p = Proxy.revocable({}, {})
        p.revoke()
        return p.proxy
    })())
    let throwing = () => {
        throw new Error(CANARY)
    }
    addInv('getPrototypeOf陷阱拋錯之Proxy', new Proxy({}, {
        getPrototypeOf: throwing,
    }))
    addInv('ownKeys陷阱拋錯之Proxy', new Proxy({}, {
        ownKeys: throwing,
    }))
    addInv('某項之值為拋錯之存取器', Object.defineProperty({}, CANARY, {
        enumerable: true,
        get: throwing,
    }))
    invalids.push({
        name: 'opt.replace本身為拋錯之存取器',
        make: (o) => {
            let r = { ...o }
            Object.defineProperty(r, 'replace', {
                enumerable: true,
                get: throwing,
            })
            return r
        },
    })
    invalids.push({
        name: 'opt.replace為回傳無效值之存取器',
        make: (o) => {
            let r = { ...o }
            Object.defineProperty(r, 'replace', {
                enumerable: true,
                get: () => 1,
            })
            return r
        },
    })

    //checkErr: 拒絕值須為帶WPT_INVALID_REPLACE碼之Error物件(有堆疊)、訊息逐字等於固定訊息、不含CANARY(V19、V20、R19)
    //file: 堆疊首框所在之原始檔名(rejectWpt之呼叫處, 帳本R19)
    function checkErr(e, name, file) {
        assert.strict.ok(e instanceof Error, `${name}: 拒絕值須為Error物件`)
        assert.strict.strictEqual(e.code, 'WPT_INVALID_REPLACE', `${name}: code`)
        assert.strict.strictEqual(e.message, MSG, `${name}: 訊息須逐字等於固定訊息`)
        assert.strict.ok(typeof e.stack === 'string' && e.stack.includes('at '), `${name}: 須有堆疊`)
        let first = e.stack.split('\n').find((l) => l.trim().startsWith('at ')) || ''
        assert.strict.ok(first.includes(file), `${name}: 堆疊首框須為呼叫處(${file}), 實為: ${first.trim()}`)
        assert.strict.ok(!util.inspect(e).includes(CANARY), `${name}: 錯誤物件之檢視文字不得含傳入之值`)
    }

    describe('④給了而無效即reject(固定訊息、不含傳入之值、K3例外不視為未給)', function() {

        for (let inv of invalids) {
            it(`rollupFile: ${inv.name}`, async function() {
                checkErr(await rej(rollupFile(inv.make(base()))), inv.name, 'rollupFile.mjs')
            })
        }

        for (let inv of invalids) {
            it(`rollupFiles: ${inv.name}`, async function() {
                let o = inv.make({ fns: ['main.mjs'], fdSrc, format: 'es', runin: 'nodejs', bMinify: false, bLog: false })
                checkErr(await rej(rollupFiles(o)), inv.name, 'rollupFiles.mjs')
            })
        }

        for (let inv of invalids) {
            it(`rollupCode: ${inv.name}`, async function() {
                let o = inv.make({ name: 'x', formatIn: 'mjs', formatOut: 'es', runin: 'nodejs', bMinify: false, bLog: false })
                checkErr(await rej(rollupCode(`export default 1\n`, o)), inv.name, 'rollupCode.mjs')
            })
        }

        it('有效者(對照): 一般物件、無原型物件、空物件、空字串值、undefined與null皆不reject', async function() {
            let ok = [
                { 'process.env.PT808_A': '"A-VAL"' },
                Object.assign(Object.create(null), { 'process.env.PT808_A': '"A-VAL"' }),
                {},
                { 'process.env.PT808_A': '' },
                undefined,
                null,
            ]
            for (let v of ok) {
                await rollupFile(base({ fn: 'other.mjs', replace: v })).catch((e) => {
                    assert.strict.ok(e.code !== 'WPT_INVALID_REPLACE', '不應以WPT_INVALID_REPLACE拒絕')
                })
            }
        })

        it('他realm之原生Object原型之物件(vm新context)為有效之一般物件', async function() {
            let vm = await import('vm')
            let rep = vm.runInNewContext(`({ 'process.env.PT808_A': '"A-VAL"' })`)
            assert.strict.ok(Object.getPrototypeOf(rep) !== Object.prototype, '前提: 為他realm之物件')
            let code = await rollupFile(base({ fn: 'other.mjs', replace: rep }))
            assert.strict.ok(/["']A-VAL["']/.test(code))
        })

    })


    describe('⑤與內建同鍵(process.env.NODE_ENV)reject, 不覆蓋內建', function() {

        let rep = { 'process.env.NODE_ENV': '"x"' }
        let mixed = { 'process.env.PT808_A': '"A-VAL"', 'process.env.NODE_ENV': '"x"' }

        it('rollupFile: 僅內建同鍵', async function() {
            checkErr(await rej(rollupFile(base({ replace: rep }))), 'NODE_ENV', 'rollupFile.mjs')
        })

        it('rollupFile: 與有效項並存時整體reject(不部分套用)', async function() {
            checkErr(await rej(rollupFile(base({ replace: mixed }))), 'NODE_ENV(並存)', 'rollupFile.mjs')
        })

        it('rollupFiles與rollupCode: 同鍵reject', async function() {
            checkErr(await rej(rollupFiles({ fns: ['main.mjs'], fdSrc, format: 'es', runin: 'nodejs', bLog: false, replace: rep })), 'rollupFiles', 'rollupFiles.mjs')
            checkErr(await rej(rollupCode('export default 1\n', { name: 'x', formatIn: 'mjs', formatOut: 'es', runin: 'nodejs', bLog: false, replace: rep })), 'rollupCode', 'rollupCode.mjs')
        })

        it('鍵僅差一字元者(尾端空白)不算同鍵: 有效且不影響內建之替換', async function() {
            let code = await withEnv('pt808env', () => rollupFile(base({ replace: { 'process.env.NODE_ENV ': '"x"', 'process.env.PT808_A': '"A-VAL"' } })))
            assert.strict.ok(/["']A-VAL["']/.test(code), '前提: 替換表有效而生效')
            assert.strict.ok(/["']pt808env["']/.test(code), '內建之NODE_ENV不被覆蓋')
        })

    })


    describe('V17: 無效時無任何副作用(檢測先於建立資料夾、清空資料夾、寫入暫存檔)', function() {

        it('rollupFile: fdTar不存在時不建立', async function() {
            let fdTar = path.resolve(fdOut, 'never-created')
            fs.rmSync(fdTar, { recursive: true, force: true })
            checkErr(await rej(rollupFile(base({ fdTar, replace: 1 }))), 'fdTar', 'rollupFile.mjs')
            assert.strict.ok(!fs.existsSync(fdTar), '無效時不得建立fdTar')
            //對照: 有效時建立
            await rollupFile(base({ fdTar, replace: {} }))
            assert.strict.ok(fs.existsSync(fdTar), '對照: 有效時應建立fdTar')
        })

        it('rollupFiles: fdTar已有檔時不清空(無效時其內既有檔不被動)', async function() {
            let fdTar = path.resolve(fdOut, 'keep')
            fs.rmSync(fdTar, { recursive: true, force: true })
            fs.mkdirSync(fdTar, { recursive: true })
            let fpKeep = path.resolve(fdTar, 'keep.txt')
            fs.writeFileSync(fpKeep, 'keep', 'utf8')
            checkErr(await rej(rollupFiles({ fns: ['other.mjs'], fdSrc, fdTar, format: 'es', runin: 'nodejs', bLog: false, replace: [] })), 'rollupFiles', 'rollupFiles.mjs')
            assert.strict.ok(fs.existsSync(fpKeep), '無效時fdTar內既有檔不得被清掉')
            //對照: 有效時先清空
            await rollupFiles({ fns: ['other.mjs'], fdSrc, fdTar, format: 'es', runin: 'nodejs', bLog: false, replace: {} })
            assert.strict.ok(!fs.existsSync(fpKeep), '對照: 有效時依舊先清空fdTar')
        })

        it('rollupCode: 無效時不寫入暫存檔(以包覆fs.writeFileSync之子程序觀察), 有效時才寫', function() {
            let run = (replace) => {
                let cwd = mkCwd('rc-' + String(replace === undefined ? 'u' : typeof replace))
                let r = childRun(`
let fs = require('fs')
let { pathToFileURL } = require('url')
let [fpApi, repJson] = process.argv.slice(1)
let writes = []
let orig = fs.writeFileSync
fs.writeFileSync = function(...a) {
    writes.push(String(a[0]))
    return orig.apply(this, a)
}
let api = (await import(pathToFileURL(fpApi).href)).default
let replace = JSON.parse(repJson)
let st = 'resolve'
try {
    await api('export default 1\\n', { name: 'x', formatIn: 'mjs', formatOut: 'es', runin: 'nodejs', bLog: false, replace })
}
catch (e) {
    st = 'reject:' + e.code
}
console.log('RES=' + JSON.stringify({ st, temps: writes.filter((f) => /temp-/.test(f)).length }))
`, [path.resolve('./src/rollupCode.mjs'), JSON.stringify(replace)], { cwd, timeout: 120000 })
                let m = r.stdout.match(/RES=(.*)/)
                assert.strict.ok(m, `子程序未回報, status=${r.status}, stderr=${r.stderr.slice(0, 300)}`)
                return JSON.parse(m[1])
            }
            let bad = run(1)
            assert.strict.deepStrictEqual(bad, { st: 'reject:WPT_INVALID_REPLACE', temps: 0 })
            let good = run({})
            assert.strict.strictEqual(good.st, 'resolve')
            assert.strict.ok(good.temps >= 1, '對照: 有效時應寫入暫存檔')
        })

    })


    describe('rollupParfor不支援opt.replace(不轉傳)', function() {

        it('給了無效之replace亦不reject(同修前: 此鍵被忽略), 仍產出', async function() {
            let fpSrc = path.resolve(fdSrc, 'parforCore.mjs')
            fs.writeFileSync(fpSrc, `async function f(p) {\n    return 'p1:' + p.p1\n}\n\nexport default f\n`, 'utf8')
            let fpTar = path.resolve(fdOut, 'parfor.pf.umd.js')
            await rollupParfor({ name: 'pt808Parfor', fpSrc, fpTar, runin: 'nodejs', formatOut: 'umd', bLog: false, replace: 1 })
            assert.strict.ok(fs.existsSync(fpTar) && fs.statSync(fpTar).size > 0)
        })

    })

})
