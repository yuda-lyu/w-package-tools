import fs from 'fs'
import path from 'path'
import assert from 'assert/strict'
import modifyReadme from '../src/modifyReadme.mjs'
import genDocsExams from '../src/genDocsExams.mjs'
import { parseCdnUrl } from '../src/ownPkg.mjs'


//規格:
//①(規則帳本R22)「本套件名@x.y.z」之取代: 版號為三段數字以點分隔; 名稱之前緊接英文字母、數字、-、_、.者為他名稱而不動(緊接/者照換); 名稱與新版號原樣使用, 不作樣式解讀
//②(規則帳本R22)README與範例頁以同一判定決定自有套件之CDN網址可否改指gh-pages: 含樣板變數、無法解碼、非單純之/dist/檔案者保留原網址並警告;
//  README之非/dist/路徑不動亦不警告; 擁有者不明時只在確有可改寫之網址才警告
//③(規則帳本R21)genDocsExams之files給fdSrc內之絕對路徑者, 等同給其相對路徑(含連結之略過); 在fdSrc之外者拒絕


let root = path.resolve('./test/_tmp/ownPkgText')
let seq = 0
let REPO = { type: 'git', url: 'git+https://github.com/some-owner/w-fake.git' }

let quiet = (fn) => {
    let ori = console.log
    let lines = []
    console.log = (...a) => lines.push(a.join(' '))
    try {
        return { r: fn(), lines }
    }
    finally {
        console.log = ori
    }
}

//readme: 以假套件執行modifyReadme, 回傳{ out, r, lines }
let readme = (text, { name = 'w-fake', version = '9.8.7', repository = REPO } = {}) => {
    let dir = path.join(root, `r${++seq}`)
    fs.mkdirSync(dir, { recursive: true })
    let [fnRM, fnPks] = [path.join(dir, 'README.md'), path.join(dir, 'package.json')]
    fs.writeFileSync(fnPks, JSON.stringify({ name, version, repository }))
    fs.writeFileSync(fnRM, text)
    let { r, lines } = quiet(() => modifyReadme(fnRM, fnPks))
    return { out: fs.readFileSync(fnRM, 'utf8'), r, lines, fnRM, fnPks }
}

//exam: 以假套件執行genDocsExams, 回傳{ out, r }
let exam = (text, { repository = REPO } = {}) => {
    let dir = path.join(root, `e${++seq}`)
    fs.mkdirSync(path.join(dir, 'examples'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'w-fake', version: '9.8.7', repository }))
    fs.writeFileSync(path.join(dir, 'examples/a.html'), text)
    let r = genDocsExams({ fdSrc: path.join(dir, 'examples'), fdTar: path.join(dir, 'docs/examples'), fdDist: path.join(dir, 'dist'), fdTarDist: path.join(dir, 'docs/dist'), fnPks: path.join(dir, 'package.json'), bLog: false })
    return { out: fs.readFileSync(path.join(dir, 'docs/examples/a.html'), 'utf8'), r }
}


