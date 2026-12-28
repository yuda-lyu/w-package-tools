import path from 'path'
import fs from 'fs'
import assert from 'assert'
import { spawn, spawnSync } from 'child_process'
import { pathToFileURL } from 'url'
import cleanFolder from '../src/cleanFolder.mjs'
import rollupFiles from '../src/rollupFiles.mjs'
import genDocsDist from '../src/genDocsDist.mjs'
import * as bc from '../src/buildCheck.mjs'
import w from '../src/wsemip.umd.js'
import { makeMountLink, removeMountLink } from './tools/mountLink.mjs'


let msgOf = (e) => String((e && e.message) || e)
let sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

//throwsOf: 執行同步函數, 回傳{ thrown, e, v, ms }
let throwsOf = (fn) => {
    let t0 = Date.now()
    try {
        let v = fn()
        return { thrown: false, v, ms: Date.now() - t0 }
    }
    catch (e) {
        return { thrown: true, e, ms: Date.now() - t0 }
    }
}

//hold: 以子程序把工作目錄設在fd(Windows下被行程作為工作目錄之資料夾無法刪除), 子程序於msLife後自行結束; 回傳{ cp, exited }
let hold = async (fd, msLife) => {
    let cp = spawn(process.execPath, ['-e', `setTimeout(() => {}, ${msLife})`], { cwd: fd, stdio: 'ignore', windowsHide: true })
    let exited = new Promise((resolve) => cp.on('exit', resolve))
    await new Promise((resolve) => cp.on('spawn', resolve))
    await sleep(300) //子程序啟動並取得工作目錄
    return { cp, exited }
}


