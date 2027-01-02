import path from 'path'
import fs from 'fs'
import vm from 'vm'
import assert from 'assert/strict'
import { createRequire } from 'module'
import { fileURLToPath, pathToFileURL } from 'url'
import * as acorn from 'acorn'
import { rollup } from 'rollup'
import { genBuildCheck } from '../src/buildCheck.mjs'
import rollupFile from '../src/rollupFile.mjs'


//umd與cjs產物之import.meta.url(規則帳本R17): 於Node取得產物檔本身之網址而與有無全域document無關; 於瀏覽器同rollup之預設墊片; 墊片被同名宣告綁走者壓縮前後皆建置失敗
//瀏覽器格於真瀏覽器實跑見e2e-importMetaUrl.test.mjs


let fdTmp = path.resolve('./test/_tmp/importMetaUrl')
let fdSrc = `${fdTmp}/src`
let req = createRequire(import.meta.url)
let msgOf = (e) => String((e && e.message) || e)
let codeOf = (e) => (e && (e.pluginCode || e.code)) || ''

let fx = {
    //forms, 各種取用寫法: 直接、作為new URL之基準、解構、函數內較晚取用; process為Node端套件常見之頂層匯入, 不得使墊片改綁
    'forms.mjs': `import process from 'process'
let { url } = import.meta
let top = import.meta.url
export default function where() {
    return { top, late: import.meta.url, destr: url, base: new URL('./x.js', import.meta.url).href, cwd: typeof process.cwd }
}
`,
    'one.mjs': `export default function where() { return import.meta.url }\n`,
    'topOnly.mjs': `let u = import.meta.url\nexport default function where() { return u }\n`,
    //minBind, 預設參數取用import.meta.url而函數本體另有同名var: 未壓縮時墊片在參數作用域而正確, 壓縮器把它改綁到本體之var
    'minBind.mjs': `export default function where(u = import.meta.url) { var __filename = Math.random() > 2 ? 'a' : 'b'; return u + '|' + __filename + __filename.length }\n`,
    //ownCall, 使用者自己之pathToFileURL(__filename)位於參數名為__filename之函數內, 與import.meta.url並存
    'ownCall.mjs': `import { pathToFileURL } from 'url'\nfunction g(__filename) { return pathToFileURL(__filename).href }\nexport default function where() { return [import.meta.url, g('/a/zz.js')] }\n`,
    'plain.mjs': `export default function where() { return 1 }\n`,
    //inCond, import.meta.url位於使用者之條件運算式內, 該式另一分支為字串相加(與墊片之檔案網址分支相似)
    'inCond.mjs': `export default function where(f) { return f ? 'pre' + f : import.meta.url }\n`,
    //block, 與墊片所引用之名稱同名之宣告在另一區塊內, 不在使用處之作用域鏈上
    'block.mjs': `export default function where() { { let location = Math.random(); if (location > 2) { return '' } } return import.meta.url }\n`,
    //evalBind, 函數內有直接eval者其作用域為動態, 仍依語彙核對
    'evalBind.mjs': `function g(__filename) { eval('1'); return import.meta.url + typeof __filename }\nexport default function where() { return g(1) }\n`,
}
//bind_<名稱>, 使用import.meta.url之函數以參數宣告墊片所引用之名稱
let names = ['__filename', 'location', 'document', 'globalThis', 'require', 'URL', 'encodeURI', 'encodeURIComponent']
for (let name of names) {
    fx[`bind_${name}.mjs`] = `function g(${name}) { return import.meta.url + typeof ${name} }\nexport default function where() { return g(1) }\n`
}

//bare_<名稱>, 只取用import.meta本身而未取url, 該函數以參數宣告墊片所引用之名稱; 其餘為不以參數宣告者
for (let name of names) {
    fx[`bare_${name}.mjs`] = `function g(${name}) { return typeof import.meta + typeof ${name} }\nexport default function where() { return g(1) }\n`
}
fx['bareOk.mjs'] = `export default function where() { if (import.meta) { return typeof import.meta } return '' }\n`
fx['bareLet.mjs'] = `export default function where() { let r = typeof import.meta; let __filename = [r]; return r + __filename.length }\n`
fx['bareDrop.mjs'] = `export default function where(u = import.meta ? 'm' : 'n') { var __filename = Math.random() > 2 ? 'a' : 'b'; return u + '|' + __filename + __filename.length }\n`
fx['bareMin.mjs'] = `export default function where(u = typeof import.meta) { var __filename = Math.random() > 2 ? 'a' : 'b'; return u + '|' + __filename + __filename.length }\n`