describe('README之版號與網址、範例頁之來源檔(規則帳本R21、R22)', function() {

    before(function() {
        fs.rmSync(root, { recursive: true, force: true })
    })

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    describe('modifyReadme: 本套件名@x.y.z之取代', function() {

        it('只換「本套件名@三段數字」: 日期、無點之數字、其他分隔字元、名稱以本套件名結尾之他套件皆不動', function() {
            let keep = [
                'w-fake@2026-12-29',
                'w-fake@1234567',
                'w-fake@1a2b3',
                'w-fake@1.2',
                'w-fake@latest',
                'raw-w-fake@1.2.3',
                'xw-fake@1.2.3',
                '0w-fake@1.2.3',
                'Zw-fake@1.2.3',
                'a_w-fake@1.2.3',
                'a.w-fake@1.2.3',
                '-w-fake@1.2.3',
            ].join('\n')
            let { out, r } = readme(keep)
            assert.equal(out, keep)
            assert.equal(r.changed, false)
        })

        it('名稱之前為列首、空白、引號、括號、/、@以外之標點、中文者照換; 其後之文字不動', function() {
            let f = (v) => [`w-fake@${v}`, ` w-fake@${v} `, `"w-fake@${v}"`, `(w-fake@${v})`, `https://cdn.example.com/npm/w-fake@${v}/x.js`, `npm i w-fake@${v}-beta.1`, `安裝w-fake@${v}。`, `=w-fake@${v},w-fake@${v}`].join('\n')
            assert.equal(readme(f('1.2.3')).out, f('9.8.7'))
            assert.equal(readme(f('10.20.300')).out, f('9.8.7'))
            assert.equal(readme('w-fake@w-fake@1.2.3').out, 'w-fake@9.8.7') //重複之名稱收合為一, 與改前相同
        })

        it('新版號與名稱原樣使用: 含$者不展開, 名稱含樣式字元者只作字面', function() {
            assert.equal(readme('a w-fake@1.2.3 b', { version: `9.8.7-$&$1$$$'` }).out, `a w-fake@9.8.7-$&$1$$$' b`)
            assert.equal(readme('x.y+z@1.2.3 xay+z@1.2.3 x.yz@1.2.3', { name: 'x.y+z' }).out, 'x.y+z@9.8.7 xay+z@1.2.3 x.yz@1.2.3')
            assert.equal(readme('a(b@1.2.3', { name: 'a(b' }).out, 'a(b@9.8.7')
            assert.equal(readme('$x@1.2.3', { name: '$x' }).out, '$x@9.8.7')
        })

    })

    describe('自有套件之CDN網址可否改指gh-pages: README與範例頁同一判定', function() {

        let H = 'https://cdn.jsdelivr.net/npm/w-other@1.0.0'
        let G = 'https://some-owner.github.io/w-other'
        let bad = [
            [`${H}/dist/\${name}.js`, 'has template placeholder, kept'],
            [`${H}/dist/{{name}}.js`, 'has template placeholder, kept'],
            [`${H}/dist/%E0%A4%A.js`, 'can not be decoded, kept'],
            [`${H}/dist/../src/x.js`, 'path is not a plain file under /dist/'],
            [`${H}/dist/a//x.js`, 'path is not a plain file under /dist/'],
            [`${H}/dist/a/`, 'path is not a plain file under /dist/'],
            [`${H}/dist/%2e%2e/x.js`, 'path is not a plain file under /dist/'],
            [`${H}/dist/a%2Fx.js`, 'path is not a plain file under /dist/'],
            [`${H}/dist/a%5Cx.js`, 'path is not a plain file under /dist/'],
            [`${H}/dist/?v=1`, 'path is not a plain file under /dist/'],
        ]

        it('不能改寫者: 兩者皆保留原網址並警告同一原因', function() {
            for (let [u, why] of bad) {
                let a = readme(`x "${u}" y`)
                let b = exam(`x "${u}" y`)
                assert.deepEqual([a.out, b.out], [`x "${u}" y`, `x "${u}" y`], u)
                assert.deepEqual([a.r.rewrites, a.r.warnings.length, a.r.changed], [[], 1, false], u)
                assert.ok(a.r.warnings[0].startsWith(`url[${u}] in readme[${a.fnRM}]`) && a.r.warnings[0].includes(why), a.r.warnings[0])
                assert.deepEqual(a.lines, [`warning: ${a.r.warnings[0]}`], u)
                assert.equal(b.r.warnings.length, 1, u)
                assert.ok(b.r.warnings[0].startsWith(`url[${u}] in file[a.html]`) && b.r.warnings[0].includes(why), b.r.warnings[0])
            }
        })

        it('可改寫者: 兩者結果相同, 查詢、片段與%編碼保留, 不警告', function() {
            for (let [tail, n] of [['/dist/x.umd.js', 1], ['/dist/a/b.js?v=1#t', 1], ['/dist/%E5%AD%97.js', 1], ['/dist/..x.js', 1]]) {
                let a = readme(`"${H}${tail}"`)
                let b = exam(`"${H}${tail}"`)
                assert.deepEqual([a.out, b.out], [`"${G}${tail}"`, `"${G}${tail}"`], tail)
                assert.deepEqual([a.r.rewrites, a.r.warnings, b.r.rewrites.length, b.r.warnings], [[{ from: `${H}${tail}`, to: `${G}${tail}` }], [], n, []], tail)
            }
        })

        it('README之非/dist/路徑與無路徑者: 不動亦不警告; 同份內可改寫者照改', function() {
            let t = `${H}/res/a.json ${H} ${H}/ ${H}/dist ${H}/dist/ ${H}/src/\${x}.js`
            let r = readme(`${t} ${H}/dist/x.js`)
            assert.equal(r.out, `${t} ${G}/dist/x.js`)
            assert.deepEqual(r.r.warnings, [])
        })

        it('擁有者不明: 只有非/dist/網址者不警告; 確有可改寫之網址才警告一則; 不能改寫者仍各自警告', function() {
            let own = (r) => r.r.warnings.filter((s) => s.startsWith('can not get GitHub owner'))
            let o = { repository: null }
            let a = readme(`${H}/res/a.json ${H}`, o)
            assert.deepEqual([a.r.warnings, a.lines, a.r.changed], [[], [], false])
            let b = readme(`${H}/dist/x.js ${H}/dist/y.js ${H}/res/a.json`, o)
            assert.deepEqual([b.r.warnings.length, own(b).length, b.lines.length, b.r.changed], [1, 1, 1, false])
            assert.equal(b.r.warnings[0], `can not get GitHub owner from repository of package.json[${b.fnPks}], cdn urls in readme[${b.fnRM}] were not changed to gh-pages`)
            let c = readme(`${H}/dist/\${x}.js`, o)
            assert.deepEqual([c.r.warnings.length, own(c).length], [1, 0])
        })

        it('parseCdnUrl: 各種結果皆回傳相同之五欄, 不能取得檔案路徑者路徑與尾段皆為空字串; 不能改指gh-pages之原因含套件名', function() {
            let f = (pth) => parseCdnUrl(`${H}${pth ?? ''}`, 'w-other', pth)
            let none = { whyPages: '', pthRaw: '', pthFs: '', tail: '' }
            assert.deepEqual(f('/dist/{{x}}.js'), { why: 'has template placeholder, kept', ...none })
            assert.deepEqual(f(undefined), { why: 'has no file path, kept', ...none })
            assert.deepEqual(f('/'), { why: 'has no file path, kept', ...none })
            assert.deepEqual(f('/dist/%E0%A4%A.js?v=1'), { why: 'can not be decoded, kept', ...none })
            assert.deepEqual(f('/dist/%E5%AD%97.js?v=1#t'), { why: '', whyPages: '', pthRaw: '/dist/%E5%AD%97.js', pthFs: '/dist/字.js', tail: '?v=1#t' })
            assert.deepEqual(f('/res/a.json'), { why: '', whyPages: 'path is not a plain file under /dist/ (the gh-pages site of w-other only provides dist/), kept', pthRaw: '/res/a.json', pthFs: '/res/a.json', tail: '' })
        })

        it('README之其他警告(API標記不成對): 與網址之警告同樣列入摘要並印於主控台', function() {
            let { r, lines } = readme(`<!-- wpt:api:start -->\n\n"${H}/dist/x.js"\n`)
            assert.equal(r.warnings.length, 1)
            assert.ok(r.warnings[0].startsWith('api markers in readme['), r.warnings[0])
            assert.deepEqual(lines, [`warning: ${r.warnings[0]}`])
        })

    })

    describe('genDocsExams: files給絕對路徑', function() {

        let mk = () => {
            let dir = path.join(root, `f${++seq}`)
            let put = (rel, c) => {
                fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
                fs.writeFileSync(path.join(dir, rel), c)
            }
            put('package.json', JSON.stringify({ name: 'w-fake', version: '9.8.7', repository: REPO }))
            put('examples/a.html', 'A <script src="../dist/x.js"></script>')
            put('examples/sub/b.html', 'B')
            put('outside/c.html', 'C')
            put('real/d.html', 'D')
            fs.symlinkSync(path.join(dir, 'real'), path.join(dir, 'examples/link'), 'junction')
            let run = (files) => genDocsExams({ files, fdSrc: path.join(dir, 'examples'), fdTar: path.join(dir, 'docs/examples'), fdDist: path.join(dir, 'dist'), fdTarDist: path.join(dir, 'docs/dist'), fnPks: path.join(dir, 'package.json'), bLog: false })
            return { dir, run, ex: path.join(dir, 'examples') }
        }

        it('在fdSrc內者: 結果同給相對路徑', function() {
            let m = mk()
            let r = m.run([path.join(m.ex, 'a.html'), path.join(m.ex, 'sub/b.html')])
            assert.deepEqual([r.examples, r.warnings], [['a.html', 'sub/b.html'], []])
            assert.equal(fs.readFileSync(path.join(m.dir, 'docs/examples/a.html'), 'utf8'), 'A <script src="../dist/x.js"></script>')
            assert.equal(fs.readFileSync(path.join(m.dir, 'docs/examples/sub/b.html'), 'utf8'), 'B')
            let m2 = mk()
            assert.deepEqual(m2.run(['a.html', 'sub/b.html']).examples, r.examples)
        })

        it('相對路徑經上層再回到fdSrc者亦同', function() {
            let m = mk()
            assert.deepEqual(m.run(['../examples/sub/b.html']).examples, ['sub/b.html'])
            assert.equal(fs.readFileSync(path.join(m.dir, 'docs/examples/sub/b.html'), 'utf8'), 'B')
        })

        it('路徑經連結者: 略過並警告, 不複製', function() {
            let m = mk()
            let r = m.run([path.join(m.ex, 'link/d.html'), path.join(m.ex, 'a.html')])
            assert.deepEqual([r.examples, r.warnings.length], [['a.html'], 1])
            assert.ok(r.warnings[0].includes('was skipped'))
            assert.equal(fs.existsSync(path.join(m.dir, 'docs/examples/link')), false)
        })

        it('在fdSrc之外者: 拒絕且不寫入', function() {
            let m = mk()
            assert.throws(() => m.run([path.join(m.dir, 'outside/c.html')]), (e) => e.code === 'WPT_DOCS_SRC_NOT_FOUND')
            assert.equal(fs.existsSync(path.join(m.dir, 'docs')), false)
        })

    })

})
