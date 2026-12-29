import path from 'path'
import fs from 'fs'
import assert from 'assert'
import vm from 'vm'
import { createRequire } from 'module'
import { parseAst } from 'rollup/parseAst'
import childRun from './tools/childRun.mjs'
import rollupNodePolyfills from '../src/rollupNodePolyfills.mjs'


//帳本R30: 建置產物(含.map)不含建置機之完整路徑, 且同一原始碼於不同資料夾建置之產物逐位元組相同


let req = createRequire(import.meta.url)
let fpTool = new URL('../src/rollupFile.mjs', import.meta.url).href

let fdTmp = path.resolve('./test/_tmp/buildPath')
//兩個建置資料夾: 名稱、長度、層數皆相異; 夾名之zzmark為洩漏偵測標記
let fdA = path.join(fdTmp, 'zzmarkA', 'pj')
let fdB = path.join(fdTmp, 'zzmarkB-longer-name', 'nested', 'pj-two')

//sfcSame: 檔名、模板、樣式皆相同而只有script不同之元件
let sfcSame = (msg) => `<template>
    <p class="same">{{msg}}</p>
</template>

<script>
export default {
    data: function() {
        return { msg: '${msg}' }
    },
}
</script>

<style scoped>
.same { color: #888888; }
</style>
`

//sfcExt: 樣式放於外部檔之元件
let sfcExt = `<template>
    <p class="ext">ext</p>
</template>

<script>
export default {}
</script>

<style scoped src="./s.css"></style>
`

//sfcMod: 只有<style module>相異之元件
let sfcMod = (css) => `<template>
    <i></i>
</template>

<script>
export default {}
</script>

<style module>
${css}
</style>
`

//sfcTpl: 模板放於外部檔之元件
let sfcTpl = `<template src="./t.html"></template>

<script>
export default {}
</script>

<style scoped>
.t { color: #121212; }
</style>
`

