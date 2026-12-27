import path from 'path'
import fs from 'fs'
import vm from 'vm'
import assert from 'assert'
import w from '../src/wsemip.umd.js'
import { cleanFolderStrict } from '../src/buildCheck.mjs'
import getFiles from '../src/getFiles.mjs'


//本檔守的是「本套件對內附wsemip(src/wsemip.umd.js)之依賴」, 站點全集與逐站判定見規則帳本R18〈wsemip版本敏感站點〉;
//升級內附之wsemip時, 本檔紅燈處即為須逐站重新評估之處(wsemip 1.9.16→1.9.17之評估見帳本破壞性變更紀錄)

let msgOf = (e) => String((e && e.message) || e)

let mkErr = (code, msg) => {
    let e = new Error(msg || `${code}: simulated`)
    e.code = code
    return e
}

//mkW: 假之w, fsCleanFolder依序執行steps(每步為{ ret }或{ throw }, 用盡後重複最後一步), calls記錄呼叫次數
let mkW = (steps) => {
    let o = { calls: 0 }
    o.fsCleanFolder = () => {
        let s = steps[Math.min(o.calls, steps.length - 1)]
        o.calls += 1
        if ('throw' in s) {
            throw s.throw
        }
        return s.ret
    }
    return o
}

//strictOf: 執行cleanFolderStrict, 回傳{ ok, v, e, calls }
let strictOf = (steps, fd) => {
    let ww = mkW(steps)
    try {
        let v = cleanFolderStrict(ww, fd, { retries: 2, delay: 1 })
        return { ok: true, v, calls: ww.calls }
    }
    catch (e) {
        return { ok: false, e, calls: ww.calls }
    }
}

//withLstatFail: 於fn執行期間令fs.lstatSync對target拋出指定code之錯誤(同步執行, 結束必還原), 模擬競態或權限錯誤
let withLstatFail = (target, code, fn) => {
    let real = fs.lstatSync
    let abs = path.resolve(target)
    fs.lstatSync = function(p, ...rest) {
        if (typeof p === 'string' && path.resolve(p) === abs) {
            throw mkErr(code, `${code}: injected, lstat '${p}'`)
        }
        return real.call(fs, p, ...rest)
    }
    try {
        return fn()
    }
    finally {
        fs.lstatSync = real
    }
}