//quiet: 建置期間之console輸出不印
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

//build, 以rollupFile建置, 回傳產物路徑; id即umd之全域名
let build = async (c, { format = 'umd', id = `${c}_${format}`, fdTar = `${fdTmp}/out/${id}`, ...opt } = {}) => {
    await quiet(() => rollupFile({
        fn: `${c}.mjs`,
        fdSrc,
        fdTar,
        hookNameDist: () => id,
        format,
        bMinify: false,
        bSourcemap: false,
        bBanner: false,
        bLog: false,
        external: ['process', 'url'],
        globals: { process: 'process', url: 'url' },
        ...opt,
    }))
    return path.resolve(fdTar, `${id}.${format}.js`)
}

//load, 於給定之全域下重新載入產物並呼叫fun, 結束即還原全域
let load = (fp, gs, fun = (f) => f()) => {
    let ori = Object.keys(gs).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
    delete req.cache[fp]
    for (let [k, value] of Object.entries(gs)) {
        Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
    }
    try {
        return fun(req(fp))
    }
    finally {
        for (let [k, d] of ori) {
            delete globalThis[k]
            if (d) {
                Object.defineProperty(globalThis, k, d)
            }
        }
        delete req.cache[fp]
    }
}

//envs, Node內之全域環境: 無document, 與測試環境或伺服端渲染所建之document
let envs = {
    '無document': {},
    'document.baseURI為about:blank': { document: { baseURI: 'about:blank', currentScript: null } },
    'document.baseURI為http://localhost/, 另有location': { document: { baseURI: 'http://localhost/', currentScript: null }, location: { href: 'http://localhost/' } },
    '載入當下document.currentScript為script元素': { document: { baseURI: 'http://localhost/', currentScript: { tagName: 'SCRIPT', src: 'http://localhost/other.js' } }, location: { href: 'http://localhost/' } },
    '只有location': { location: { href: 'http://localhost/' } },
}

let variants = []
for (let runin of [undefined, 'browser', 'nodejs']) {
    for (let format of ['umd', 'cjs']) {
        for (let bMinify of [false, true]) {
            variants.push({ runin, format, bMinify, id: `forms_${runin}_${format}_${bMinify ? 'min' : 'raw'}` })
        }
    }
}

let prepFx = () => {
    fs.rmSync(fdTmp, { recursive: true, force: true })
    fs.mkdirSync(fdSrc, { recursive: true })
    for (let [k, v] of Object.entries(fx)) {
        fs.writeFileSync(`${fdSrc}/${k}`, v, 'utf8')
    }
}
let clearFx = () => {
    fs.rmSync(fdTmp, { recursive: true, force: true })
}


