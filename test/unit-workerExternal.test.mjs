import fs from 'fs'
import path from 'path'
import assert from 'assert/strict'
import { pathToFileURL } from 'url'
import childRun from './tools/childRun.mjs'
import createBrowserSim from './tools/browserSim.mjs'


//規格(規則帳本R41): rollupWorker之合併層只引用自己寫出之暫存檔與worker_threads, external之RegExp於該層只比對引用之寫法, 不比中暫存檔之檔案位置;
//  比中者若列為外部, 建置回報成功而產物引用已刪除之暫存檔, 載入即失敗. 故以[產物載入後可執行]為判準, 不只看建置成敗

let root = path.resolve('./test/_tmp/workerExternal')
let urlWorker = new URL('../src/rollupWorker.mjs', import.meta.url).href
let seq = 0

//build: 以新建之夾為工作目錄之子行程建置, opt為程式碼字串(可含RegExp), 回傳{ dir, code, r }; 建置失敗者code為null
let build = (opt, core = 'export default (x) => x * 2\n') => {
    let dir = path.join(root, `c${++seq}`)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'package.json'), '{}')
    fs.writeFileSync(path.join(dir, 'core.mjs'), core)
    let r = childRun(`
        let f = (await import(process.argv[1])).default
        await f({ name: 'wk', type: 'function', fpSrc: './core.mjs', fpTar: './wk.js', formatOut: 'umd', bMinify: false, bLog: false, ...(${opt}) })
            .then(() => console.log('BUILD-OK'), (err) => console.log('BUILD-REJECT ' + err.code + ' ' + err.message))
    `, [urlWorker], { cwd: dir })
    assert.deepEqual([r.status, r.timedOut], [0, false], r.stderr.slice(-1500))
    let ok = r.stdout.includes('BUILD-OK')
    return { dir, r, code: ok ? fs.readFileSync(path.join(dir, 'wk.js'), 'utf8') : null }
}

//execNode: 於子行程(cwd為該夾)載入產物並呼叫
let execNode = (dir) => {
    let r = childRun(`
        let m = await import(process.argv[1])
        console.log('RESULT ' + JSON.stringify(await m.default(21)))
        process.exit(0)
    `, [pathToFileURL(path.join(dir, 'wk.js')).href], { cwd: dir })
    assert.deepEqual([r.status, r.timedOut], [0, false], r.stderr.slice(-1500))
    return /RESULT (.*)/.exec(r.stdout)[1]
}

//execBrowser: 於vm模擬之瀏覽器載入產物並呼叫
let execBrowser = async (code) => {
    let sim = createBrowserSim()
    return JSON.stringify(await sim.load(code, 'wk')(21))
}

//refs: 產物本層(umd)之外部引用, 排除以base64或字串存放之inner與成員呼叫
let refs = (c) => [...new Set([...c.matchAll(/(?<![\w$.\\])require\((['"])([^'"\\]+)\1\)/g)].map((m) => m[2]))].sort()


describe('rollupWorker: 合併層之external(規則帳本R41)', function() {

    before(function() {
        fs.rmSync(root, { recursive: true, force: true })
    })

    after(function() {
        fs.rmSync(root, { recursive: true, force: true })
    })

    for (let runin of ['nodejs', 'browser', 'both']) {
        it(`external給RegExp比中合併層之暫存檔名(-nw.、-ww.), runin[${runin}]: 不生效, 產物不引用暫存檔且載入後可執行`, async function() {
            for (let re of ['/-nw\\.js$/, /-ww\\.js$/', '/[\\\\/]temp-[^\\\\/]*-[nw]w\\./']) {
                let { dir, code, r } = build(`{ runin: '${runin}', external: [${re}] }`)
                assert.ok(code !== null, r.stdout)
                assert.doesNotMatch(code, /temp-[^'"]*-[nw]w/, re)
                assert.deepEqual(refs(code), runin === 'browser' ? [] : ['worker_threads'], re)
                if (runin !== 'browser') {
                    assert.equal(execNode(dir), '42', re)
                }
                if (runin !== 'nodejs') {
                    assert.equal(await execBrowser(code), '42', re)
                }
            }
        })
    }

    it('external給RegExp而比中引用之寫法者(裸引用)仍不打包: 產物引用該套件且可執行', function() {
        let core = `import Ev from 'eventemitter3'\nexport default (x) => {\n    let e = new Ev()\n    let v = 0\n    e.on('a', (k) => {\n        v = k * 2\n    })\n    e.emit('a', x)\n    return v\n}\n`
        for (let ext of [`['eventemitter3']`, '[/^eventemitter3$/]']) {
            let { dir, code, r } = build(`{ runin: 'nodejs', external: ${ext} }`, core)
            assert.ok(code !== null, r.stdout)
            assert.deepEqual(refs(code), ['eventemitter3', 'worker_threads'], ext)
            assert.equal(execNode(dir), '42', ext)
        }
    })

    it('external給RegExp而比中入口者(含合併層之入口暫存檔): 建置即reject, 不產出', function() {
        for (let re of ['/temp-/', '/core\\.mjs$/']) {
            let { dir, code, r } = build(`{ runin: 'nodejs', external: [${re}] }`)
            assert.equal(code, null, re)
            assert.match(r.stdout, /BUILD-REJECT UNRESOLVED_ENTRY /, re)
            assert.deepEqual(fs.readdirSync(dir).sort(), ['core.mjs', 'package.json'], re) //暫存檔亦已清除
        }
    })

})