describe('內附wsemip之契約守門(規則帳本R18、wsemip版本敏感站點)', function() {

    let fdTmp = './test/_tmp/wsemipContract'
    let fdTarget = `${fdTmp}/target`

    beforeEach(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdTarget, { recursive: true })
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    describe('buildCheck.mjs cleanFolderStrict對w.fsCleanFolder之判定(站點:buildCheck.mjs之w.fsCleanFolder呼叫)', function() {

        let fd = `${fdTmp}/to-clean`
        //兩種錯誤形狀: 回傳{ error }(1.9.17起前置檢查亦如此)、直接拋出(1.9.16之前置檢查)
        let shapes = [
            ['回傳{ error }', (e) => ({ ret: { error: e } })],
            ['直接拋出', (e) => ({ throw: e })],
        ]

        for (let [nm, mk] of shapes) {

            it(`${nm}: 暫時性錯誤(EBUSY、EPERM、ENOTEMPTY、ENOENT)重試後成功`, function() {
                for (let code of ['EBUSY', 'EPERM', 'ENOTEMPTY', 'ENOENT']) {
                    let r = strictOf([mk(mkErr(code)), mk(mkErr(code)), { ret: { success: 'done' } }], fd)
                    //R18①: 以EBUSY、EPERM、ENOTEMPTY、ENOENT重試(共11次嘗試), 成功回傳{ success }
                    assert.strict.deepStrictEqual(r.ok, true, `code[${code}]: ${msgOf(r.e)}`)
                    assert.strict.deepStrictEqual(r.v, { success: 'done' })
                    assert.strict.deepStrictEqual(r.calls, 3, `code[${code}]`)
                }
            })

            it(`${nm}: 暫時性錯誤持續 → 重試耗盡後拋「can not clean folder[絕對路徑]: code[…] attempts[…]」且cause為原錯誤`, function() {
                let err = mkErr('EBUSY', 'EBUSY: resource busy')
                let r = strictOf([mk(err)], fd)
                //R18①、R19④: 最終拋can not clean folder[<絕對路徑>]: code[<code>] attempts[<次數>](不引用Node之message), cause為原錯誤; retries=2即共3次嘗試
                assert.strict.deepStrictEqual(r.ok, false)
                assert.strict.deepStrictEqual(r.calls, 3)
                assert.strict.deepStrictEqual(msgOf(r.e), `can not clean folder[${path.resolve(fd)}]: code[EBUSY] attempts[3]`)
                assert.strict.deepStrictEqual(r.e.cause, err)
            })

            it(`${nm}: 其他錯誤(EACCES、EIO)不重試, 立即拋錯`, function() {
                for (let code of ['EACCES', 'EIO']) {
                    let err = mkErr(code, `${code}: denied`)
                    let r = strictOf([mk(err)], fd)
                    //R18①: 其他錯誤不重試(EACCES等權限錯誤不重試)
                    assert.strict.deepStrictEqual(r.ok, false, code)
                    assert.strict.deepStrictEqual(r.calls, 1, code)
                    assert.strict.deepStrictEqual(msgOf(r.e), `can not clean folder[${path.resolve(fd)}]: code[${code}] attempts[1]`)
                    assert.strict.deepStrictEqual(r.e.cause, err)
                }
            })
        }

        it('回傳{ error: 說明字串 }(如目標非資料夾)不重試, 訊息帶該字串', function() {
            let r = strictOf([{ ret: { error: 'input path is not a folder' } }], fd)
            //R18①: 非success之回傳依錯誤碼處置, 無code之字串不重試
            assert.strict.deepStrictEqual(r.ok, false)
            assert.strict.deepStrictEqual(r.calls, 1)
            assert.strict.deepStrictEqual(msgOf(r.e), `can not clean folder[${path.resolve(fd)}]: input path is not a folder`)
            assert.strict.deepStrictEqual(r.e.cause, 'input path is not a folder')
        })

        it('以帶code之固定訊息(invalid <參數>: …)回報狀態不合者: 訊息帶該文字而不寫成code, 不重試, cause為原錯誤', function() {
            let err = mkErr('ENOTDIR', 'invalid fd: must be a folder or not exist')
            for (let [nm, mk] of shapes) {
                let r = strictOf([mk(err)], fd)
                //R19④: wsemi自撰文字(無路徑)為can not clean folder[<絕對路徑>]: <文字>, 與以字串回報者同; R18①: 非暫時性之碼不重試
                assert.strict.deepStrictEqual([r.ok, r.calls, msgOf(r.e)], [false, 1, `can not clean folder[${path.resolve(fd)}]: invalid fd: must be a folder or not exist`], nm)
                assert.strict.ok(r.e.cause === err, nm)
            }
        })

        it('其餘帶code之Error只寫code, 不引用其message(Node原生錯誤之文字含路徑); 起首相似而不合「invalid <參數>: 」者亦同', function() {
            for (let msg of [
                `ENOTDIR: not a directory, lstat 'C:\\secret-dir\\a'`,
                `invalid C:\\secret-dir\\a: must be a folder`,
                `invalid the folder secret-dir: must be a folder`,
                `x invalid fd: secret-dir`,
                `invalid fd:secret-dir`,
                'operation failed (code ENOTDIR)',
            ]) {
                let r = strictOf([{ ret: { error: mkErr('ENOTDIR', msg) } }], fd)
                //R19④: 不引用Node fs錯誤之message與path
                assert.strict.deepStrictEqual([r.ok, r.calls, msgOf(r.e)], [false, 1, `can not clean folder[${path.resolve(fd)}]: code[ENOTDIR] attempts[1]`], msg)
            }
        })
    })

    describe('w.fsCleanFolder(內附wsemip之實際行為)', function() {

        it('不存在則建立並回傳{ success }; 清空後資料夾存在且為空', function() {
            let fd = `${fdTmp}/new/deep`
            let r = w.fsCleanFolder(fd)
            //R18①: 清空資料夾(不存在則建立), 成功回傳{ success }
            assert.strict.ok(typeof r.success === 'string' && r.success.length > 0, JSON.stringify(r))
            assert.strict.deepStrictEqual(r.error, undefined)
            assert.strict.deepStrictEqual(fs.readdirSync(fd), [])
        })

        it('目標為檔案 → 回傳{ error }, error為code為ENOTDIR之Error(wsemip 1.9.123以前為說明字串), 不拋錯、不動檔案', function() {
            let fp = `${fdTmp}/f.txt`
            fs.writeFileSync(fp, 'x')
            let r = w.fsCleanFolder(fp)
            //R18①: 目標為檔案即失敗(由cleanFolderStrict轉為拋錯); 失敗一律回傳{ error }且error為truthy
            assert.strict.deepStrictEqual([r.error instanceof Error, r.error.code, r.error.message], [true, 'ENOTDIR', 'invalid fd: must be a folder or not exist'])
            assert.strict.deepStrictEqual(r.success, undefined)
            assert.strict.deepStrictEqual(fs.readFileSync(fp, 'utf8'), 'x')
        })

        it('上層為檔案(無法建立) → 回傳{ error }, error為保有字串code之Error物件(cleanFolderStrict依code分流)', function() {
            let fp = `${fdTmp}/f2.txt`
            fs.writeFileSync(fp, 'x')
            let r = w.fsCleanFolder(`${fp}/sub`)
            //R18①: 依錯誤碼處置, 故系統錯誤須以保有code之Error物件回傳(不可被轉為字串而失去code)
            assert.strict.ok(r.error instanceof Error, JSON.stringify(r))
            assert.strict.ok(typeof r.error.code === 'string' && r.error.code.length > 0, `code[${r.error.code}]`)
        })

        it('前置檢查(lstat)失敗 → 不同步拋出, 回傳{ error }且資料夾內容不動(wsemip 1.9.128起為帶該code之Error, 1.9.123為說明字串, 1.9.16為同步拋出)', function() {
            let fd = `${fdTmp}/existing`
            fs.mkdirSync(fd)
            fs.writeFileSync(`${fd}/keep.txt`, 'KEEP')
            for (let code of ['EBUSY', 'EACCES']) {
                let r = null
                let thrown = null
                try {
                    r = withLstatFail(fd, code, () => w.fsCleanFolder(fd))
                }
                catch (e) {
                    thrown = e
                }
                //R18①: 清空前之檢查亦以{ error }回報並保有code(cleanFolderStrict依code決定是否重試), 判不出者不清空
                assert.strict.deepStrictEqual(thrown, null, `code[${code}] 同步拋出: ${msgOf(thrown)}`)
                assert.strict.deepStrictEqual([r.success, r.error instanceof Error, r.error.code, r.error.message], [undefined, true, code, `operation failed (code ${code})`])
                assert.strict.deepStrictEqual(fs.readdirSync(fd), ['keep.txt'])
            }
        })
    })

    describe('w.fsCreateFolder(站點:rollupFile.mjs fdTar建立、rollupVueToHtml.mjs fdTar建立; 兩處皆不取用回傳值, 失敗改由後續檢查判定)', function() {

        it('不存在則建立(含多層)並回傳{ success }; 已存在之資料夾亦為success', function() {
            let fd = `${fdTmp}/a/b/c`
            let r1 = w.fsCreateFolder(fd)
            //R14: fdTar給定即為寫檔模式, 資料夾不存在則建立
            assert.strict.ok(typeof r1.success === 'string', JSON.stringify(r1))
            assert.strict.deepStrictEqual(fs.statSync(fd).isDirectory(), true)
            let r2 = w.fsCreateFolder(fd)
            assert.strict.ok(typeof r2.success === 'string', JSON.stringify(r2))
        })

        it('目標為檔案或上層為檔案 → 回傳{ error }不拋錯(rollupFile.mjs註解:失敗時不拋錯, 由fsIsFolder判定)', function() {
            let fp = `${fdTmp}/f3.txt`
            fs.writeFileSync(fp, 'x')
            for (let target of [fp, `${fp}/sub`]) {
                let r = null
                let thrown = null
                try {
                    r = w.fsCreateFolder(target)
                }
                catch (e) {
                    thrown = e
                }
                //R14: fdTar為檔案或無法建立 → 由下方fsIsFolder檢查reject, 故此處須不拋錯且回傳error
                assert.strict.deepStrictEqual(thrown, null, `target[${target}] 同步拋出: ${msgOf(thrown)}`)
                assert.strict.ok(r.error, JSON.stringify(r))
                assert.strict.deepStrictEqual(w.fsIsFolder(target), false)
            }
        })

        it('前置檢查(lstat)失敗 → 不同步拋出, 回傳{ error }(wsemip 1.9.17起; 1.9.16為同步拋出)', function() {
            let fd = `${fdTmp}/existing2`
            fs.mkdirSync(fd)
            let r = null
            let thrown = null
            try {
                r = withLstatFail(fd, 'EACCES', () => w.fsCreateFolder(fd))
            }
            catch (e) {
                thrown = e
            }
            //R14: 同上, 此處之註解「失敗時不拋錯(回傳error物件)」於前置檢查失敗時亦須成立(兩站皆不取用error之內容)
            assert.strict.deepStrictEqual(thrown, null, `同步拋出: ${msgOf(thrown)}`)
            assert.strict.deepStrictEqual([r.success, r.error instanceof Error, r.error.code, r.error.message], [undefined, true, 'EACCES', 'operation failed (code EACCES)'])
        })
    })

    describe('getFiles.mjs之w.fsGetFilesInFolder(站點: src/getFiles.mjs; wsemip 1.9.80起第2參數為opt, 未給opt.levelLimit即窮舉全部, 本站須明給{ levelLimit: 1 }以保持只取第1層)', function() {

        //夾具: 各層之檔名逐一相異, 且每層之檔數不同(第1層2檔、第2層3檔、第3層1檔), 使「多取一層」「不限層」「取錯層」皆得出不同之檔名集合
        let mkTree = (fd) => {
            fs.mkdirSync(`${fd}/sub1/deep`, { recursive: true })
            fs.mkdirSync(`${fd}/sub2`, { recursive: true })
            fs.mkdirSync(`${fd}/emptydir`, { recursive: true })
            fs.writeFileSync(`${fd}/a1.txt`, 'a1')
            fs.writeFileSync(`${fd}/b1.txt`, 'b1')
            fs.writeFileSync(`${fd}/sub1/c2.txt`, 'c2')
            fs.writeFileSync(`${fd}/sub1/d2.txt`, 'd2')
            fs.writeFileSync(`${fd}/sub2/f2.txt`, 'f2')
            fs.writeFileSync(`${fd}/sub1/deep/e3.txt`, 'e3')
        }
        let lvNm = (items) => items.map((v) => `${v.level}:${v.name}`).sort()

        it('getFiles: 資料夾含子資料夾內之檔時, 只回第1層之檔名(不含第2層以下)', function() {
            let fd = `${fdTmp}/gf`
            mkTree(fd)
            //getFiles註解: 給各專案處理使用, 回傳檔名陣列(只第一層); 帳本R18站點src/getFiles.mjs: 省略第2參數者改{ levelLimit: 1 }以保持行為
            assert.strict.deepStrictEqual(getFiles(fd).sort(), ['a1.txt', 'b1.txt'])
        })

        it('getFiles: 第1層無檔而子資料夾內有檔 → 回空陣列', function() {
            let fd = `${fdTmp}/gf-onlysub`
            fs.mkdirSync(`${fd}/sub`, { recursive: true })
            fs.writeFileSync(`${fd}/sub/only2.txt`, 'x')
            assert.strict.deepStrictEqual(getFiles(fd), [])
        })

        it('getFiles: 目標非資料夾(檔案、不存在)同步拋出Error, 訊息為wsemip之固定說明字串', function() {
            let fd = `${fdTmp}/gf-err`
            fs.mkdirSync(fd, { recursive: true })
            fs.writeFileSync(`${fd}/a.txt`, 'a')
            for (let target of [`${fd}/a.txt`, `${fd}/nope`]) {
                let r = null
                try {
                    getFiles(target)
                }
                catch (e) {
                    r = e
                }
                //wsemip 1.9.80: fd無效(含不存在、為檔案)同步拋'invalid fd: must be an existing folder'(1.9.18為'fd[<路徑>] is not a folder', 帶輸入路徑)
                assert.strict.ok(r instanceof Error && r.message === 'invalid fd: must be an existing folder', msgOf(r))
            }
        })

        it('w.fsGetFilesInFolder(fd, { levelLimit: n }): opt.levelLimit為有效正整數才限層, 回傳項目帶level、path、name', function() {
            let fd = `${fdTmp}/gf-w`
            mkTree(fd)
            //本套件依賴之契約: { levelLimit: 1 }只第1層; { levelLimit: 2 }至第2層(1.9.79以前之bundle忽略opt.levelLimit而恆取1層, 故此條同時守住「bundle已換為opt版」)
            assert.strict.deepStrictEqual(lvNm(w.fsGetFilesInFolder(fd, { levelLimit: 1 })), ['1:a1.txt', '1:b1.txt'])
            assert.strict.deepStrictEqual(lvNm(w.fsGetFilesInFolder(fd, { levelLimit: 2 })), ['1:a1.txt', '1:b1.txt', '2:c2.txt', '2:d2.txt', '2:f2.txt'])
            let items = w.fsGetFilesInFolder(fd, { levelLimit: 1 })
            assert.strict.ok(items.every((v) => typeof v.path === 'string' && path.basename(v.path) === v.name && v.level === 1))
        })

        it('w.fsGetFilesInFolder(fd): 未給opt即窮舉全部層(本套件不得省略第2參數之原因); 第2參數為數字(舊寫法)拋invalid opt: must be an object', function() {
            let fd = `${fdTmp}/gf-w2`
            mkTree(fd)
            //刻意之舊形呼叫2處(本行省略第2參數、下方傳數字1): 用以證明內附bundle之新語意, 非遷移對象(帳本R18〈列舉函數第2參數〉之盤點將此2處列為測試內刻意站點)
            assert.strict.deepStrictEqual(lvNm(w.fsGetFilesInFolder(fd)), ['1:a1.txt', '1:b1.txt', '2:c2.txt', '2:d2.txt', '2:f2.txt', '3:e3.txt'])
            assert.strict.deepStrictEqual(lvNm(w.fsGetFilesInFolder(fd, {})), ['1:a1.txt', '1:b1.txt', '2:c2.txt', '2:d2.txt', '2:f2.txt', '3:e3.txt'])
            let r = null
            try {
                w.fsGetFilesInFolder(fd, 1)
            }
            catch (e) {
                r = e
            }
            assert.strict.ok(r instanceof Error && r.message === 'invalid opt: must be an object', msgOf(r))
        })
    })

    describe('內附四個bundle之版本(規則帳本R18: wsemip、wpf、wpf_pmSeries、wpf_evEmit須同版; 不同版即須於帳本說明)', function() {

        it('src/wsemip.umd.js、src/wpf.umd.js、src/wpf_pmSeries.umd.js、src/wpf_evEmit.umd.js之banner版本一致', function() {
            //wsemi之同一輪發布會同時重產wsemip(toolfp/dist)與wpf、wpf_pmSeries、wpf_evEmit(toolparfor/dist); 升wsemip而漏看wpf曾使wpf落後一整輪(帳本R18)
            let vers = {}
            for (let nm of ['wsemip', 'wpf', 'wpf_pmSeries', 'wpf_evEmit']) {
                let head = fs.readFileSync(`./src/${nm}.umd.js`, 'utf8').slice(0, 300)
                let m = head.match(new RegExp(`^/\\*!\\s*\\r?\\n \\* ${nm} v(\\d+\\.\\d+\\.\\d+)`))
                assert.strict.ok(m, `${nm}.umd.js開頭無版本banner: ${JSON.stringify(head.slice(0, 80))}`)
                vers[nm] = m[1]
            }
            assert.strict.deepStrictEqual(new Set(Object.values(vers)).size, 1, `四個內附bundle版本不一致: ${JSON.stringify(vers)}`)
        })
    })

    describe('rollupFiles.mjs之w.pmSeries與w.isestr', function() {

        it('pmSeries: 依序執行、結果依序、任一reject即以原值reject且不再執行後續', async function() {
            let log = []
            let fun = async (x) => {
                log.push(x)
                await new Promise((resolve) => setTimeout(resolve, 5))
                return `${x}!`
            }
            //R9: rollupFiles以pmSeries循序產製, 建置錯誤原樣往外拋(呼叫端才能中止後續產製)
            assert.strict.deepStrictEqual(await w.pmSeries(['a', 'b', 'c'], fun), ['a!', 'b!', 'c!'])
            assert.strict.deepStrictEqual(log, ['a', 'b', 'c'])
            log = []
            let err = new Error('stop at b')
            let rej = await w.pmSeries(['a', 'b', 'c'], (x) => {
                log.push(x)
                return x === 'b' ? Promise.reject(err) : x
            }).then(() => null, (e) => e)
            assert.strict.deepStrictEqual(rej, err)
            assert.strict.deepStrictEqual(log, ['a', 'b'])
        })

        it('isestr: 非空字串為true; 空字串與非字串為false(各產製API以之判定opt之字串選項)', function() {
            //R14/R15: opt.fdTar、fpSrc、name等字串選項「給了才生效」, 空字串視同未給
            for (let v of ['a', ' ', 'abc', './x']) {
                assert.strict.deepStrictEqual(w.isestr(v), true, JSON.stringify(v))
            }
            for (let v of ['', null, undefined, 0, 1, true, [], ['a'], {}, { a: 1 }, () => 'a']) {
                assert.strict.deepStrictEqual(w.isestr(v), false, String(v))
            }
        })
    })

    describe('取代自寫版之函數(wsemip 1.9.123起改用; 站點: wptCommon、docsCommon、buildCheck、genDocsDist、rollupWorkerCore)', function() {

        it('isPlainObj: 原型為Object.prototype或null者為true(含他realm); 陣列、函數、類別實例、Map、Date、原始值為false', function() {
            //R27: opt.replace須為一般物件
            for (let v of [{}, { a: 1 }, Object.create(null), vm.runInNewContext('({ a: 1 })')]) {
                assert.strict.deepStrictEqual(w.isPlainObj(v), true)
            }
            for (let v of [null, undefined, [], () => 1, new (class A {})(), new Map(), new Date(0), 'a', 1, true, Object.create({ a: 1 })]) {
                assert.strict.deepStrictEqual(w.isPlainObj(v), false, String(v))
            }
        })

        it('getOptReader: opt欄分四態; read、status只及於自有屬性且每鍵只取一次, 讀取拋錯不外拋; 只用read、status、opt、debug者不輸出至主控台', function() {
            //R33: 各入口以之讀取opt(V4、V11)
            let revoked = Proxy.revocable({}, {})
            revoked.revoke()
            let lines = []
            let real = { log: console.log, warn: console.warn, error: console.error }
            for (let k of Object.keys(real)) {
                console[k] = (...a) => lines.push([k, ...a])
            }
            try {
                assert.strict.deepStrictEqual([undefined, null, {}, [], 'x', new Map(), revoked.proxy].map((v) => w.getOptReader('t', v).opt), ['absent', 'absent', 'object', 'invalid', 'invalid', 'invalid', 'unreadable'])
                let n = 0
                let o = {
                    get a() {
                        n++
                        return n
                    },
                    get b() {
                        throw new Error('x')
                    },
                    c: null,
                    debug: true,
                }
                let rd = w.getOptReader('t', o)
                assert.strict.deepStrictEqual([rd.read('a'), rd.read('a'), rd.status('a'), n], [1, 1, 'given', 1])
                assert.strict.deepStrictEqual(['b', 'c', 'zz', 'toString'].map((k) => rd.status(k)), ['unreadable', 'absent', 'absent', 'absent'])
                assert.strict.deepStrictEqual([rd.read('toString'), rd.debug], [undefined, true])
            }
            finally {
                Object.assign(console, real)
            }
            assert.strict.deepStrictEqual(lines, [])
        })

        it('getClearPathName(s, { sep: \'/\' }).path: 分隔字元轉為/, 不解析..與開頭之./', function() {
            //R21: toPosix
            let p = (s) => w.getClearPathName(s, { sep: '/' }).path
            assert.strict.deepStrictEqual(['a', 'a/b.js', '../a/b.js', '../../dist/a.min.js', '開源/a b.js'].map((s) => p(s.split('/').join(path.sep))), ['a', 'a/b.js', '../a/b.js', '../../dist/a.min.js', '開源/a b.js'])
        })

        it('isPathInside(基準, 路徑, { includeSelf }): 含本身與否由選項決定; 名稱以..起首之子項在內', function() {
            //R26: isInside之引數次序為(路徑, 基準), 與本函數相反
            let base = path.resolve(fdTmp, 'base')
            assert.strict.deepStrictEqual([w.isPathInside(base, base, { includeSelf: true }), w.isPathInside(base, base)], [true, false])
            assert.strict.deepStrictEqual([path.join(base, 'a'), path.join(base, '..foo'), path.resolve(base, '..'), `${base}-x`].map((c) => w.isPathInside(base, c, { includeSelf: true })), [true, true, false, false])
        })

        it('fsTreeFolder(fd, { useLinkKind, useLinkKindUnknown }): 列出全部層, 連結標示linkKind且不走入; 起點為連結者拋錯', function() {
            //R21/R24: walk以linkKind略過連結, 起點為連結時先取實際位置
            let fd = `${fdTmp}/tree`
            for (let rel of ['a/b/c.txt', 'z.txt']) {
                fs.mkdirSync(path.dirname(`${fd}/${rel}`), { recursive: true })
                fs.writeFileSync(`${fd}/${rel}`, 'x')
            }
            fs.mkdirSync(`${fdTmp}/outside`)
            fs.writeFileSync(`${fdTmp}/outside/o.txt`, 'x')
            fs.symlinkSync(path.resolve(fdTmp, 'outside'), `${fd}/lnk`, 'junction')
            let r = w.fsTreeFolder(fd, { useLinkKind: true, useLinkKindUnknown: true }).map((v) => [path.relative(fd, v.path).split(path.sep).join('/'), v.isFolder, v.linkKind])
            assert.strict.deepStrictEqual(r.sort(), [['a', true, 'none'], ['a/b', true, 'none'], ['a/b/c.txt', false, 'none'], ['lnk', true, 'folder'], ['z.txt', false, 'none']])
            assert.strict.throws(() => w.fsTreeFolder(`${fd}/lnk`, { useLinkKind: true }), /invalid fd: must be an existing folder/)
            fs.unlinkSync(`${fd}/lnk`)
        })

        it('fsCopyFile: 自動建立上層, 位元組原樣; 失敗不拋錯而回{ error }(系統錯誤與來源不存在皆為帶code之Error)', function() {
            //R21/R24: docsCommon之copyFile把error轉為帶碼之Error
            let buf = Buffer.from([0, 255, 13, 10, 128])
            fs.writeFileSync(`${fdTmp}/src.bin`, buf)
            let r = w.fsCopyFile(`${fdTmp}/src.bin`, `${fdTmp}/x/y/tar.bin`)
            assert.strict.deepStrictEqual([typeof r.success, r.error], ['string', undefined])
            assert.strict.ok(fs.readFileSync(`${fdTmp}/x/y/tar.bin`).equals(buf))
            let e1 = w.fsCopyFile(`${fdTmp}/src.bin`, `${fdTmp}/src.bin/sub/t.bin`).error
            assert.strict.ok(e1 instanceof Error && typeof e1.code === 'string', String(e1))
            let e2 = w.fsCopyFile(`${fdTmp}/none.bin`, `${fdTmp}/t.bin`).error
            assert.strict.deepStrictEqual([e2 instanceof Error, e2.code, e2.message], [true, 'ENOENT', 'invalid fpSrc: must be an existing file'])
        })

        it('fsGetEntryKind: { success: folder|file|link|none }; 判不出者回{ error }(保有code), 不歸為他種', function() {
            //R18①: 清空前之連結判定
            let fd = `${fdTmp}/kind`
            fs.mkdirSync(`${fd}/d`, { recursive: true })
            fs.writeFileSync(`${fd}/f.txt`, 'x')
            fs.symlinkSync(path.resolve(fd, 'd'), `${fd}/lnk`, 'junction')
            assert.strict.deepStrictEqual(['d', 'f.txt', 'lnk', 'zz'].map((n) => w.fsGetEntryKind(path.resolve(fd, n))), [{ success: 'folder' }, { success: 'file' }, { success: 'link' }, { success: 'none' }])
            fs.unlinkSync(`${fd}/lnk`)
            let r = withLstatFail(`${fd}/d`, 'EACCES', () => w.fsGetEntryKind(path.resolve(fd, 'd')))
            assert.strict.ok(r.success === undefined && r.error instanceof Error && r.error.code === 'EACCES', JSON.stringify(r))
        })

        it('fsRealPath: 既有者為實際位置, 不存在者以最深之既存上層接回其餘段; 取不到回null', function() {
            //R24: 重疊判定以實際位置再判一次, null即拒絕
            let fd = path.resolve(fdTmp, 'real')
            fs.mkdirSync(`${fd}/d`, { recursive: true })
            fs.symlinkSync(path.join(fd, 'd'), `${fd}/lnk`, 'junction')
            let base = fs.realpathSync.native(fd)
            assert.strict.deepStrictEqual([w.fsRealPath(path.join(fd, 'lnk')), w.fsRealPath(path.join(fd, 'lnk', 'no', 'x'))], [path.join(base, 'd'), path.join(base, 'd', 'no', 'x')])
            fs.unlinkSync(`${fd}/lnk`)
            assert.strict.deepStrictEqual(w.fsRealPath(''), null)
        })

        it('delay(ms, { useSync: true }): 同步等待至少該時間後返回', function() {
            //R18②: cleanFolderStrict之重試間隔(呼叫端為同步API)
            let t0 = process.hrtime.bigint()
            w.delay(60, { useSync: true })
            let ms = Number(process.hrtime.bigint() - t0) / 1e6
            assert.strict.ok(ms >= 55, `只等待${ms}ms`)
        })

        it('str2b64: 等同Buffer之utf8轉base64(含非ASCII、NUL、換行與大型字串); 無法轉換(落單之代理字元)回空字串', function() {
            //R7: inner程式碼轉base64; 空字串由rollupWorkerCore拒絕
            for (let s of ['a', '中文😀\0\r\n`$\\', 'x'.repeat(3) + '界'.repeat(100000)]) {
                assert.strict.ok(w.str2b64(s) === Buffer.from(s, 'utf8').toString('base64'), JSON.stringify(s.slice(0, 20)))
            }
            assert.strict.deepStrictEqual(w.str2b64('a\uD800b'), '')
        })
    })
})
