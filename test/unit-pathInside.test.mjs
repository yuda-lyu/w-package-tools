import fs from 'fs'
import path from 'path'
import assert from 'assert'
import { isInside } from '../src/docsCommon.mjs'
import genDocsDist from '../src/genDocsDist.mjs'
import genDocsExams from '../src/genDocsExams.mjs'


//規則帳本R26: 「路徑是否在基準夾內(含基準夾本身)」以path.relative分段判定(相對路徑恰為'..'或以'..'加分隔字元起首者、或為絕對路徑者在外); 名稱以'..'起首之子項(如'..foo')在內;
//站點全集(盤點指令見帳本R26): isInside之6個呼叫點(genDocsDist之目標在來源內、來源在目標內; genDocsExams之目標在來源內、opt.files在來源內、dist引用在dist內、原地改寫略過fdTarDist內之檔)
//以暫存夾內之假套件驗證, 不碰任何真實專案; 另一磁碟以本機不存在之磁碟代號驗(不寫入任何他磁碟)

let root = path.resolve('./test/_tmp/pathInside')
let seq = 0
let bWin = process.platform === 'win32'

let put = (dir, rel, c) => {
    let fp = path.join(dir, rel)
    fs.mkdirSync(path.dirname(fp), { recursive: true })
    fs.writeFileSync(fp, c)
}
let read = (fp) => fs.readFileSync(fp, 'utf8')

//mkCase: 建立假套件資料夾(含package.json, 名稱w-fake, GitHub擁有者some-owner)
let mkCase = () => {
    let dir = path.join(root, `c${++seq}`)
    fs.mkdirSync(dir, { recursive: true })
    put(dir, 'package.json', JSON.stringify({ name: 'w-fake', version: '1.0.0', repository: { type: 'git', url: 'git+https://github.com/some-owner/w-fake.git' } }))
    return dir
}

//noDrive: 本機不存在之磁碟代號(只Windows)
let noDrive = () => {
    for (let c of 'QRSTUVWXYZ') {
        if (!fs.existsSync(`${c}:\\`)) {
            return `${c}:`
        }
    }
    throw new Error('no unused drive letter')
}

//snap: 資料夾內全部項目(相對posix路徑 → 檔案內容hex; 連結不跟進記'link'), 供比對「完全未動」
let snap = (dir) => {
    let out = {}
    let walk = (d) => {
        for (let ent of fs.readdirSync(d, { withFileTypes: true })) {
            let fp = path.join(d, ent.name)
            let key = path.relative(dir, fp).split(path.sep).join('/')
            if (ent.isSymbolicLink()) {
                out[key] = 'link'
            }
            else if (ent.isDirectory()) {
                out[key] = 'dir'
                walk(fp)
            }
            else {
                out[key] = fs.readFileSync(fp).toString('hex')
            }
        }
    }
    walk(dir)
    return out
}

let throwsOf = (fn) => {
    try {
        return { thrown: false, v: fn() }
    }
    catch (e) {
        return { thrown: true, e }
    }
}
let showErr = (r) => (r.thrown ? `${r.e.code} ${r.e.message}` : 'not thrown')

//itRows: 逐列產生案例; row[0]為名稱, win32Only者於非Windows略過
let itRows = (rows, fn, win32Only = false) => {
    for (let row of rows) {
        it(row[0], function() {
            if (win32Only && !bWin) {
                this.skip()
            }
            fn.call(this, ...row.slice(1))
        })
    }
}


