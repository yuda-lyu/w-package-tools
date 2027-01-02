import path from 'path'
import fs from 'fs'
import vm from 'vm'
import assert from 'assert/strict'
import genInlineScript from '../src/genInlineScript.mjs'
import splitInlineScripts from '../src/splitInlineScripts.mjs'
import rollupVueToHtml from '../src/rollupVueToHtml.mjs'


//規格(帳本R35):
//①程式以明文內嵌, 標籤內不得有會改變結束判定之字樣(HTML標準〈Restrictions for contents of script elements〉: </script、<!--; <script只於<!--之後有影響), 執行結果與原程式相同
//②不可內嵌者(非字串、html內無法保存之字元、字樣位於不能改寫之處、語法錯誤)拋出帶碼之Error, 訊息不含程式碼
//③rollupVueToHtml之bInline: 只寫出一個html, 不載入任何檔案, 不清空所在目錄; 未給或非true者與原行為相同
//真瀏覽器解析標籤之結果見e2e-inlineHtml


let fdTmp = path.resolve('./test/_tmp/inlineScript')

//quiet, 執行期間不印console
let quiet = async (fn) => {
    let ori = console.log
    console.log = () => {}
    try {
        return await fn()
    }
    finally {
        console.log = ori
    }
}

//errOf, 執行並回傳所拋之錯誤
let errOf = (fn) => {
    try {
        fn()
    }
    catch (err) {
        return err
    }
    return null
}

//inner, 內嵌後標籤內之程式碼; 並核對標籤內沒有會改變結束判定之字樣
let inner = (code) => {
    let h = genInlineScript(code)
    let head = '<script data-code="inline">'
    let tail = '</script>'
    assert.ok(h.startsWith(head) && h.endsWith(tail))
    let c = h.slice(head.length, -tail.length)
    assert.equal(/<\/script|<!--/i.test(c), false)
    return c
}


describe('genInlineScript、splitInlineScripts: 程式以明文內嵌於html', function() {

    let code = [
        'var r = []',
        `r.push("<script src='a'><\\/script>", '<!-- b -->', "</SCRIPT>", \`<script>\${1}</script>\`)`, //字串與樣板字串, 含大寫與已跳脫斜線者
        'r.push("\\<!--", "\\\\<!--", "\\\\\\<!--", "\\\\\\\\</script")', //「<」之前有1、2、3、4個反斜線
        'r.push(/<!--(.)-->/.exec("<!--c-->")[1], /<\\/script(?=>)/.test("</script>"), /[<!--a]/.test("="), /[<!--a]/.test("+"))',
        'r.push(new RegExp("(?<!--)x").test("--x"))',
        '//註解內之 </script> 與 <!-- 照樣內嵌',
        'r.push("中文😀")',
        'r.join("|")',
    ].join('\n')

    it('標籤內不含會改變結束判定之字樣, 執行結果與原程式相同', function() {
        let want = '<script src=\'a\'></script>|<!-- b -->|</SCRIPT>|<script>1</script>|<!--|\\<!--|\\<!--|\\\\</script|c|true|false|true|false|中文😀'
        assert.equal(vm.runInNewContext(code), want, '前提: 原程式之結果')
        assert.equal(vm.runInNewContext(inner(code)), want)
    })

    it('正規式之否定後查(?<!--...): 可內嵌, 比對結果相同, 於函數內者亦同', function() {
        let c = 'function f(s) { return [/(?<!--)x/.test(s), /(?<!--|<!--)y/u.test(s), "(?<!--".length].join() } [f("--x"), f("ax"), f("<!--y"), f("ay")].join("|")'
        let want = 'false,false,6|true,false,6|false,false,6|false,true,6'
        assert.equal(vm.runInNewContext(c), want, '前提: 原程式之結果')
        assert.equal(vm.runInNewContext(inner(c)), want)
    })

    it('沒有該等字樣之程式碼原樣置入; 比較運算「i<scripts.length」不改寫亦不誤擋', function() {
        for (let c of ['let a = 1 < 2', 'for (let i = 0; i<scripts.length; i++) { a[i] = i<script }', 'let s = "<script>"', '']) {
            assert.equal(inner(c), c)
        }
    })

    it('對拍: 隨機拼接字樣之字串內嵌後執行, 其值不變(固定種子 3000 組)', function() {
        let a = 20261226
        let rnd = () => {
            a = (a + 0x6D2B79F5) | 0
            let t = Math.imul(a ^ (a >>> 15), 1 | a)
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296
        }
        let tokens = ['</script', '</SCRIPT>', '<!--', '-->', '<script', '\\', '(?<!--', '<', '!--', '/script', '"', '\'', '`', '$', '{', 'x3C', '\n', '\r\n', '\u2028', '中', '😀', ' ']
        for (let i = 0; i < 3000; i++) {
            let v = Array(1 + Math.floor(rnd() * 8)).fill(0).map(() => tokens[Math.floor(rnd() * tokens.length)]).join('')
            let c = `[${JSON.stringify(v)}, ${JSON.stringify(v).replace(/</g, '\\<')}].join('')`
            assert.equal(vm.runInNewContext(inner(c)), v + v, JSON.stringify(v))
        }
    })

    it('不可內嵌者拋出帶碼之Error, 訊息不含程式碼', function() {
        for (let v of [undefined, null, 5, {}, ['a']]) {
            for (let [fn, c, msg] of [[genInlineScript, 'WPT_INVALID_CODE', 'invalid code: must be a string'], [splitInlineScripts, 'WPT_INVALID_HTML', 'invalid html: must be a string']]) {
                let e = errOf(() => fn(v))
                assert.ok(e instanceof Error)
                assert.deepEqual([e.code, e.message], [c, msg])
            }
        }
        let msgChar = 'can not inline code: must not contain a NUL character or an unpaired surrogate'
        let msgSyntax = 'can not inline code: syntax error, or script tag text outside of strings and regular expressions'
        for (let [c, msg] of [
            ['let CANARY = "\0"', msgChar],
            ['let CANARY = "\ud800"', msgChar],
            ['let CANARY = 1; CANARY</script', msgSyntax],
            ['let CANARY = 1; CANARY<!--2', msgSyntax],
            ['let CANARY = (', msgSyntax],
            ['function CANARY() { return /(?x/ }', msgSyntax],
            ['import CANARY from "a"', msgSyntax],
            ['export let CANARY = 1', msgSyntax],
        ]) {
            let e = errOf(() => genInlineScript(c))
            assert.deepEqual([e.code, e.message], ['WPT_INLINE_SCRIPT', msg], c)
        }
    })

    it('多支程式依序取出, 骨架保留其餘內容與標籤位置', function() {
        let h = `<b>1</b>${genInlineScript('var a = "$&"')}<i src="x">2</i>${genInlineScript('var b')}<script>var c</script>`
        assert.deepEqual(splitInlineScripts(h), {
            codes: ['var a = "$&"', 'var b'],
            shell: '<b>1</b><script data-code="inline"></script><i src="x">2</i><script data-code="inline"></script><script>var c</script>',
        })
        assert.deepEqual(splitInlineScripts('<b></b>'), { codes: [], shell: '<b></b>' })
    })

})