let files = {
    'package.json': '{ "name": "fx-proj", "version": "1.0.0", "author": "fx" }\n',
    'src/Comp.vue': `<template>
    <div class="box"><span class="t">{{msg}}</span><Child></Child></div>
</template>

<script>
import Child from './sub/Child.vue'
export default {
    components: { Child },
    data: function() {
        return { msg: 'hello-comp' }
    },
}
</script>

<style scoped>
.box { color: #111111; }
.box >>> .deep { color: #222222; }
</style>

<style>
.global-comp { color: #333333; }
</style>
`,
    'src/sub/Child.vue': `<template>
    <em class="child">child-text</em>
</template>

<script>
export default {}
</script>

<style scoped>
.child { color: #444444; }
</style>
`,
    'src/Mod.vue': `<template>
    <div :class="$style.title">mod</div>
</template>

<script>
export default {}
</script>

<style module>
.title { color: #555555; }
</style>
`,
    'src/p/index.vue': sfcSame('from-p'),
    'src/q/index.vue': sfcSame('from-q'),
    'src/Two.vue': `<template>
    <div><P></P><Q></Q></div>
</template>

<script>
import P from './p/index.vue'
import Q from './q/index.vue'
export default {
    components: { P, Q },
}
</script>
`,
    //ea、eb: 兩元件之sfc逐字相同, 只有<style src>之外部樣式不同
    'src/ea/index.vue': sfcExt,
    'src/ea/s.css': '.ext { color: #aaaaaa; }\n',
    'src/eb/index.vue': sfcExt,
    'src/eb/s.css': '.ext { color: #bbbbbb; }\n',
    'src/Ext.vue': `<template>
    <div><A></A><B></B></div>
</template>

<script>
import A from './ea/index.vue'
import B from './eb/index.vue'
export default {
    components: { A, B },
}
</script>
`,
    //Names及n/: <style module>類名之各種情形(同檔名、檔名含.與數字開頭、兩檔樣式相同)
    'src/n/m1/Same.vue': sfcMod('.title { color: #a10000; }'),
    'src/n/m2/Same.vue': sfcMod('.title { color: #a20000; }'),
    'src/n/a.vue': sfcMod('.b-c { color: #a30000; }\n.c { color: #a40000; }'),
    'src/n/a-b.vue': sfcMod('.b-c { color: #a30000; }\n.c { color: #a40000; }'),
    'src/n/2col.v2.vue': sfcMod('.title { color: #a50000; }'),
    'src/Names.vue': `<template>
    <div><S1></S1><S2></S2><A></A><Ab></Ab><Col></Col></div>
</template>

<script>
import S1 from './n/m1/Same.vue'
import S2 from './n/m2/Same.vue'
import A from './n/a.vue'
import Ab from './n/a-b.vue'
import Col from './n/2col.v2.vue'
export default {
    components: { S1, S2, A, Ab, Col },
}
</script>
`,
    //無<template>(render函數)、functional、<template src>之元件
    'src/Rend.vue': `<script>
export default {
    render: function(h) {
        return h('div', 'rend-text')
    },
}
</script>

<style scoped>
.rend { color: #999999; }
</style>
`,
    'src/Fun.vue': `<template functional>
    <div class="f">{{props.msg}}</div>
</template>

<style scoped>
.f { color: #abcdef; }
</style>
`,
    'src/ta/index.vue': sfcTpl,
    'src/ta/t.html': '<p class="t">tpl-a</p>\n',
    'src/tb/index.vue': sfcTpl,
    'src/tb/t.html': '<p class="t">tpl-b</p>\n',
    'src/Tpl.vue': `<template>
    <div><A></A><B></B></div>
</template>

<script>
import A from './ta/index.vue'
import B from './tb/index.vue'
export default {
    components: { A, B },
}
</script>
`,
    //Tip: 模板編譯器對其發出提示(元件以v-for而未給key)
    'src/Tip.vue': `<template>
    <div><kid v-for="x in list"></kid></div>
</template>

<script>
export default {
    components: { kid: { render: function(h) {
        return h('i')
    } } },
    data: function() {
        return { list: [1] }
    },
}
</script>
`,
    'src/use.js': `import dirs from 'pkg-dirname'
export default dirs
`,
    'src/useBuiltin.js': `import path from 'path'
export default path.join('a', 'b')
`,
    'node_modules/pkg-dirname/package.json': '{ "name": "pkg-dirname", "version": "1.0.0", "main": "index.js" }\n',
    'node_modules/pkg-dirname/index.js': `module.exports = [__dirname, __filename]
`,
}

let base = { fdSrc: './src', runin: 'browser', external: ['vue'], globals: { vue: 'Vue' }, bLog: false }
let cases = [
    { ...base, fn: 'Comp.vue', fdTar: './dist/comp-min' },
    { ...base, fn: 'Comp.vue', fdTar: './dist/comp-raw', bMinify: false },
    { ...base, fn: 'Comp.vue', fdTar: './dist/comp-es', format: 'es' },
    { ...base, fn: 'Mod.vue', fdTar: './dist/mod', bMinify: false },
    { ...base, fn: 'Two.vue', fdTar: './dist/two', bMinify: false },
    { ...base, fn: 'Ext.vue', fdTar: './dist/ext', bMinify: false },
    { ...base, fn: 'Names.vue', fdTar: './dist/names', bMinify: false },
    { ...base, fn: 'Rend.vue', fdTar: './dist/rend', bMinify: false },
    { ...base, fn: 'Fun.vue', fdTar: './dist/fun', bMinify: false },
    { ...base, fn: 'Tpl.vue', fdTar: './dist/tpl', bMinify: false },
    { ...base, fn: 'index.vue', fdSrc: './src/p', fdTar: './dist/p', bMinify: false },
    { ...base, fn: 'index.vue', fdSrc: './src/q', fdTar: './dist/q', bMinify: false },
    { ...base, fn: 'use.js', fdTar: './dist/poly', bNodePolyfill: true, bMinify: false },
]

