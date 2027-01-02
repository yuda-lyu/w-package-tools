import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseAcorn } from 'acorn'
import scanLogArgs, { SUMMARY_CALLS, SANITIZE_CALLS, parse, scanCode, siteKeys, findEscapes, listMjs } from '../src/scanLogArgs.mjs'


//scanLogArgs(帳本R48): 掃描伺服器日誌呼叫之引數


let fpSrc = fileURLToPath(new URL('../src/scanLogArgs.mjs', import.meta.url))
let fdTmp = fileURLToPath(new URL('./_tmp/scanLogArgs/', import.meta.url))


describe('scanLogArgs: 掃描伺服器日誌呼叫之引數', function() {

    beforeEach(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(fdTmp, { recursive: true })
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    //run, 回傳[站點數, ...違規之「行 類別 原文」]
    let run = (code) => {
        let { sites, findings } = scanCode(code)
        return [sites, ...findings.map((v) => `${v.line} ${v.kind} ${v.text}`)]
    }

    describe('scanCode', function() {

        let bads = {
            'getErrorMessage(...)': ['srLog.info({ err: getErrorMessage(err) })', '1 getErrorMessage() getErrorMessage(err)'],
            '.message': ['srLog.error({ m: err.message })', '1 .message err.message'],
            '以字面值取.message': ['srLog.error({ m: e["message"] })', '1 .message e["message"]'],
            '可選鏈': ['srLog.error({ m: ctx?.message })', '1 .message ctx?.message'],
            '簡寫屬性': ['srLog.info({ email })', '1 identifier email email'],
            '.name': ['srLog.info({ who: user.name })', '1 .name user.name'],
            '.email': ['srLog.info({ who: user.email })', '1 .email user.email'],
            '.password': ['srLog.info({ pw: req.password })', '1 .password req.password'],
            '.token': ['srLog.info({ t: req.token })', '1 .token req.token'],
            'name': ['srLog.info(name)', '1 identifier name name'],
            'password': ['srLog.info({ pw: password })', '1 identifier password password'],
            'token': ['srLog.info({ t: token })', '1 identifier token token'],
            'err': ['srLog.warn({ err })', '1 raw error variable err'],
            'errTemp': ['srLog.warn({ x: errTemp })', '1 raw error variable errTemp'],
            'err1': ['srLog.warn({ x: err1 })', '1 raw error variable err1'],
            'err_a': ['srLog.warn({ x: err_a })', '1 raw error variable err_a'],
            'error': ['srLog.warn({ x: error })', '1 raw error variable error'],
            'e': ['srLog.warn({ x: e })', '1 raw error variable e'],
            '.err': ['srLog.warn({ x: r.err })', '1 .err r.err'],
            '以字面值取.err': ['srLog.warn({ x: r["err"] })', '1 .err r["err"]'],
            '.error': ['srLog.warn({ x: r?.error })', '1 .error r?.error'],
            '以字面值取.error': ['srLog.warn({ x: r["error"] })', '1 .error r["error"]'],
            '.e': ['srLog.warn({ x: r.e })', '1 .e r.e'],
            '以字面值取.e': ['srLog.warn({ x: r["e"] })', '1 .e r["e"]'],
            '摘要欄位取自原始錯誤變數': ['srLog.warn({ x: err.errCode, y: errTemp["errType"] })', '1 raw error variable err', '1 raw error variable errTemp'],
            '摘要欄位取自.err': ['srLog.warn({ x: r.err.errCode })', '1 .err r.err'],
            '以err起首之變數取用': ['srLog.warn({ x: r[errKey] })', '1 raw error variable errKey'],
            '計算鍵之鍵名亦算': ['srLog.warn({ [email]: 1 })', '1 identifier email email'],
            '以變數取用': ['srLog.warn(user[name])', '1 identifier name name'],
            '樣板字串': ['srLog.info({ msg: `bad $' + '{err.message}` })', '1 .message err.message'],
            '巢狀物件': ['srLog.info({ a: { b: [getErrorMessage(x)] } })', '1 getErrorMessage() getErrorMessage(x)'],
            '條件運算式之分支': ['srLog.info({ a: ok ? err.message : name })', '1 .message err.message', '1 identifier name name'],
            '邏輯運算式': ['srLog.info({ a: x || err.message })', '1 .message err.message'],
            '摘要類旁之違規': ['srLog.info(logKey(x), err.message)', '1 .message err.message'],
            '摘要類名稱之方法不算': ['srLog.info(a.logKey(err))', '1 raw error variable err'],
            '違規只報最外層': ['srLog.info(getErrorMessage(err.message), err.name.email)', '1 getErrorMessage() getErrorMessage(err.message)', '1 .email err.name.email'],
            '同一站點多項與行號': ['let a = 1\r\nsrLog.info({\r\n a: err,\r\n b: u.name })', '3 raw error variable err', '4 .name u.name'],
        }
        for (let [nm, [code, ...want]] of Object.entries(bads)) {
            it(`違規: ${nm}`, function() {
                assert.deepStrictEqual(run(code), [1, ...want])
            })
        }

        it('清理類函數之引數照常檢查, 摘要類函數之引數不檢查', function() {
            assert.deepStrictEqual(SANITIZE_CALLS, ['logText', 'maskDiagText', 'maskDiagCtrl', 'maskDiagHttpUrl'])
            assert.deepStrictEqual(SUMMARY_CALLS, ['getDiagBriefErr', 'getDiagShape', 'maskDiagToken', 'maskKv', 'logResKey', 'logMsgKey', 'logKey'])
            for (let f of SANITIZE_CALLS) {
                assert.deepStrictEqual(run(`srLog.info({ a: ${f}(err.message, token) })`), [1, '1 .message err.message', '1 identifier token token'], f)
            }
            for (let f of SUMMARY_CALLS) {
                assert.deepStrictEqual(run(`srLog.info({ a: ${f}(err.message, token) })`), [1], f)
            }
        })

        it('站點: 各寫入函數、以計算取用者、logError; 巢狀站點亦計入', function() {
            for (let lv of ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'log']) {
                assert.deepStrictEqual(run(`srLog.${lv}(err)`), [1, '1 raw error variable err'], lv)
            }
            for (let callee of ['srLog[level]', 'srLog["info"]', 'srLog?.info', 'logError']) {
                assert.deepStrictEqual(run(`${callee}(err)`), [1, '1 raw error variable err'], callee)
            }
            assert.deepStrictEqual(run('srLog.info(srLog.warn({ x: err.message }))'), [2, '1 .message err.message', '1 .message err.message'])
            assert.deepStrictEqual(run('srLog.info()\nlogError({ a: 1 })\nsrLog[l]({})'), [3])
        })

        it('非站點: 名稱相近者、非寫入函數、經其他物件取用、站點之外', function() {
            for (let code of ['srLogger.info(err)', 'log.info(err)', 'srLog.timeout(err)', 'srLog.child.info(err)', 'my.srLog.info(err)', 'my.logError(err)', 'srLog(err)', 'new srLog.info(err)', 'let m = err.message\nconsole.log(err, email)']) {
                assert.deepStrictEqual(run(code), [0], code)
            }
        })

        it('不誤報: 鍵名、條件運算式之條件、相近之名稱、字面值', function() {
            let goods = [
                'srLog.info({ name: "a", email: "b", message: "c", token: 1, err: x, "password": 2 })',
                'srLog.error({ a: err !== null && email ? getDiagBriefErr(err, OPT) : "" })',
                'srLog.info(errs, errata, e2, names, userName, emails, messages)',
                'srLog.info({ targetUserId: logText(targetUserId), id: t.id, m: t.messages })',
                'srLog.info(t[message], "err.message", `name`)',
                'srLog.info(a.getErrorMessage(x))',
                'srLog.info({ a: brief.errCode, b: brief.errType, c: brief["errCode"], d: brief?.["err_1"], e: brief.errors })',
                'srLog.info({ a: r.err ? 1 : 0, b: r.list[0].id })',
            ]
            for (let code of goods) {
                assert.deepStrictEqual(run(code), [1], code)
            }
        })

    })

    it('siteKeys: 各站點之鍵名、事件與鍵名無從得知者', function() {
        assert.deepStrictEqual(siteKeys('srLog.info({ event: "a", x, "y": 1, 3: 1, ...z, [k]: 2 })'), [{ line: 1, event: 'a', keys: ['event', 'x', 'y', '3'], spread: true }])
        assert.deepStrictEqual(siteKeys('srLog.info({ ...z, event: "a" })\nsrLog.info({ [k]: 1 })'), [
            { line: 1, event: 'a', keys: ['event'], spread: true },
            { line: 2, event: '', keys: [], spread: true },
        ])
        assert.deepStrictEqual(siteKeys('srLog.warn(o)\nlogError("m", { event: "t", timer })\r\nsrLog[l]({ id, event: ev })\nsrLog.info({ event: 5, a: "b" })\nsrLog.info()'), [
            { line: 1, event: '', keys: [], spread: true },
            { line: 2, event: 't', keys: ['event', 'timer'], spread: false },
            { line: 3, event: '', keys: ['id', 'event'], spread: false },
            { line: 4, event: '', keys: ['event', 'a'], spread: false },
            { line: 5, event: '', keys: [], spread: true },
        ])
        assert.deepStrictEqual(siteKeys('let a = { id: 1 }\nfoo({ email: 2 })'), [])
    })

    it('findEscapes: 別名與非呼叫式之取用; 轉交與型別檢查不算', function() {
        let esc = (code) => findEscapes(code).map((v) => `${v.line} ${v.kind} ${v.text}`)
        assert.deepStrictEqual(esc('\nlet l = srLog'), ['2 alias (declarator) l = srLog'])
        assert.deepStrictEqual(esc('const { info } = srLog'), ['1 alias (declarator) { info } = srLog'])
        assert.deepStrictEqual(esc('l = srLog'), ['1 alias (assignment) l = srLog'])
        for (let code of ['let f = srLog.info', 'p.catch(srLog.info)', 'other(srLog.info)', 'a.isfun(srLog.info)', 'srLog.info.call(null, 1)', 'if (isfun(x)) { f = srLog.info }']) {
            assert.deepStrictEqual(esc(code), ['1 non-call member of srLog srLog.info'], code)
        }
        for (let code of ['srLog.info({})', 'srLog[level]({})', 'f(srLog)', 'g({ srLog, a: 1 })', 'function f({ srLog }) { srLog.info({}) }', 'if (srLog && isfun(srLog.debug)) { srLog.debug({}) }', 'let a = my.srLog', 'let srLog', 'srLog = a', 'let f = srLogger.info']) {
            assert.deepStrictEqual(esc(code), [], code)
        }
    })

    it('parse: 回傳ast、sourceCode、visitorKeys; 語法錯誤即拋錯並附行號, 各掃描函數亦同', function() {
        let r = parse('let a = 1\nexport default a')
        assert.deepStrictEqual(Object.keys(r), ['ast', 'sourceCode', 'visitorKeys'])
        assert.deepStrictEqual(r.ast.body.map((n) => n.type), ['VariableDeclaration', 'ExportDefaultDeclaration'])
        assert.strictEqual(r.sourceCode.getText(r.ast.body[0]), 'let a = 1')
        assert.ok(r.sourceCode.scopeManager.globalScope)
        assert.ok(r.visitorKeys.CallExpression.includes('callee'))
        for (let f of [parse, scanCode, siteKeys, findEscapes]) {
            assert.throws(() => f('let a = 1\nsrLog.info({ x: '), (err) => err.code === 'WPT_PARSE_FAILED' && /^parse failed: .+ \(line 2\)$/.test(err.message), f.name)
        }
    })

    describe('scanLogArgs、listMjs: 掃描資料夾', function() {

        let put = (rel, text) => {
            let fp = path.join(fdTmp, rel)
            fs.mkdirSync(path.dirname(fp), { recursive: true })
            fs.writeFileSync(fp, text, 'utf8')
        }

        it('遞迴列出全部.mjs, 路徑相對於root、以/分隔、已排序; 其他副檔名與rel之外者不列', function() {
            put('server/b.mjs', 'srLog.info(err)')
            put('server/sub/deep/a.mjs', 'srLog.info(1)\nsrLog.warn(u.email)')
            put('server/a.mjs', 'let a = 1')
            put('server/c.js', 'srLog.info(err)')
            put('server/d.mjs.txt', '不是程式')
            put('server/e.mjs/f.mjs', '')
            put('other/x.mjs', 'srLog.info(err)')
            let want = ['server/a.mjs', 'server/b.mjs', 'server/e.mjs/f.mjs', 'server/sub/deep/a.mjs']
            assert.deepStrictEqual(listMjs(fdTmp, 'server'), want)
            let r = scanLogArgs(fdTmp, 'server')
            assert.deepStrictEqual(Object.keys(r), ['files'])
            assert.ok(r.files instanceof Map)
            assert.deepStrictEqual([...r.files], [
                [want[0], { sites: 0, findings: [] }],
                [want[1], { sites: 1, findings: [{ line: 1, kind: 'raw error variable', text: 'err' }] }],
                [want[2], { sites: 0, findings: [] }],
                [want[3], { sites: 2, findings: [{ line: 2, kind: '.email', text: 'u.email' }] }],
            ])
        })

        it('資料夾內沒有.mjs者為空; 資料夾不存在、任一檔語法錯誤即拋錯', function() {
            fs.mkdirSync(path.join(fdTmp, 'empty'))
            assert.strictEqual(scanLogArgs(fdTmp, 'empty').files.size, 0)
            assert.throws(() => scanLogArgs(fdTmp, 'none'), { code: 'ENOENT' })
            put('bad/a.mjs', 'let = =')
            assert.throws(() => scanLogArgs(fdTmp, 'bad'), { code: 'WPT_PARSE_FAILED' })
        })

    })

    it('只匯入Node內建模組與eslint, 不載入本套件其餘檔案', function() {
        let ast = parseAcorn(fs.readFileSync(fpSrc, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' })
        let sources = ast.body.filter((n) => n.type === 'ImportDeclaration').map((n) => n.source.value)
        assert.deepStrictEqual(sources, ['fs', 'path', 'eslint'])
    })

})
