import fs from 'fs'
import path from 'path'
import assert from 'assert'
import modifyReadme from '../src/modifyReadme.mjs'


//規則帳本R28: modifyReadme之README內API標記區; 以暫存夾內之假套件(README、package.json、src/)驗證, 不碰任何真實專案

let root = path.resolve('./test/_tmp/modifyReadmeApi')
let seq = 0

let BEG = '<!-- wpt:api:start -->'
let END = '<!-- wpt:api:end -->'
let HEAD = ['| 名稱 | 參數 | 說明 |', '| --- | --- | --- |']
let NONE = '無公開 API 說明'

//mkCase: 建立假套件; src為{ 相對src之路徑: 內容 }
let mkCase = (readme, src = {}, opt = {}) => {
    let dir = path.join(root, `c${++seq}`)
    fs.mkdirSync(dir, { recursive: true })
    let fnRM = path.join(dir, 'README.md')
    let fnPks = path.join(dir, 'package.json')
    let repository = 'repository' in opt ? opt.repository : { type: 'git', url: 'git+https://github.com/some-owner/w-fake.git' }
    fs.writeFileSync(fnPks, JSON.stringify({ name: 'w-fake', version: '1.2.3', repository }))
    fs.writeFileSync(fnRM, readme)
    for (let [k, v] of Object.entries(src)) {
        let fp = path.join(dir, 'src', k)
        fs.mkdirSync(path.dirname(fp), { recursive: true })
        fs.writeFileSync(fp, v)
    }
    return { dir, fnRM, fnPks }
}

let capture = (fn) => {
    let lines = []
    let old = console.log
    console.log = (...a) => {
        lines.push(a.join(' '))
    }
    try {
        let v = fn()
        return { v, lines }
    }
    finally {
        console.log = old
    }
}

let run = (readme, src, opt) => {
    let c = mkCase(readme, src, opt)
    let { v: r, lines } = capture(() => modifyReadme(c.fnRM, c.fnPks))
    return { ...c, r, lines, out: fs.readFileSync(c.fnRM, 'utf8') }
}

//readmeOf: 標記區為body之README
let readmeOf = (body = [], beg = BEG) => ['# t', '', beg, ...body, END, '', 'tail', ''].join('\n')

//blockOf: 產生後之README(標記區內為表格列或單行文字, 前後各一空行)
let blockOf = (body, beg = BEG) => readmeOf(['', ...body, ''], beg)

let tableOf = (rows, beg) => blockOf([...HEAD, ...rows], beg)

//fn: 帶JSDoc之匯出前置區塊
let doc = (desc, params = []) => ['/**', ` * ${desc}`, ' *', ...params.map((v) => ` * @param ${v}`), ' */'].join('\n')