//writeProject: 寫入fixture專案
let writeProject = (fd) => {
    for (let [rel, c] of Object.entries(files)) {
        let fp = path.join(fd, rel)
        fs.mkdirSync(path.dirname(fp), { recursive: true })
        fs.writeFileSync(fp, c, 'utf8')
    }
}

//buildIn: 以子程序於專案根建置(rollupFile之套件資訊、路徑解析皆依cwd, 不可在mocha行程內chdir); env於載入工具前設定
let buildIn = (fd, opts, env = {}) => {
    let code = `
        Object.assign(process.env, JSON.parse(process.argv[3]))
        let rollupFile = (await import(process.argv[1])).default
        for (let o of JSON.parse(process.argv[2])) {
            await rollupFile(o)
        }
    `
    let r = childRun(code, [fpTool, JSON.stringify(opts), JSON.stringify(env)], { cwd: fd, timeout: 150000 })
    assert.strict.equal(r.status, 0, `建置失敗: ${r.stderr}\n${r.stdout}`)
    return r
}

//listFiles: 遞迴列出資料夾內檔案之相對路徑
let listFiles = (fd) => fs.readdirSync(fd, { recursive: true })
    .filter((f) => fs.statSync(path.join(fd, f)).isFile())
    .map((f) => f.split(path.sep).join('/'))
    .sort()

//formsOf: 路徑於產物內可能出現之寫法(斜線、反斜線、跳脫之反斜線, 各含去磁碟代號者)
let formsOf = (p) => {
    let posix = p.split(path.sep).join('/')
    let back = posix.split('/').join('\\')
    return [posix, back, back.split('\\').join('\\\\')].flatMap((s) => [s, s.replace(/^[A-Za-z]:/, '')])
}

