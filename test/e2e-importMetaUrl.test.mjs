import path from 'path'
import fs from 'fs'
import assert from 'assert/strict'
import { chromium } from 'playwright'
import { rollup } from 'rollup'
import rollupFile from '../src/rollupFile.mjs'


//umd產物之import.meta.url於真瀏覽器(Chromium, 規則帳本R17; e2e映射見帳本六): 以<script>、動態插入之<script>、內嵌之<script>、classic worker之importScripts載入
//受測對象為無UI之函式庫產物, 使用者路徑為「頁面程式於使用者操作時呼叫產物」: 測試頁以按鈕觸發(真滑鼠點擊), 結果寫入畫面後斷言畫面文字
//同頁另載入以rollup之預設墊片產出者為對照: 兩者之值須相同(本套件之墊片不改變瀏覽器之取值)
//頁面與產物以route供檔, 不開埠; 每案一個新瀏覽器


let fdTmp = path.resolve('./test/_tmp/e2eImportMetaUrl')
let host = 'http://wpt.test'

let src = `let top = import.meta.url\nexport default function where() { return [top, import.meta.url, new URL('./x.bin', import.meta.url).href] }\n`

//call, 頁面內之呼叫: 各載入法皆回傳[本套件之產物, 對照]之where()
let loads = {
    script: { head: `<script src="/js/lib.umd.js"></script><script src="/js/ref.umd.js"></script>`, call: `return [lib(), ref()]` },
    scriptNodejs: { head: `<script src="/js/libNode.umd.js"></script><script src="/js/ref.umd.js"></script>`, call: `return [libNode(), ref()]` },
    dynamic: {
        head: '',
        call: `for (let n of ['lib', 'ref']) {
    await new Promise((resolve, reject) => {
        let e = document.createElement('script')
        e.src = '/js/' + n + '.umd.js'
        e.onload = resolve
        e.onerror = reject
        document.head.appendChild(e)
    })
}
return [lib(), ref()]`,
    },
    inline: { head: `<script>{{lib}}</script><script>{{ref}}</script>`, call: `return [lib(), ref()]` },
    processShim: { head: `<script>window.process = { env: {}, versions: {} }; window.__filename = '/index.js'</script><script src="/js/lib.umd.js"></script><script src="/js/ref.umd.js"></script>`, call: `return [lib(), ref()]` },
    worker: {
        head: '', call: `return await new Promise((resolve, reject) => {
    let wk = new Worker('/wk/w.js')
    wk.onmessage = (ev) => resolve(ev.data)
    wk.onerror = (ev) => reject(new Error(ev.message))
})`
    },
}

let abs = (u) => [u, u, new URL('./x.bin', u).href]
let wants = {
    script: `${host}/js/lib.umd.js`,
    scriptNodejs: `${host}/js/libNode.umd.js`,
    dynamic: `${host}/js/lib.umd.js`,
    inline: `${host}/page/lib.umd.js`, //內嵌者沒有檔案位置, 以頁面為基準
    processShim: `${host}/js/lib.umd.js`,
    worker: `${host}/wk/w.js`, //classic worker內只有worker檔本身之位置
}


describe('e2e-importMetaUrl: umd產物之import.meta.url於瀏覽器與rollup之預設墊片相同(規則帳本R17)', function() {
    this.timeout(180000)

    let browser = null
    let files = {}

    before(async function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(`${fdTmp}/src`, { recursive: true })
        fs.writeFileSync(`${fdTmp}/src/lib.mjs`, src, 'utf8')
        let ori = { log: console.log, warn: console.warn }
        console.log = console.warn = () => {}
        try {
            for (let [id, runin] of [['lib', 'browser'], ['libNode', 'nodejs']]) {
                await rollupFile({ fn: 'lib.mjs', fdSrc: `${fdTmp}/src`, fdTar: `${fdTmp}/out`, hookNameDist: () => id, format: 'umd', runin, bSourcemap: false, bLog: false })
                files[id] = fs.readFileSync(`${fdTmp}/out/${id}.umd.js`, 'utf8')
            }
        }
        finally {
            Object.assign(console, ori)
        }
        let bundle = await rollup({ input: `${fdTmp}/src/lib.mjs` })
        files.ref = (await bundle.generate({ format: 'umd', name: 'ref', file: 'ref.umd.js' })).output[0].code
        await bundle.close()
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    afterEach(async function() {
        if (browser) {
            await browser.close()
        }
        browser = null
    })

    for (let [k, { head, call }] of Object.entries(loads)) {
        it(`${k}: 按下執行後畫面顯示之網址為預期之位置, 且與rollup之預設墊片相同`, async function() {
            let html = `<!doctype html><html><head><meta charset="utf-8"><title>url</title>${head.replace('{{lib}}', () => files.lib).replace('{{ref}}', () => files.ref)}</head><body>
<button id="run" type="button">執行</button><pre id="out"></pre>
<script>
document.getElementById('run').addEventListener('click', async () => {
    let out = document.getElementById('out')
    let r = await (async () => { ${call} })().catch((e) => 'reject:' + e.message)
    out.textContent = JSON.stringify(r)
    out.dataset.done = '1'
})
</script></body></html>`
            browser = await chromium.launch({ headless: true })
            let context = await browser.newContext()
            let errs = []
            await context.route('**/*', async (route) => {
                let { pathname } = new URL(route.request().url())
                let m = /^\/js\/(\w+)\.umd\.js$/.exec(pathname)
                let body = pathname === '/page/index.html' ? html : pathname === '/wk/w.js' ? `importScripts('/js/lib.umd.js', '/js/ref.umd.js')\npostMessage([lib(), ref()])` : m ? files[m[1]] : null
                if (body === null) {
                    return route.fulfill({ status: 404, body: 'not found' })
                }
                return route.fulfill({ status: 200, contentType: `${pathname.endsWith('.html') ? 'text/html' : 'text/javascript'}; charset=utf-8`, body })
            })
            let page = await context.newPage()
            page.on('pageerror', (e) => errs.push(e.message))
            await page.goto(`${host}/page/index.html`)
            await page.getByRole('button', { name: '執行' }).click()
            let out = page.locator('#out[data-done="1"]')
            await out.waitFor({ state: 'attached', timeout: 20000 })
            let [got, ref] = JSON.parse(await out.textContent())
            assert.deepEqual(got, abs(wants[k]))
            //對照之檔名為ref, 換成受測者之檔名後逐值相同
            assert.deepEqual(got.map((u) => u.replace(/lib(Node)?\.umd/, 'ref.umd')), ref)
            assert.deepEqual(errs, [])
        })
    }
})