describe('路徑是否在基準夾內以分段判定(規則帳本R26)', function() {

    before(function() {
        fs.rmSync(root, { recursive: true, force: true })
        fs.mkdirSync(root, { recursive: true })
    })

    after(function() {
        fs.rmSync(root, { recursive: true, force: true })
    })

    describe('isInside(child, parent): 含基準夾本身', function() {

        let base = path.resolve('./test/_tmp/pathInside/base')
        let sep = path.sep
        let check = (child, want, parent = base) => {
            //R26: 分段判定
            assert.strict.deepStrictEqual(isInside(child, parent), want, `child[${child}] parent[${parent}]`)
        }

        itRows([
            ['基準夾本身 → 內', base, true],
            ['基準夾本身(尾端分隔字元) → 內', base + sep, true],
            ['子項 → 內', path.join(base, 'a.txt'), true],
            ['深層子項 → 內', path.join(base, 'a', 'b', 'c'), true],
            ['名稱以..起首之子項(..foo) → 內', `${base}${sep}..foo`, true],
            ['名稱以..起首之子資料夾內 → 內', `${base}${sep}..foo${sep}x`, true],
            ['名稱為三點之子項 → 內', `${base}${sep}...`, true],
            ['上層(..) → 外', path.resolve(base, '..'), false],
            ['同層他項(../x) → 外', path.resolve(base, '..', 'x'), false],
            ['同層而名稱以基準夾名起首 → 外', `${base}-x`, false],
            ['同層名稱以..起首(../..foo) → 外', `${path.dirname(base)}${sep}..foo`, false],
            ['上兩層 → 外', path.resolve(base, '..', '..'), false],
            ['經子項再跳出(x/../..) → 外', path.join(base, 'x', '..', '..'), false],
            ['絕對路徑在外(磁碟或檔案系統根) → 外', path.parse(base).root, false],
        ], check)

        it('基準夾名稱以..起首: 其子項在內, 同層他項在外', function() {
            let p = `${base}${sep}..foo`
            check(path.join(p, 'y'), true, p)
            check(path.join(base, 'y'), false, p)
            check(base, false, p)
        })

        itRows([
            ['Windows: 大小寫不同之基準夾本身 → 內', () => base.toUpperCase(), true],
            ['Windows: 大小寫不同之子項 → 內', () => `${base.toUpperCase()}\\X`, true],
            ['Windows: 大小寫不同之..起首子項 → 內', () => `${base.toUpperCase()}\\..FOO`, true],
            ['Windows: 大小寫不同之同層他項 → 外', () => `${path.dirname(base).toUpperCase()}\\X`, false],
            ['Windows: 另一磁碟 → 外', () => `${noDrive()}\\x`, false],
            ['Windows: 另一磁碟之根 → 外', () => `${noDrive()}\\`, false],
            ['Windows: 另一磁碟而路徑其餘相同 → 外', () => `${noDrive()}${base.slice(2)}\\a`, false],
            ['Windows: UNC路徑 → 外', () => '\\\\srv\\share\\x', false],
        ], (make, want) => check(make(), want), true)

        it('posix: 大小寫不同者在外', function() {
            if (bWin) {
                this.skip()
            }
            check(path.join(base.toUpperCase(), 'x'), false)
        })

    })

    describe('genDocsDist: opt.fdTar位於來源之內即拒(先於清空)', function() {

        //place: (假套件資料夾d, 來源dist) → fdTar
        let run = (place, want) => {
            let d = mkCase()
            let fdDist = path.join(d, 'dist')
            put(fdDist, 'a.js', 'A')
            put(d, 'other/keep.txt', 'k')
            let fdTar = place(d, fdDist)
            let before0 = snap(d)
            let r = throwsOf(() => genDocsDist({ fdDist, fdTar, bLog: false }))
            let t = path.resolve(fdTar)
            if (want === 'TAR_IN_SRC' || want === 'SRC_IN_TAR') {
                //R24、R26: 目標位於來源內或來源位於目標內即拋WPT_DOCS_PATH_OVERLAP, 不更動任何檔
                let msg = want === 'TAR_IN_SRC' ? `opt.fdTar[${t}] must not be inside source folder[${fdDist}]` : `source folder[${fdDist}] must not be inside opt.fdTar[${t}]`
                assert.strict.deepStrictEqual([r.thrown && r.e.code, r.thrown && r.e.message], ['WPT_DOCS_PATH_OVERLAP', msg], showErr(r))
                assert.strict.deepStrictEqual(snap(d), before0)
            }
            else if (want === 'CLEAN_FAIL') {
                //R26: 他磁碟之目標判為不重疊, 因而走到清空步驟(磁碟不存在而清空失敗)
                assert.strict.deepStrictEqual(r.thrown && r.e.code, 'WPT_CLEAN_FOLDER', showErr(r))
                assert.strict.deepStrictEqual(snap(d), before0)
            }
            else {
                //R24: 不重疊者照常清空並複製, 來源不動
                assert.strict.deepStrictEqual(r.thrown, false, showErr(r))
                assert.strict.deepStrictEqual(r.v.files, ['a.js'])
                assert.strict.deepStrictEqual(read(path.join(t, 'a.js')), 'A')
                assert.strict.deepStrictEqual(read(path.join(fdDist, 'a.js')), 'A')
            }
        }

        itRows([
            ['同來源 → 拒', (d, s) => s, 'TAR_IN_SRC'],
            ['子項 → 拒', (d, s) => path.join(s, 'sub'), 'TAR_IN_SRC'],
            ['名稱以..起首之子項 → 拒', (d, s) => `${s}${path.sep}..foo`, 'TAR_IN_SRC'],
            ['名稱以..起首之子項之內 → 拒', (d, s) => `${s}${path.sep}..foo${path.sep}x`, 'TAR_IN_SRC'],
            ['上層(..), 即目標含來源 → 拒', (d, s) => path.resolve(s, '..'), 'SRC_IN_TAR'],
            ['同層他項(../x) → 照常', (d, s) => path.resolve(s, '..', 'x'), 'OK'],
            ['同層而名稱以來源名起首 → 照常', (d, s) => `${s}-x`, 'OK'],
            ['絕對路徑在外 → 照常', (d) => path.join(d, 'other', 'out'), 'OK'],
        ], run)

        itRows([
            ['Windows: 大小寫不同之..起首子項 → 拒', (d, s) => `${s.toUpperCase()}\\..Foo`, 'TAR_IN_SRC'],
            ['Windows: 另一磁碟 → 不判為重疊', () => `${noDrive()}\\out`, 'CLEAN_FAIL'],
        ], run, true)

        it('僅字面路徑位於來源內(..起首之子項為指向他處之連結) → 拒, 連結指向處完好', function() {
            run((d, s) => {
                put(d, 'elsewhere/sub/keep.txt', 'k')
                fs.symlinkSync(path.join(d, 'elsewhere'), `${s}${path.sep}..lk`, 'junction')
                return `${s}${path.sep}..lk${path.sep}sub`
            }, 'TAR_IN_SRC')
        })

        it('僅實際路徑位於來源內(外部連結指向..起首之子項) → 拒, 來源不被寫入', function() {
            run((d, s) => {
                put(s, '..foo/sub/keep.txt', 'k')
                fs.symlinkSync(`${s}${path.sep}..foo`, path.join(d, 'lk'), 'junction')
                return path.join(d, 'lk', 'sub')
            }, 'TAR_IN_SRC')
        })

    })

    describe('genDocsDist: 來源位於opt.fdTar之內即拒(清空目標會刪掉來源)', function() {

        //place: (假套件資料夾d, 目標tar) → fdDist; 來源內放a.js
        let run = (place, want) => {
            let d = mkCase()
            let fdTar = path.join(d, 'tar')
            put(fdTar, 'old.txt', 'old')
            let fdDist = path.resolve(place(d, fdTar))
            if (!fs.existsSync(path.join(fdDist, 'a.js'))) {
                put(fdDist, 'a.js', 'A')
            }
            let before0 = snap(d)
            let r = throwsOf(() => genDocsDist({ fdDist, fdTar, bLog: false }))
            if (want === 'TAR_IN_SRC' || want === 'SRC_IN_TAR') {
                let msg = want === 'TAR_IN_SRC' ? `opt.fdTar[${fdTar}] must not be inside source folder[${fdDist}]` : `source folder[${fdDist}] must not be inside opt.fdTar[${fdTar}]`
                assert.strict.deepStrictEqual([r.thrown && r.e.code, r.thrown && r.e.message], ['WPT_DOCS_PATH_OVERLAP', msg], `${showErr(r)}; source exists[${fs.existsSync(path.join(fdDist, 'a.js'))}]`)
                //R24、R26: 拒絕時不更動任何檔(來源不被清空)
                assert.strict.deepStrictEqual(snap(d), before0)
            }
            else {
                assert.strict.deepStrictEqual(r.thrown, false, showErr(r))
                assert.strict.deepStrictEqual(r.v.files, ['a.js'])
                assert.strict.deepStrictEqual(fs.readdirSync(fdTar), ['a.js'])
                assert.strict.deepStrictEqual(read(path.join(fdDist, 'a.js')), 'A')
            }
        }

        itRows([
            ['同目標 → 拒', (d, t) => t, 'TAR_IN_SRC'],
            ['子項 → 拒', (d, t) => path.join(t, 'sub'), 'SRC_IN_TAR'],
            ['名稱以..起首之子項 → 拒', (d, t) => `${t}${path.sep}..foo`, 'SRC_IN_TAR'],
            ['名稱以..起首之子項之內 → 拒', (d, t) => `${t}${path.sep}..foo${path.sep}x`, 'SRC_IN_TAR'],
            ['上層(..), 即來源含目標 → 拒', (d, t) => path.resolve(t, '..'), 'TAR_IN_SRC'],
            ['同層他項(../x) → 照常', (d, t) => path.resolve(t, '..', 'x'), 'OK'],
            ['同層而名稱以目標名起首 → 照常', (d, t) => `${t}-x`, 'OK'],
            ['絕對路徑在外 → 照常', (d) => path.join(d, 'other', 'dist'), 'OK'],
        ], run)

        itRows([
            ['Windows: 大小寫不同之..起首子項 → 拒', (d, t) => `${t.toUpperCase()}\\..Foo`, 'SRC_IN_TAR'],
        ], run, true)

        it('僅字面路徑位於目標內(..起首之子項為指向他處之連結) → 拒', function() {
            run((d, t) => {
                put(d, 'elsewhere/sub/a.js', 'A')
                fs.symlinkSync(path.join(d, 'elsewhere'), `${t}${path.sep}..lk`, 'junction')
                return `${t}${path.sep}..lk${path.sep}sub`
            }, 'SRC_IN_TAR')
        })

        it('僅實際路徑位於目標內(外部連結指向..起首之子項) → 拒, 來源不被清空', function() {
            run((d, t) => {
                put(t, '..foo/a.js', 'A')
                fs.symlinkSync(`${t}${path.sep}..foo`, path.join(d, 'lk'), 'junction')
                return path.join(d, 'lk')
            }, 'SRC_IN_TAR')
        })

    })

    //oExams: genDocsExams之選項, 全部路徑指向假套件資料夾
    let oExams = (d, extra = {}) => ({
        fdSrc: path.join(d, 'examples'),
        fdTar: path.join(d, 'docs', 'examples'),
        fdDist: path.join(d, 'dist'),
        fdTarDist: path.join(d, 'docs', 'dist'),
        fnPks: path.join(d, 'package.json'),
        bLog: false,
        ...extra,
    })

    describe('genDocsExams: opt.fdTar位於來源(dist、範例夾)之內即拒', function() {

        //place: (d, 範例夾s, dist) → fdTar; want為'IN_SRC'、'IN_DIST'、'HAS_DIST'(目標含來源, 帳本R39)、'OK'或'NO_DRIVE'
        let run = (place, want) => {
            let d = mkCase()
            let fdSrc = path.join(d, 'examples')
            let fdDist = path.join(d, 'dist')
            put(fdSrc, 'a.html', 'A')
            put(fdDist, 'x.js', 'X')
            let fdTar = place(d, fdSrc, fdDist)
            let t = path.resolve(fdTar)
            let before0 = snap(d)
            let r = throwsOf(() => genDocsExams(oExams(d, { fdTar })))
            if (want === 'IN_SRC' || want === 'IN_DIST') {
                //R21、R26: 目標位於來源內即拋WPT_DOCS_PATH_OVERLAP, 先於任何寫入
                let msg = `opt.fdTar[${t}] must not be inside source folder[${want === 'IN_SRC' ? fdSrc : fdDist}]`
                assert.strict.deepStrictEqual([r.thrown && r.e.code, r.thrown && r.e.message], ['WPT_DOCS_PATH_OVERLAP', msg], showErr(r))
                assert.strict.deepStrictEqual(snap(d), before0)
            }
            else if (want === 'HAS_DIST') {
                //R21⑦、R39: 來源位於目標之內者會被原地改寫, 先於任何寫入即拒
                assert.strict.deepStrictEqual([r.thrown && r.e.code, r.thrown && r.e.message], ['WPT_DOCS_PATH_OVERLAP', `source folder[${fdDist}] must not be inside opt.fdTar[${t}]`], showErr(r))
                assert.strict.deepStrictEqual(snap(d), before0)
            }
            else if (want === 'NO_DRIVE') {
                //R26: 他磁碟之目標判為不重疊, 因而走到寫檔步驟(磁碟不存在而建立資料夾失敗)
                assert.strict.deepStrictEqual([r.thrown && r.e.code, r.thrown && r.e.message], ['ENOENT', `can not copy file[${path.join(fdSrc, 'a.html')}] to [${path.join(t, 'a.html')}]: code[ENOENT]`], showErr(r))
                assert.strict.deepStrictEqual(snap(d), before0)
            }
            else {
                assert.strict.deepStrictEqual(r.thrown, false, showErr(r))
                assert.strict.deepStrictEqual(r.v.examples, ['a.html'])
                assert.strict.deepStrictEqual(read(path.join(t, 'a.html')), 'A')
                assert.strict.deepStrictEqual(read(path.join(fdSrc, 'a.html')), 'A')
            }
        }

        itRows([
            ['同範例夾 → 拒', (d, s) => s, 'IN_SRC'],
            ['範例夾之子項 → 拒', (d, s) => path.join(s, 'sub'), 'IN_SRC'],
            ['範例夾內名稱以..起首之子項 → 拒', (d, s) => `${s}${path.sep}..foo`, 'IN_SRC'],
            ['範例夾內名稱以..起首之子項之內 → 拒', (d, s) => `${s}${path.sep}..foo${path.sep}x`, 'IN_SRC'],
            ['dist內名稱以..起首之子項 → 拒', (d, s, t) => `${t}${path.sep}..foo`, 'IN_DIST'],
            ['來源之上層(..), 即目標含來源 → 拒', (d, s) => path.resolve(s, '..'), 'HAS_DIST'],
            ['同層他項(../x) → 照常', (d, s) => path.resolve(s, '..', 'x'), 'OK'],
            ['同層而名稱以來源名起首 → 照常', (d, s) => `${s}-x`, 'OK'],
            ['絕對路徑在外 → 照常', (d) => path.join(d, 'other', 'out'), 'OK'],
        ], run)

        itRows([
            ['Windows: 大小寫不同之..起首子項 → 拒', (d, s) => `${s.toUpperCase()}\\..Foo`, 'IN_SRC'],
            ['Windows: 另一磁碟 → 不判為重疊', () => `${noDrive()}\\out`, 'NO_DRIVE'],
        ], run, true)

    })

    describe('genDocsExams: opt.files須位於範例夾之內', function() {

        //make: (d) → files之一項; want為'COPIED'或'NOT_FOUND'
        let run = (make, want) => {
            let d = mkCase()
            let fdSrc = path.join(d, 'examples')
            for (let rel of ['a.html', 'sub/b.html', '..foo.html', '..foo/c.html']) {
                put(fdSrc, rel, rel)
            }
            put(d, 'x.html', 'outside')
            put(d, 'other/o.html', 'outside')
            let item = make(d)
            let r = throwsOf(() => genDocsExams(oExams(d, { files: [item] })))
            if (want === 'COPIED') {
                //R21、R26: 範例夾內之檔(含名稱以..起首者)照指定複製
                assert.strict.deepStrictEqual(r.thrown, false, showErr(r))
                let rel = path.normalize(item).split(path.sep).join('/')
                assert.strict.deepStrictEqual(r.v.examples, [rel])
                assert.strict.deepStrictEqual(read(path.join(d, 'docs', 'examples', rel)), read(path.join(fdSrc, rel)))
            }
            else {
                //R21: 不在範例夾內或不是檔案者拋WPT_DOCS_SRC_NOT_FOUND, 先於任何寫入
                let fp = path.resolve(fdSrc, path.normalize(item))
                assert.strict.deepStrictEqual([r.thrown && r.e.code, r.thrown && r.e.message], ['WPT_DOCS_SRC_NOT_FOUND', `file[${fp}] in opt.files not found in source folder[${fdSrc}]`], showErr(r))
                assert.strict.deepStrictEqual(fs.existsSync(path.join(d, 'docs')), false)
            }
        }

        itRows([
            ['子項 → 複製', () => 'a.html', 'COPIED'],
            ['深層子項 → 複製', () => 'sub/b.html', 'COPIED'],
            ['名稱以..起首之檔 → 複製', () => '..foo.html', 'COPIED'],
            ['名稱以..起首之資料夾內 → 複製', () => '..foo/c.html', 'COPIED'],
            ['範例夾本身(.) → 拒(不是檔案)', () => '.', 'NOT_FOUND'],
            ['上層(..) → 拒', () => '..', 'NOT_FOUND'],
            ['同層他項(../x.html) → 拒', () => '../x.html', 'NOT_FOUND'],
            ['絕對路徑在外 → 拒', (d) => path.join(d, 'other', 'o.html'), 'NOT_FOUND'],
        ], run)

        itRows([
            ['Windows: 大小寫不同之子項 → 複製', () => 'A.HTML', 'COPIED'],
            ['Windows: 大小寫不同之..起首檔 → 複製', () => '..FOO.HTML', 'COPIED'],
            ['Windows: 另一磁碟 → 拒', () => `${noDrive()}/x.html`, 'NOT_FOUND'],
        ], run, true)

    })

    describe('genDocsExams: 範例頁之dist引用指向本套件dist內之檔者改寫', function() {

        //ref為範例頁(位於套件根, 複製到docs/examples)之引用字串; want為改寫後字串(同ref即保持); fdDist可另給
        let run = (ref, want, fdDist = null) => {
            let d = mkCase()
            put(d, 'index.html', `<script src="${ref}"></script>`)
            let extra = { fdSrc: d, files: ['index.html'] }
            if (fdDist !== null) {
                extra.fdDist = fdDist(d)
            }
            let r = throwsOf(() => genDocsExams(oExams(d, extra)))
            assert.strict.deepStrictEqual(r.thrown, false, showErr(r))
            //R21、R26: 指向dist內之檔(複製後不再指向fdTarDist之同一檔)改寫為指向fdTarDist之相對路徑, 他處者保持
            assert.strict.deepStrictEqual(read(path.join(d, 'docs', 'examples', 'index.html')), `<script src="${want}"></script>`)
        }

        itRows([
            ['子項 → 改寫', 'dist/a.js', '../dist/a.js'],
            ['名稱以..起首之檔 → 改寫', 'dist/..foo.js', '../dist/..foo.js'],
            ['名稱以..起首之資料夾內 → 改寫', 'dist/..foo/b.js', '../dist/..foo/b.js'],
            ['dist本身(dist/.) → 改寫', 'dist/.', '../dist/.'],
            ['上層(dist/..) → 保持', 'dist/..', 'dist/..'],
            ['同層他項(dist/../x.js) → 保持', 'dist/../x.js', 'dist/../x.js'],
            ['dist在他處(絕對路徑在外) → 保持', 'dist/a.js', 'dist/a.js', (d) => path.join(d, 'other', 'dist')],
        ], run)

        itRows([
            ['Windows: dist大小寫不同 → 改寫', 'dist/..foo.js', '../dist/..foo.js', (d) => path.join(d, 'DIST')],
            ['Windows: dist在另一磁碟 → 保持', 'dist/a.js', 'dist/a.js', () => `${noDrive()}\\dist`],
        ], run, true)

    })

    describe('genDocsExams: 原地改寫略過fdTarDist內之檔', function() {

        let URL0 = '<script src="https://cdn.jsdelivr.net/npm/w-other@1.0.0/dist/o.js"></script>'
        let URL1 = '<script src="https://some-owner.github.io/w-other/dist/o.js"></script>'

        //file為fdTar(docs/examples)內之檔; tarDist: (fdTar) → fdTarDist
        let run = (file, want, tarDist = (t) => path.join(t, 'lib')) => {
            let d = mkCase()
            let fdTar = path.join(d, 'docs', 'examples')
            put(fdTar, file, URL0)
            let r = throwsOf(() => genDocsExams(oExams(d, { fdSrc: '', fdTarDist: tarDist(fdTar) })))
            assert.strict.deepStrictEqual(r.thrown, false, showErr(r))
            //R21、R26: fdTarDist內之檔不是頁面, 不改寫; 其外之頁面改寫
            let skip = want === 'SKIP'
            assert.strict.deepStrictEqual(read(path.join(fdTar, file)), skip ? URL0 : URL1)
            assert.strict.deepStrictEqual(r.v.inplace, skip ? [] : [file])
        }

        itRows([
            ['子項 → 略過', 'lib/a.html', 'SKIP'],
            ['名稱以..起首之檔 → 略過', 'lib/..foo.html', 'SKIP'],
            ['名稱以..起首之資料夾內 → 略過', 'lib/..foo/b.html', 'SKIP'],
            ['基準本身(fdTarDist指向該檔) → 略過', 'lib/a.html', 'SKIP', (t) => path.join(t, 'lib', 'a.html')],
            ['上層之檔(..) → 改寫', 'p.html', 'REWRITE'],
            ['同層他夾(../x) → 改寫', 'x/c.html', 'REWRITE'],
            ['同層而名稱以基準夾名起首 → 改寫', 'libx/c.html', 'REWRITE'],
            ['fdTarDist在他處(絕對路徑在外) → 改寫', 'lib/a.html', 'REWRITE', (t) => path.resolve(t, '..', 'dist')],
        ], run)

        itRows([
            ['Windows: fdTarDist大小寫不同 → 略過', 'lib/..foo.html', 'SKIP', (t) => path.join(t, 'LIB')],
            ['Windows: fdTarDist在另一磁碟 → 改寫', 'lib/a.html', 'REWRITE', () => `${noDrive()}\\dist`],
        ], run, true)

    })

})