describe('import.meta.url於Node之值: 產物檔本身之網址, 與有無全域document無關(規則帳本R17)', function() {
    this.timeout(180000)

    before(prepFx)
    after(clearFx)

    let fps = {}
    before(async function() {
        for (let v of variants) {
            fps[v.id] = await build('forms', v)
        }
    })

    for (let [name, gs] of Object.entries(envs)) {
        it(`Node ${name}: runin(未給、browser、nodejs) × umd、cjs × 壓縮與否, 各種取用寫法皆為產物檔本身`, function() {
            for (let v of variants) {
                let url = pathToFileURL(fps[v.id]).href
                assert.deepEqual(load(fps[v.id], gs), { top: url, late: url, destr: url, base: new URL('./x.js', url).href, cwd: 'function' }, v.id)
            }
        })
    }

    it('載入後才出現document(測試環境於之後才建立)者, 函數內較晚之取用仍為產物檔本身', function() {
        for (let v of variants) {
            let url = pathToFileURL(fps[v.id]).href
            let f = load(fps[v.id], {}, (f) => f)
            globalThis.document = { baseURI: 'about:blank', currentScript: null }
            try {
                assert.equal(f().late, url, v.id)
            }
            finally {
                delete globalThis.document
            }
        }
    })

    it('fileURLToPath與createRequire: 有document時照常以所得網址取得同資料夾之檔', async function() {
        for (let runin of ['browser', 'nodejs']) {
            let fp = await build('one', { runin, id: `one_${runin}` })
            fs.writeFileSync(`${path.dirname(fp)}/data.json`, '{"v":7}', 'utf8')
            let url = load(fp, envs['document.baseURI為about:blank'])
            assert.equal(fileURLToPath(url), fp)
            assert.equal(createRequire(url)('./data.json').v, 7)
        }
    })

    it('產物所在路徑含空白、井號、百分號、問號以外之特殊字元與非ASCII: 還原後為產物檔本身', async function() {
        for (let runin of ['browser', 'nodejs']) {
            for (let bMinify of [false, true]) {
                let fdTar = `${fdTmp}/out/a b#c%20&d+e;f=g@h,i~j[k]{l}^m\`n'o$p!範例é😀/${runin}${bMinify}`
                let fp = await build('one', { runin, bMinify, id: 'one', fdTar })
                let url = load(fp, {})
                assert.equal(fileURLToPath(url), fp)
                assert.equal(new URL(url).href, url, '須為正規化之網址')
                assert.equal(url.replaceAll('~', '%7E'), pathToFileURL(fp).href.replaceAll('~', '%7E')) //pathToFileURL是否編碼~依Node版本而異, 兩者還原後相同
            }
        }
    })

    it('runin為browser之自行轉換: 磁碟、小寫磁碟代號、長路徑前綴、網路分享、posix路徑, 經fileURLToPath還原皆與Node之pathToFileURL相同', async function() {
        let fp = await build('one', { runin: 'browser', id: 'one_paths' })
        let code = fs.readFileSync(fp, 'utf8')
        //以CommonJS之包裝函數載入, __filename由外層給定
        let whereOf = (filename) => {
            let m = { exports: {} }
            vm.runInThisContext(`(function(exports, require, module, __filename, __dirname) {${code}\n})`)(m.exports, req, m, filename, '')
            return m.exports()
        }
        let win = ['C:\\a\\b.js', 'c:\\a b\\c#d%41.js', '\\\\?\\C:\\a\\' + 'x'.repeat(300) + '\\b.js', '\\\\host\\share\\a b\\c.js', '\\\\?\\UNC\\host\\share\\a#b.js', 'D:\\範例\\é[1]~.js']
        let posix = ['/a/b.js', '/a b/c#d?e%41.js', '/a\\b/c.js', '/範例/é[1]~|^.js']
        for (let [ps, windows] of [[win, true], [posix, false]]) {
            for (let p of ps) {
                let url = whereOf(p)
                let want = pathToFileURL(p, { windows }).href
                assert.equal(new URL(url).href.replaceAll('~', '%7E'), new URL(want).href.replaceAll('~', '%7E'), p)
                assert.equal(fileURLToPath(url, { windows }), fileURLToPath(want, { windows }), p)
            }
        }
    })

    it('對照: 沒有使用import.meta者, 產物不含墊片與currentScript之快照; es、system、iife之產物不受影響', async function() {
        assert.doesNotMatch(fs.readFileSync(await build('plain'), 'utf8'), /__filename|_documentCurrentScript/)
        //以相同外掛直接產出, 與不掛檢查外掛者(rollup之預設)逐字相同
        for (let format of ['es', 'system', 'iife']) {
            let codes = []
            for (let plugins of [[], [genBuildCheck({ runin: 'browser' }).plugin]]) {
                let bundle = await rollup({ input: `${fdSrc}/one.mjs`, plugins })
                codes.push((await bundle.generate({ format, name: 'one', file: 'one.js' })).output[0].code)
                await bundle.close()
            }
            assert.match(codes[0], format === 'iife' ? /document\.currentScript/ : /(import|module)\.meta\.url/)
            assert.equal(codes[1], codes[0], format)
        }
    })
})