describe('modifyReadme: README內API標記區(規則帳本R28)', function() {

    before(function() {
        fs.rmSync(root, { recursive: true, force: true })
        fs.mkdirSync(root, { recursive: true })
    })

    after(function() {
        fs.rmSync(root, { recursive: true, force: true })
    })

    describe('無標記: 不動(既有行為逐位不變)', function() {

        it('README無標記: 內容逐位不變、不寫檔、src不讀(含無法解析之檔亦無警告), api為{ files: [], count: 0 }', function() {
            let readme = '# t\r\n\r\n| 名稱 | 參數 | 說明 |\r\n'
            let c = mkCase(readme, { 'WFake.mjs': `${doc('甲')}\nfunction WFake() {}\nexport default WFake\n`, 'bad.mjs': 'export default (' })
            let past = new Date('2020-01-02T03:04:05Z')
            fs.utimesSync(c.fnRM, past, past)
            let mt0 = fs.statSync(c.fnRM).mtimeMs
            let { v: r, lines } = capture(() => modifyReadme(c.fnRM, c.fnPks))
            assert.strict.deepStrictEqual(fs.readFileSync(c.fnRM, 'utf8'), readme)
            assert.strict.deepStrictEqual(fs.statSync(c.fnRM).mtimeMs, mt0)
            assert.strict.deepStrictEqual(r, { changed: false, rewrites: [], warnings: [], api: { files: [], count: 0 } })
            assert.strict.deepStrictEqual(lines, [])
        })

        it('README無標記而有CDN網址與舊版號: 照既有行為改寫, 其餘逐位不變', function() {
            let readme = '# t\nhttps://cdn.jsdelivr.net/npm/w-fake@0.0.1/dist/w-fake.umd.js\nw-fake@0.0.1\n'
            let { r, out } = run(readme)
            assert.strict.deepStrictEqual(out, '# t\nhttps://some-owner.github.io/w-fake/dist/w-fake.umd.js\nw-fake@1.2.3\n')
            assert.strict.deepStrictEqual(r.rewrites.length, 1)
            assert.strict.deepStrictEqual(r.api, { files: [], count: 0 })
        })

        it('圍欄之結束縮排至多比起始多3格: 多4格之```是程式碼內容, 其後之標記仍在圍欄內', function() {
            let readme = ['```md', '    ```', BEG, 'x', END, '```', ''].join('\n')
            let { r, out } = run(readme, { 'a.mjs': `${doc('甲')}\nexport default function a() {}\n` })
            assert.strict.deepStrictEqual(out, readme)
            assert.strict.deepStrictEqual(r.api, { files: [], count: 0 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('清單內縮排之圍欄照認、結束多3格者算結束: 圍欄內之標記不算, 圍欄後之成對標記照常產生', function() {
            let head = ['- 項', '', '    ```', `    ${BEG}`, '    ```', '```', '   ```', '']
            let readme = [...head, BEG, 'x', END, ''].join('\n')
            let { r, out } = run(readme, { 'a.mjs': `${doc('甲')}\nexport default function a() {}\n` })
            assert.strict.deepStrictEqual(out, [...head, BEG, '', '| 名稱 | 參數 | 說明 |', '| --- | --- | --- |', '| a |  | 甲 |', '', END, ''].join('\n'))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('反引號圍欄之資訊字串含反引號者不是圍欄, 其後之標記照常產生; ~~~圍欄之資訊字串可含反引號', function() {
            let src = { 'a.mjs': `${doc('甲')}\nexport default function a() {}\n` }
            let r1 = run(['```a`b```', BEG, END, ''].join('\n'), src)
            assert.strict.deepStrictEqual(r1.out, ['```a`b```', BEG, '', '| 名稱 | 參數 | 說明 |', '| --- | --- | --- |', '| a |  | 甲 |', '', END, ''].join('\n'))
            let readme = ['~~~ `x`', BEG, END, '~~~', ''].join('\n')
            let r2 = run(readme, src)
            assert.strict.deepStrictEqual(r2.out, readme)
            assert.strict.deepStrictEqual(r2.r.warnings, [])
        })

        it('圍欄程式碼區塊與行內程式碼內之標記字樣不算標記', function() {
            let readme = [
                '# t',
                'use `<!-- wpt:api:start -->` and ``<!-- wpt:api:end -->``.',
                '```html',
                BEG,
                '```',
                '~~~~',
                END,
                '```',
                END,
                '~~~~',
                '  ```',
                `  ${BEG}`,
                '  ```',
                '',
            ].join('\n')
            let { r, out } = run(readme, { 'WFake.mjs': `${doc('甲')}\nexport default function WFake() {}\n` })
            assert.strict.deepStrictEqual(out, readme)
            assert.strict.deepStrictEqual(r.warnings, [])
            assert.strict.deepStrictEqual(r.api, { files: [], count: 0 })
        })

    })

    describe('有標記且成對: 標記區換為公開函數表', function() {

        it('預設匯出以其函數名、具名匯出逐一; 參數為@param名稱、可選者加中括號; 說明為JSDoc第一行; 依檔名與出現順序; 舊內容被取代, 區外逐位不變', function() {
            let src = {
                'WFake.mjs': [
                    'import b from \'./b.mjs\'',
                    '',
                    doc('主函數說明', ['{String} a 甲', '{Number} [b=1] 乙', '{Object} [opt={}] 設定', '{Boolean} [opt.flag] 旗標', '{String=} c 丙', '{...Number} rest 其餘']),
                    'function WFake(a, b, opt, c, ...rest) {}',
                    '',
                    'export default WFake',
                    '',
                ].join('\n'),
                'util.mjs': [
                    '/**',
                    ' * 第一行說明  ',
                    ' * 第二行不取',
                    ' */',
                    'export function first() {}',
                    '',
                    doc('第二個', ['x 無型別']),
                    'export const second = (x) => x',
                    '',
                    '//無JSDoc者不列',
                    'export function third() {}',
                    '',
                    '/* 一般區塊註解不算 */',
                    'export function fourth() {}',
                    '',
                    doc('第五個'),
                    '//中間有行註解仍屬其JSDoc',
                    'export async function fifth() {}',
                    '',
                    doc('類別'),
                    'export class Sixth {}',
                    '',
                ].join('\n'),
                'b.mjs': `${doc('被匯入之檔')}\nexport default function b() {}\n`,
            }
            let { r, out } = run(readmeOf(['舊內容', '| x |']), src)
            //依檔名字元碼排序: WFake.mjs、b.mjs、util.mjs
            assert.strict.deepStrictEqual(out, tableOf([
                '| WFake | a, [b], [opt], [opt.flag], [c], rest | 主函數說明 |',
                '| b |  | 被匯入之檔 |',
                '| first |  | 第一行說明 |',
                '| second | x | 第二個 |',
                '| fifth |  | 第五個 |',
                '| Sixth |  | 類別 |',
            ]))
            assert.strict.deepStrictEqual(r.api, { files: ['WFake.mjs', 'b.mjs', 'util.mjs'], count: 6 })
            assert.strict.deepStrictEqual(r.changed, true)
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('公開入口僅src第一層、不以_起首之檔: _起首之檔、子資料夾與.js不讀', function() {
            let one = (n) => `${doc(n)}\nexport default function ${n}() {}\n`
            let src = {
                'a.mjs': one('a'),
                '_hidden.mjs': one('hidden'),
                'sub/inner.mjs': one('inner'),
                'c.js': one('c'),
                'dir.mjs/e.mjs': one('e'),
                'z_ok.mjs': one('zok'),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | a |', '| zok |  | zok |']))
            assert.strict.deepStrictEqual(r.api, { files: ['a.mjs', 'z_ok.mjs'], count: 2 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('src取package.json所在夾之src, 與README位置、目前工作目錄無關', function() {
            let c = mkCase('x', { 'a.mjs': `${doc('甲')}\nexport default function a() {}\n` })
            let fdOther = path.join(c.dir, 'docs', 'deep')
            fs.mkdirSync(fdOther, { recursive: true })
            let fnRM = path.join(fdOther, 'README.md')
            fs.writeFileSync(fnRM, readmeOf())
            let r = modifyReadme(fnRM, c.fnPks)
            assert.strict.deepStrictEqual(fs.readFileSync(fnRM, 'utf8'), tableOf(['| a |  | 甲 |']))
            assert.strict.deepStrictEqual(r.api, { files: ['a.mjs'], count: 1 })
        })

        it('只讀檔不執行: 被讀模組於載入時拋錯或寫檔者, 表照常產生且無副作用', function() {
            let src = {
                'a.mjs': [
                    'import fs from \'fs\'',
                    'import x from \'no-such-package\'',
                    'fs.writeFileSync(new URL(\'./executed\', import.meta.url), \'x\')',
                    doc('甲'),
                    'export default function a() {}',
                    'throw new Error(\'executed\')',
                    '',
                ].join('\n'),
            }
            let { dir, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | 甲 |']))
            assert.strict.deepStrictEqual(fs.existsSync(path.join(dir, 'src', 'executed')), false)
        })

        it('匿名預設匯出以檔名; 立即呼叫產生之函數於JSDoc帶函數標籤時列, 否則不列', function() {
            let src = {
                'calcA.mjs': `${doc('匿名函數', ['x 值'])}\nexport default (x) => x\n`,
                'calcB.mjs': `${doc('匿名函數宣告')}\nexport default function () {}\n`,
                'calcC.mjs': `${doc('立即呼叫', ['x 值'])}\nlet calcC = (() => (x) => x)()\nexport default calcC\n`,
                'calcD.mjs': `${doc('只有說明之呼叫結果')}\nlet calcD = Object.freeze(1)\nexport default calcD\n`,
                'calcE.mjs': [
                    '/**',
                    ' * 工廠',
                    ' * @returns {Object}',
                    ' */',
                    'function mk() {}',
                    'export default mk()',
                    '',
                ].join('\n'),
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| calcA | x | 匿名函數 |',
                '| calcB |  | 匿名函數宣告 |',
                '| calcC | x | 立即呼叫 |',
            ]))
        })

        it('常值、陣列、無函數標籤之值不列; @private、@ignore、@access private不列; @typedef與檔案說明不算函數之JSDoc', function() {
            let src = {
                'a.mjs': [
                    '/**',
                    ' * @file 檔案說明',
                    ' */',
                    'export function afterFileDoc() {}',
                    '',
                    '/***',
                    ' * 橫幅註解不是JSDoc',
                    ' */',
                    'export function afterBanner() {}',
                    '',
                    '/**',
                    ' * 型別',
                    ' * @typedef {Object} Opt',
                    ' */',
                    'export function afterTypedef() {}',
                    '',
                    doc('常數'),
                    'export const num = 1',
                    doc('陣列'),
                    'export const arr = []',
                    doc('樣板'),
                    'export const tpl = `x`',
                    '',
                    '/**',
                    ' * 私有',
                    ' * @private',
                    ' */',
                    'export function p1() {}',
                    '/**',
                    ' * 略過',
                    ' * @ignore',
                    ' */',
                    'export function p2() {}',
                    '/**',
                    ' * 私有二',
                    ' * @access private',
                    ' */',
                    'export function p3() {}',
                    '/**',
                    ' * 公開',
                    ' * @access public',
                    ' */',
                    'export function ok() {}',
                    '',
                ].join('\n'),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| ok |  | 公開 |']))
            assert.strict.deepStrictEqual(r.api.count, 1)
        })

        it('預設匯出為物件: 函數成員列為「檔名.鍵」(只一層), 成員JSDoc可寫在物件內或其函數宣告上', function() {
            let src = {
                'WObj.mjs': [
                    'import imp from \'./_imp.mjs\'',
                    '',
                    doc('區域函數', ['a 甲']),
                    'function local(a) {}',
                    '',
                    'function noDoc() {}',
                    '',
                    '/**',
                    ' * 物件本身之說明',
                    ' */',
                    'let obj = {',
                    '    local,',
                    '    imp,',
                    '    noDoc,',
                    `    ${doc('行內方法', ['b 乙']).replace(/\n/g, '\n    ')}`,
                    '    inline(b) {},',
                    `    ${doc('字串鍵').replace(/\n/g, '\n    ')}`,
                    '    \'str-key\': () => 1,',
                    `    ${doc('巢狀物件').replace(/\n/g, '\n    ')}`,
                    '    nest: { deep: local },',
                    '    ...noDoc,',
                    '    [noDoc.name]: local,',
                    '    num: 1,',
                    `    ${doc('存取子不是可呼叫之成員').replace(/\n/g, '\n    ')}`,
                    '    get g() { return 1 },',
                    `    ${doc('設值子亦然').replace(/\n/g, '\n    ')}`,
                    '    set g(v) {},',
                    '}',
                    '',
                    'export default obj',
                    '',
                ].join('\n'),
                '_imp.mjs': `${doc('匯入之函數', ['c 丙'])}\nexport default function imp(c) {}\n`,
                'lit.mjs': `export default {\n    ${doc('常值物件之方法').replace(/\n/g, '\n    ')}\n    go() {},\n}\n`,
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| WObj.local | a | 區域函數 |',
                '| WObj.imp | c | 匯入之函數 |',
                '| WObj.inline | b | 行內方法 |',
                '| WObj.str-key |  | 字串鍵 |',
                '| lit.go |  | 常值物件之方法 |',
            ]))
        })

        it('經import、export from、export * from轉出者追讀; 套件匯入略過; 同一函數只列最先出現者', function() {
            let src = {
                'WBarrel.mjs': [
                    'import x from \'./_x.mjs\'',
                    'import { y as yy } from \'./_y\'',
                    'import ext from \'some-pkg\'',
                    'export default x',
                    'export { yy, ext }',
                    'export { z, default as w } from \'./_z.mjs\'',
                    'export * from \'./_all.mjs\'',
                    'export * as ns from \'./_all.mjs\'',
                    '',
                ].join('\n'),
                'zz.mjs': 'export { y } from \'./_y.mjs\'\n', //與WBarrel之yy同一定義, 不重列
                '_x.mjs': `${doc('X')}\nexport default function xReal() {}\n`,
                '_y.mjs': `${doc('Y')}\nexport function y() {}\n`,
                '_z.mjs': `${doc('Z')}\nexport function z() {}\n${doc('W')}\nexport default function wReal() {}\n`,
                '_all.mjs': `${doc('A1')}\nexport function a1() {}\nexport * from './_all2.mjs'\n${doc('不經export*轉出')}\nexport default function dflt() {}\n`,
                '_all2.mjs': `${doc('A2')}\nexport function a2() {}\n`,
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| x |  | X |',
                '| yy |  | Y |',
                '| z |  | Z |',
                '| w |  | W |',
                '| a1 |  | A1 |',
                '| a2 |  | A2 |',
            ]))
            assert.strict.deepStrictEqual(r.api, { files: ['WBarrel.mjs', 'zz.mjs'], count: 6 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('export * from: 本模組自行匯出之同名者遮蔽之(ESM語意), 且不轉出來源之default', function() {
            let src = {
                'main.mjs': [
                    'export * from \'./sub/x.mjs\'',
                    '',
                    doc('本地甲'),
                    'function a() {}',
                    'export { a }',
                    '',
                    doc('本地乙'),
                    'export function b() {}',
                    '',
                    'export const o = {',
                    '    /** 本地成員 */',
                    '    g() {},',
                    '}',
                    '',
                ].join('\n'),
                'sub/x.mjs': [
                    doc('子甲'),
                    'export function a() {}',
                    doc('子乙'),
                    'export const b = () => {}',
                    doc('子丙'),
                    'export function c() {}',
                    'export const o = {',
                    '    /** 子成員 */',
                    '    f() {},',
                    '}',
                    doc('子預設'),
                    'function d() {}',
                    'export { d as default }',
                    '',
                ].join('\n'),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| c |  | 子丙 |', '| a |  | 本地甲 |', '| b |  | 本地乙 |', '| o.g |  | 本地成員 |']))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('.mjs匯入之.vue、.json等非JavaScript檔略過, 不視為解析失敗', function() {
            let src = {
                'a.mjs': 'import C from \'./c/C.vue\'\nimport d from \'./d.json\'\nexport default C\nexport { d }\n',
                'c/C.vue': '<template><div></div></template>\n<script>\n/** 丙 */\nexport default {}\n</script>\n',
                'd.json': '{ "x": 1 }\n',
                'n.mjs': `${doc('N')}\nexport default function n() {}\n`,
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| n |  | N |']))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('export from與import互指之循環不致無限遞迴; 匯入之相對檔不存在時警告', function() {
            let src = {
                'a.mjs': 'export { x } from \'./_b.mjs\'\nimport p from \'./_p.mjs\'\nexport default p\nexport * from \'./_s.mjs\'\n',
                '_b.mjs': 'export { x } from \'./a.mjs\'\n',
                '_p.mjs': 'import q from \'./a.mjs\'\nexport default q\n',
                '_s.mjs': 'export * from \'./a.mjs\'\n',
                'm.mjs': 'import gone from \'./_gone.mjs\'\nexport default gone\n',
                'n.mjs': `${doc('N')}\nexport default function n() {}\n`,
                'o.mjs': 'export { missing } from \'./a.mjs\'\n', //a與_s以export *互指下查無此名
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| n |  | N |']))
            assert.strict.deepStrictEqual(r.warnings, ['api source file[_gone.mjs] imported by [m.mjs] was not found, skipped'])
        })

        it('管線前之反斜線: 偶數個(含0個)者補一個跳脫、奇數個者不動, 不使儲存格被切開', function() {
            let src = { 'a.mjs': `${doc('甲\\\\|乙\\\\\\|丙\\\\\\\\|丁')}\nexport default function a() {}\n` }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | 甲\\\\\\|乙\\\\\\|丙\\\\\\\\\\|丁 |']))
        })

        it('表內跳脫: |改\\|(已跳脫者不重覆)、行內程式碼外之<改&lt;、Markdown換行(<br>、行尾反斜線)去除、{@link}轉寫', function() {
            let src = {
                'a.mjs': [
                    doc('甲|乙 \\| 丙 <div> 與 `<br|x>` 之說明<br/>續\\'),
                    'export function esc() {}',
                    doc('見 {@link https://example.com/a 範例站} 與 {@link other} 與 {@linkcode https://example.com/b}'),
                    'export function link() {}',
                    '/**',
                    ' *',
                    ' * @description 以標籤給之說明',
                    ' * @param {String} [a=\'x]|y\'] 含括號與直線之預設值',
                    ' * @param {{k:String}} b 物件型別',
                    ' * @param {String}',
                    ' * @arg c 別名',
                    ' */',
                    'export function tagDesc() {}',
                    doc('雙反引號``a`<b``與單引號`<c>`外<d>'),
                    'export function ticks() {}',
                    '',
                ].join('\n'),
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| esc |  | 甲\\|乙 \\| 丙 &lt;div> 與 `<br\\|x>` 之說明 續 |',
                '| link |  | 見 [範例站](https://example.com/a) 與 other 與 https://example.com/b |',
                '| tagDesc | [a], b, c | 以標籤給之說明 |',
                '| ticks |  | 雙反引號``a`<b``與單引號`<c>`外&lt;d> |',
            ]))
        })

        it('表內之自有套件發布檔網址隨既有之網址改寫指向gh-pages, 版號字樣換現行版', function() {
            let src = { 'a.mjs': `${doc('見 https://cdn.jsdelivr.net/npm/w-fake@1.0.0/dist/w-fake.umd.js 與 w-fake@0.0.1')}\nexport default function a() {}\n` }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | 見 https://some-owner.github.io/w-fake/dist/w-fake.umd.js 與 w-fake@1.2.3 |']))
            assert.strict.deepStrictEqual(r.rewrites.length, 1)
            //重跑冪等
            let c2 = mkCase(out, src)
            assert.strict.deepStrictEqual(modifyReadme(c2.fnRM, c2.fnPks).changed, false)
        })

        it('CRLF與BOM: 區內依起始標記行之換行, 區外逐位不變; 區內無空行亦可', function() {
            let readme = `\u{FEFF}${BEG}\r\n${END}\r\n\r\ntail\r\n`
            let { out } = run(readme, { 'a.mjs': `\u{FEFF}${doc('甲').replace(/\n/g, '\r\n')}\r\nexport default function a() {}\r\n` })
            assert.strict.deepStrictEqual(out, `\u{FEFF}${BEG}\r\n\r\n${HEAD[0]}\r\n${HEAD[1]}\r\n| a |  | 甲 |\r\n\r\n${END}\r\n\r\ntail\r\n`)
        })

        it('標記可縮排至多3格、可無結尾換行', function() {
            let readme = `   ${BEG}  \n<!--wpt:api:end-->`
            let { out } = run(readme, { 'a.mjs': `${doc('甲')}\nexport default function a() {}\n` })
            assert.strict.deepStrictEqual(out, `   ${BEG}  \n\n${HEAD[0]}\n${HEAD[1]}\n| a |  | 甲 |\n\n<!--wpt:api:end-->`)
        })

        it('參數型別內引號中之括號與跳脫不影響名稱; 型別括號未閉合之參數略過', function() {
            let params = ['{\'}\'|\'x\'} a 甲', '{"}"} b 乙', '{`}`} c 丙', '{\'\\\'}\'} d 丁', '{String e 未閉合', 'f 己']
            let { out } = run(readmeOf(), { 'g.mjs': `${doc('甲', params)}\nexport default function g() {}\n` })
            assert.strict.deepStrictEqual(out, tableOf(['| g | a, b, c, d, f | 甲 |']))
        })

        it('說明段為空者取@description, 其文字可在下一行且只取第一行; 其他標籤之續行不當說明', function() {
            let src = {
                'a.mjs': '/**\n * @description\n * 下一行之說明\n * 第二行不取\n */\nexport default function a() {}\n',
                'b.mjs': '/**\n * @param {String} v 值\n * 參數說明之續行\n */\nexport default function b() {}\n',
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | 下一行之說明 |', '| b | v |  |']))
        })

        it('帶hashbang與較新語法(??=、私有欄位、static區塊、頂層await)之檔照常解析', function() {
            let src = `#!/usr/bin/env node\n${doc('新語法')}\nexport default function a() {\n    let x\n    x ??= 1\n}\nclass B {\n    #p = 1\n    static {}\n}\nawait 0\n`
            let { r, out } = run(readmeOf(), { 'a.mjs': src })
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | 新語法 |']))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('省略副檔名之相對匯入依序找.mjs、.js', function() {
            let src = {
                'main.mjs': 'import b from \'./sub/b\'\nimport c from \'./sub/c\'\nexport { b, c }\n',
                'sub/b.mjs': `${doc('乙')}\nexport default function b() {}\n`,
                'sub/c.js': `${doc('丙')}\nexport default function c() {}\n`,
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| b |  | 乙 |', '| c |  | 丙 |']))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('物件成員指向另一物件變數者不再展開(只一層)', function() {
            let src = 'let inner = {\n    /** 深 */\n    x() {},\n}\nexport default {\n    inner,\n    /** 淺 */\n    y() {},\n}\n'
            let { out } = run(readmeOf(), { 'a.mjs': src })
            assert.strict.deepStrictEqual(out, tableOf(['| a.y |  | 淺 |']))
        })

        it('匯入後以同名再匯出者照列', function() {
            let src = {
                'main.mjs': 'import { foo } from \'./sub/foo.mjs\'\nexport { foo }\n',
                'sub/foo.mjs': `${doc('甲')}\nexport function foo() {}\n`,
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| foo |  | 甲 |']))
        })

        it('本檔內互相指向之別名不致無限遞迴', function() {
            let src = `${doc('環')}\nconst x = y\nconst y = x\nexport default x\n${doc('乙')}\nexport function b() {}\n`
            let { out } = run(readmeOf(), { 'a.mjs': src })
            assert.strict.deepStrictEqual(out, tableOf(['| b |  | 乙 |']))
        })

        it('export { default } from以來源預設函數名列出', function() {
            let src = {
                'main.mjs': 'export { default } from \'./sub/inner.mjs\'\n',
                'sub/inner.mjs': `${doc('甲')}\nexport default function realName() {}\n`,
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| realName |  | 甲 |']))
        })

        it('匯出清單改名者以匯出名列出; 以as default匯出者以函數名列出', function() {
            let src = `${doc('甲')}\nfunction inner() {}\nexport { inner as outer }\n${doc('乙')}\nfunction f() {}\nexport { f as default }\n`
            let { out } = run(readmeOf(), { 'a.mjs': src })
            assert.strict.deepStrictEqual(out, tableOf(['| outer |  | 甲 |', '| f |  | 乙 |']))
        })

        it('轉出鏈兩度經過同一檔之不同匯出名者仍追到定義', function() {
            let src = {
                'main.mjs': 'export { y as x } from \'./sub/b.mjs\'\n',
                'sub/b.mjs': `export { z as y } from './c.mjs'\n${doc('底')}\nexport function w() {}\n`,
                'sub/c.mjs': 'export { w as z } from \'./b.mjs\'\n',
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| x |  | 底 |']))
        })

        it('具名轉出經多個export * from者, 逐一找到定義所在之檔', function() {
            let src = {
                'main.mjs': 'export { target } from \'./sub/barrel.mjs\'\n',
                'sub/barrel.mjs': 'export * from \'./s1.mjs\'\nexport * from \'./s2.mjs\'\n',
                'sub/s1.mjs': `${doc('別的')}\nexport function other() {}\n`,
                'sub/s2.mjs': `${doc('目標')}\nexport function target() {}\n`,
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| target |  | 目標 |']))
        })

    })

    describe('起始標記帶files=: 只讀所列檔', function() {

        let one = (n) => `${doc(n)}\nexport default function ${n}() {}\n`
        let src = { 'a.mjs': one('a'), 'b.mjs': one('b'), 'c.mjs': one('c'), 'sub/d.mjs': one('d'), '_e.mjs': one('e'), 'f.js': one('f') }

        it('依所列順序只讀所列檔(含子資料夾、_起首、.js、./寫法與空白); 標記行本身保留', function() {
            let beg = '<!-- wpt:api:start files=c.mjs, ./a.mjs,sub/d.mjs,_e.mjs,f.js -->'
            let { r, out } = run(readmeOf([], beg), src)
            assert.strict.deepStrictEqual(out, tableOf(['| c |  | c |', '| a |  | a |', '| d |  | d |', '| e |  | e |', '| f |  | f |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['c.mjs', 'a.mjs', 'sub/d.mjs', '_e.mjs', 'f.js'], count: 5 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('所列檔不存在(或為資料夾): 回傳並印警告、該檔略過, 其餘照列', function() {
            let beg = '<!-- wpt:api:start files=a.mjs,nope.mjs,sub,b.mjs -->'
            let { r, out, lines } = run(readmeOf([], beg), src)
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | a |', '| b |  | b |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['a.mjs', 'b.mjs'], count: 2 })
            let ws = ['api entry file[nope.mjs] was not found in src, skipped', 'api entry file[sub] was not found in src, skipped']
            assert.strict.deepStrictEqual(r.warnings, ws)
            assert.strict.deepStrictEqual(lines, ws.map((v) => `warning: ${v}`))
        })

        it('src為目錄連結、入口檔與其匯入之檔為檔案連結者照讀, 結果同一般檔', function() {
            //src為連結(junction): 未給files=而列舉第一層者
            let c = mkCase(readmeOf())
            fs.mkdirSync(path.join(c.dir, 'real'))
            fs.writeFileSync(path.join(c.dir, 'real/a.mjs'), one('a'))
            fs.symlinkSync(path.join(c.dir, 'real'), path.join(c.dir, 'src'), 'junction')
            let { v: r } = capture(() => modifyReadme(c.fnRM, c.fnPks))
            assert.strict.deepStrictEqual([r.api, r.warnings], [{ files: ['a.mjs'], count: 1 }, []])
            assert.strict.deepStrictEqual(fs.readFileSync(c.fnRM, 'utf8'), tableOf(['| a |  | a |']))
            //檔案連結: 建立須權限, 以lstat之替身使兩檔看似連結(stat照原樣)
            let beg = '<!-- wpt:api:start files=m.mjs -->'
            let c2 = mkCase(readmeOf([], beg), { 'm.mjs': 'export { default as b } from \'./b.mjs\'\n', 'b.mjs': one('b') })
            let links = ['m.mjs', 'b.mjs'].map((v) => path.join(c2.dir, 'src', v))
            let old = fs.lstatSync
            fs.lstatSync = (fp, ...a) => {
                if (links.includes(path.resolve(String(fp)))) {
                    return { isSymbolicLink: () => true, isFile: () => false, isDirectory: () => false }
                }
                return old(fp, ...a)
            }
            let r2
            try {
                assert.strict.deepStrictEqual(links.map((v) => fs.lstatSync(v).isSymbolicLink()), [true, true]) //替身有效
                r2 = capture(() => modifyReadme(c2.fnRM, c2.fnPks)).v
            }
            finally {
                fs.lstatSync = old
            }
            assert.strict.deepStrictEqual([r2.api, r2.warnings], [{ files: ['m.mjs'], count: 1 }, []])
            assert.strict.deepStrictEqual(fs.readFileSync(c2.fnRM, 'utf8'), tableOf(['| b |  | b |'], beg))
        })

        it('所列檔非.mjs、.js或.vue: 警告指明並略過, 不當成解析失敗', function() {
            let beg = '<!-- wpt:api:start files=data.json,a.mjs -->'
            let { r, out } = run(readmeOf([], beg), { ...src, 'data.json': '{ "x": 1 }\n' })
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | a |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['a.mjs'], count: 1 })
            assert.strict.deepStrictEqual(r.warnings, ['api entry file[data.json] is not a .mjs, .js or .vue file, skipped'])
        })

        it('所列檔在套件根之外: 警告並略過, 不讀(含..夾在中間、名稱同前綴之相鄰資料夾)', function() {
            let c = mkCase('', src)
            let sib = `${path.basename(c.dir)}x` //與套件根同前綴之相鄰資料夾
            fs.mkdirSync(path.join(c.dir, '..', sib), { recursive: true })
            fs.writeFileSync(path.join(c.dir, '..', sib, 'o.mjs'), one('o'))
            fs.writeFileSync(path.join(c.dir, '..', 'outpkg.mjs'), one('outpkg'))
            let names = ['../../outpkg.mjs', 'sub/../../../outpkg.mjs', '../server/../../outpkg.mjs', `../../${sib}/o.mjs`]
            let beg = `<!-- wpt:api:start files=${[...names, 'a.mjs'].join(',')} -->`
            fs.writeFileSync(c.fnRM, readmeOf([], beg))
            let { v: r, lines } = capture(() => modifyReadme(c.fnRM, c.fnPks))
            assert.strict.deepStrictEqual(fs.readFileSync(c.fnRM, 'utf8'), tableOf(['| a |  | a |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['a.mjs'], count: 1 })
            let ws = names.map((v) => `api entry file[${v}] is outside the package, skipped`)
            assert.strict.deepStrictEqual(r.warnings, ws)
            assert.strict.deepStrictEqual(lines, ws.map((v) => `warning: ${v}`))
        })

        it('絕對路徑依解析後之位置判定: 套件根內照讀, 套件根外略過並警告', function() {
            let c = mkCase('', { '../server/s.mjs': one('s') })
            fs.writeFileSync(path.join(c.dir, '..', 'outpkg.mjs'), one('outpkg'))
            let inAbs = path.join(c.dir, 'server', 's.mjs').split(path.sep).join('/')
            let outAbs = path.join(c.dir, '..', 'outpkg.mjs').split(path.sep).join('/')
            assert.ok(!/[\s="',]/.test(`${inAbs}${outAbs}`), '測試所在路徑含空白、=、引號或逗號時, files=清單寫不出絕對路徑')
            let beg = `<!-- wpt:api:start files=${outAbs},${inAbs} -->`
            fs.writeFileSync(c.fnRM, readmeOf([], beg))
            let { v: r } = capture(() => modifyReadme(c.fnRM, c.fnPks))
            assert.strict.deepStrictEqual(fs.readFileSync(c.fnRM, 'utf8'), tableOf(['| s |  | s |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['../server/s.mjs'], count: 1 })
            assert.strict.deepStrictEqual(r.warnings, [`api entry file[${outAbs}] is outside the package, skipped`])
        })

        it('套件根內、src之外之檔不存在(或為資料夾、套件根自身): 警告不稱在src內; 非.mjs、.js、.vue者照舊指明', function() {
            let beg = '<!-- wpt:api:start files=../server/nope.mjs,..,../package.json,nope.mjs,a.mjs -->'
            let { r, out } = run(readmeOf([], beg), src)
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | a |'], beg))
            let ws = [
                'api entry file[../server/nope.mjs] was not found in the package, skipped',
                'api entry file[..] was not found in the package, skipped',
                'api entry file[../package.json] is not a .mjs, .js or .vue file, skipped',
                'api entry file[nope.mjs] was not found in src, skipped',
            ]
            assert.strict.deepStrictEqual(r.warnings, ws)
        })

        it('files=後無任何檔名: 無可列, 寫「無公開 API 說明」並警告(不退回讀全部)', function() {
            let beg = '<!-- wpt:api:start files= -->'
            let { r, out } = run(readmeOf([], beg), src)
            assert.strict.deepStrictEqual(out, blockOf([NONE], beg))
            assert.strict.deepStrictEqual(r.api, { files: [], count: 0 })
            assert.strict.deepStrictEqual(r.warnings.length, 1)
        })

    })

    describe('files=指向src之外、套件根之內之入口(如server/)', function() {

        let one = (n) => `${doc(n)}\nexport default function ${n}() {}\n`
        let named = (n) => `${doc(n)}\nexport function ${n}() {}\n`
        let begOf = (files) => `<!-- wpt:api:start files=${files} -->`

        it('../server/x.mjs照讀, 依所列順序與src內之入口併表; api.files為相對src之路徑', function() {
            let beg = begOf('../server/WFake.mjs,getA.mjs')
            let src = {
                '../server/WFake.mjs': `${doc('伺服器主入口', ['{String} url 網址', '{Object} [opt={}] 設定'])}\nfunction WFake(url, opt = {}) {}\nexport default WFake\n`,
                'getA.mjs': one('getA'),
            }
            let { r, out, lines } = run(readmeOf([], beg), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WFake | url, [opt] | 伺服器主入口 |', '| getA |  | getA |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['../server/WFake.mjs', 'getA.mjs'], count: 2 })
            assert.strict.deepStrictEqual(r.warnings, [])
            assert.strict.deepStrictEqual(lines, [])
        })

        it('..夾在中間(a/../../server/x.mjs)依解析後之位置判定; 套件無src資料夾亦可', function() {
            let beg = begOf('a/../../server/x.mjs')
            let { dir, r, out } = run(readmeOf([], beg), { '../server/x.mjs': one('x') })
            assert.ok(!fs.existsSync(path.join(dir, 'src')))
            assert.strict.deepStrictEqual(out, tableOf(['| x |  | x |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['../server/x.mjs'], count: 1 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('src外之入口追讀套件根內之相對匯入(同夾、他夾、src內); 套件根外與套件名不追; 由src內之檔發出之匯入仍只追src內', function() {
            let beg = begOf('../server/index.mjs')
            let index = [
                'export { b } from \'./b.mjs\'',
                'export * from \'../lib/d.mjs\'',
                'export * from \'../src/a.mjs\'',
                'export { o } from \'../../outpkg-named.mjs\'',
                'export { parse } from \'acorn\'',
                'import e from \'./e\'',
                'export { e }',
                '',
            ].join('\n')
            let c = mkCase(readmeOf([], beg), {
                '../server/index.mjs': index,
                '../server/b.mjs': named('b'),
                '../server/e.mjs': one('e'),
                '../server/z.mjs': named('z'),
                '../lib/d.mjs': named('d'),
                'a.mjs': `${named('a')}export * from '../server/z.mjs'\n`,
            })
            fs.writeFileSync(path.join(c.dir, '..', 'outpkg-named.mjs'), named('o'))
            let { v: r } = capture(() => modifyReadme(c.fnRM, c.fnPks))
            assert.strict.deepStrictEqual(fs.readFileSync(c.fnRM, 'utf8'), tableOf(['| b |  | b |', '| d |  | d |', '| a |  | a |', '| e |  | e |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['../server/index.mjs'], count: 4 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('src外之檔匯入指向套件根自身(\'../\')時, 不讀套件根旁之同名檔', function() {
            let beg = begOf('../server/up.mjs')
            let c = mkCase(readmeOf([], beg), { '../server/up.mjs': `${named('up')}export * from '../'\n` })
            fs.writeFileSync(`${c.dir}.mjs`, named('beside'))
            let { v: r } = capture(() => modifyReadme(c.fnRM, c.fnPks))
            assert.strict.deepStrictEqual(fs.readFileSync(c.fnRM, 'utf8'), tableOf(['| up |  | up |'], beg))
            assert.strict.deepStrictEqual(r.warnings, ['api source file[..] imported by [../server/up.mjs] was not found, skipped'])
        })

        it('src外之註冊外掛檔(.vue)列所註冊之套件根內元件', function() {
            let beg = begOf('../plugins/WPlugin.vue')
            let comp = (desc) => `<template>\n  <div></div>\n</template>\n<script>\n/**\n * ${desc}\n */\nexport default {}\n</script>\n`
            let plugin = [
                '<script>',
                'import WA from \'./WA.vue\'',
                'import WB from \'../src/WB.vue\'',
                'export default { install(Vue) { Vue.component(\'WA\', WA); Vue.component(\'WB\', WB) } }',
                '</script>',
                '',
            ].join('\n')
            let { r, out } = run(readmeOf([], beg), { '../plugins/WPlugin.vue': plugin, '../plugins/WA.vue': comp('甲'), 'WB.vue': comp('乙') })
            assert.strict.deepStrictEqual(out, tableOf(['| WA |  | 甲 |', '| WB |  | 乙 |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['../plugins/WPlugin.vue'], count: 2 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('src內之入口匯入src外之檔不追(既有行為不變)', function() {
            let beg = begOf('a.mjs')
            let { r, out } = run(readmeOf([], beg), { 'a.mjs': `${named('a')}export * from '../server/z.mjs'\n`, '../server/z.mjs': named('z') })
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | a |'], beg))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('未給files=時入口仍只取src第一層, server/不讀(既有行為不變)', function() {
            let { r, out } = run(readmeOf(), { 'a.mjs': one('a'), '../server/x.mjs': one('x') })
            assert.strict.deepStrictEqual(out, tableOf(['| a |  | a |']))
            assert.strict.deepStrictEqual(r.api, { files: ['a.mjs'], count: 1 })
        })

    })

    describe('工廠函數回傳物件: 呼叫本模組之函數(X())與無JSDoc之工廠函數(X)列回傳物件之成員', function() {

        let begOf = (files) => `<!-- wpt:api:start files=${files} -->`
        //ind: 各行縮排n格
        let ind = (s, n = 4) => s.split('\n').map((v) => (v === '' ? v : ' '.repeat(n) + v)).join('\n')
        //obj: 帶一個有JSDoc之方法go之物件常值; 每次呼叫之方法定義處各自獨立
        let obj = (desc) => `{\n${ind(doc(desc))}\n    go() {},\n}`
        //make: 回傳obj(desc)之函數宣告make
        let make = (desc, params = '') => `function make(${params}) {\n    return ${obj(desc)}\n}`

        it('X()(各成員為函數內宣告): 名稱「物件名.鍵」, 取函數內縮排之JSDoc(函數宣告與箭頭函數), 直接return物件與let r = {…}; return r皆可', function() {
            let beg = begOf('WZip.mjs')
            let src = {
                'WZip.mjs': 'import mZip from \'./mZip.mjs\'\nimport m7z from \'./m7z.mjs\'\n\nexport default {\n    mZip,\n    m7z,\n}\n',
                'mZip.mjs': [
                    '/**',
                    ' * Zip處理',
                    ' *',
                    ' * @returns {Object} 回傳壓縮物件',
                    ' */',
                    'function mZip() {',
                    '    let activeTemps = new Set()',
                    '',
                    ind(doc('壓縮檔案', ['{String} fpSrc 來源', '{Object} [opt={}] 設定'])),
                    '    async function zipFile(fpSrc, opt = {}) {',
                    '        return activeTemps',
                    '    }',
                    '',
                    ind(doc('壓縮資料夾', ['{String} fpSrc 來源'])),
                    '    let zipFolder = async (fpSrc) => fpSrc',
                    '',
                    '    let helper = (x) => { return x }', //內層函數之return不算本函數之return
                    '',
                    '    function inner() {}',
                    '',
                    '    return {',
                    '        zipFile,',
                    '        zipFolder,',
                    '        inner,',
                    '    }',
                    '}',
                    '',
                    'export default mZip()',
                    '',
                ].join('\n'),
                'm7z.mjs': [
                    'let m7z = function() {',
                    ind(doc('設定執行檔', ['{String} [prog] 路徑'])),
                    '    function setProg(prog) {}',
                    '',
                    '    let r = { setProg }',
                    '    return r',
                    '}',
                    '',
                    'export default m7z()',
                    '',
                ].join('\n'),
            }
            let { r, out } = run(readmeOf([], beg), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| WZip.mZip.zipFile | fpSrc, [opt] | 壓縮檔案 |',
                '| WZip.mZip.zipFolder | fpSrc | 壓縮資料夾 |',
                '| WZip.m7z.setProg | [prog] | 設定執行檔 |',
            ], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['WZip.mjs'], count: 3 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('X()之各種匯出寫法: 預設匯出之物件以檔名、具名匯出以匯出名; 呼叫處帶函數標籤者照舊列一項、@private不列, 函數本身之@private不影響成員', function() {
            let src = {
                'a.mjs': `${make('直接匯出呼叫')}\nexport default make()\n`,
                'b.mjs': `${make('經變數匯出')}\nlet inst = make()\nexport default inst\n`,
                'c.mjs': `${make('具名匯出')}\nexport const api = make()\n`,
                'd.mjs': `${make('經別名呼叫')}\nlet mk = make\nexport default mk()\n`,
                'e.mjs': `${make('帶引數呼叫', 'opt')}\nexport default make({ n: 1 })\n`,
                'f.mjs': `${make('呼叫處只有說明')}\n${doc('呼叫結果之說明')}\nexport default make()\n`,
                'g.mjs': `${make('呼叫處帶函數標籤')}\n${doc('帶函數標籤之呼叫結果', ['x 值'])}\nexport default make()\n`,
                'h.mjs': `${make('呼叫處私有')}\n/**\n * @private\n */\nexport default make()\n`,
                'i.mjs': `/**\n * 內部工廠\n * @private\n */\n${make('函數本身私有')}\nexport default make()\n`,
                'j.mjs': `${make('綁定帶函數標籤')}\n${doc('帶函數標籤之綁定', ['y 值'])}\nlet inst = make()\nexport default inst\n`,
                'k.mjs': `${make('匯出語句帶函數標籤')}\nlet other = make()\n${doc('帶函數標籤之匯出', ['z 值'])}\nexport default other\n`,
                'l.mjs': `${make('經匯出清單')}\nlet one = make()\nexport { one as default }\n`,
                'm.mjs': `${make('匯出清單帶函數標籤')}\nlet two = make()\n${doc('帶函數標籤之匯出清單', ['w 值'])}\nexport { two as default }\n`,
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| a.go |  | 直接匯出呼叫 |',
                '| b.go |  | 經變數匯出 |',
                '| api.go |  | 具名匯出 |',
                '| d.go |  | 經別名呼叫 |',
                '| e.go |  | 帶引數呼叫 |',
                '| f.go |  | 呼叫處只有說明 |',
                '| g | x | 帶函數標籤之呼叫結果 |',
                '| i.go |  | 函數本身私有 |',
                '| inst | y | 帶函數標籤之綁定 |',
                '| other | z | 帶函數標籤之匯出 |',
                '| l.go |  | 經匯出清單 |',
                '| two | w | 帶函數標籤之匯出清單 |',
            ]))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('無JSDoc之工廠函數: 名稱「工廠名().鍵」, 成員為匯入者照追讀; 箭頭式主體、具名匯出、匿名預設匯出、物件之成員亦同', function() {
            let src = {
                'WDw.mjs': [
                    'import downloadData from \'./_downloadData.mjs\'',
                    'import saveFunding, { readFunding } from \'./_saveFunding.mjs\'',
                    '',
                    'let WDw = () => {',
                    '    let r = {',
                    '        downloadData,',
                    '        saveFunding,',
                    '        readFunding,',
                    '    }',
                    '    return r',
                    '}',
                    '',
                    'export default WDw',
                    '',
                ].join('\n'),
                '_downloadData.mjs': `${doc('下載', ['{String} url 網址'])}\nexport default function downloadData(url) {}\n`,
                '_saveFunding.mjs': `${doc('儲存')}\nexport default function saveFunding() {}\n${doc('讀取')}\nexport function readFunding() {}\n`,
                'e1.mjs': `export default () => (${obj('箭頭式主體')})\n`,
                'e2.mjs': `export function createX() {\n    return ${obj('具名匯出之工廠')}\n}\n`,
                'e3.mjs': `export default function () {\n    return ${obj('匿名預設匯出')}\n}\n`,
                'e4.mjs': `let fe = function named() {\n    return ${obj('函數運算式')}\n}\nexport default fe\n`,
                'e5.mjs': `let arrow = () => (${obj('經匯出清單')})\nexport { arrow as default }\n`,
                'e6.mjs': `function build() {\n    return ${obj('物件之成員為工廠')}\n}\nexport default { build }\n`,
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| WDw().downloadData | url | 下載 |',
                '| WDw().saveFunding |  | 儲存 |',
                '| WDw().readFunding |  | 讀取 |',
                '| e1().go |  | 箭頭式主體 |',
                '| createX().go |  | 具名匯出之工廠 |',
                '| e3().go |  | 匿名預設匯出 |',
                '| fe().go |  | 函數運算式 |',
                '| arrow().go |  | 經匯出清單 |',
                '| e6.build().go |  | 物件之成員為工廠 |',
            ]))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('有JSDoc之工廠函數照舊只列一項(JSDoc在宣告上或匯出語句上), @private不列; 無JSDoc之對照照展開', function() {
            let src = {
                'c1.mjs': `export default () => (${obj('對照')})\n`,
                'w1.mjs': `${doc('宣告上之說明', ['x 值'])}\nlet W = (x) => (${obj('不展開一')})\nexport default W\n`,
                'w2.mjs': `let V = () => (${obj('不展開二')})\n${doc('匯出語句上之說明')}\nexport default V\n`,
                'w3.mjs': `/**\n * @private\n */\nlet H = () => (${obj('不展開三')})\nexport default H\n`,
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| c1().go |  | 對照 |',
                '| W | x | 宣告上之說明 |',
                '| V |  | 匯出語句上之說明 |',
            ]))
        })

        it('回傳之變數: const、var、同一宣告之第二個、其後之屬性指派與提升之內層函數皆不妨; 只列物件常值之成員', function() {
            let src = {
                'k1.mjs': `export default () => {\n    const r = ${obj('const')}\n    return r\n}\n`,
                'k2.mjs': `export default () => {\n    var r = ${obj('var')}\n    return r\n}\n`,
                'k3.mjs': `export default () => {\n    let n = 0, r = ${obj('第二個宣告')}\n    return r\n}\n`,
                'k4.mjs': `${doc('事後加掛')}\nfunction extra() {}\nlet K = () => {\n    let r = ${obj('只列常值成員')}\n    r.extra = extra\n    return r\n}\nexport default K\n`,
                'k5.mjs': `export default () => {\n    let r = ${obj('提升之內層函數')}\n    return r\n    function later() { return 1 }\n}\n`,
            }
            let { out } = run(readmeOf([], begOf('k1.mjs,k2.mjs,k3.mjs,k4.mjs,k5.mjs')), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| k1().go |  | const |',
                '| k2().go |  | var |',
                '| k3().go |  | 第二個宣告 |',
                '| K().go |  | 只列常值成員 |',
                '| k5().go |  | 提升之內層函數 |',
            ], begOf('k1.mjs,k2.mjs,k3.mjs,k4.mjs,k5.mjs')))
        })

        it('不展開: 多個return、return不在本體頂層、回傳呼叫結果或運算、重新指派、非本函數之物件、async與generator、匯入或非名稱之callee、new與await、別名互指', function() {
            let go = (title) => obj(title)
            let ret = (body) => `export default () => {\n${ind(body)}\n}\n`
            let src = {
                'ok.mjs': `export default () => (${go('對照')})\n`,
                'n01.mjs': ret(`if (Date.now()) {\n    return ${go('多個return')}\n}\nreturn ${go('多個return之二')}`),
                'n02.mjs': ret(`if (Date.now()) {\n    return ${go('return不在頂層')}\n}`),
                'n03.mjs': `let mk = () => (${go('回傳呼叫結果')})\nexport default () => mk()\n`,
                'n04.mjs': `let mk = () => (${go('回傳呼叫結果之區塊寫法')})\nexport default () => {\n    return mk()\n}\n`,
                'n05.mjs': ret(`return Date.now() ? ${go('回傳運算')} : null`),
                'n06.mjs': ret(`let r = ${go('重新指派')}\nr = null\nreturn r`),
                'n07.mjs': ret(`let r = ${go('解構重新指派')}\nif (Date.now()) {\n    [r] = []\n}\nreturn r`),
                'n08.mjs': ret(`let r = ${go('物件解構重新指派')}\n;({ a: r = 1 } = {})\nreturn r`),
                'n09.mjs': `let o = ${go('模組層之物件')}\nexport default () => o\n`,
                'n10.mjs': `let o = ${go('模組層之物件二')}\nexport default () => {\n    return o\n}\n`,
                'n11.mjs': ret(`let r\nreturn r`),
                'n12.mjs': ret(`let r = ${go('沒有return')}`),
                'n13.mjs': ret(`return`),
                'n14.mjs': `export default async () => (${go('async')})\n`,
                'n15.mjs': `export default function* () {\n    return ${go('generator')}\n}\n`,
                'n16.mjs': `import mk from './_mk.mjs'\nexport default mk()\n`,
                'n17.mjs': `let h = { mk: () => (${go('成員callee')}) }\nexport default h.mk()\n`,
                'n18.mjs': `export default (() => (${go('立即呼叫')}))()\n`,
                'n19.mjs': `function Mk() {\n    return ${go('new')}\n}\nexport default new Mk()\n`,
                'n20.mjs': `function mk() {\n    return ${go('await')}\n}\nexport default await mk()\n`,
                'n21.mjs': `async function mk() {\n    return ${go('呼叫async函數')}\n}\nexport default mk()\n`,
                'n22.mjs': 'let a = b\nlet b = a\nexport default a()\n',
                'n23.mjs': 'let mk\nexport default mk()\n',
                '_mk.mjs': `export default function mk() {\n    return ${go('匯入之工廠')}\n}\n`,
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| ok().go |  | 對照 |']))
            assert.strict.deepStrictEqual(r.api.count, 1)
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('函數內之範圍: 參數、解構與var遮蔽同名之外層綁定, 區塊內之let不遮蔽, 本體內宣告者優先', function() {
            let top = (n) => `${doc(`模組層${n}`)}\nfunction ${n}() {}`
            let src = {
                'x.mjs': [
                    'import imp from \'./_imp.mjs\'',
                    ...['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'key', 'keep', 'block', 'own'].map(top),
                    'function make(p1, { p2, key: p3, ...p4 } = {}, imp = keep, ...p5) {',
                    '    let [, p6] = []',
                    '    const { q: p7 } = {}',
                    '    if (p1) {',
                    '        var p8 = 1',
                    '    }',
                    '    for (;;) {',
                    '        let block = 2',
                    '        break',
                    '    }',
                    ind(doc('函數內own')),
                    '    function own() {}',
                    '    return { p1, p2, p3, p4, p5, p6, p7, p8, imp, key, keep, block, own }',
                    '}',
                    'export default make()',
                    'export { imp as again }', //函數內之遮蔽不影響模組層之匯入
                    '',
                ].join('\n'),
                '_imp.mjs': `${doc('匯入')}\nexport default function imp() {}\n`,
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| x.key |  | 模組層key |',
                '| x.keep |  | 模組層keep |',
                '| x.block |  | 模組層block |',
                '| x.own |  | 函數內own |',
                '| again |  | 匯入 |',
            ]))
        })

        it('內層工廠之範圍依其宣告處, 不依呼叫處; 函數內宣告之工廠取得外層函數內之綁定', function() {
            let src = {
                'y.mjs': [
                    doc('模組層dep'),
                    'function dep() {}',
                    'function leaf() {',
                    '    return { dep }',
                    '}',
                    'function make() {',
                    '    let dep = 1',
                    '    return { sub: leaf() }',
                    '}',
                    'export default make()',
                    '',
                ].join('\n'),
                'z.mjs': [
                    'function make() {',
                    ind(doc('外層函數內之h')),
                    '    let h = () => 1',
                    '    function makeSub() {',
                    '        return { h }',
                    '    }',
                    '    return { sub: makeSub() }',
                    '}',
                    'export default make()',
                    '',
                ].join('\n'),
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| y.sub.dep |  | 模組層dep |', '| z.sub.h |  | 外層函數內之h |']))
        })

        it('函數內之變數與模組層同名者是兩個綁定: 經模組層別名繞回同名者照樣追到', function() {
            let src = {
                'a.mjs': [
                    doc('模組層g'),
                    'function g() {}',
                    'let f = g',
                    'function make() {',
                    '    let g = f',
                    '    return { g }',
                    '}',
                    'export default make()',
                    '',
                ].join('\n'),
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| a.g |  | 模組層g |']))
        })

        it('巢狀依使用端寫得出之路徑; 物件常值之成員不再展開; 自身與互相遞迴不再展開; 同一定義只列最先出現者', function() {
            let src = {
                'r.mjs': [
                    'function makeSub() {',
                    `    return ${obj('子成員')}`,
                    '}',
                    'function create() {',
                    '    return {',
                    ind(doc('工廠成員之成員'), 8),
                    '        g() {},',
                    '        again: create,',
                    '    }',
                    '}',
                    'function make() {',
                    '    return {',
                    ind(doc('直接成員'), 8),
                    '        one() {},',
                    '        sub: makeSub(),',
                    '        twice: makeSub(),',
                    '        me: make(),',
                    '        nest: {',
                    ind(doc('巢狀物件不展開'), 12),
                    '            deep() {},',
                    '        },',
                    '        create,',
                    '    }',
                    '}',
                    'export default make()',
                    '',
                ].join('\n'),
                's.mjs': [
                    'function a() {',
                    '    return { b }',
                    '}',
                    'function b() {',
                    '    return {',
                    '        a,',
                    ind(doc('互相遞迴之末端'), 8),
                    '        c() {},',
                    '    }',
                    '}',
                    'export default a',
                    '',
                ].join('\n'),
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| r.one |  | 直接成員 |',
                '| r.sub.go |  | 子成員 |',
                '| r.create().g |  | 工廠成員之成員 |',
                '| a().b().c |  | 互相遞迴之末端 |',
            ]))
        })

        it('不同檔之同位置宣告與工廠各自辨識; 同一綁定經另一成員再指時照該成員之JSDoc; 成員經匯出清單轉出之物件常值不再展開', function() {
            let src = {
                //a與_b之工廠起點相同(第15字)
                'a.mjs': 'export default () => ({ sub })\nimport sub from \'./_b.mjs\'\n',
                '_b.mjs': `export default () => (${obj('另一檔同位置之工廠')})\n`,
                //c與_d之宣告起點相同(第4字)
                'c.mjs': 'let x = y\nimport y from \'./_d.mjs\'\nexport default { x }\n',
                '_d.mjs': `let z = fn\n${doc('另一檔同位置之宣告')}\nfunction fn() {}\nexport default z\n`,
                'e.mjs': `let f = wrap(1)\nexport default {\n    a: f,\n${ind(doc('第二個成員之JSDoc', ['{Number} n 數']))}\n    b: f,\n}\n`,
                'g.mjs': 'import h from \'./_h.mjs\'\nexport default { h }\n',
                '_h.mjs': `${doc('物件內之函數')}\nfunction go() {}\nlet o = { go }\nexport { o as default }\n`,
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| a().sub().go |  | 另一檔同位置之工廠 |',
                '| c.x |  | 另一檔同位置之宣告 |',
                '| e.b | n | 第二個成員之JSDoc |',
            ]))
        })

        it('export * from之工廠由本模組同名匯出遮蔽, 未同名者照列; 被遮蔽過之工廠於別處轉出時照列', function() {
            let src = {
                'a.mjs': `export * from './_f.mjs'\n${doc('本檔之make')}\nexport function make() {}\n`,
                'b.mjs': 'export { make as other } from \'./_f.mjs\'\n',
                'c.mjs': 'export * from \'./_g.mjs\'\n',
                '_f.mjs': `export function make() {\n    return ${obj('被遮蔽者之成員')}\n}\n`,
                '_g.mjs': `export function build() {\n    return ${obj('星號轉出之工廠')}\n}\n`,
            }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| make |  | 本檔之make |',
                '| other().go |  | 被遮蔽者之成員 |',
                '| build().go |  | 星號轉出之工廠 |',
            ]))
        })

    })

    describe('有標記但無可用JSDoc: 寫「無公開 API 說明」並警告', function() {

        let cases = [
            ['src內函數皆無JSDoc', { 'a.mjs': 'export default function a() {}\n' }, ['a.mjs']],
            ['無src資料夾', {}, []],
            ['src第一層只有示範頁(App開頭)與_起首之.vue', { 'App.vue': '<template></template>\n', '_a.vue': '<template></template>\n' }, []],
        ]
        for (let [title, src, files] of cases) {
            it(title, function() {
                let { r, out, lines, fnRM } = run(readmeOf(['舊表']), src)
                assert.strict.deepStrictEqual(out, blockOf([NONE]))
                assert.strict.deepStrictEqual(r.api, { files, count: 0 })
                assert.strict.deepStrictEqual(r.warnings, [`no public function with JSDoc was found, api block of readme[${fnRM}] was written as ${NONE}`])
                assert.strict.deepStrictEqual(lines, r.warnings.map((v) => `warning: ${v}`))
            })
        }

        it('src為檔案而非資料夾: 同樣寫「無公開 API 說明」, 不拋錯', function() {
            let c = mkCase(readmeOf())
            fs.writeFileSync(path.join(c.dir, 'src'), 'x')
            let { v: r } = capture(() => modifyReadme(c.fnRM, c.fnPks))
            assert.strict.deepStrictEqual(fs.readFileSync(c.fnRM, 'utf8'), blockOf([NONE]))
            assert.strict.deepStrictEqual(r.warnings.length, 1)
        })

        it('無法解析之檔: 警告並略過該檔, 其餘照列', function() {
            let { r, out } = run(readmeOf(), { 'a.mjs': 'export default (\n', 'b.mjs': `${doc('乙')}\nexport default function b() {}\n` })
            assert.strict.deepStrictEqual(out, tableOf(['| b |  | 乙 |']))
            assert.strict.deepStrictEqual(r.api, { files: ['b.mjs'], count: 1 })
            assert.strict.deepStrictEqual(r.warnings.length, 1)
            //警告帶解析器之訊息(位置), 供定位
            assert.strict.ok(/^api source file\[a\.mjs\] can not be read or parsed, skipped: Unexpected token \(\d+:\d+\)$/.test(r.warnings[0]), r.warnings[0])
        })

    })

    describe('標記不成對、重複: 不改標記區, 回傳警告', function() {

        let src = { 'a.mjs': `${doc('甲')}\nexport default function a() {}\n` }
        let pair = 'are not exactly one start line followed by one end line'
        let cases = [
            ['只有起始', [BEG, 'x'], pair],
            ['只有結束', ['x', END], pair],
            ['兩個起始', [BEG, BEG, 'x', END], pair],
            ['兩個結束', [BEG, 'x', END, END], pair],
            ['兩組', [BEG, END, BEG, END], pair],
            ['結束在起始之前', [END, 'x', BEG], pair],
            ['起始不自成一行', [`text ${BEG}`, 'x', END], pair],
            ['結束不自成一行', [BEG, 'x', `${END} text`], pair],
            ['同一行含起始與結束', [`${BEG}${END}`], pair],
            ['成對之外另有一個不自成一行者', [BEG, 'x', END, `see ${BEG}`], pair],
            ['縮排4格(Markdown程式碼)之起始', [`    ${BEG}`, 'x', END], pair],
            ['結束帶屬性', [BEG, 'x', '<!-- wpt:api:end files=a.mjs -->'], pair],
            ['起始帶未知屬性', ['<!-- wpt:api:start file=a.mjs -->', 'x', END], 'have an unknown attribute in the start line (only files= is supported)'],
            ['files=之清單漏逗號', ['<!-- wpt:api:start files=a.mjs b.mjs -->', 'x', END], 'have an unknown attribute in the start line (only files= is supported)'],
            ['files=後接其他屬性', ['<!-- wpt:api:start files=a.mjs,exclude=b.mjs -->', 'x', END], 'have an unknown attribute in the start line (only files= is supported)'],
            ['files=之值加引號', ['<!-- wpt:api:start files="a.mjs" -->', 'x', END], 'have an unknown attribute in the start line (only files= is supported)'],
        ]
        for (let [title, body, why] of cases) {
            it(title, function() {
                let readme = ['# t', ...body, 'w-fake@0.0.1', ''].join('\n')
                let { r, out, lines, fnRM } = run(readme, src)
                //標記區不動; 既有之版號替換仍進行
                assert.strict.deepStrictEqual(out, readme.replace('w-fake@0.0.1', 'w-fake@1.2.3'))
                assert.strict.deepStrictEqual(r.api, { files: [], count: 0 })
                assert.strict.deepStrictEqual(r.warnings, [`api markers in readme[${fnRM}] ${why}, api block was not changed`])
                assert.strict.deepStrictEqual(lines, r.warnings.map((v) => `warning: ${v}`))
            })
        }

    })

    describe('內容無變動: 不寫檔', function() {

        it('表已是現行: 內容與mtime皆不變, changed為false, api仍回報', function() {
            let readme = tableOf(['| a |  | 甲 |'])
            let c = mkCase(readme, { 'a.mjs': `${doc('甲')}\nexport default function a() {}\n` })
            let past = new Date('2020-01-02T03:04:05Z')
            fs.utimesSync(c.fnRM, past, past)
            let mt0 = fs.statSync(c.fnRM).mtimeMs
            let r = modifyReadme(c.fnRM, c.fnPks)
            assert.strict.deepStrictEqual(r, { changed: false, rewrites: [], warnings: [], api: { files: ['a.mjs'], count: 1 } })
            assert.strict.deepStrictEqual(fs.statSync(c.fnRM).mtimeMs, mt0)
            assert.strict.deepStrictEqual(fs.readFileSync(c.fnRM, 'utf8'), readme)
        })

        it('原始碼變更後再跑: 表更新(changed為true), 再跑一次冪等', function() {
            let c = mkCase(readmeOf(), { 'a.mjs': `${doc('甲')}\nexport default function a() {}\n` })
            assert.strict.deepStrictEqual(modifyReadme(c.fnRM, c.fnPks).changed, true)
            assert.strict.deepStrictEqual(modifyReadme(c.fnRM, c.fnPks).changed, false)
            fs.writeFileSync(path.join(c.dir, 'src', 'a.mjs'), `${doc('新說明', ['n 值'])}\nexport default function a(n) {}\n`)
            assert.strict.deepStrictEqual(modifyReadme(c.fnRM, c.fnPks).changed, true)
            assert.strict.deepStrictEqual(fs.readFileSync(c.fnRM, 'utf8'), tableOf(['| a | n | 新說明 |']))
            assert.strict.deepStrictEqual(modifyReadme(c.fnRM, c.fnPks).changed, false)
        })

    })

    describe('.vue元件: 每個元件一列(名稱=檔名, 參數=@vue-prop, 說明=元件JSDoc第一行與事件)', function() {

        let TMPL = '<template>\n    <div></div>\n</template>\n\n'
        //sfc: 單檔元件; script為<script>內容
        let sfc = (script, tmpl = TMPL) => `${tmpl}<script>\n${script}\n</script>\n`
        //cdoc: 元件JSDoc; lines為各行內容
        let cdoc = (...lines) => ['/**', ...lines.map((v) => ` * ${v}`), ' */'].join('\n')
        let noDoc = (rel) => `api component[${rel}] has no description, @vue-prop or @vue-event, its row was written as ${NONE}`
        let begOf = (files) => `<!-- wpt:api:start files=${files} -->`

        it('props物件寫法: 依@vue-prop出現順序; 有預設值或非必填者加中括號; 事件依出現順序附於說明後', function() {
            let script = [
                'import x from \'./x.mjs\'',
                cdoc(
                    '假元件',
                    '第二行不取',
                    '',
                    '@vue-prop {String} [a=\'1\'] 有預設',
                    '@vue-prop {Number} b 必填',
                    '@vue-prop {Number} c 未宣告required',
                    '@vue-prop {Number} d 簡寫型別',
                    '@vue-prop {Number} e 必填但有預設',
                    '@vue-prop {Array} opt.keys 巢狀名稱, 不在props內',
                    '@vue-prop {Number=} f JSDoc標可選',
                    '@vue-prop [g] 不在props內',
                    '@vue-prop h 不在props內且未標可選',
                    '@vue-data {Number} notProp 資料',
                    '@vue-propx notProp2 非@vue-prop',
                    '@vue-event {Object} click 點擊',
                    '@vue-event input 輸入',
                    '@vue-event update:a 更新',
                    '@vue-event {Object} * 全部轉發',
                    '@vue-event click 重複者只列一次',
                    '@vue-prop {String} a 重複者只列一次'
                ),
                'export default {',
                '    props: {',
                '        a: { type: String, default: \'1\' },',
                '        b: { type: Number, required: true },',
                '        c: { type: Number },',
                '        d: Number,',
                '        e: { required: true, default: () => 1 },',
                '        f: { type: Number, required: true },',
                '        notDocumented: String,',
                '    },',
                '}',
            ].join('\n')
            let beg = begOf('components/WFake.vue')
            let { r, out } = run(readmeOf([], beg), { 'components/WFake.vue': sfc(script) })
            assert.strict.deepStrictEqual(out, tableOf(['| WFake | [a], b, [c], [d], [e], opt.keys, [f], [g], h | 假元件 事件:click、input、update:a、* |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['components/WFake.vue'], count: 1 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('props陣列寫法: 陣列所列者皆非必填(加中括號); 不在陣列者依@vue-prop寫法; 無事件不附', function() {
            let script = [
                cdoc('陣列', '@vue-prop {String} a', '@vue-prop {String} b', '@vue-prop {String} c'),
                'export default {',
                '    props: [\'a\', \'b\'],',
                '}',
            ].join('\n')
            let { out } = run(readmeOf(), { 'WArr.vue': sfc(script) })
            assert.strict.deepStrictEqual(out, tableOf(['| WArr | [a], [b], c | 陣列 |']))
        })

        it('元件JSDoc無說明行: 有事件者說明只列事件, 無事件者說明留空, 皆不警告', function() {
            let src = {
                'WEv.vue': sfc(`${cdoc('@vue-event click')}\nexport default {}`),
                'WPr.vue': sfc(`${cdoc('@vue-prop {String} [t]')}\nexport default {}`),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WEv |  | 事件:click |', '| WPr | [t] |  |']))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('只有JSDoc說明(無@vue-prop與@vue-event): 列說明, 不警告; @description亦可', function() {
            let src = {
                'WA.vue': sfc(`${cdoc('只有說明')}\nexport default {}`),
                'WB.vue': sfc(`${cdoc('@description 標籤說明')}\nexport default {}`),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WA |  | 只有說明 |', '| WB |  | 標籤說明 |']))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('無任何JSDoc與@vue-prop者: 該列寫「無公開 API 說明」並警告(無JSDoc、只有@vue-data、無<script>、只有//註解)', function() {
            let src = {
                'WNoDoc.vue': sfc('export default { props: { a: String } }'),
                'WOnlyData.vue': sfc(`${cdoc('@vue-data {Number} n')}\nexport default {}`),
                'WNoScript.vue': TMPL,
                'WLine.vue': sfc('//說明\n/* 非JSDoc */\n/*** 非JSDoc */\nexport default {}'),
            }
            let { r, out, lines } = run(readmeOf(), src)
            let rows = ['WLine', 'WNoDoc', 'WNoScript', 'WOnlyData'].map((n) => `| ${n} |  | ${NONE} |`)
            assert.strict.deepStrictEqual(out, tableOf(rows))
            assert.strict.deepStrictEqual(r.api, { files: ['WLine.vue', 'WNoDoc.vue', 'WNoScript.vue', 'WOnlyData.vue'], count: 4 })
            let ws = ['WLine.vue', 'WNoDoc.vue', 'WNoScript.vue', 'WOnlyData.vue'].map(noDoc)
            assert.strict.deepStrictEqual(r.warnings, ws)
            assert.strict.deepStrictEqual(lines, ws.map((v) => `warning: ${v}`))
        })

        it('JSDoc帶@private之元件不列(同函數規則)', function() {
            let src = {
                'WPrv.vue': sfc(`${cdoc('內部', '@private', '@vue-prop {String} a')}\nexport default {}`),
                'WPub.vue': sfc(`${cdoc('公開')}\nexport default {}`),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WPub |  | 公開 |']))
            assert.strict.deepStrictEqual(r.api, { files: ['WPrv.vue', 'WPub.vue'], count: 1 })
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('預設匯出為本檔變數、Vue.extend()或defineComponent()時, JSDoc與props照取', function() {
            let src = {
                'WVar.vue': sfc(`${cdoc('變數', '@vue-prop {String} a')}\nlet WVar = { props: ['a'] }\n\nexport default WVar`),
                'WVarAtExport.vue': sfc(`let o = { props: { a: { required: true } } }\n${cdoc('匯出處', '@vue-prop a')}\nexport default o`),
                'WExt.vue': sfc(`import Vue from 'vue'\n${cdoc('extend', '@vue-prop a')}\nexport default Vue.extend({ props: ['a'] })`),
                'WDef.vue': sfc(`${cdoc('define', '@vue-prop a')}\nexport default defineComponent({ 'props': { 'a': null } })`),
                'WRef.vue': sfc(`const ps = ['a']\n${cdoc('props引用本檔變數', '@vue-prop a')}\nexport default { props: ps }`),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([
                '| WDef | [a] | define |',
                '| WExt | [a] | extend |',
                '| WRef | [a] | props引用本檔變數 |',
                '| WVar | [a] | 變數 |',
                '| WVarAtExport | a | 匯出處 |',
            ]))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('元件JSDoc寫在預設匯出之變數宣告前(無@vue-*標籤)亦取其說明; 預設匯出為匯入之綁定者視為無文件', function() {
            let src = {
                'WDecl.vue': sfc(`${cdoc('宣告處之說明')}\nconst c = { props: ['a'] }\n\nexport default c`),
                'WImp.vue': sfc('import c from \'./c\'\nexport default c'),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WDecl |  | 宣告處之說明 |', `| WImp |  | ${NONE} |`]))
            assert.strict.deepStrictEqual(r.warnings, [noDoc('WImp.vue')])
        })

        it('輔助函數等非元件之JSDoc(無@vue-*)不當元件說明', function() {
            let src = { 'WHelp.vue': sfc(`${cdoc('輔助函數', '@param {Number} x 值')}\nfunction f(x) {}\n\nexport default { methods: { f } }`) }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf([`| WHelp |  | ${NONE} |`]))
            assert.strict.deepStrictEqual(r.warnings, [noDoc('WHelp.vue')])
        })

        it('緊貼選項物件結尾之區塊視為物件之外, 可作元件說明', function() {
            let src = { 'WGlued.vue': sfc(`export default {}${cdoc('緊貼之說明', '@vue-prop [a]')}`) }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WGlued | [a] | 緊貼之說明 |']))
        })

        it('同名@vue-prop只列一次, 寫法以最先出現者為準', function() {
            let src = { 'WDup.vue': sfc(`${cdoc('重複', '@vue-prop a', '@vue-prop {String} [a]', '@vue-prop [b]', '@vue-prop b')}\nexport default {}`) }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WDup | a, [b] | 重複 |']))
        })

        it('props內有展開或無法靜態判定時, 依@vue-prop寫法', function() {
            let script = [
                cdoc('展開', '@vue-prop a', '@vue-prop [b]', '@vue-prop c'),
                'export default { ...mixin, props: { ...base, c: { type: String } } }',
            ].join('\n')
            let src = { 'WSpread.vue': sfc(script), 'WImp.vue': sfc(`import ps from './ps.mjs'\n${cdoc('匯入', '@vue-prop a')}\nexport default { props: ps }`) }
            let { out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WImp | a | 匯入 |', '| WSpread | a, [b], [c] | 展開 |']))
        })

        it('方法上之@vue-event併入事件, 但不作為元件說明; 元件說明取元件JSDoc', function() {
            let method = '    methods: {\n        /** 方法說明\n         * @vue-event change\n         */\n        go() {},\n    },'
            let src = {
                'WMix.vue': sfc(`${cdoc('主說明', '@vue-event click')}\nexport default {\n${method}\n}`),
                'WOnlyM.vue': sfc(`export default {\n${method}\n}`),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WMix |  | 主說明 事件:click、change |', '| WOnlyM |  | 事件:change |']))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('元件JSDoc未緊接export default(其間有其他宣告)時, 取選項物件之外帶@vue-prop之區塊', function() {
            let script = [cdoc('頂部說明', '@vue-prop {String} a'), 'const k = 1', 'export default { name: \'x\' }'].join('\n')
            let { out } = run(readmeOf(), { 'WTop.vue': sfc(script) })
            assert.strict.deepStrictEqual(out, tableOf(['| WTop | a | 頂部說明 |']))
        })

        it('<script setup>: 取帶@vue-prop之JSDoc區塊', function() {
            let src = { 'WSetup.vue': `${TMPL}<script setup>\n${cdoc('組合式', '@vue-prop {String} [a]')}\nconst props = defineProps({ a: String })\n</script>\n` }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WSetup | [a] | 組合式 |']))
            assert.strict.deepStrictEqual(r.warnings, [])
        })

        it('CRLF與BOM之元件照常解析; 版號與表格沿用README之行尾', function() {
            let s = `\u{FEFF}${sfc(`${cdoc('換行', '@vue-prop {String} [a]', '@vue-event click')}\nexport default {}`)}`.replace(/\n/g, '\r\n')
            let { out } = run(readmeOf().replace(/\n/g, '\r\n'), { 'WCrlf.vue': s })
            assert.strict.deepStrictEqual(out, tableOf(['| WCrlf | [a] | 換行 事件:click |']).replace(/\n/g, '\r\n'))
        })

        it('script無法解析(如TypeScript): 警告帶位置並略過該檔, 其餘照列', function() {
            let src = {
                'WTs.vue': `${TMPL}<script lang="ts">\nlet a: number = 1\nexport default {}\n</script>\n`,
                'WOk.vue': sfc(`${cdoc('可')}\nexport default {}`),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WOk |  | 可 |']))
            assert.strict.deepStrictEqual(r.api, { files: ['WOk.vue'], count: 1 })
            assert.strict.deepStrictEqual(r.warnings.length, 1)
            //訊息與位置取自.vue之解析器(位置以整個檔案為基準: 第6行第5欄之冒號)
            assert.strict.deepStrictEqual(r.warnings[0], 'api source file[WTs.vue] can not be read or parsed, skipped: Unexpected token : (6:5)')
        })

        it('未給files=: src第一層之.vue與.mjs依字元碼序; 示範頁(App、App後接非小寫字母)、_起首、子資料夾不讀', function() {
            let one = (n) => sfc(`${cdoc(n)}\nexport default {}`)
            let src = {
                'WZ.vue': one('z'),
                'a.mjs': `${doc('甲')}\nexport default function a() {}\n`,
                'Appbar.vue': one('列'),
                'App.vue': one('app'),
                'AppZoneWZ.vue': one('zone'),
                'App2.vue': one('app2'),
                'App_x.vue': one('appx'),
                '_h.vue': one('h'),
                'components/WSub.vue': one('sub'),
                'MyApp.vue': one('my'),
            }
            let { r, out } = run(readmeOf(), src)
            assert.strict.deepStrictEqual(out, tableOf(['| Appbar |  | 列 |', '| MyApp |  | my |', '| WZ |  | z |', '| a |  | 甲 |']))
            assert.strict.deepStrictEqual(r.api, { files: ['Appbar.vue', 'MyApp.vue', 'WZ.vue', 'a.mjs'], count: 4 })
        })

        it('files=可指示範頁名稱之.vue(排除只用於未給files=時)', function() {
            let beg = begOf('AppZ.vue')
            let { out } = run(readmeOf([], beg), { 'AppZ.vue': sfc(`${cdoc('指定')}\nexport default {}`) })
            assert.strict.deepStrictEqual(out, tableOf(['| AppZ |  | 指定 |'], beg))
        })

        it('同一元件被多個入口列到時只列一次; .vue與.mjs可並列於files=', function() {
            let beg = begOf('components/WA.vue,a.mjs,components/WA.vue')
            let src = { 'components/WA.vue': sfc(`${cdoc('元件甲')}\nexport default {}`), 'a.mjs': `${doc('甲')}\nexport default function a() {}\n` }
            let { r, out } = run(readmeOf([], beg), src)
            assert.strict.deepStrictEqual(out, tableOf(['| WA |  | 元件甲 |', '| a |  | 甲 |'], beg))
            assert.strict.deepStrictEqual(r.api, { files: ['components/WA.vue', 'a.mjs', 'components/WA.vue'], count: 2 })
        })

        describe('註冊檔(無<template>, 預設匯出之install以*.component()註冊匯入之.vue): 列所註冊之元件', function() {

            let comp = (d) => sfc(`${cdoc(d, '@vue-prop {String} [v]')}\nexport default {}`)

            it('依註冊順序; 非元件之註冊(prototype、.mjs、套件)不列; 重複註冊列一次; 所匯入之檔不存在時警告', function() {
                let lib = [
                    'import B from \'./WB.vue\'',
                    'import A from \'./WA.vue\'',
                    'import Gone from \'./WGone.vue\'',
                    'import Al from \'./al.mjs\'',
                    'import Pk from \'some-pk/src/WPk.vue\'',
                    'import Unused from \'./WUnused.vue\'',
                    'let WLib = {',
                    '    install: function(Vue) {',
                    '        Vue.prototype.$alert = Al',
                    '        Vue.component(\'w-a\', A)',
                    '        Vue.component(\'w-al\', Al)',
                    '        Vue.component(\'w-pk\', Pk)',
                    '        Vue.component(\'w-gone\', Gone)',
                    '        Vue.component(\'w-inline\', { render() {} })',
                    '        if (Vue) {',
                    '            Vue.component(\'w-b\', B)',
                    '        }',
                    '        Vue.component(\'w-a2\', A)',
                    '        Vue.use(Unused)',
                    '    }',
                    '}',
                    '',
                    'export default WLib',
                ].join('\n')
                let beg = begOf('components/WLib.vue')
                let src = {
                    'components/WLib.vue': sfc(lib, ''),
                    'components/WA.vue': comp('元件甲'),
                    'components/WB.vue': comp('元件乙'),
                    'components/WUnused.vue': comp('未註冊'),
                    'components/al.mjs': 'export default {}\n',
                }
                let { r, out } = run(readmeOf([], beg), src)
                assert.strict.deepStrictEqual(out, tableOf(['| WA | [v] | 元件甲 |', '| WB | [v] | 元件乙 |'], beg))
                assert.strict.deepStrictEqual(r.api, { files: ['components/WLib.vue'], count: 2 })
                assert.strict.deepStrictEqual(r.warnings, ['api source file[components/WGone.vue] imported by [components/WLib.vue] was not found, skipped'])
            })

            let forms = {
                '方法簡寫': 'export default { install(Vue) { Vue.component(\'a\', A) } }',
                '箭頭函數': 'export default { install: (Vue) => Vue.component(\'a\', A) }',
                '本檔函數(簡寫屬性)': 'function install(Vue) { Vue.component(\'a\', A) }\nexport default { install }',
                '以forEach包住之呼叫': 'export default { install(Vue) { [1].forEach(() => Vue.component(\'a\', A)) } }',
            }
            for (let [title, body] of Object.entries(forms)) {
                it(`install之寫法: ${title}`, function() {
                    let beg = begOf('WLib.vue')
                    let { out } = run(readmeOf([], beg), { 'WLib.vue': sfc(`import A from './c/WA.vue'\n${body}`, ''), 'c/WA.vue': comp('甲') })
                    assert.strict.deepStrictEqual(out, tableOf(['| WA | [v] | 甲 |'], beg))
                })
            }

            it('註冊檔再註冊另一註冊檔時續追; 互相註冊不致無限遞迴', function() {
                let beg = begOf('c/WLib.vue')
                let src = {
                    'c/WLib.vue': sfc('import S from \'./WSet.vue\'\nexport default { install(Vue) { Vue.component(\'s\', S) } }', ''),
                    'c/WSet.vue': sfc('import L from \'./WLib.vue\'\nimport A from \'./WA.vue\'\nexport default { install(Vue) { Vue.component(\'l\', L)\nVue.component(\'a\', A) } }', ''),
                    'c/WA.vue': comp('甲'),
                }
                let { r, out } = run(readmeOf([], beg), src)
                assert.strict.deepStrictEqual(out, tableOf(['| WA | [v] | 甲 |'], beg))
                assert.strict.deepStrictEqual(r.warnings, [])
            })

            it('只註冊非本套件之元件: 不列任何列, 寫「無公開 API 說明」並警告', function() {
                let beg = begOf('WLib.vue')
                let { r, out, fnRM } = run(readmeOf([], beg), { 'WLib.vue': sfc('import P from \'some-pk\'\nexport default { install(Vue) { Vue.component(\'p\', P) } }', '') })
                assert.strict.deepStrictEqual(out, blockOf([NONE], beg))
                assert.strict.deepStrictEqual(r.warnings, [`no public function with JSDoc was found, api block of readme[${fnRM}] was written as ${NONE}`])
            })

            it('有<template>之元件即使帶install亦視為元件本身', function() {
                let script = `import A from './c/WA.vue'\n${cdoc('自身')}\nexport default { install(Vue) { Vue.component('a', A) } }`
                let beg = begOf('WSelf.vue')
                let { out } = run(readmeOf([], beg), { 'WSelf.vue': sfc(script), 'c/WA.vue': comp('甲') })
                assert.strict.deepStrictEqual(out, tableOf(['| WSelf |  | 自身 |'], beg))
            })

            it('無<template>而install未註冊任何匯入者(或無install)視為元件本身', function() {
                let src = {
                    'WA.vue': sfc(`${cdoc('渲染函數元件')}\nexport default { render(h) { return h('div') } }`, ''),
                    'WB.vue': sfc('export default { install(Vue) { Vue.prototype.$x = 1\nVue.component(\'i\', { render() {} }) } }', ''),
                }
                let { r, out } = run(readmeOf(), src)
                assert.strict.deepStrictEqual(out, tableOf(['| WA |  | 渲染函數元件 |', `| WB |  | ${NONE} |`]))
                assert.strict.deepStrictEqual(r.warnings, [noDoc('WB.vue')])
            })

        })

    })

})