describe('rollupVueToHtml之bInline: 單一html檔', function() {

    this.timeout(180000)

    let fpVue = `${fdTmp}/src/App.vue`
    let fpLib = `${fdTmp}/src/vueStub.js`

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(`${fdTmp}/src`, { recursive: true })
        fs.writeFileSync(fpVue, '<template>\n    <div>{{msg}}</div>\n</template>\n\n<script>\nexport default {\n    data() {\n        return { msg: \'<!-- <script>a</scr\' + \'ipt> -->\' }\n    }\n}\n</script>\n')
        //替身: 只記錄註冊之元件與建立之實例
        fs.writeFileSync(fpLib, 'var Vue = function(o) { Vue.el = o.el }; Vue.component = function(k, c) { Vue.reg = [k, c.data().msg] }')
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    it('只寫出html, 不清空所在目錄; 不引用任何檔案, 依序執行即註冊元件並建立實例', async function() {
        let fd = `${fdTmp}/out1`
        fs.mkdirSync(fd)
        fs.writeFileSync(`${fd}/keep.txt`, 'k')
        await quiet(() => rollupVueToHtml(fpVue, `${fd}/app.html`, { title: 'T', bInline: true, fpVue: fpLib }))
        assert.deepEqual(fs.readdirSync(fd).sort(), ['app.html', 'keep.txt'])
        let h = fs.readFileSync(`${fd}/app.html`, 'utf8')
        let { codes, shell } = splitInlineScripts(h)
        assert.equal(codes.length, 2)
        assert.equal(/\s(?:src|href)=|https?:\/\/(?!www\.w3\.org)/.test(shell), false, shell)
        assert.equal(codes.some((c) => c.includes('sourceMappingURL')), false, '不引用map檔')
        let ctx = vm.createContext({})
        ctx.window = ctx.self = ctx.globalThis = ctx
        for (let m of h.matchAll(/<script(?: data-code="inline")?>([\s\S]*?)<\/script>/g)) {
            vm.runInContext(m[1], ctx)
        }
        assert.deepEqual([...ctx.Vue.reg, ctx.Vue.el], ['w-app', '<!-- <script>a</script> -->', '#app'])
    })

    it('所內嵌之vue檔無效或不存在即reject, 不寫出html亦不建立目錄; 不存在者之絕對路徑置於錯誤物件', async function() {
        for (let [v, msg, fp] of [
            ['', 'invalid opt.fpVue: must be a non-empty string', undefined],
            [5, 'invalid opt.fpVue: must be a non-empty string', undefined],
            [`${fdTmp}/none.js`, 'invalid opt.fpVue: must be an existing file', path.resolve(`${fdTmp}/none.js`)],
            [fdTmp, 'invalid opt.fpVue: must be an existing file', path.resolve(fdTmp)],
        ]) {
            let e = await rollupVueToHtml(fpVue, `${fdTmp}/out2/app.html`, { bInline: true, fpVue: v }).then(() => null, (err) => err)
            assert.deepEqual([e instanceof Error, e.code, e.message, e.fpVue], [true, 'WPT_INVALID_FPVUE', msg, fp])
        }
        assert.equal(fs.existsSync(`${fdTmp}/out2`), false)
    })

    it('輸出資料夾建不起來即reject(WPT_INVALID_FDTAR), bInline與否一致, 不留下任何產物; 絕對路徑置於錯誤物件', async function() {
        let fd = `${fdTmp}/out4`
        fs.mkdirSync(fd)
        fs.writeFileSync(`${fd}/a.txt`, 'k')
        //上層為檔案者; Windows之保留名與以點、空白結尾者不存在時不建立(該平台之檔案系統會改指他處)
        let names = ['a.txt', 'a.txt/sub', ...(process.platform === 'win32' ? ['con', 'new.', 'new ', 'nul/sub'] : [])]
        for (let name of names) {
            for (let bInline of [true, false]) {
                let e = await quiet(() => rollupVueToHtml(fpVue, `${fd}/${name}/app.html`, { bInline, fpVue: fpLib })).then(() => null, (err) => err)
                assert.deepEqual([e?.code, e?.message, e?.fdTar], ['WPT_INVALID_FDTAR', 'invalid tar: the folder containing it is not a folder and can not be created', path.resolve(fd, name)], `[${name}] ${bInline}`)
                assert.deepEqual(fs.readdirSync(fd), ['a.txt'], `[${name}] ${bInline}`)
            }
        }
        assert.equal(fs.readFileSync(`${fd}/a.txt`, 'utf8'), 'k')
    })

    it('輸出資料夾為指向既有資料夾之連結: bInline為true者照常寫入, 其餘因不清空連結而reject, 所指之處不變', async function() {
        let fd = `${fdTmp}/out5`
        fs.mkdirSync(`${fd}/real`, { recursive: true })
        fs.writeFileSync(`${fd}/real/keep.txt`, 'k')
        fs.symlinkSync(path.resolve(`${fd}/real`), `${fd}/link`, 'junction')
        try {
            await quiet(() => rollupVueToHtml(fpVue, `${fd}/link/app.html`, { bInline: true, fpVue: fpLib }))
            assert.deepEqual(fs.readdirSync(`${fd}/real`).sort(), ['app.html', 'keep.txt'])
            await assert.rejects(quiet(() => rollupVueToHtml(fpVue, `${fd}/link/app.html`, {})), { code: 'WPT_CLEAN_FOLDER' })
            assert.deepEqual(fs.readdirSync(`${fd}/real`).sort(), ['app.html', 'keep.txt'])
        }
        finally {
            fs.unlinkSync(`${fd}/link`)
        }
    })

    it('未給或非true者與原行為相同: 程式另存js檔並自CDN載入vue, 不檢查fpVue', async function() {
        let hs = []
        for (let [i, o] of [{}, { bInline: false }, { bInline: null }, { bInline: 'true' }, { fpVue: `${fdTmp}/none.js` }].entries()) {
            let fd = `${fdTmp}/out3_${i}`
            await quiet(() => rollupVueToHtml(fpVue, `${fd}/app.html`, { title: 'T', ...o }))
            assert.deepEqual(fs.readdirSync(fd).sort(), ['app.html', 'app.umd.js', 'app.umd.js.map'])
            hs.push(fs.readFileSync(`${fd}/app.html`, 'utf8').replace(/umd\.js\?\d+/, 'umd.js?'))
        }
        assert.ok(hs[0].includes('<script src="app.umd.js?"></script>') && hs[0].includes('/npm/vue@2.x/dist/vue.min.js'))
        assert.equal(new Set(hs).size, 1)
    })

})