describe('import.meta.url於沒有__filename之環境: 同rollup之預設墊片(規則帳本R17; 以vm模擬)', function() {
    this.timeout(180000)

    before(prepFx)
    after(clearFx)

    //genCtx, 各環境之全域
    let ctxs = {
        'script標籤': () => ({ URL, document: { baseURI: 'http://h/p/', currentScript: { tagName: 'script', src: 'http://h/s/x.js' } }, location: { href: 'http://h/p/' } }),
        '內嵌之script(沒有src)': () => ({ URL, document: { baseURI: 'http://h/p/', currentScript: { tagName: 'SCRIPT', src: '' } }, location: { href: 'http://h/p/' } }),
        '動態執行(沒有currentScript)': () => ({ URL, document: { baseURI: 'http://h/p/', currentScript: null }, location: { href: 'http://h/p/' } }),
        '頁面另有process墊片': () => ({ URL, process: { env: {}, versions: {} }, document: { baseURI: 'http://h/p/', currentScript: null }, location: { href: 'http://h/p/' } }),
        '頁面另有名為__filename之全域': () => ({ URL, __filename: '/index.js', document: { baseURI: 'http://h/p/', currentScript: null }, location: { href: 'http://h/p/' } }),
        'importScripts(沒有document)': () => ({ URL, location: { href: 'http://h/w.js' } }),
        '再經打包之worker(打包工具所給之__filename假值, 沒有document)': () => ({ URL, __filename: '/index.js', location: { href: 'http://h/w.js' } }),
    }

    it('umd: 各環境之值與rollup之預設墊片相同', async function() {
        let bundle = await rollup({ input: `${fdSrc}/topOnly.mjs` })
        let { code } = (await bundle.generate({ format: 'umd', name: 'topOnly', file: 'topOnly.umd.js' })).output[0]
        await bundle.close()
        for (let runin of ['browser', 'nodejs']) {
            for (let bMinify of [false, true]) {
                let c = fs.readFileSync(await build('topOnly', { runin, bMinify, id: 'topOnly' }), 'utf8')
                for (let [name, gen] of Object.entries(ctxs)) {
                    if (runin === 'nodejs' && name.includes('__filename')) {
                        continue //nodejs產物有__filename即視為Node
                    }
                    let vs = [code, c].map((s) => {
                        let ctx = vm.createContext(gen())
                        vm.runInContext(s, ctx)
                        return ctx.topOnly()
                    })
                    assert.match(vs[0], /^http:\/\/h\//)
                    assert.equal(vs[1], vs[0], `${runin} ${bMinify} ${name}`)
                }
            }
        }
    })

    it('umd: 於Node以字串執行(eval、new Function之類, 沒有__filename)而有document者, 取得以document.baseURI求得之網址而不拋錯', async function() {
        for (let runin of ['browser', 'nodejs']) {
            let code = fs.readFileSync(await build('one', { runin, id: 'one_fn' }), 'utf8')
            let f = null
            globalThis.document = { baseURI: 'http://localhost/a/', currentScript: null }
            try {
                let m = { exports: {} }
                vm.runInThisContext(`(function(module, exports) {${code}\n})`)(m, m.exports)
                f = m.exports()
            }
            finally {
                delete globalThis.document
            }
            assert.equal(f, 'http://localhost/a/one_fn.umd.js')
        }
    })
})


describe('runin為browser之產物可再經打包: 墊片不引用Node內建模組, 取用之Node名稱皆受守衛(規則帳本R17)', function() {
    this.timeout(180000)

    before(prepFx)
    after(clearFx)

    it('產物內沒有墊片所帶入之require, 亦沒有未受typeof守衛之__filename', async function() {
        for (let format of ['umd', 'cjs']) {
            for (let bMinify of [false, true]) {
                let code = fs.readFileSync(await build('one', { format, runin: 'browser', bMinify, id: 'one_pack' }), 'utf8')
                assert.doesNotMatch(code, /\brequire\b|\bpathToFileURL\b/)
                assert.doesNotMatch(code, /(?<!globalThis\.)\bprocess\b/)
                //於沒有任何Node名稱之環境載入不拋錯
                let ctx = vm.createContext({ URL, module: { exports: {} }, exports: {}, document: { baseURI: 'http://h/', currentScript: null }, location: { href: 'http://h/' } })
                vm.runInContext(code, ctx)
                assert.equal(ctx.module.exports(), `http://h/one_pack.${format}.js`)
            }
        }
    })
})


describe('墊片被同名宣告綁走即建置失敗, 壓縮前後皆核對(規則帳本R17)', function() {
    this.timeout(180000)

    before(prepFx)
    after(clearFx)

    //refs, 各墊片所引用而rollup不避讓之名稱(document、require、URL由rollup把使用處各層作用域之同名宣告改名, 不會被綁走)
    let refs = {
        browser_umd: ['__filename', 'location', 'globalThis', 'encodeURI', 'encodeURIComponent'],
        browser_cjs: ['__filename', 'globalThis', 'encodeURI', 'encodeURIComponent'],
        nodejs_umd: ['__filename', 'location'],
        nodejs_cjs: ['__filename'],
    }

    for (let [k, rs] of Object.entries(refs)) {
        it(`${k}: 使用處之函數參數與墊片所引用之名稱同名者, 壓縮與否皆reject(WPT_IMPORT_META_SHIM, 訊息指明名稱)且不產出; 未引用者與rollup避讓者照常且值正確`, async function() {
            let [runin, format] = k.split('_')
            for (let name of names) {
                for (let bMinify of [false, true]) {
                    let id = `bind_${k}_${name}_${bMinify}`
                    let r = await build(`bind_${name}`, { runin, format, bMinify, id }).then((fp) => ({ fp }), (e) => ({ e }))
                    if (rs.includes(name)) {
                        assert.equal(codeOf(r.e), 'WPT_IMPORT_META_SHIM', id)
                        assert.ok(msgOf(r.e).includes(`the bundle declares ${name}(Parameter`), msgOf(r.e))
                        assert.ok(msgOf(r.e).includes(`in format[${format}] is emulated`), msgOf(r.e))
                        for (let n of rs) {
                            assert.ok(msgOf(r.e).split(', but ')[0].includes(n), `訊息列出墊片所引用之名稱 ${n}`)
                        }
                        assert.ok(!fs.existsSync(`${fdTmp}/out/${id}/${id}.${format}.js`), id)
                    }
                    else {
                        assert.equal(load(r.fp, {}), pathToFileURL(r.fp).href + 'number', id)
                    }
                }
            }
        })
    }

    for (let [k, rs] of Object.entries(refs)) {
        it(`${k}: 只取用import.meta本身(typeof import.meta)而未取url者亦產生墊片, 同名者同樣reject; 未引用者與rollup避讓者照常且值正確`, async function() {
            let [runin, format] = k.split('_')
            for (let name of names) {
                let id = `bare_${k}_${name}`
                let r = await build(`bare_${name}`, { runin, format, id }).then((fp) => ({ fp }), (e) => ({ e }))
                if (rs.includes(name)) {
                    assert.equal(codeOf(r.e), 'WPT_IMPORT_META_SHIM', id)
                    assert.ok(msgOf(r.e).includes(`the bundle declares ${name}(Parameter`), msgOf(r.e))
                    assert.equal(fs.existsSync(`${fdTmp}/out/${id}/${id}.${format}.js`), false, id)
                }
                else {
                    assert.equal(load(r.fp, {}), 'objectnumber', id)
                }
            }
        })
    }

    it('只取用import.meta本身: 函數內另以let宣告__filename者reject; 沒有同名宣告者壓縮與否皆照常', async function() {
        for (let format of ['umd', 'cjs']) {
            for (let bMinify of [false, true]) {
                await assert.rejects(build('bareLet', { format, bMinify }), (e) => codeOf(e) === 'WPT_IMPORT_META_SHIM' && msgOf(e).includes('__filename(Variable'))
                assert.equal(load(await build('bareOk', { format, bMinify, id: `bareOk_${format}_${bMinify}` }), {}), 'object')
            }
        }
    })

    it('只取用import.meta本身: 壓縮後同樣再核對一次, 墊片被改綁或認不出者reject', async function() {
        for (let format of ['umd', 'cjs']) {
            let r = await gen({ c: 'bareMin', format })
            assert.equal(codeOf(r.e), '', msgOf(r.e))
            let r2 = await gen({ c: 'bareMin', format, after: (code) => code.replace('pathToFileURL(__filename)', 'pathToFileURL(u1)') })
            assert.equal(codeOf(r2.e), 'WPT_IMPORT_META_SHIM', msgOf(r2.e))
            let r3 = await gen({ c: 'bareMin', format, after: (code) => code.replace('.pathToFileURL(', '.toUrl(') })
            assert.equal(codeOf(r3.e), 'WPT_IMPORT_META_SHIM_UNKNOWN', msgOf(r3.e))
        }
    })

    it('只取用import.meta本身而墊片之值不被使用(如作為條件)者: 壓縮器只留有副作用之部分, 仍認得出墊片, 被壓縮器改綁即reject', async function() {
        for (let runin of ['browser', 'nodejs']) {
            for (let format of ['umd', 'cjs']) {
                let k = `${runin}_${format}`
                assert.equal(load(await build('bareOk', { runin, format, bMinify: true, id: `bareOk_${k}` }), {}), 'object', k)
                assert.equal(load(await build('bareDrop', { runin, format, id: `bareDrop_${k}` }), {}), 'm|b1', k)
                await assert.rejects(build('bareDrop', { runin, format, bMinify: true, id: `bareDropMin_${k}` }), (e) => codeOf(e) === 'WPT_IMPORT_META_SHIM' && msgOf(e).includes('the minifier rebinds it to a declaration of the same name'), k)
            }
        }
    })

    it('沒有產生墊片者不解析產物: 未使用import.meta, 與格式不是umd、cjs者', async function() {
        let bad = (code) => `${code}\nlet = ;\n`
        //用到import.meta而沒有墊片者: 格式為iife、amd, 與umd、cjs內只取用有守衛之其他屬性
        fs.writeFileSync(`${fdSrc}/metaEnv.mjs`, 'export default function f() { return typeof import.meta.env }\n', 'utf8')
        for (let [c, format] of [['plain', 'umd'], ['plain', 'cjs'], ['one', 'es'], ['bareOk', 'es'], ['one', 'system'], ['one', 'iife'], ['one', 'amd'], ['metaEnv', 'umd'], ['metaEnv', 'cjs']]) {
            let r = await gen({ c, format, before: bad })
            assert.equal(codeOf(r.e), '', `${c} ${format}: ${msgOf(r.e)}`)
            assert.ok(r.code.includes('let = ;'), '前提: 產物確為無法解析')
        }
        assert.equal(codeOf((await gen({ c: 'bareOk', before: bad })).e), 'WPT_CHECK_PARSE', '對照: 有墊片者')
    })

    it('cjs: 檔案最外層之宣告與墊片所引用之名稱同名者亦reject(沒有包裝函數)', async function() {
        for (let [runin, name] of [['browser', 'encodeURI'], ['nodejs', 'require']]) {
            let r = await gen({ c: 'one', runin, format: 'cjs', before: (code) => `var ${name} = 1;\n${code}` })
            assert.equal(codeOf(r.e), 'WPT_IMPORT_META_SHIM', msgOf(r.e))
            assert.ok(msgOf(r.e).includes(`${name}(Variable`), msgOf(r.e))
        }
    })

    it('依語彙作用域核對: 同名宣告在他區塊者照常, 函數內有直接eval者仍reject; cjs檔案最外層有return者照常', async function() {
        for (let runin of ['browser', 'nodejs']) {
            let r = await gen({ c: 'block', runin })
            assert.equal(codeOf(r.e), '', msgOf(r.e))
            assert.match(r.code, /let location = Math/, '前提: 該區塊仍在產物內')
            let r2 = await gen({ c: 'evalBind', runin })
            assert.equal(codeOf(r2.e), 'WPT_IMPORT_META_SHIM', msgOf(r2.e))
            assert.ok(msgOf(r2.e).includes('__filename(Parameter'), msgOf(r2.e))
            let r3 = await gen({ c: 'one', runin, format: 'cjs', before: (code) => `${code}\nif (typeof wptNone === 'string') { return; }\n` })
            assert.equal(codeOf(r3.e), '', msgOf(r3.e))
        }
    })

    it('產物無法解析(他外掛或壓縮器改寫之結果)而無從核對者reject(WPT_CHECK_PARSE): 壓縮前與壓縮後, 訊息指明階段與位置', async function() {
        let brk = (code) => `${code}\nlet = ;\n`
        for (let [opt, plugin, s] of [
            [{ before: brk }, 'wpt-build-check', 'can not analyze the output for the import.meta.url shim: '],
            [{ after: brk }, 'wpt-build-check-min', 'can not analyze the minified output for the import.meta.url shim: '],
        ]) {
            let r = await gen({ c: 'one', ...opt })
            assert.equal(codeOf(r.e), 'WPT_CHECK_PARSE', msgOf(r.e))
            assert.equal(r.e.plugin, plugin)
            assert.match(msgOf(r.e).split(s)[1] || '', /\(\d+:\d+\)/)
        }
    })

    it('壓縮器把墊片改綁到同名var者: 未壓縮時照常建置且值正確, 壓縮即reject(WPT_IMPORT_META_SHIM, 訊息指明為壓縮所致)且不產出', async function() {
        for (let runin of ['browser', 'nodejs']) {
            for (let format of ['umd', 'cjs']) {
                let id = `minBind_${runin}_${format}`
                let fp = await build('minBind', { runin, format, id })
                assert.equal(load(fp, {}), pathToFileURL(fp).href + '|b1')
                fs.rmSync(fp)
                await assert.rejects(build('minBind', { runin, format, id, bMinify: true }), (e) => codeOf(e) === 'WPT_IMPORT_META_SHIM' && msgOf(e).includes('the minifier rebinds it') && msgOf(e).includes(`in format[${format}] is emulated`))
                assert.ok(!fs.existsSync(fp))
            }
        }
    })

    //gen, 以rollup直接建置: before為檢查前改寫輸出, after為檢查後、壓縮後檢查前改寫輸出(模擬壓縮器)
    let gen = async ({ c, runin = 'nodejs', format = 'umd', before, after }) => {
        let bc = genBuildCheck({ external: ['url'], runin })
        let bundle = await rollup({
            input: `${fdSrc}/${c}.mjs`,
            external: ['url'],
            plugins: [{ name: 't-before', renderChunk: (code) => (before ? before(code) : null) }, bc.plugin, { name: 't-after', renderChunk: (code) => (after ? after(code) : null) }, bc.pluginMin],
            onwarn: (w) => bc.onwarn(w, () => {}),
        })
        try {
            return { code: (await bundle.generate({ format, name: c, globals: { url: 'url' }, file: `${c}.js` })).output[0].code }
        }
        catch (e) {
            return { e }
        }
        finally {
            await bundle.close()
        }
    }

    it('使用者自己之pathToFileURL(__filename)位於參數名為__filename之函數內: 不當成墊片而照常建置, 兩者各得其值', async function() {
        for (let runin of ['browser', 'nodejs']) {
            for (let format of ['umd', 'cjs']) {
                for (let bMinify of [false, true]) {
                    let fp = await build('ownCall', { runin, format, bMinify, id: `own_${runin}_${format}_${bMinify}` })
                    assert.deepEqual(load(fp, {}), [pathToFileURL(fp).href, pathToFileURL('/a/zz.js').href])
                }
            }
        }
    })

    it('真墊片改形者即使另有使用者之同名呼叫, 仍reject(WPT_IMPORT_META_SHIM_UNKNOWN): 壓縮前與壓縮後各驗', async function() {
        for (let runin of ['browser', 'nodejs']) {
            for (let format of ['umd', 'cjs']) {
                assert.equal(codeOf((await gen({ c: 'ownCall', runin, format })).e), '', '前提: 未改形者照常')
                //各種改形: 錨點之屬性、錨點之檔名、檔案網址分支
                let reshape = {
                    '錨點之屬性': (code) => code.replace('document.baseURI', 'document["baseURI"]'),
                    '錨點之檔名': (code) => code.replace(/new URL\("ownCall\.js"/, 'new URL("./ownCall.js"'),
                    '檔案網址分支': (code) => (runin === 'nodejs' ? code.replace(`require('u' + 'rl').pathToFileURL(__filename).href`, `(0, require('u' + 'rl').pathToFileURL)(__filename).href`) : code.replace(`? 'file:' + `, `? ''.concat('file:') + `)),
                }
                for (let [k, before] of Object.entries(reshape)) {
                    let nChange = 0
                    let r = await gen({
                        c: 'ownCall',
                        runin,
                        format,
                        before: (code) => {
                            let s = before(code)
                            nChange += s === code ? 0 : 1
                            return s
                        }
                    })
                    assert.equal(nChange, 1, `前提: 改形已生效 ${k}`)
                    assert.equal(codeOf(r.e), 'WPT_IMPORT_META_SHIM_UNKNOWN', `${runin} ${format} ${k}`)
                    assert.ok(msgOf(r.e).includes(`in format[${format}] but 1 of its 1 shim(s) can not be found`), msgOf(r.e))
                }
                //改形之墊片位於使用者之條件運算式內: 該式另一分支為字串相加, 不得當成墊片
                assert.equal(codeOf((await gen({ c: 'inCond', runin, format })).e), '', '前提: 未改形者照常')
                let rc = await gen({ c: 'inCond', runin, format, before: reshape['檔案網址分支'] })
                assert.equal(codeOf(rc.e), 'WPT_IMPORT_META_SHIM_UNKNOWN', `${runin} ${format} 位於使用者之條件運算式內`)
                //壓縮後: 錨點仍在而認不出墊片
                let r = await gen({ c: 'ownCall', runin, format, after: reshape['檔案網址分支'] })
                assert.equal(codeOf(r.e), 'WPT_IMPORT_META_SHIM_UNKNOWN', `${runin} ${format} 壓縮後`)
                assert.ok(msgOf(r.e).includes(`in format[${format}] but the minifier changed the shape`), msgOf(r.e))
                assert.equal(r.e.plugin, 'wpt-build-check-min')
            }
        }
    })

    it('多處墊片而只有一處改形者亦reject(逐處核對, 不以總有一處認得為足)', async function() {
        let r = await gen({ c: 'forms', runin: 'nodejs', before: (code) => code.replace('document.baseURI', 'document["baseURI"]') })
        assert.equal(codeOf(r.e), 'WPT_IMPORT_META_SHIM_UNKNOWN', msgOf(r.e))
        assert.match(msgOf(r.e), /1 of its 4 shim\(s\)/)
    })

    it('壓縮後改綁(以改寫輸出模擬): 墊片內出現非全域之名稱即reject', async function() {
        let r = await gen({ c: 'one', runin: 'nodejs', after: (code) => code.replace(/function where\(\) \{/, 'function where(e) {').replace(/typeof __filename === 'string' \? require\('u' \+ 'rl'\)\.pathToFileURL\(__filename\)/, `typeof e === 'string' ? require('u' + 'rl').pathToFileURL(e)`) })
        assert.equal(codeOf(r.e), 'WPT_IMPORT_META_SHIM', msgOf(r.e))
        assert.ok(msgOf(r.e).includes('e(Parameter'), msgOf(r.e))
        //該名稱為墊片之第一個字或最後一個字者亦在核對範圍
        for (let [name, after] of [
            ['atHead', (code) => code.replace(`typeof __filename === 'string' ?`, 'atHead ?')],
            ['atTail', (code) => code.replace('document.baseURI).href))', 'document.baseURI).href) || atTail)')],
        ]) {
            let rn = await gen({ c: 'one', runin: 'nodejs', after })
            assert.equal(codeOf(rn.e), 'WPT_IMPORT_META_SHIM', name)
            assert.ok(msgOf(rn.e).includes(`${name}(not declared)`), msgOf(rn.e))
        }
        //currentScript快照之宣告不見者亦同
        let r2 = await gen({ c: 'one', runin: 'nodejs', after: (code) => code.replace('var _documentCurrentScript', 'var other') })
        assert.equal(codeOf(r2.e), 'WPT_IMPORT_META_SHIM', msgOf(r2.e))
        assert.ok(msgOf(r2.e).includes('_documentCurrentScript(not declared)'), msgOf(r2.e))
    })

    it('原始碼自有與墊片錨點同形之new URL(\'<產物檔名>\', document.baseURI), 或以他值為基準者: 不影響判定', async function() {
        fs.writeFileSync(`${fdSrc}/ownAnchor.mjs`, `export default function where() { return [import.meta.url, () => new URL('ownAnchor.js', document.baseURI).href, (base) => new URL('ownAnchor.js', base).href] }\n`, 'utf8')
        for (let runin of ['browser', 'nodejs']) {
            let r = await gen({ c: 'ownAnchor', runin, after: (code) => code.replace('return [', 'return  [') })
            assert.equal(codeOf(r.e), '', msgOf(r.e))
        }
        //同形之式位於使用者之條件運算式內, 另一分支為其自己之replace呼叫(沒有引數、字串、其他正則): 不是墊片, 亦不使核對失敗
        let own = `new URL('ownCond.js', document.baseURI).href`
        fs.writeFileSync(`${fdSrc}/ownCond.mjs`, `export default function where() { return [import.meta.url, (s) => (s ? s.replace() : ${own}), (s) => (s ? s.replace('a', 'b') : ${own}), (s) => (s ? s.replace(/a/g, 'b') : ${own})] }\n`, 'utf8')
        for (let runin of ['browser', 'nodejs']) {
            let r = await gen({ c: 'ownCond', runin, after: (code) => code.replace('return [', 'return  [') })
            assert.equal(codeOf(r.e), '', msgOf(r.e))
        }
    })

    it('同一次建置產出兩份(umd與cjs)者各自核對', async function() {
        let bc = genBuildCheck({ runin: 'browser' })
        let bundle = await rollup({ input: `${fdSrc}/one.mjs`, plugins: [bc.plugin, bc.pluginMin] })
        for (let format of ['umd', 'es', 'cjs', 'iife', 'umd']) {
            let { code } = (await bundle.generate({ format, name: 'one', file: 'one.js' })).output[0]
            assert.equal(/typeof __filename/.test(code), format === 'umd' || format === 'cjs', format)
            assert.doesNotThrow(() => acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' }))
        }
        await bundle.close()
    })
})
