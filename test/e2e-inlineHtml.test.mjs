import path from 'path'
import fs from 'fs'
import { pathToFileURL } from 'url'
import assert from 'assert/strict'
import { chromium } from 'playwright'
import genInlineScript from '../src/genInlineScript.mjs'
import rollupVueToHtml from '../src/rollupVueToHtml.mjs'


//真瀏覽器解析內嵌之script標籤(Chromium, 規則帳本R35; e2e映射見帳本六): 標籤之結束位置由瀏覽器之html解析決定, vm模擬驗不到
//使用者路徑為「雙擊開啟單一html檔」: 每案以file://開啟, 驗畫面文字、其後之頁面內容與對外請求; 每案一個新瀏覽器


let fdTmp = path.resolve('./test/_tmp/e2eInlineHtml')

//value, 三種字樣並存: 未處理或只處理</script者, 整段程式不執行
let value = '1</script>2<!--3<script>4'
let code = `document.querySelector('#out').textContent = ${JSON.stringify(value)}`
let genPage = (tag) => `<!DOCTYPE html><meta charset="utf-8"><p id="out"></p>${tag}<p id="tail">tail</p>`


describe('e2e-inlineHtml: 以file://開啟單一html檔', function() {

    this.timeout(180000)

    let browser = null

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(`${fdTmp}/src`, { recursive: true })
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

    //open, 開啟檔案, 回傳畫面文字、是否有其後之頁面內容、錯誤與對外請求
    let open = async (fp) => {
        browser = await chromium.launch({ headless: true })
        let page = await browser.newPage()
        let errs = []
        let reqs = []
        page.on('pageerror', (err) => errs.push(err.message))
        page.on('request', (r) => reqs.push(r.url()))
        await page.goto(pathToFileURL(fp).href)
        let r = await page.evaluate(() => {
            let e = document.querySelector('#out')
            return { out: e ? e.textContent : null, tail: Boolean(document.querySelector('#tail')) }
        })
        return { ...r, errs, nReq: reqs.length }
    }

    it('程式含三種字樣: 照常執行, 其後之頁面內容仍在', async function() {
        fs.writeFileSync(`${fdTmp}/a.html`, genPage(genInlineScript(code)))
        assert.deepEqual(await open(`${fdTmp}/a.html`), { out: value, tail: true, errs: [], nReq: 1 })
    })

    it('對照: 只處理</script者, 程式不執行而其後之頁面內容消失, 且沒有錯誤', async function() {
        fs.writeFileSync(`${fdTmp}/b.html`, genPage(`<script>${code.replaceAll('</script', '<\\/script')}</script>`))
        assert.deepEqual(await open(`${fdTmp}/b.html`), { out: '', tail: false, errs: [], nReq: 1 })
    })

    it('rollupVueToHtml之bInline: 開啟即執行元件之程式, 除該檔外沒有任何請求', async function() {
        fs.writeFileSync(`${fdTmp}/src/App.vue`, `<template>\n    <div>{{msg}}</div>\n</template>\n\n<script>\nexport default {\n    data() {\n        return { msg: ${JSON.stringify(value).replaceAll('</script', '</scr" + "ipt')} }\n    }\n}\n</script>\n`)
        //替身: 建立實例時把元件之資料寫入畫面
        fs.writeFileSync(`${fdTmp}/src/vueStub.js`, 'var Vue = function(o) { var e = document.createElement("p"); e.id = "out"; e.textContent = Vue.msg; document.querySelector(o.el).appendChild(e) }; Vue.component = function(k, c) { Vue.msg = c.data().msg }')
        await rollupVueToHtml(`${fdTmp}/src/App.vue`, `${fdTmp}/out/app.html`, { bInline: true, fpVue: `${fdTmp}/src/vueStub.js`, head: '<meta id="tail">' })
        assert.deepEqual(await open(`${fdTmp}/out/app.html`), { out: value, tail: true, errs: [], nReq: 1 })
    })

    //names, 輸出之檔名(不含.html): 合法識別字、含連字號、含多個點、保留字、數字開頭、含網址之特殊字元、非ASCII
    let names = ['app', 'my-app', 'my.app', 'a-1.b-2.c', 'class', '1app', 'x #1%20&y', '範例.一']

    for (let bInline of [false, true]) {
        it(`rollupVueToHtml(bInline為${bInline}): 檔名含連字號、多個點等者, 開啟即執行元件之程式, 沒有錯誤`, async function() {
            let vueStub = 'var Vue = function(o) { var e = document.createElement("p"); e.id = "out"; e.textContent = Vue.msg; document.querySelector(o.el).appendChild(e) }; Vue.component = function(k, c) { Vue.msg = c.data().msg }'
            fs.writeFileSync(`${fdTmp}/src/vueStub.js`, vueStub)
            fs.writeFileSync(`${fdTmp}/src/Name.vue`, '<template>\n    <div>{{msg}}</div>\n</template>\n\n<script>\nexport default {\n    data() {\n        return { msg: \'run-ok\' }\n    }\n}\n</script>\n')
            browser = await chromium.launch({ headless: true })
            let got = {}
            for (let [i, name] of names.entries()) {
                let fd = `${fdTmp}/names-${bInline}-${i}`
                await rollupVueToHtml(`${fdTmp}/src/Name.vue`, `${fd}/${name}.html`, { bInline, fpVue: `${fdTmp}/src/vueStub.js` })
                assert.deepEqual(fs.readdirSync(fd).sort(), bInline ? [`${name}.html`] : [`${name}.html`, `${name}.umd.js`, `${name}.umd.js.map`])
                let page = await browser.newPage()
                let errs = []
                page.on('pageerror', (err) => errs.push(err.message))
                page.on('requestfailed', (r) => errs.push(`requestfailed ${r.url()}`))
                await page.route(/^https?:/, (r) => r.fulfill({ contentType: 'text/javascript', body: r.request().url().includes('/npm/vue@') ? vueStub : '' })) //不對外連線: CDN之vue以替身回應
                await page.goto(pathToFileURL(`${fd}/${name}.html`).href)
                got[name] = [await page.evaluate(() => (document.querySelector('#app #out') || {}).textContent), errs]
                await page.close()
            }
            assert.deepEqual(got, Object.fromEntries(names.map((name) => [name, ['run-ok', []]])))
        })
    }

})