describe('清空資料夾失敗即錯誤(規則帳本R18)', function() {

    let fdTmp = './test/_tmp/cleanFolder'

    beforeEach(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdTmp, { recursive: true })
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    it('cleanFolder: 不存在則建立且回傳success; 既有資料夾清空', function() {
        let fd = `${fdTmp}/a-new`
        let r = throwsOf(() => cleanFolder(fd))
        //R18: 清空資料夾(不存在則建立), 成功回傳{ success }
        assert.strict.deepStrictEqual(r.thrown, false, r.e && msgOf(r.e))
        assert.strict.ok(r.v && r.v.success !== undefined)
        assert.strict.deepStrictEqual(fs.readdirSync(fd), [])
        fs.mkdirSync(`${fd}/sub/deep`, { recursive: true })
        fs.writeFileSync(`${fd}/sub/deep/x.txt`, 'x')
        fs.writeFileSync(`${fd}/y.txt`, 'y')
        cleanFolder(fd)
        assert.strict.deepStrictEqual(fs.readdirSync(fd), [])
    })

    it('cleanFolder: 目標為檔案、上層為檔案、未給路徑即拋錯(訊息含路徑)', function() {
        let fp = `${fdTmp}/b-file.txt`
        fs.writeFileSync(fp, 'x')
        for (let target of [fp, `${fp}/sub`, undefined]) {
            let r = throwsOf(() => cleanFolder(target))
            //R18: 目標為檔案、無法建立即拋錯
            assert.strict.deepStrictEqual(r.thrown, true, `target[${target}] 未拋錯`)
            //R19④: 括號內為絕對路徑(輸入非字串時為String(fd))
            let shown = typeof target === 'string' ? path.resolve(target) : String(target)
            assert.strict.ok(msgOf(r.e).includes(`can not clean folder[${shown}]`), msgOf(r.e))
        }
        assert.strict.deepStrictEqual(fs.readFileSync(fp, 'utf8'), 'x', '目標檔案不得被改動')
    })

    it('cleanFolder: 拒絕清空根目錄、cwd與其上層、目標本身為連結(不清空也不動其內容)', function() {
        //真實之根目錄與cwd只以替身記錄(拒絕條件失效時亦不動磁碟); cleanFolder之接線由下方沙箱各案驗
        let calls = []
        let wf = {
            fsCleanFolder: (fd) => {
                calls.push(fd)
                return { success: 'ok' }
            },
        }
        let fdCwd = process.cwd()
        for (let target of [path.parse(fdCwd).root, '/', '.', '..', fdCwd]) {
            let r = throwsOf(() => bc.cleanFolderStrict(wf, target, { retries: 0 }))
            //R18: 由錯誤路徑算出根目錄或cwd時不得清空
            assert.strict.deepStrictEqual(r.thrown, true, `target[${target}] 未拋錯`)
            assert.strict.ok(msgOf(r.e).includes('refuse to clean'), msgOf(r.e))
        }
        assert.strict.deepStrictEqual(calls, [], '被拒絕者不得呼叫清空')
        let tgt = path.resolve(fdTmp, 'link-target')
        fs.mkdirSync(tgt)
        fs.writeFileSync(`${tgt}/keep.txt`, 'k')
        let lk = path.resolve(fdTmp, 'a-link')
        fs.symlinkSync(tgt, lk, 'junction')
        let r = throwsOf(() => cleanFolder(lk))
        //R18: 目標本身為連結即拋錯, 不跟隨
        assert.strict.deepStrictEqual(r.thrown, true)
        assert.strict.ok(msgOf(r.e).includes('symbolic link or junction'), msgOf(r.e))
        assert.strict.deepStrictEqual(fs.readdirSync(tgt), ['keep.txt'])
    })

    //ancestorForms: 以他種寫法指向工作目錄或其上層(於沙箱之子行程執行, 工作目錄為沙箱內之project), 回傳各寫法之路徑; 本機無法取得之寫法回空字串
    let ancestorForms = {
        '延伸長度路徑': ['win32', (up) => `\\\\?\\${up}`],
        '裝置路徑': ['win32', (up) => `\\\\.\\${up}`],
        '網路分享': ['win32', (up) => `\\\\localhost\\${up[0]}$\\${up.slice(3)}`],
        '磁碟區GUID': ['win32', (up, { spawnSync }) => {
            let vol = spawnSync('mountvol', [up.slice(0, 2), '/L'], { windowsHide: true, encoding: 'latin1' }).stdout.trim()
            return vol.startsWith('\\\\?\\Volume{') ? vol + up.slice(3) : ''
        }],
        '8.3短名': ['win32', (up, { spawnSync, path }) => {
            //只取末段之短名(純ASCII), 上層以相對路徑表示, 不受主控台編碼影響
            let s = spawnSync('cmd', ['/d', '/c', 'for %I in ("..") do @echo %~snxI'], { windowsHide: true, windowsVerbatimArguments: true, encoding: 'latin1' }).stdout.trim()
            return /~\d/.test(s) ? path.join('..', '..', s) : ''
        }],
        '大小寫不同': ['win32', (up, { path }) => path.join(path.dirname(up), path.basename(up).toUpperCase())],
        '尾端分隔字元': ['', (up, { path }) => up + path.sep],
        '經連結之路徑': ['', (up, { path }) => path.join('..', '..', 'link', path.basename(up))],
    }
    for (let [nm, [platform, mk]] of Object.entries(ancestorForms)) {
        for (let at of ['上層', '工作目錄']) {
            it(`cleanFolder: 以${nm}之寫法指向${at}即拒, 沙箱內任何一項皆未被刪(工作目錄之前後各有兄弟項)`, function() {
                if (platform !== '' && platform !== process.platform) {
                    this.skip()
                }
                let fd = path.resolve(fdTmp, 'sbx')
                let up = path.resolve(fd, 'averylongfoldername')
                let items = ['aaa.txt', 'bbb/x.txt', 'project/a.txt', 'project/src/b.txt', 'project/z.txt', 'zzz/y.txt', 'zzz.txt']
                for (let n of items) {
                    fs.mkdirSync(path.dirname(path.resolve(up, n)), { recursive: true })
                    fs.writeFileSync(path.resolve(up, n), 'x')
                }
                fs.symlinkSync(fd, path.resolve(fd, 'link'), 'junction')
                try {
                    let fpRun = path.resolve(fd, 'run.mjs')
                    //子行程自行確認工作目錄之上層確為沙箱, 才呼叫會清空資料夾之函數
                    fs.writeFileSync(fpRun, `import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import cleanFolder from ${JSON.stringify(new URL('../src/cleanFolder.mjs', import.meta.url).href)}
let up = path.resolve('..')
if (path.basename(up) !== 'averylongfoldername' || path.basename(path.dirname(up)) !== 'sbx') {
    throw new Error('not in sandbox')
}
let p = (${mk.toString()})(up, { spawnSync, path })
if (p !== '' && ${at === '工作目錄'}) {
    p = p.endsWith(path.sep) ? p + 'project' + path.sep : path.join(p, 'project')
}
let r = { p, same: p !== '' && fs.statSync(p, { bigint: true }).ino === fs.statSync(${at === '工作目錄'} ? '.' : '..', { bigint: true }).ino }
if (r.same) {
    try {
        cleanFolder(p)
        r.code = 'ok'
    }
    catch (e) {
        r.code = e.code
        r.msg = e.message
    }
}
process.stdout.write(JSON.stringify(r))
`)
                    let c = spawnSync(process.execPath, [fpRun], { cwd: path.resolve(up, 'project'), encoding: 'utf8', windowsHide: true })
                    assert.strict.deepStrictEqual(c.status, 0, c.stderr)
                    let r = JSON.parse(c.stdout)
                    if (r.p === '' && (nm === '8.3短名' || nm === '磁碟區GUID')) {
                        this.skip() //此磁碟未開短名或取不到磁碟區名
                    }
                    assert.strict.ok(r.same, `寫法未指向${at}: ${r.p}`)
                    //R18: 不論何種寫法, 於刪除任何一項之前拒絕
                    assert.strict.deepStrictEqual(items.filter((n) => !fs.existsSync(path.resolve(up, n))), [], '被刪之項目')
                    assert.strict.deepStrictEqual(r.code, 'WPT_CLEAN_FOLDER')
                    assert.strict.ok(r.msg.includes('refuse to clean the filesystem root, the current working directory or its ancestor'), r.msg)
                }
                finally {
                    fs.rmSync(path.resolve(fd, 'link'))
                }
            })
        }
    }

    it('cleanFolder: 工作目錄經連結進入時, 以實際位置指向其上層亦拒', function() {
        let fd = path.resolve(fdTmp, 'sbx2')
        for (let n of ['real/aaa.txt', 'real/project/a.txt', 'real/zzz.txt']) {
            fs.mkdirSync(path.dirname(path.resolve(fd, n)), { recursive: true })
            fs.writeFileSync(path.resolve(fd, n), 'x')
        }
        let lk = path.resolve(fd, 'link')
        fs.symlinkSync(path.resolve(fd, 'real/project'), lk, 'junction')
        try {
            let code = `
import cleanFolder from ${JSON.stringify(new URL('../src/cleanFolder.mjs', import.meta.url).href)}
let r = { cwd: process.cwd() }
try {
    cleanFolder(${JSON.stringify(path.resolve(fd, 'real'))})
}
catch (e) {
    r.code = e.code
    r.msg = e.message
}
process.stdout.write(JSON.stringify(r))`
            fs.writeFileSync(path.resolve(fd, 'run.mjs'), code)
            let c = spawnSync(process.execPath, [path.resolve(fd, 'run.mjs')], { cwd: lk, encoding: 'utf8', windowsHide: true })
            assert.strict.deepStrictEqual(c.status, 0, c.stderr)
            let r = JSON.parse(c.stdout)
            assert.strict.deepStrictEqual(['aaa.txt', 'project/a.txt', 'zzz.txt'].filter((n) => !fs.existsSync(path.resolve(fd, 'real', n))), [], '被刪之項目')
            assert.strict.deepStrictEqual(r.code, 'WPT_CLEAN_FOLDER', JSON.stringify(r))
            assert.strict.ok(r.msg.includes('refuse to clean'), r.msg)
        }
        finally {
            fs.rmSync(lk)
        }
    })

    it('cleanFolderStrict: 目標、工作目錄或其上層之識別(dev、ino)取不到即拒, 不呼叫清空; 目標不存在者照常; 識別以64位元整數比對', function() {
        let fd = path.resolve(fdTmp, 'id-folder')
        fs.mkdirSync(fd)
        let real = fs.statSync
        let run = (fn) => {
            let n = 0
            let wf = {
                fsCleanFolder: () => {
                    n++
                    return { success: 'ok' }
                },
            }
            fs.statSync = (p, o) => fn(p, o) ?? real.call(fs, p, o)
            let r
            try {
                r = throwsOf(() => bc.cleanFolderStrict(wf, fd, { retries: 0 }))
            }
            finally {
                fs.statSync = real
            }
            return { ...r, n }
        }
        let err = Object.assign(new Error('EPERM: injected'), { code: 'EPERM', syscall: 'stat' })
        for (let at of [fd, process.cwd(), path.dirname(process.cwd()), path.parse(process.cwd()).root]) {
            let r = run((p) => {
                if (p === at) {
                    throw err
                }
            })
            assert.strict.deepStrictEqual([r.thrown && r.e.code, r.thrown && r.e.message, r.thrown && r.e.cause === err, r.n], ['WPT_CLEAN_FOLDER', `can not clean folder[${fd}]: code[EPERM] syscall[stat]`, true, 0], at)
        }
        for (let code of ['ENOENT', 'ENOTDIR']) {
            let r1 = run((p) => {
                if (p === fd) {
                    throw Object.assign(new Error(`${code}: injected`), { code, syscall: 'stat' })
                }
            })
            assert.strict.deepStrictEqual([r1.thrown, r1.n], [false, 1], r1.e && msgOf(r1.e))
        }
        //識別相鄰而超過2的53次方者(以一般數字表示時相等)不得誤判為同一資料夾; 只有ino相同而dev不同者亦非同一
        let idOf = (dev, ino) => (p, o) => {
            if (p !== fd && p !== process.cwd()) {
                return undefined
            }
            let v = p === fd ? { dev: 7n, ino: 2n ** 60n } : { dev, ino }
            return o && o.bigint ? v : { dev: Number(v.dev), ino: Number(v.ino) }
        }
        for (let [dev, ino, hit] of [[7n, 2n ** 60n + 1n, false], [8n, 2n ** 60n, false], [7n, 2n ** 60n, true]]) {
            let r = run(idOf(dev, ino))
            assert.strict.deepStrictEqual([r.thrown, r.n], [hit, hit ? 0 : 1], `${dev}:${ino} ${r.e && msgOf(r.e)}`)
        }
    })

    it('cleanFolderStrict之fpsSrc(規則帳本R39): 來源之路徑字串在目標之內(其間為連結者亦同)、或任一方之實際位置取不到即拒, 訊息指出是哪一個來源檔, 不呼叫清空; 不在其內者照常', function() {
        let fd = path.resolve(fdTmp, 'src-in', 'out')
        let fdOther = path.resolve(fdTmp, 'src-in', 'other')
        for (let d of [fd, fdOther]) {
            fs.mkdirSync(d, { recursive: true })
        }
        fs.writeFileSync(path.join(fdOther, 'a.mjs'), 'a')
        fs.symlinkSync(fdOther, path.join(fd, 'lnk'), 'junction')
        let ncall = 0
        let ws = {
            fsCleanFolder: () => {
                ncall++
                return { success: 'ok' }
            },
        }
        let realOri = w.fsRealPath
        let run = (fps, bad = null) => {
            ncall = 0
            w.fsRealPath = (p) => (p === bad ? null : realOri(p))
            try {
                let r = throwsOf(() => bc.cleanFolderStrict(ws, fd, { fpsSrc: fps }))
                return [r.thrown && r.e.code, r.thrown && r.e.message, ncall]
            }
            finally {
                w.fsRealPath = realOri
            }
        }
        let fpOut = path.join(fdOther, 'a.mjs')
        let fpLnk = path.join(fd, 'lnk', 'a.mjs')
        let msg = (s) => `can not clean folder[${fd}]: ${s}`
        assert.strict.deepStrictEqual(run([fpOut]), [false, false, 1])
        assert.strict.deepStrictEqual(run([fpOut, fpLnk]), ['WPT_CLEAN_FOLDER', msg(`source file[${fpLnk}] is inside it`), 0])
        for (let bad of [fd, fpOut]) {
            assert.strict.deepStrictEqual(run([fpOut], bad), ['WPT_CLEAN_FOLDER', msg(`the real location of it or source file[${fpOut}] can not be resolved`), 0], bad)
        }
        fs.unlinkSync(path.join(fd, 'lnk'))
        assert.strict.ok(fs.existsSync(fpOut))
    })

    it('cleanFolder: 多個程序並發清空同一資料夾皆成功(項目已被他方刪除之ENOENT以重試吸收)', async function() {
        this.timeout(120000)
        let fd = path.resolve(fdTmp, 'c-concurrent')
        for (let i = 0; i < 20; i++) {
            fs.mkdirSync(`${fd}/d${i}`, { recursive: true })
            for (let j = 0; j < 100; j++) {
                fs.writeFileSync(`${fd}/d${i}/f${j}.txt`, 'x')
            }
        }
        for (let j = 0; j < 500; j++) {
            fs.writeFileSync(`${fd}/g${j}.txt`, 'x')
        }
        let fpScript = path.resolve(fdTmp, 'cleanConcurrent.mjs')
        fs.writeFileSync(fpScript, `import cleanFolder from ${JSON.stringify(pathToFileURL(path.resolve('./src/cleanFolder.mjs')).href)}\ncleanFolder(${JSON.stringify(fd)})\n`, 'utf8')
        let cps = [0, 1, 2].map(() => spawn(process.execPath, [fpScript], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true }))
        let res = await Promise.all(cps.map((cp) => new Promise((resolve) => {
            let se = ''
            cp.stderr.on('data', (d) => {
                se += d
            })
            cp.on('exit', (code) => resolve({ code, se }))
        })))
        //R18: 並發清空時項目已被他方刪除屬暫時性, 不得使建置失敗
        assert.strict.deepStrictEqual(res.map((r) => r.code), [0, 0, 0], JSON.stringify(res.map((r) => r.se.slice(0, 200))))
        assert.strict.deepStrictEqual(fs.readdirSync(fd), [])
    })

    it('cleanFolder: 內含懸空之連結(junction)只移除連結本身, 照常清空', function() {
        let fd = `${fdTmp}/e-dangling`
        let tgt = path.resolve(fdTmp, 'e-target')
        fs.mkdirSync(fd, { recursive: true })
        fs.mkdirSync(tgt)
        fs.symlinkSync(tgt, path.resolve(fd, 'a-link'), 'junction')
        fs.writeFileSync(`${fd}/zz-stale.js`, 'stale')
        fs.rmSync(tgt, { recursive: true, force: true })
        let r = throwsOf(() => cleanFolder(fd))
        //R18: 資料夾內之連結只移除連結本身(含目標已不存在者), 不中斷清空
        assert.strict.deepStrictEqual(r.thrown, false, r.e && msgOf(r.e))
        assert.strict.deepStrictEqual(fs.readdirSync(fd), [])
    })

    it('cleanFolder(Windows): 子資料夾持續被占用 → 重試後拋錯(歷時約10×300ms); 占用中途解除 → 重試後成功', async function() {
        if (process.platform !== 'win32') {
            this.skip() //POSIX可刪除被行程作為工作目錄之資料夾, 無法以此方式製造占用
        }
        this.timeout(30000)
        let fd = `${fdTmp}/d-busy`
        fs.mkdirSync(`${fd}/sub`, { recursive: true })
        fs.writeFileSync(`${fd}/zz-stale.js`, 'stale')
        let h = await hold(path.resolve(fd, 'sub'), 20000)
        let r = throwsOf(() => cleanFolder(fd))
        h.cp.kill()
        await h.exited
        //R18: 項目被占用經重試(10次、間隔300ms)後仍失敗即拋錯
        assert.strict.deepStrictEqual(r.thrown, true)
        assert.strict.ok(/EPERM|EBUSY/.test(msgOf(r.e)), msgOf(r.e))
        assert.strict.ok(r.ms >= 2500, `歷時${r.ms}ms, 未見重試`)

        fs.mkdirSync(`${fd}/sub`, { recursive: true })
        let h2 = await hold(path.resolve(fd, 'sub'), 600) //子程序約0.6秒後自行結束(清空為同步, 期間本行程之計時器不會觸發)
        let r2 = throwsOf(() => cleanFolder(fd))
        await h2.exited
        //R18: 暫時性占用以重試吸收
        assert.strict.deepStrictEqual(r2.thrown, false, r2.e && msgOf(r2.e))
        assert.strict.ok(r2.ms >= 250, `歷時${r2.ms}ms, 未經重試即成功(占用未生效)`)
        assert.strict.deepStrictEqual(fs.readdirSync(fd), [])
    })

    it('呼叫端(同各套件toolg/cleanFolder.mjs之裸呼叫): 目標為檔案時程序以離開碼1結束', function() {
        let fp = path.resolve(fdTmp, 'i-file.txt')
        fs.writeFileSync(fp, 'x')
        let fpScript = path.resolve(fdTmp, 'toolgCleanFolder.mjs')
        fs.writeFileSync(fpScript, `import cleanFolder from ${JSON.stringify(pathToFileURL(path.resolve('./src/cleanFolder.mjs')).href)}\ncleanFolder(${JSON.stringify(fp)})\n`, 'utf8')
        let sp = spawnSync(process.execPath, [fpScript], { encoding: 'utf8', timeout: 60000, windowsHide: true })
        //R18: 拋錯即未捕捉例外, 裸呼叫之建置腳本以非0結束
        assert.strict.deepStrictEqual(sp.status, 1, sp.stderr)
        assert.strict.ok(sp.stderr.includes('can not clean folder'), sp.stderr)
    })

    it('rollupFiles: 給定fdTar而清空失敗(為檔案; Windows另測被占用)即reject且不建置', async function() {
        let fdSrc = `${fdTmp}/src`
        fs.mkdirSync(fdSrc, { recursive: true })
        fs.writeFileSync(`${fdSrc}/fxA.mjs`, `export default function fxA() { return 1 }\n`, 'utf8')
        let fp = `${fdTmp}/out-file.txt`
        fs.writeFileSync(fp, 'x')
        let e1 = await rollupFiles({ fns: 'fxA.mjs', fdSrc, fdTar: fp, bLog: false }).then(() => null, (e) => e)
        //R18: rollupFiles給定fdTar時先清空, 清空失敗即reject
        assert.strict.ok(e1 && msgOf(e1).includes('can not clean folder'), msgOf(e1))
        if (process.platform === 'win32') {
            let fdT = `${fdTmp}/out-busy`
            fs.mkdirSync(`${fdT}/sub`, { recursive: true })
            fs.writeFileSync(`${fdT}/zz-stale.js`, 'stale')
            let h = await hold(path.resolve(fdT, 'sub'), 20000)
            let e2 = await rollupFiles({ fns: 'fxA.mjs', fdSrc, fdTar: fdT, bLog: false }).then(() => null, (e) => e)
            h.cp.kill()
            await h.exited
            //R18: 清空失敗不續行建置(不得產出而與殘留舊檔並存)
            assert.strict.ok(e2 && /EPERM|EBUSY/.test(msgOf(e2)), msgOf(e2))
            assert.strict.deepStrictEqual(fs.existsSync(`${fdT}/fxA.umd.js`), false)
        }
    })

    describe('掛載點型目錄連結(junction指向磁碟區GUID路徑, lstat回報為資料夾; 規則帳本R18)', function() {

        //MSG_LINK: R18「目標本身為連結即拋錯」之固定訊息(帳本R19④格式: 括號內為絕對路徑)
        let MSG_LINK = (fp) => `can not clean folder[${path.resolve(fp)}]: target is a symbolic link or junction, not a folder`

        let links = []
        let mk = (to, fp) => {
            makeMountLink(to, fp)
            links.push(fp)
        }

        //fill: 指向處之內容
        let fill = (d) => {
            fs.mkdirSync(path.join(d, 'sub'), { recursive: true })
            fs.writeFileSync(path.join(d, 'keep.txt'), 'k')
            fs.writeFileSync(path.join(d, 'sub', 'deep.txt'), 'd')
        }
        let CONTENT = ['keep.txt', 'sub', path.join('sub', 'deep.txt')]
        let listAll = (d) => fs.readdirSync(d, { recursive: true }).sort()
        let isStillMountLink = (fp) => {
            let ent = fs.readdirSync(path.dirname(fp), { withFileTypes: true }).find((x) => x.name === path.basename(fp))
            return Boolean(ent) && ent.isSymbolicLink() && fs.lstatSync(fp).isDirectory()
        }

        //mkAway: 建立指向他處之掛載點型連結(指向處與連結分屬不同上層, 由實際位置之上層判出)
        let mkAway = () => {
            let tgt = path.resolve(fdTmp, 'm-target')
            fill(tgt)
            fs.mkdirSync(path.resolve(fdTmp, 'm-hold'), { recursive: true })
            let lk = path.resolve(fdTmp, 'm-hold', 'm-link')
            mk(tgt, lk)
            return { tgt, lk }
        }

        //mkSibling: 建立指向同一上層資料夾內他項之掛載點型連結(上層相同而名稱不同, 由上層列舉中目標名稱之Dirent判出)
        let mkSibling = () => {
            let tgt = path.resolve(fdTmp, 'm-sibling')
            fill(tgt)
            let lk = path.resolve(fdTmp, 'm-link-s')
            mk(tgt, lk)
            return { tgt, lk }
        }
        let layouts = [['指向他處', mkAway], ['指向同一上層內他項', mkSibling]]

        //mkNamed: 於同一上層建他項sibName與指向它之掛載點型連結lkName(名稱照字面: Node不去尾端點與空白)
        let mkNamed = (lkName, sibName) => {
            let tgt = path.resolve(fdTmp, sibName)
            fill(tgt)
            let lk = path.resolve(fdTmp, lkName)
            mk(tgt, lk)
            return { tgt, lk }
        }
        //namedRows: [案名, 連結名, 他項名]; 兩名稱僅尾端點或空白不同
        let namedRows = [
            ['連結t指向同層t.(他項多尾端點)', 't', 't.'],
            ['連結t指向同層「t 」(他項多尾端空白)', 't', 't '],
            ['連結t.指向同層t(連結多尾端點)', 't.', 't'],
            ['連結「t 」指向同層t(連結多尾端空白)', 't ', 't'],
        ]

        //withList: 執行fn期間記錄fs.readdirSync之呼叫(路徑)
        let withList = (fn) => {
            let real = fs.readdirSync
            let calls = []
            fs.readdirSync = function(p, ...rest) {
                calls.push(p)
                return real.call(this, p, ...rest)
            }
            try {
                return { r: fn(), calls }
            }
            finally {
                fs.readdirSync = real
            }
        }

        //okW: 替身w(不實際清空, 亦不列舉), 供觀察清空前之判定
        let okW = { fsCleanFolder: () => ({ success: 'ok' }) }

        //shortNameOf: 以cmd之%~sI取最末段之8.3短檔名(只取最末段, 其前之非ASCII段不解碼)
        let shortNameOf = (fp) => {
            let r = spawnSync('cmd.exe', ['/d', '/c', `for %I in ("${fp}") do @echo %~sI`], { windowsHide: true, windowsVerbatimArguments: true, timeout: 20000, encoding: 'latin1' })
            return path.win32.basename(String(r.stdout).trim())
        }

        //assertRefused: 拋WPT_CLEAN_FOLDER之固定訊息, 且指向處內容完好、連結仍在
        let assertRefused = (e, shown, tgt, lk, label) => {
            assert.strict.ok(e instanceof Error, `${label}: 未拋錯`)
            assert.strict.deepStrictEqual(e.code, 'WPT_CLEAN_FOLDER', `${label}: ${msgOf(e)}`)
            assert.strict.deepStrictEqual(e.message, MSG_LINK(shown), label)
            assert.strict.deepStrictEqual(listAll(tgt), CONTENT, `${label}: 指向處內容被改動`)
            assert.strict.ok(isStillMountLink(lk), `${label}: 連結不在`)
        }

        beforeEach(function() {
            if (process.platform !== 'win32') {
                this.skip() //掛載點型目錄連結只在Windows
            }
        })

        afterEach(function() {
            for (let lk of links.splice(0)) {
                removeMountLink(lk)
            }
        })

        for (let [layout, make] of layouts) {

            it(`cleanFolder: 目標本身為掛載點型連結(${layout}; 含大寫、尾端分隔字元、相對路徑之寫法)即拋錯, 指向處內容完好`, function() {
                let { tgt, lk } = make()
                //前提: 本機之lstat確實回報為資料夾而非連結
                assert.strict.ok(fs.lstatSync(lk).isDirectory() && !fs.lstatSync(lk).isSymbolicLink())
                for (let target of [lk, lk.toUpperCase(), `${lk}${path.sep}`, path.relative(process.cwd(), lk)]) {
                    let r = throwsOf(() => cleanFolder(target))
                    //R18: 目標本身為連結即拋錯, 不跟隨
                    assertRefused(r.e, target, tgt, lk, target)
                }
            })

            it(`rollupFiles: fdTar為掛載點型連結(${layout})即reject且不建置, 指向處內容完好`, async function() {
                let fdSrc = `${fdTmp}/m-src`
                fs.mkdirSync(fdSrc, { recursive: true })
                fs.writeFileSync(`${fdSrc}/fxA.mjs`, `export default function fxA() { return 1 }\n`, 'utf8')
                let { tgt, lk } = make()
                let e = await rollupFiles({ fns: 'fxA.mjs', fdSrc, fdTar: lk, bLog: false }).then(() => null, (e) => e)
                //R18: rollupFiles給定fdTar時先清空, 目標為連結即reject, 不續行建置
                assertRefused(e, lk, tgt, lk, 'rollupFiles')
            })

            it(`genDocsDist: fdTar為掛載點型連結(${layout})即拋錯, 指向處內容與來源完好`, function() {
                let fdDist = path.resolve(fdTmp, 'm-dist')
                fs.mkdirSync(fdDist, { recursive: true })
                fs.writeFileSync(path.join(fdDist, 'a.js'), 'A')
                let { tgt, lk } = make()
                let r = throwsOf(() => genDocsDist({ fdDist, fdTar: lk, bLog: false }))
                //R24: 清空目標失敗為cleanFolder之WPT_CLEAN_FOLDER, 不跟進連結清空其內容
                assertRefused(r.e, lk, tgt, lk, 'genDocsDist')
                assert.strict.deepStrictEqual(listAll(fdDist), ['a.js'])
            })

        }

        for (let [label, lkName, sibName] of namedRows) {
            it(`cleanFolder: ${label}即拋錯, 他項內容不變`, function() {
                let { tgt, lk } = mkNamed(lkName, sibName)
                //前提: 兩者為不同之目錄項, 且連結之lstat為資料夾
                assert.strict.deepStrictEqual(fs.readdirSync(path.resolve(fdTmp)).sort(), [lkName, sibName].sort())
                assert.strict.ok(fs.lstatSync(lk).isDirectory() && !fs.lstatSync(lk).isSymbolicLink())
                for (let target of [lk, lk.toUpperCase()]) {
                    let r = throwsOf(() => cleanFolder(target))
                    //R18: 名稱比對只不分大小寫, 尾端點與空白照字面; 指向同層他項之連結即拒
                    assertRefused(r.e, target, tgt, lk, target)
                }
            })
        }

        it('名稱帶尾端點或空白之實體資料夾照常清空且不列舉', function() {
            for (let name of ['m-dot.', 'm-space ']) {
                let fd = path.resolve(fdTmp, name)
                fill(fd)
                let { r, calls } = withList(() => throwsOf(() => bc.cleanFolderStrict(okW, fd, { retries: 0 })))
                //R18: 實際位置之名稱與目標相同, 不列舉、不拒
                assert.strict.deepStrictEqual([r.thrown, calls], [false, []], `[${name}] ${r.e && msgOf(r.e)}`)
                cleanFolder(fd)
                assert.strict.deepStrictEqual(listAll(fd), [], `[${name}]`)
            }
        })

        it('實體資料夾清空前不列舉上層(含大小寫不同、尾端分隔字元之寫法, junction或掛載點型連結之下)', function() {
            let real = path.resolve(fdTmp, 'm-real')
            fs.mkdirSync(path.join(real, 'out'), { recursive: true })
            let viaJunction = path.resolve(fdTmp, 'm-junc')
            fs.symlinkSync(real, viaJunction, 'junction')
            links.push(viaJunction)
            let viaMount = path.resolve(fdTmp, 'm-mount')
            mk(real, viaMount)
            let fdPlain = path.resolve(fdTmp, 'm-Plain')
            fs.mkdirSync(fdPlain)
            for (let target of [fdPlain, fdPlain.toUpperCase(), fdPlain.toLowerCase(), `${fdPlain}${path.sep}`, path.join(viaJunction, 'out'), path.join(viaMount, 'out')]) {
                let { r, calls } = withList(() => throwsOf(() => bc.cleanFolderStrict(okW, target, { retries: 0 })))
                //R18: 實際位置之名稱與目標相同者(一般資料夾)不多任何列舉
                assert.strict.deepStrictEqual([r.thrown, calls], [false, []], `${target}: ${r.e && msgOf(r.e)}`)
            }
        })

        it('以8.3短檔名指定之實體資料夾: 名稱不同而列舉上層一次, 不誤拒', function() {
            let fd = path.resolve(fdTmp, 'm-longname-folder')
            fs.mkdirSync(fd)
            let short = shortNameOf(fd)
            if (short.toLowerCase() === 'm-longname-folder') {
                this.skip() //此磁碟區未產生8.3短檔名
            }
            let alias = path.resolve(fdTmp, short)
            assert.strict.deepStrictEqual(fs.realpathSync.native(alias).toLowerCase(), fd.toLowerCase())
            let { r, calls } = withList(() => throwsOf(() => bc.cleanFolderStrict(okW, alias, { retries: 0 })))
            //R18: 短檔名之實體資料夾名稱不同但上層無該名稱之連結項, 照常清空
            assert.strict.deepStrictEqual([r.thrown, calls], [false, [path.resolve(fdTmp)]], r.e && msgOf(r.e))
        })

        it('清空含掛載點型連結子項之實體資料夾: 只移除連結本身, 指向處內容完好', function() {
            let tgt = path.resolve(fdTmp, 'm-target')
            fill(tgt)
            let fd = path.resolve(fdTmp, 'm-folder')
            fs.mkdirSync(fd)
            fs.writeFileSync(path.join(fd, 'x.txt'), 'x')
            mk(tgt, path.join(fd, 'm-child'))
            let r = throwsOf(() => cleanFolder(fd))
            //R18: 資料夾內之連結只移除連結本身
            assert.strict.deepStrictEqual(r.thrown, false, r.e && msgOf(r.e))
            assert.strict.deepStrictEqual(fs.readdirSync(fd), [])
            assert.strict.deepStrictEqual(listAll(tgt), CONTENT)
        })

        it('不誤拒實體資料夾: 大小寫不同之寫法、一般junction或掛載點型連結之下之子資料夾', function() {
            let real = path.resolve(fdTmp, 'm-real')
            let viaJunction = path.resolve(fdTmp, 'm-junc')
            let viaMount = path.resolve(fdTmp, 'm-mount')
            fs.mkdirSync(path.join(real, 'out'), { recursive: true })
            fs.symlinkSync(real, viaJunction, 'junction')
            links.push(viaJunction)
            mk(real, viaMount)
            let fdPlain = path.resolve(fdTmp, 'm-Plain')
            fs.mkdirSync(fdPlain)
            for (let [label, target, folder] of [
                ['大寫', fdPlain.toUpperCase(), fdPlain],
                ['小寫', fdPlain.toLowerCase(), fdPlain],
                ['junction之下', path.join(viaJunction, 'out'), path.join(real, 'out')],
                ['掛載點型連結之下', path.join(viaMount, 'out'), path.join(real, 'out')],
            ]) {
                fs.writeFileSync(path.join(folder, 'old.txt'), 'o')
                let r = throwsOf(() => cleanFolder(target))
                //R18: 只拒目標本身為連結者; 上層為連結之實體資料夾照常清空
                assert.strict.deepStrictEqual(r.thrown, false, `${label}: ${r.e && msgOf(r.e)}`)
                assert.strict.deepStrictEqual(fs.readdirSync(folder), [], label)
            }
        })

    })

    describe('實際位置核對(內附wsemip之fsGetEntryKind; 以替身fs.realpathSync.native驗各形式, 與平台無關; 規則帳本R18)', function() {

        let realNative = fs.realpathSync.native
        let realLstat = fs.lstatSync

        //isRedirect: 令fs.lstatSync對fp回報為資料夾(掛載點型目錄連結之表現), 取得fsGetEntryKind是否判為連結; 判不出者拋其error
        let isRedirect = (fp) => {
            fs.lstatSync = (p, ...rest) => (p === fp ? { isSymbolicLink: () => false, isDirectory: () => true, isFile: () => false } : realLstat.call(fs, p, ...rest))
            try {
                let r = w.fsGetEntryKind(fp)
                if (r.error !== undefined) {
                    throw r.error
                }
                assert.strict.ok(r.success === 'link' || r.success === 'folder', `種類[${r.success}]`)
                return r.success === 'link'
            }
            finally {
                fs.lstatSync = realLstat
            }
        }
        let stub = (map) => {
            let calls = []
            fs.realpathSync.native = (p) => {
                calls.push(p)
                let v = map[p]
                if (v === undefined) {
                    throw Object.assign(new Error(`unexpected realpath ${p}`), { code: 'EUNEXPECTED', syscall: 'realpath' })
                }
                if (v instanceof Error) {
                    throw v
                }
                return v
            }
            return calls
        }

        let realList = fs.readdirSync
        //stubList: 以替身fs.readdirSync回傳指定之目錄項([名稱, 是否為連結])或拋指定之錯誤, 記錄呼叫之引數
        let stubList = (entries) => {
            let calls = []
            fs.readdirSync = (p, o) => {
                calls.push([p, o])
                if (entries instanceof Error) {
                    throw entries
                }
                return entries.map(([name, bLink]) => ({ name, isSymbolicLink: () => bLink }))
            }
            return calls
        }

        afterEach(function() {
            fs.realpathSync.native = realNative
            fs.readdirSync = realList
        })

        //rows: [名稱, 目標路徑, 目標之實際路徑, 上層路徑, 上層之實際路徑, 應判為實際位於他處]
        let rows = [
            ['實體資料夾', 'C:\\a\\b', 'C:\\a\\b', 'C:\\a', 'C:\\a', false],
            ['磁碟根下一層', 'D:\\x', 'D:\\x', 'D:\\', 'D:\\', false],
            ['上層經連結(兩者皆解至他處)', 'C:\\j\\out', 'C:\\real\\out', 'C:\\j', 'C:\\real', false],
            ['UNC分享根下一層(realpath之分享根不帶尾端分隔字元)', '\\\\srv\\share\\d', '\\\\srv\\share\\d', '\\\\srv\\share\\', '\\\\srv\\share', false],
            ['UNC較深層', '\\\\srv\\share\\d\\e', '\\\\srv\\share\\d\\e', '\\\\srv\\share\\d', '\\\\srv\\share\\d', false],
            ['指向他處', 'C:\\a\\lk', 'C:\\other\\t', 'C:\\a', 'C:\\a', true],
            ['指向他磁碟', 'C:\\a\\lk', 'D:\\a\\lk', 'C:\\a', 'C:\\a', true],
            ['UNC分享根下指向本機他處', '\\\\srv\\share\\lk', 'C:\\other\\t', '\\\\srv\\share\\', '\\\\srv\\share', true],
        ]
        for (let [name, fp, real, up, realUp, want] of rows) {
            it(`${name} → ${want}`, function() {
                stub({ [fp]: real, [up]: realUp })
                let listed = stubList([])
                //R18: 上層不同或名稱相同即定案, 不列舉
                assert.strict.deepStrictEqual([isRedirect(fp), listed], [want, []])
            })
        }

        //rowsName: 上層相同而名稱比對(只不分大小寫; 尾端點與空白照字面)不一時之補判; [名稱, 目標路徑, 目標之實際路徑, 列舉上層所得之項目(null表示不得列舉), 應判為實際位於他處]
        let rowsName = [
            ['同層他項, 目標名稱之項目為連結', 'C:\\p\\lk', 'C:\\p\\s', [['lk', true], ['s', false]], true],
            ['同層他項, 目標以大寫指定', 'C:\\p\\LK', 'C:\\p\\s', [['lk', true]], true],
            ['同層他項, 項目名稱為大寫', 'C:\\p\\lk', 'C:\\p\\s', [['LK', true]], true],
            ['連結t而他項t.', 'C:\\p\\t', 'C:\\p\\t.', [['t', true], ['t.', false]], true],
            ['連結t而他項「t 」', 'C:\\p\\t', 'C:\\p\\t ', [['t', true], ['t ', false]], true],
            ['連結t.而他項t', 'C:\\p\\t.', 'C:\\p\\t', [['t.', true], ['t', false]], true],
            ['連結「t 」而他項t', 'C:\\p\\t ', 'C:\\p\\t', [['t ', true], ['t', false]], true],
            ['目標帶尾端點而上層只有去尾端點之同名連結項', 'C:\\p\\lk.', 'C:\\p\\s', [['lk', true]], false],
            ['目標帶尾端空白而上層只有去尾端空白之同名連結項', 'C:\\p\\lk ', 'C:\\p\\s', [['lk', true]], false],
            ['上層項目帶尾端點而目標不帶', 'C:\\p\\lk', 'C:\\p\\s', [['lk.', true]], false],
            ['磁碟根下指向該磁碟根之連結', 'C:\\lk', 'C:\\', [['lk', true]], true],
            ['UNC分享根下指向同一分享根下他項', '\\\\srv\\share\\lk', '\\\\srv\\share\\s', [['lk', true]], true],
            ['名稱不同而目標名稱之項目非連結', 'C:\\p\\lk', 'C:\\p\\s', [['lk', false]], false],
            ['名稱不同而僅他名之項目為連結', 'C:\\p\\lk', 'C:\\p\\s', [['lk', false], ['s', true]], false],
            ['短檔名指定之實體資料夾(上層無該名稱之項目)', 'C:\\p\\LONGNA~1', 'C:\\p\\longname-folder', [['longname-folder', false], ['other', true]], false],
            ['僅大小寫不同(實體資料夾之大小寫寫法)', 'C:\\p\\FOLDER', 'C:\\p\\folder', null, false],
            ['僅大小寫不同之t與T(視為同名; 區分大小寫目錄之同層他項為已知限制)', 'C:\\p\\t', 'C:\\p\\T', null, false],
            ['尾端點寫法之目標而上層無該名稱之連結項', 'C:\\p\\folder.', 'C:\\p\\folder', [['folder', false], ['other', true]], false],
        ]
        for (let [name, fp, real, entries, want] of rowsName) {
            it(`上層相同: ${name} → ${want}`, function() {
                let up = path.win32.dirname(fp)
                stub({ [fp]: real, [up]: up })
                let listed = stubList(entries === null ? [] : entries)
                //R18: 僅名稱不同時列舉上層一次, 目標名稱之項目為連結才判為實際位於他處
                assert.strict.deepStrictEqual([isRedirect(fp), listed], [want, entries === null ? [] : [[up, { withFileTypes: true }]]])
            })
        }

        it('實際路徑非Windows形式(posix)者不核對回false, 且不取上層', function() {
            let calls = stub({ '/home/a/b': '/mnt/c/b' })
            let listed = stubList([])
            assert.strict.deepStrictEqual(isRedirect('/home/a/b'), false)
            assert.strict.deepStrictEqual([calls, listed], [['/home/a/b'], []])
        })

        //run: 以替身w執行cleanFolderStrict, 目標為真實資料夾
        let run = (fnNative) => {
            let fd = path.resolve(fdTmp, 'r-folder')
            fs.mkdirSync(fd, { recursive: true })
            let ncall = 0
            let w = {
                fsCleanFolder: () => {
                    ncall++
                    return { success: 'ok' }
                },
            }
            fs.realpathSync.native = (p) => (p === process.cwd() ? realNative(p) : fnNative(p, fd)) //cwd之實際位置(是否即cwd或其上層之判定)不注入
            let r = throwsOf(() => bc.cleanFolderStrict(w, fd, { retries: 0 }))
            fs.realpathSync.native = realNative
            return { ...r, fd, ncall }
        }
        let mkErr = (code) => Object.assign(new Error(`${code}: injected`), { code, syscall: 'realpath' })

        it('cleanFolderStrict: 目標仍存在而目標或上層之實際路徑取不到即拋帶WPT_CLEAN_FOLDER碼之Error(含code與cause), 不呼叫清空; 錯誤碼為ENOENT、ENOTDIR、EISDIR者一律為EINVAL', function() {
            //wsemi 1.9.128起: 此三碼對外代表不存在或種類不合, 與「目標仍存在」矛盾, 故改以EINVAL回報
            for (let [code, codeOut] of [['EPERM', 'EPERM'], ['EACCES', 'EACCES'], ['UNKNOWN', 'UNKNOWN'], ['EISDIR', 'EINVAL'], ['ENOTDIR', 'EINVAL'], ['ENOENT', 'EINVAL']]) {
                for (let at of ['target', 'parent']) {
                    let err = mkErr(code)
                    let r = run((p, fd) => {
                        if (at === 'target' || p !== fd) {
                            throw err
                        }
                        return 'C:\\injected\\r-folder'
                    })
                    //R19④: 訊息以絕對路徑與code組成, cause為wsemip回報之錯誤(只留code, 不含注入之原文); R18: 無法證明位於原處即不清空
                    assert.strict.ok(r.thrown, `${code}/${at}: 未拋錯`)
                    assert.strict.deepStrictEqual(r.e.code, 'WPT_CLEAN_FOLDER', `${code}/${at}`)
                    assert.strict.deepStrictEqual(r.e.message, `can not clean folder[${r.fd}]: code[${codeOut}]`, `${code}/${at}`)
                    assert.strict.ok(r.e.cause instanceof Error && r.e.cause.code === codeOut, `${code}/${at}: cause`)
                    assert.strict.deepStrictEqual(r.ncall, 0, `${code}/${at}: 仍呼叫清空`)
                }
            }
        })

        it('cleanFolderStrict: 目標為檔案不取實際路徑, 照舊由清空步驟回報', function() {
            let fp = path.resolve(fdTmp, 'r-file.txt')
            fs.writeFileSync(fp, 'x')
            let calls = []
            fs.realpathSync.native = (p) => {
                if (p === process.cwd()) {
                    return realNative(p)
                }
                calls.push(p)
                throw mkErr('EPERM')
            }
            let w = { fsCleanFolder: () => ({ error: 'input path is not a folder' }) }
            let r = throwsOf(() => bc.cleanFolderStrict(w, fp, { retries: 0 }))
            //R18: 實際位置之核對只及於lstat判為資料夾者; 檔案目標之拒絕訊息不變
            assert.strict.deepStrictEqual([r.thrown && r.e.message, calls], [`can not clean folder[${fp}]: input path is not a folder`, []])
            assert.strict.deepStrictEqual(fs.readFileSync(fp, 'utf8'), 'x')
        })

        it('cleanFolderStrict: 取實際路徑時目標已被移除(ENOENT)照常續行清空', function() {
            let r = run((p, fd) => {
                fs.rmSync(fd, { recursive: true, force: true }) //並發: 判定途中被他方移除
                throw mkErr('ENOENT')
            })
            //R18: 並發時項目已被他方移除屬暫時性, 照常清空(不存在則建立)
            assert.strict.deepStrictEqual(r.thrown, false, r.e && msgOf(r.e))
            assert.strict.deepStrictEqual(r.ncall, 1)
        })

        it('cleanFolderStrict: 判為實際位於他處即拋固定訊息, 不呼叫清空', function() {
            let r = run((p, fd) => (p === fd ? 'C:\\injected\\elsewhere\\t' : 'C:\\injected\\here'))
            assert.strict.ok(r.thrown, '未拋錯')
            assert.strict.deepStrictEqual(r.e.code, 'WPT_CLEAN_FOLDER')
            assert.strict.deepStrictEqual(r.e.message, `can not clean folder[${r.fd}]: target is a symbolic link or junction, not a folder`)
            assert.strict.deepStrictEqual(r.ncall, 0)
        })

        //runSame: 目標之實際位置為同一上層內名稱不同之項目(走補判), fnList為列舉上層之替身結果
        //  gone為true者於列舉時先移除目標(並發: 判定途中被他方移除)
        let runSame = (entries, { gone = false } = {}) => {
            stubList(entries)
            if (gone) {
                let stub = fs.readdirSync
                fs.readdirSync = (...args) => {
                    fs.rmdirSync(path.resolve(fdTmp, 'r-folder'))
                    return stub(...args)
                }
            }
            let r = run((p, fd) => (p === fd ? 'C:\\injected\\here\\other-name' : 'C:\\injected\\here'))
            fs.readdirSync = realList
            return r
        }

        it('cleanFolderStrict: 補判時目標仍存在而列舉上層失敗即拋帶WPT_CLEAN_FOLDER碼之Error(含code與cause), 不呼叫清空; 錯誤碼為ENOENT、ENOTDIR、EISDIR者一律為EINVAL', function() {
            for (let [code, codeOut] of [['EPERM', 'EPERM'], ['EACCES', 'EACCES'], ['UNKNOWN', 'UNKNOWN'], ['ENOTDIR', 'EINVAL'], ['EISDIR', 'EINVAL'], ['ENOENT', 'EINVAL']]) {
                let err = Object.assign(new Error(`${code}: injected`), { code, syscall: 'scandir' })
                let r = runSame(err)
                //R19④: 訊息以絕對路徑與code組成, cause為wsemip回報之錯誤; R18: 無法證明不是連結即不清空
                assert.strict.ok(r.thrown, `${code}: 未拋錯`)
                assert.strict.deepStrictEqual([r.e.code, r.e.message, r.ncall], ['WPT_CLEAN_FOLDER', `can not clean folder[${r.fd}]: code[${codeOut}]`, 0], code)
                assert.strict.ok(r.e.cause instanceof Error && r.e.cause.code === codeOut, `${code}: cause`)
            }
        })

        it('cleanFolderStrict: 補判時上層已被移除(ENOENT)照常續行; 目標名稱之項目為連結即拒, 非連結即清空', function() {
            let r1 = runSame(Object.assign(new Error('ENOENT: injected'), { code: 'ENOENT', syscall: 'scandir' }), { gone: true })
            assert.strict.deepStrictEqual([r1.thrown, r1.ncall], [false, 1], r1.e && msgOf(r1.e))
            let r2 = runSame([['r-folder', true]])
            assert.strict.deepStrictEqual([r2.thrown && r2.e.message, r2.ncall], [`can not clean folder[${r2.fd}]: target is a symbolic link or junction, not a folder`, 0])
            let r3 = runSame([['r-folder', false]])
            assert.strict.deepStrictEqual([r3.thrown, r3.ncall], [false, 1], r3.e && msgOf(r3.e))
        })

    })

})
