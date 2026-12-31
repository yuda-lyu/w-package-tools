import path from 'path'
import fs from 'fs'
import assert from 'assert'
import vm from 'vm'
import parseVueCode from '../src/parseVueCode.mjs'
import extractHtml from '../src/extractHtml.mjs'


//genSfc: 範例組件原始碼(縮排同各vue2套件之src/App*.vue), extra為data內額外之列
let genSfc = (extra = []) => [
    `<template>`,
    `    <div>`,
    `        <demolink :kbname="'w-x'" :casename="'default'"></demolink>`,
    `        <WX :value="n" @click="add"></WX>`,
    `    </div>`,
    `</template>`,
    ``,
    `<script>`,
    `export default {`,
    `    components: {`,
    `        WX,`,
    `    },`,
    `    data: function() {`,
    `        return {`,
    `            'n': 1,`,
    ...extra,
    `        }`,
    `    },`,
    `    mounted: function() {`,
    `        this.n = 2`,
    `    },`,
    `    computed: {`,
    `        m: function() {`,
    `            return this.n * 10`,
    `        },`,
    `    },`,
    `    methods: {`,
    `        add: function() {`,
    `            this.n += 1`,
    `        },`,
    `    },`,
    `}`,
    `</script>`,
    ``,
].join('\n')


//ev: 解析結果為程式碼字串, 求值後以行為比對
let ev = (code) => vm.runInThisContext(`(${code})`)


describe('parseVueCode與extractHtml(規則帳本R6、R31)', function() {

    let fdTmp = './test/_tmp/parseVueCode'

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdTmp, { recursive: true })
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    it('回傳tmp、data、mounted、computed、methods、extra六鍵, 各段求值後行為同原始碼', function() {
        let r = parseVueCode(genSfc())
        assert.strict.deepStrictEqual(Object.keys(r).sort(), ['computed', 'data', 'extra', 'methods', 'mounted', 'tmp'])
        let vo = ev(r.data)()
        assert.strict.deepStrictEqual(vo, { n: 1 })
        ev(r.mounted).call(vo)
        assert.strict.strictEqual(vo.n, 2)
        assert.strict.strictEqual(ev(r.computed).m.call(vo), 20)
        ev(r.methods).add.call(vo)
        assert.strict.strictEqual(vo.n, 3)
        assert.strict.ok(r.tmp.includes(`<WX :value="n" @click="add"></WX>`), r.tmp)
    })

    it('LF、CRLF與混合換行之解析結果相同', function() {
        let lf = genSfc()
        let crlf = lf.replace(/\n/g, '\r\n')
        let i = 0
        let mix = lf.replace(/\n/g, () => (i++ % 2 === 0 ? '\r\n' : '\n'))
        assert.strict.notStrictEqual(lf, crlf)
        assert.strict.ok(mix !== lf && mix !== crlf)
        let r = parseVueCode(lf)
        assert.strict.deepStrictEqual(parseVueCode(crlf), r)
        assert.strict.deepStrictEqual(parseVueCode(mix), r)
    })

    it('data內之actions不另行取出: 回傳無action鍵, 該鍵如一般資料留在data', function() {
        let r = parseVueCode(genSfc([`            'actions': [`, `                { 'mode': 'eleclick' },`, `            ],`]))
        assert.strict.strictEqual('action' in r, false)
        assert.strict.deepStrictEqual(ev(r.data)(), { n: 1, actions: [{ mode: 'eleclick' }] })
    })

    it('extractHtml只寫出fpHtml: 給了已移除之action、fpAction時不寫檔, 頁面內容不變', async function() {
        let { tmp, data, mounted, computed, methods } = parseVueCode(genSfc())
        let base = { title: 't', appTmp: tmp, data, mounted, computed, methods }
        let fpA = path.join(fdTmp, 'a.html')
        let fpB = path.join(fdTmp, 'b.html')
        await extractHtml({ ...base, fpHtml: fpA })
        await extractHtml({ ...base, fpHtml: fpB, action: `[{'mode':'eleclick'}]`, fpAction: path.join(fdTmp, 'b.action.json') })
        assert.strict.deepStrictEqual(fs.readdirSync(fdTmp).sort(), ['a.html', 'b.html'])
        let ha = fs.readFileSync(fpA, 'utf8')
        assert.strict.strictEqual(fs.readFileSync(fpB, 'utf8'), ha)
        assert.strict.ok(ha.includes(`<title>t</title>`) && ha.includes('this.n * 10'), ha)
    })

})