//leaksOf: 回傳文字內命中之建置機路徑樣式
let leaksOf = (txt, fdProj) => {
    let hits = [...formsOf(process.cwd()), ...formsOf(fdProj), 'zzmark'].filter((s) => txt.includes(s))
    let drive = txt.match(/(?<![A-Za-z])[A-Za-z]:(\/|\\(?![nrtbf"'`$]))/g) || [] //任何磁碟代號起頭之路徑
    return [...hits, ...drive]
}

//read: 讀fdA內之產物
let read = (rel) => fs.readFileSync(path.join(fdA, 'dist', rel), 'utf8')

//loadComponent: 載入umd元件, 回傳元件選項、其與子元件建立後之this(ctx、ctxs)、注入之css; run於假document仍在時呼叫(functional元件於render時才注入樣式)
let loadComponent = (fp, run = null) => {
    let css = []
    let ori = globalThis.document
    globalThis.document = {
        head: { appendChild() {} },
        createElement: () => {
            let nodes = []
            let add = (n) => nodes.push(n)
            return {
                childNodes: nodes,
                appendChild: add,
                insertBefore: add,
                removeChild() {},
                setAttribute() {},
            }
        },
        createTextNode: (t) => {
            css.push(t)
            return t
        },
    }
    let create = (o) => {
        let ctx = { $root: { $options: {} } }
        ;[].concat(o.beforeCreate || []).forEach((h) => h.call(ctx))
        return ctx
    }
    let comp
    let ctxs = {}
    let out
    try {
        comp = req(fp)
        create(comp)
        for (let [k, v] of Object.entries(comp.components || {})) {
            ctxs[k] = create(v)
        }
        if (run) {
            out = run(comp)
        }
    }
    finally {
        globalThis.document = ori
    }
    return { comp, ctxs, out, css: css.join('\n') }
}


describe('unit-buildPath', function() {
    this.timeout(180000)

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        writeProject(fdA)
        writeProject(fdB)
        buildIn(fdA, cases)
        buildIn(fdB, cases)
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    it('偵測器本身可辨識各種寫法之建置機路徑', function() {
        //洩漏偵測之鑑別力: 空結果之斷言前先證偵測器會命中
        let fp = path.join(fdA, 'src', 'Comp.vue')
        for (let s of formsOf(fp)) {
            assert.ok(leaksOf(`sources:["${s}"]`, fdA).length > 0, s)
        }
        assert.ok(leaksOf('sources:["D:/other/x.vue"]', fdA).length > 0)
        assert.ok(leaksOf('sources:["D:\\\\other\\\\x.vue"]', fdA).length > 0)
        assert.strict.deepStrictEqual(leaksOf('see https://a.b/c and data:application/json', fdA), [])
    })

    it('產物(umd、es、.map)不含建置機之完整路徑', function() {
        //規格: 樣式之inline map、sourceURL、__file、__dirname等任何位置皆不含建置機之絕對路徑
        let rels = listFiles(path.join(fdA, 'dist'))
        assert.strict.equal(rels.length, cases.length * 2) //每案一個產物與一個.map, 防空集合
        for (let rel of rels) {
            assert.strict.deepStrictEqual(leaksOf(read(rel), fdA), [], rel)
        }
    })

    it('同一原始碼於兩個不同資料夾建置, 產物逐位元組相同', function() {
        //規格: scopeId、<style module>類名、__dirname不得依絕對路徑
        let a = listFiles(path.join(fdA, 'dist'))
        assert.strict.deepStrictEqual(listFiles(path.join(fdB, 'dist')), a)
        for (let rel of a) {
            let bA = fs.readFileSync(path.join(fdA, 'dist', rel))
            let bB = fs.readFileSync(path.join(fdB, 'dist', rel))
            assert.ok(bA.equals(bB), `${rel}於兩資料夾建置結果不同`)
        }
    })

    it('scoped樣式之選擇器與元件及子元件之scopeId一致, 非scoped樣式不加屬性', function() {
        //規格: scoped style之選擇器與模板之scopeId一致(vue2依元件之_scopeId為模板元素加屬性)
        for (let rel of ['comp-min/Comp.umd.js', 'comp-raw/Comp.umd.js']) {
            let { comp, css } = loadComponent(path.join(fdA, 'dist', rel))
            let id = comp._scopeId
            let idChild = comp.components.Child._scopeId
            assert.match(id, /^data-v-[0-9a-f]{8}$/)
            assert.match(idChild, /^data-v-[0-9a-f]{8}$/)
            assert.notStrictEqual(id, idChild)
            //規格: 樣式行為不變, scoped之規則(含>>>穿透)掛本元件之屬性, 一般style原樣
            assert.ok(css.includes(`.box[${id}] { color: #111111;`), css)
            assert.ok(css.includes(`.box[${id}] .deep { color: #222222;`), css)
            assert.ok(css.includes(`.child[${idChild}] { color: #444444;`), css)
            assert.ok(css.includes('.global-comp { color: #333333;'), css)
            assert.strict.equal(comp.data().msg, 'hello-comp')
            //規格: scopeId不得依絕對路徑, 於另一資料夾建置者取得同一組scopeId
            let other = loadComponent(path.join(fdB, 'dist', rel)).comp
            assert.strict.deepStrictEqual([other._scopeId, other.components.Child._scopeId], [id, idChild])
        }
    })

    it('檔名相同之元件原始碼不同者scopeId不同, 且不受同批其他元件影響', function() {
        //scopeId由該元件之檔名與原始碼決定: 單獨建置與多檔並行建置結果相同
        let p = loadComponent(path.join(fdA, 'dist', 'p/index.umd.js')).comp
        let q = loadComponent(path.join(fdA, 'dist', 'q/index.umd.js')).comp
        let two = loadComponent(path.join(fdA, 'dist', 'two/Two.umd.js')).comp
        assert.notStrictEqual(p._scopeId, q._scopeId)
        assert.strict.equal(two.components.P._scopeId, p._scopeId)
        assert.strict.equal(two.components.Q._scopeId, q._scopeId)
        assert.strict.equal(two.components.P.data().msg, 'from-p')
        assert.strict.equal(two.components.Q.data().msg, 'from-q')
    })

    it('sfc逐字相同而外部樣式不同之元件, 兩者之樣式皆注入', function() {
        //規格: 樣式行為不變. 樣式注入器依scopeId去重, scopeId不得只取自sfc原始碼
        let { comp, css } = loadComponent(path.join(fdA, 'dist', 'ext/Ext.umd.js'))
        let idA = comp.components.A._scopeId
        let idB = comp.components.B._scopeId
        assert.notStrictEqual(idA, idB)
        assert.ok(css.includes(`.ext[${idA}] { color: #aaaaaa;`), css)
        assert.ok(css.includes(`.ext[${idB}] { color: #bbbbbb;`), css)
    })

    it('<style module>之類名由元件檔名、類名與雜湊組成, 樣式與$style一致', function() {
        //規格: CSS規則除雜湊值外不變, 類名不含資料夾
        let txt = read('mod/Mod.umd.js')
        let m = txt.match(/\.(Mod-title-[0-9a-f]{8}) \{ color: #555555;/)
        assert.ok(m, '樣式未含預期之類名')
        assert.ok(txt.includes(`{"title":"${m[1]}"}`), '$style未對到同一類名')
    })

    it('<style module>之類名不因同檔名、相同樣式而相撞, 檔名之.與數字開頭規整為合法類名', function() {
        //規格: CSS規則除雜湊值外行為不變, 類名須各元件互異(全域類名相撞即互相覆蓋)且為合法之CSS識別字
        let { ctxs, css } = loadComponent(path.join(fdA, 'dist', 'names/Names.umd.js'))
        let names = Object.values(ctxs).flatMap((c) => Object.values(c.$style))
        assert.strict.equal(names.length, 7) //S1、S2、Col各1, A、Ab各2, 防空集合
        assert.strict.equal(new Set(names).size, 7, names.join(' '))
        for (let n of names) {
            assert.ok(css.includes(`.${n} {`), n)
        }
        assert.match(ctxs.Col.$style.title, /^_2col-v2-title-[0-9a-f]{8}$/)
    })

    it('無<template>之render元件與functional元件可建置, scoped樣式與元件之scopeId一致', function() {
        //規格: 模板與元件行為不變
        let r = loadComponent(path.join(fdA, 'dist', 'rend/Rend.umd.js'))
        assert.ok(r.css.includes(`.rend[${r.comp._scopeId}] { color: #999999;`), r.css)
        let h = (tag, data, children) => ({ tag, data, children })
        assert.strict.deepStrictEqual(r.comp.render(h), { tag: 'div', data: 'rend-text', children: undefined })
        let vm = { _c: h, _v: (t) => t, _s: String, props: { msg: 'fun-msg' } }
        let f = loadComponent(path.join(fdA, 'dist', 'fun/Fun.umd.js'), (comp) => comp.render(h, vm))
        assert.strict.equal(f.comp.functional, true)
        assert.strict.deepStrictEqual(f.out.children, ['fun-msg'])
        assert.ok(f.css.includes(`.f[${f.comp._scopeId}] { color: #abcdef;`), f.css)
    })

    it('sfc逐字相同而<template src>之模板不同之元件, scopeId不同', function() {
        //規格: scopeId由元件之檔名與內容決定, 外部模板屬元件內容
        let { comp, css } = loadComponent(path.join(fdA, 'dist', 'tpl/Tpl.umd.js'))
        let idA = comp.components.A._scopeId
        let idB = comp.components.B._scopeId
        assert.notStrictEqual(idA, idB)
        assert.ok(css.includes(`.t[${idA}] { color: #121212;`), css)
        assert.ok(css.includes(`.t[${idB}] { color: #121212;`), css)
    })

    it('模板編譯有提示(tip)之元件仍可建置', function() {
        //規格: 元件行為不變, 編譯器之提示經rollup之warn輸出而非使建置失敗
        let r = buildIn(fdA, [{ ...base, fn: 'Tip.vue', fdTar: './dist-tip', bMinify: false }])
        assert.match(r.stdout + r.stderr, /should have explicit keys/) //確有走到提示路徑
        let { comp } = loadComponent(path.join(fdA, 'dist-tip', 'Tip.umd.js'))
        assert.strict.deepStrictEqual(comp.data(), { list: [1] })
    })

    it('bNodePolyfill時node內建模組以瀏覽器端實作納入, 不依賴執行環境之require', function() {
        //規格: bNodePolyfill之行為不變(包裝只改__dirname、__filename)
        buildIn(fdA, [{ ...base, fn: 'useBuiltin.js', fdTar: './dist-builtin', bNodePolyfill: true, bMinify: false }])
        let txt = fs.readFileSync(path.join(fdA, 'dist-builtin', 'useBuiltin.umd.js'), 'utf8')
        let module = { exports: {} }
        vm.runInNewContext(txt, { module, exports: module.exports })
        assert.strict.equal(module.exports, 'a/b')
        //polyfill原始碼之註解本身含磁碟代號之範例, 故只比對實際之建置路徑
        let map = JSON.parse(fs.readFileSync(path.join(fdA, 'dist-builtin', 'useBuiltin.umd.js.map'), 'utf8'))
        assert.ok(map.sources.every((s) => !path.isAbsolute(s)), map.sources.join(' '))
        for (let s of [...formsOf(process.cwd()), ...formsOf(fdA), 'zzmark']) {
            assert.ok(!txt.includes(s) && !map.sources.join(' ').includes(s), s)
        }
    })

    it('產物之map只含來源對應, 不含作用域資訊(scopes; rollup 5預設寫入, map約大一成而未有使用者讀取)', function() {
        //只有未經外掛改寫之模組(如副檔名不在Babel處理之列者)rollup才寫入, 故以此類模組驗
        fs.writeFileSync(path.join(fdA, 'src/useExt.mjs'), `import f from './raw.txtx'\nexport default (a) => f(a)\n`)
        fs.writeFileSync(path.join(fdA, 'src/raw.txtx'), 'export default function g(aa) {\n    let bb = aa + 1\n    return bb * 2\n}\n')
        for (let bMinify of [false, true]) {
            buildIn(fdA, [{ ...base, fn: 'useExt.mjs', fdTar: './dist-scopes', bMinify }])
            let map = JSON.parse(fs.readFileSync(path.join(fdA, 'dist-scopes', 'useExt.umd.js.map'), 'utf8'))
            assert.strict.deepStrictEqual(Object.keys(map).sort(), ['file', 'mappings', 'names', 'sources', 'version'], `bMinify ${bMinify}`)
            assert.ok(map.sources.some((s) => s.endsWith('raw.txtx')) && map.mappings.length > 20, JSON.stringify(map)) //確有該模組之對應
        }
    })

    it('bNodePolyfill時相依套件之__dirname、__filename為相對於專案根之路徑', function() {
        //規格: 非vue產物亦不得內嵌建置機之絕對路徑; __filename沿用該polyfill之行為(值同__dirname)
        assert.strict.deepStrictEqual(req(path.join(fdA, 'dist', 'poly/use.umd.js')), ['/node_modules/pkg-dirname', '/node_modules/pkg-dirname'])
        let map = JSON.parse(read('poly/use.umd.js.map'))
        assert.strict.deepStrictEqual(map.sources, ['../../node_modules/pkg-dirname/index.js']) //虛擬模組(隨機id)不入sources
    })

    it('rollupNodePolyfills直接取用: 未給cwd者以工作目錄起算, 有給者以所給者起算', function() {
        let importer = path.resolve('./a/b/c.js')
        let ids = [rollupNodePolyfills(), rollupNodePolyfills(path.resolve('./a'))].map((p) => p.resolveId('\0node-polyfills:dirname', importer).id)
        assert.strict.deepStrictEqual(ids, ['\0wpt-node-polyfills-dir:a/b', '\0wpt-node-polyfills-dir:b'])
    })

    it('rollupNodePolyfills之注入範圍為所給cwd下node_modules內之.js, 與資料夾名稱之字元無關', function() {
        //規格: 帳本R38, 範圍以所給cwd起算, 不看目前工作目錄; 帳本R30, 同一原始碼於不同資料夾建置之產物相同(括號、大括號於glob樣式內另有意義)
        let ctx = {
            parse: parseAst,
            warn: () => {},
        }
        for (let name of ['pj', 'pj (x86)', 'pj{a,b}']) {
            let cwd = path.join(fdTmp, name) //不須實際存在
            let plugin = rollupNodePolyfills(cwd)
            let isInjected = (...ps) => {
                let r = plugin.transform.call(ctx, 'module.exports = __dirname', path.join(cwd, ...ps))
                return r !== null && r.code.includes('node-polyfills:dirname')
            }
            assert.strictEqual(isInjected('node_modules', 'a', 'index.js'), true, name)
            assert.strictEqual(isInjected('node_modules', '.pnpm', 'a', 'node_modules', 'a', 'lib', 'x.js'), true, name)
            assert.strictEqual(isInjected('node_modules', 'a', 'index.mjs'), false, name) //非.js
            assert.strictEqual(isInjected('src', 'a.js'), false, name) //專案自己之原始碼
            assert.strictEqual(isInjected('node_modules2', 'a.js'), false, name)
            assert.strictEqual(isInjected('..', 'node_modules', 'a', 'index.js'), false, name) //cwd之外
        }
    })

    it('.map之sources維持相對路徑', function() {
        //規格: 非vue產物之內容不變
        let map = JSON.parse(read('comp-raw/Comp.umd.js.map'))
        assert.strict.deepStrictEqual(map.sources, ['../../src/sub/Child.vue', '../../src/Comp.vue'])
    })

    it('ssr模式(VUE_ENV=server)之render碼與樣式使用同一scopeId', function() {
        //規格: scoped style之選擇器與模板之scopeId一致(ssr時scopeId直接寫入render碼)
        buildIn(fdA, [{ ...base, fn: 'Comp.vue', fdTar: './dist-ssr', bMinify: false }], { VUE_ENV: 'server' })
        let txt = fs.readFileSync(path.join(fdA, 'dist-ssr', 'Comp.umd.js'), 'utf8')
        assert.strict.deepStrictEqual(leaksOf(txt, fdA), [])
        let idOf = (cls) => {
            let m = txt.match(new RegExp(`\\.${cls}\\[(data-v-[0-9a-f]{8})\\] \\{`))
            assert.ok(m, `樣式未含.${cls}`)
            return m[1]
        }
        let id = idOf('box')
        let idChild = idOf('child')
        //非根節點之靜態元素於ssr之render碼內以字串輸出並帶scopeId屬性
        assert.ok(txt.includes(`<span class="t" ${id}>`), 'render碼之scopeId與樣式不一致')
        assert.ok(txt.includes(`__vue_scope_id__ = "${id}"`), '元件之scopeId與樣式不一致')
        assert.ok(txt.includes(`__vue_scope_id__$1 = "${idChild}"`), '子元件之scopeId與樣式不一致')
        let all = new Set(txt.match(/data-v-[0-9a-f]{8}/g))
        assert.strict.deepStrictEqual([...all].sort(), [id, idChild].sort()) //無殘留舊scopeId
    })

    it('來源與輸出分屬不同根(跨磁碟機)時.map之sources不含完整路徑', function() {
        //規格: .map任何位置不含建置機之絕對路徑. 以\\?\前置之fdTar使rollup無法取得相對路徑(僅windows有此情形)
        if (process.platform !== 'win32') {
            this.skip()
        }
        let fdTar = '\\\\?\\' + path.join(fdA, 'dist-unc')
        buildIn(fdA, [{ ...base, fn: 'use.js', fdTar, runin: 'nodejs', bMinify: false }])
        let map = JSON.parse(fs.readFileSync(path.join(fdA, 'dist-unc', 'use.umd.js.map'), 'utf8'))
        assert.strict.deepStrictEqual(map.sources, ['index.js'])
    })

})
