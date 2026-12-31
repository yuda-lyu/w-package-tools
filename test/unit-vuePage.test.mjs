import fs from 'fs'
import path from 'path'
import vm from 'vm'
import assert from 'assert/strict'
import * as cheerio from 'cheerio'
import parseVueCode from '../src/parseVueCode.mjs'
import * as vueToHtml from '../src/rollupVueToHtml.mjs'


//規格:
//①(規則帳本R31)parseVueCode之tmp取自最外層之<template>區塊(內層可另有<template>), 不含其後之<script>等區塊之內容; 沒有完整之<template>區塊即拋錯
//②(規則帳本R35)rollupVueToHtml之主檔名: 作為網址時編碼:, 不被當成協定; 置於註解與行內程式時不提前結束註解或標籤, 行內程式所取之全域變數名稱不變; 一般檔名之頁面不變


let { default: rollupVueToHtml, genAppHtml } = vueToHtml
let root = path.resolve('./test/_tmp/vuePage')

let sfc = (body, rest = '') => ['<template>', '    <div>', ...body.map((s) => `        ${s}`), '    </div>', '</template>', '', '<script>', 'export default {', `    name: 'x',`, rest, '}', '</script>', ''].join('\n')
let tmpOf = (h) => parseVueCode(h).tmp.split('\r\n').map((s) => s.trim())


describe('parseVueCode: 取最外層之<template>(規則帳本R31)', function() {

    it('<script>、<style>與其後之註解內有</template>字樣: 不影響所取之範圍', function() {
        for (let rest of [`    template: '<b></b></template>',`, `    //</template>`, '    data: `</template>`,']) {
            assert.deepEqual(tmpOf(sfc(['<a></a>'], rest)), ['<a></a>'], rest)
        }
        assert.deepEqual(tmpOf(sfc(['<a></a>']) + '\n<style>\n/*</template>*/\n</style>\n<!-- </template> -->\n'), ['<a></a>'])
    })

    it('內層有<template>(含巢狀、帶屬性、屬性值含標籤字樣)與註解: 取至最外層之結尾', function() {
        let body = ['<template v-slot:a>', '<template v-if="x">1</template>', '</template>', `<i title="</template>"></i>`, '<!-- </template> -->', '<b></b>']
        assert.deepEqual(tmpOf(sfc(body)), body)
    })

    it('<script>在<template>之前: 其內之標籤字樣不影響', function() {
        let h = sfc(['<a></a>'])
        let i = h.indexOf('<script>')
        assert.deepEqual(tmpOf(`<script>\nlet s = '<template><b></b></template>'\nexport default {}\n</script>\n${h.slice(0, i)}`), ['<a></a>'])
    })

    it('程式區塊語法不完整者: 不影響<template>之判定(沒有完整之<template>者仍以其為由拋錯), 而以程式區塊無法解析為由拋錯(帳本R45)', function() {
        let h = sfc(['<a></a>'], '    ((((')
        assert.throws(() => tmpOf(h), { code: 'WPT_VUE_SCRIPT' })
        assert.throws(() => tmpOf(h.replace('</template>', '')), { code: 'WPT_NO_TEMPLATE' })
    })

    it('起始標籤不恰為<template>(帶屬性、內含空白、大寫): 拋錯, 訊息指明須恰為<template>', function() {
        for (let tag of ['<template lang="pug">', '<template >', '<TEMPLATE>']) {
            let h = sfc(['<a></a>']).replace('<template>', tag)
            assert.ok(h.includes(tag))
            assert.throws(() => parseVueCode(h), { code: 'WPT_NO_TEMPLATE', message: 'invalid h: need a <template> block whose start tag is exactly <template>' }, tag)
        }
    })

    it('沒有<template>、沒有結尾標籤: 拋錯, 不以空內容產出', function() {
        for (let h of ['', '<script>\nexport default {}\n</script>\n', '<template>\n    <div>\n    </div>\n', `<script>\nlet s = '<template></template>'\n</script>\n`]) {
            assert.throws(() => parseVueCode(h), { code: 'WPT_NO_TEMPLATE', message: 'invalid h: need a <template> block whose start tag is exactly <template>' }, h)
        }
    })

})


describe('rollupVueToHtml: 主檔名含特殊字元(規則帳本R35)', function() {

    this.timeout(180000)

    after(function() {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    let page = (tarName) => genAppHtml({ tarName, htmlLang: 'zh-tw', title: 't', head: '', newVue: 'k: 1', hVue: '<!-- vue -->', hApp: null })

    //parts: 以瀏覽器之規則解析頁面, 取得程式檔之網址、body內行內程式與註解
    let parts = (h) => {
        let $ = cheerio.load(h)
        let codes = $('body script:not([src])').toArray().map((e) => $(e).text())
        let comments = []
        let walk = (n) => {
            if (n.type === 'comment') {
                comments.push(n.data)
            }
            for (let c of n.children ?? []) {
                walk(c)
            }
        }
        walk($.root()[0])
        return { src: $('head script[src]').toArray().map((e) => $(e).attr('src')), codes, comments, text: $('body').children().toArray().map((e) => e.name), vapp: $('#app w-app').length }
    }

    //regOf: 執行行內程式, 取得所註冊之元件(以名稱對應之全域變數)
    let regOf = (code, tarName) => {
        let win = {}
        let keys = tarName.split('.')
        let o = win
        for (let k of keys.slice(0, -1)) {
            o[k] = {}
            o = o[k]
        }
        o[keys[keys.length - 1]] = 'the-app'
        let got = []
        function Vue(opt) {
            got.push(opt.el)
        }
        Vue.component = (name, c) => got.push([name, c])
        vm.runInNewContext(code, { window: win, Vue, ...win })
        return got
    }

    it('含:、<、>、-->、</script>、<!--者: 頁面結構不變, 程式檔之網址還原後為原檔名, 行內程式取得同名之全域變數', function() {
        let base = parts(page('app'))
        for (let tarName of ['a:b', 'mailto:x', 'a-->b', 'a--!>b', '>a', 'a</script>b', 'a<!--b', 'a<script>b', '<b>', 'x<!--<script>']) {
            let p = parts(page(tarName))
            assert.deepEqual([p.src.length, p.codes.length, p.comments.length, p.text, p.vapp], [base.src.length, 1, base.comments.length, base.text, 1], tarName)
            let u = new URL(p.src[p.src.length - 1], 'https://host.example/docs/')
            assert.deepEqual([u.origin, decodeURIComponent(u.pathname)], ['https://host.example', `/docs/${tarName}.umd.js`], tarName)
            assert.deepEqual(regOf(p.codes[0], tarName), [['w-app', 'the-app'], '#app'], tarName)
        }
    })

    it('一般檔名(含中文、空白、點、連字號): 註解與行內程式中之名稱原樣', function() {
        for (let [tarName, ref] of [['app', 'app'], ['w-app', 'window["w-app"]'], ['a.b', 'window["a"]["b"]'], ['測試', '測試'], ['a b', 'window["a b"]']]) {
            let h = page(tarName)
            assert.ok(h.includes(`\n    <!-- ${tarName} -->\n`), tarName)
            assert.ok(h.includes(`\n        Vue.component('w-app',${ref})\n`), tarName)
        }
        assert.ok(page('a b').includes('<script src="a%20b.umd.js?'))
    })

    it('實際產製: 頁面即該函數之輸出', async function() {
        fs.mkdirSync(path.join(root, 's'), { recursive: true })
        let fp = path.join(root, 's/App.vue')
        fs.writeFileSync(fp, '<template>\n<div>x</div>\n</template>\n<script>\nexport default {}\n</script>\n')
        let ori = console.log
        console.log = () => {}
        try {
            await rollupVueToHtml(fp, path.join(root, 'out/w-page.html'), { htmlLang: 'fr', title: 'the title', head: '<meta name="m" content="v">', newVue: 'k: 1' })
        }
        finally {
            console.log = ori
        }
        let strip = (h) => h.replace(/\?\d+"/, '?"')
        let h = fs.readFileSync(path.join(root, 'out/w-page.html'), 'utf8')
        let $ = cheerio.load(h)
        assert.deepEqual([$('html').attr('lang'), $('title').text(), $('head meta[name=m]').attr('content')], ['fr', 'the title', 'v'])
        assert.match($('head script[src]').last().attr('src'), /^w-page\.umd\.js\?\d{13}$/) //附產製時刻, 使瀏覽器不取舊檔
        assert.match($('body script').text(), /new Vue\(\{\s+el: '#app',\s+k: 1\s+\}\)/)
        h = strip(h)
        let body = (s) => s.slice(s.indexOf('<!-- w-page -->'))
        assert.equal(body(h), body(strip(page('w-page'))))
        assert.deepEqual(fs.readdirSync(path.join(root, 'out')).sort(), ['w-page.html', 'w-page.umd.js', 'w-page.umd.js.map'])
    })

})
