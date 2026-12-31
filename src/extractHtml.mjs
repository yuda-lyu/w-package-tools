import fs from 'fs'
import path from 'path'
import _ from 'lodash-es'
import prettyhtml from '@starptech/prettyhtml'
import w from './wsemip.umd.js'
import { findMissingNames } from './pageNames.mjs'
import { rejectWpt, snapOpt } from './wptCommon.mjs'


//readExtra, 讀取opt.extra(parseVueCode回傳之extra), 回傳{ fn, imports, declare, options }; 未給(undefined、null)者各欄皆空而imports為null(未知), 給了而形狀不符或讀取拋錯者回null(少帶即頁面缺程式, 不得視為未給)
function readExtra(v) {
    if (v === undefined || v === null) {
        return { fn: '', imports: null, declare: '', options: [] }
    }
    try {
        let { fn = '', imports = [], declare = '', options = {} } = w.isPlainObj(v) ? v : { fn: null }
        imports = Array.isArray(imports) ? [...imports] : [null]
        options = w.isPlainObj(options) ? Object.entries(options) : [[null, null]]
        let b = [fn, declare, ...imports, ...options.flat()].every((s) => typeof s === 'string')
        return b ? { fn, imports, declare, options } : null
    }
    catch (err) {
        return null
    }
}


/**
 * 產生瀏覽範例用的html檔
 *
 * 寫檔前會檢查頁面之程式（建立vue實例之script，已經opt.procHtml處理者）所用到之名稱於頁面上是否都有，有缺即reject（code為'WPT_PAGE_UNDEFINED'，訊息列出來源檔名與名稱，錯誤物件之names為名稱陣列）而不寫檔；該script語法有誤者亦reject（code為'WPT_PAGE_SYNTAX'）。
 * 頁面上之名稱為：瀏覽器與JavaScript內建者、opt.head等所載入之外部程式檔（以去除版本、.umd與.min之主檔名為其全域名稱；vue為Vue、lodash為_）、各行內script之最外層宣告與對window屬性之設定、opt.globalNames所列者。
 * 給了opt.extra者檢查元件之匯入名稱與Node之全域名稱（process、Buffer、require等），未給者不知何者為匯入，改以內建名稱表判定，表上沒有之較新瀏覽器介面須列於opt.globalNames。以typeof判斷或於try區塊內使用者不檢查。
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.htmlLang='zh-tw'] 輸入所產生html的lang字串，預設'zh-tw'
 * @param {String} [opt.title=''] 輸入標題字串，預設''
 * @param {String} [opt.head=''] 輸入head內額外html字串，預設''
 * @param {String} [opt.appTag=''] 輸入app使用標記字串，預設'div'
 * @param {String} [opt.appClass=''] 輸入app的class字串，預設''
 * @param {String} [opt.appStyle=''] 輸入app的style字串，預設''
 * @param {String} [opt.appTmp=''] 輸入app的html字串，預設''
 * @param {String} [opt.installVue=''] 輸入註冊vue組件的js程式碼字串，預設''
 * @param {String} [opt.newVue=''] 輸入初始化(new Vue)內額外設定字串，預設''
 * @param {String} [opt.data='function(){return {}}'] 輸入初始化(new Vue)時的data設定字串，預設'function(){return {}}'
 * @param {String} [opt.mounted='function(){}'] 輸入初始化(new Vue)時的mounted設定字串，預設'function(){}'
 * @param {String} [opt.computed='{}'] 輸入初始化(new Vue)時的computed設定字串，預設'{}'
 * @param {String} [opt.methods='{}'] 輸入初始化(new Vue)時的methods設定字串，預設'{}'
 * @param {Object} [opt.extra=null] 輸入parseVueCode所回傳之extra物件，將元件script最外層之宣告與watch、props、created、beforeDestroy選項一併帶入頁面，並以其匯入名稱與來源檔名檢查頁面；給了而無效即reject(WPT_INVALID_EXTRA)，預設null
 * @param {Array} [opt.globalNames=[]] 輸入頁面上另有之全域名稱字串陣列，供外部程式檔之全域名稱與其檔名不同等頁面檢查認不出者列出，預設[]
 * @param {Function} [opt.procHtml=null] 輸入呼叫處理html函數，為html重新排版前呼叫，函數輸入為當前html，回傳處理後html，預設null
 * @param {String} [opt.fpHtml=null] 輸入寫入html之檔案位置字串，未給(undefined、null)則不寫檔；給了而無效(空字串、非字串、含NUL字元、讀取拋錯)即reject(WPT_INVALID_OPT)，不視為未給，預設null
 */
async function extractHtml(opt = {}) {

    //snapOpt, opt之檢測與快照(帳本R33), 其後只用快照
    let so = snapOpt(opt, ['fpHtml'])
    if (!so.ok) {
        return rejectWpt('WPT_INVALID_OPT', so.msg)
    }
    opt = so.opt

    //opt, 各鍵為undefined或null皆取預設(以??判定; lodash之get對null回null, 會內插成字串null)
    let htmlLang = opt.htmlLang ?? 'zh-tw'
    let title = opt.title ?? ''
    let head = opt.head ?? ''
    let appTag = opt.appTag ?? 'div'
    let appClass = opt.appClass ?? ''
    let appStyle = opt.appStyle ?? ''
    let appTmp = opt.appTmp ?? ''
    let installVue = opt.installVue ?? ''
    let newVue = opt.newVue ?? ''
    let data = opt.data ?? 'function(){return {}}'
    let mounted = opt.mounted ?? 'function(){}'
    let computed = opt.computed ?? '{}'
    let methods = opt.methods ?? '{}'
    let globalNames = Array.isArray(opt.globalNames) ? opt.globalNames : []
    let procHtml = opt.procHtml ?? null
    let fpHtml = opt.fpHtml ?? null

    //extra
    let extra = readExtra(opt.extra)
    if (extra === null) {
        return rejectWpt('WPT_INVALID_EXTRA', 'invalid opt.extra: must be the extra object returned from parseVueCode')
    }

    //newVue若為有效字串, 需偵測最末是否有逗號, 若無則自動添加
    if (w.isestr(newVue) && w.strright(newVue, 1) !== ',') {
        newVue = `${newVue},`
    }

    //codeOpts, 其餘元件選項, 接於methods之後
    let codeOpts = extra.options.map(([k, v]) => `
            ${k}: ${v},`).join('')

    //codeVue, 有最外層之宣告者, 宣告與vue實例置於同一函數內: 同元件之模組作用域(故為嚴格模式), 不與頁面之全域名稱(如top、status)相衝; 起首之分號避免與installVue相接
    let codeVue = `//initialize
        new Vue({
            el: '#app',
            ${newVue}
            data: ${data},
            mounted: ${mounted},
            computed: ${computed},
            methods: ${methods},${codeOpts}
        })`
    if (extra.declare !== '') {
        codeVue = `;(function() {
        'use strict'

        //declare
        ${extra.declare}

        ${codeVue}

        })()`
    }

    //h
    let h = `
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${htmlLang}">
<head>
    <meta http-equiv="content-type" content="text/html; charset=UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, minimal-ui">
    <meta http-equiv="X-UA-Compatible" content="ie=edge">
    <title>${title}</title>

    <!-- @babel/polyfill -->
    <script nomodule src="https://cdn.jsdelivr.net/npm/@babel/polyfill/dist/polyfill.min.js"></script>

    <!-- vue -->
    <script src="https://cdn.jsdelivr.net/npm/vue@2.x/dist/vue.min.js"></script>

    ${head}

</head>
<body style="font-family:'Microsoft JhengHei','Avenir','Helvetica'; padding:0px; margin:0px;">

    <${appTag} id="app" class="${appClass}" style="${appStyle}">

        ${appTmp}

    </${appTag}>

    <script>

        //install
        ${installVue}

        ${codeVue}

    </script>

</body>
</html>
    `

    //procHtml
    if (_.isFunction(procHtml)) {
        h = procHtml(h)
    }

    //check, 頁面之程式所用到而頁面上沒有之名稱(帳本R45), 先於寫檔
    let where = extra.fn || (fpHtml === null ? title : path.basename(fpHtml))
    let names
    try {
        names = findMissingNames(h, { imports: extra.imports, globalNames })
    }
    catch (err) {
        return rejectWpt('WPT_PAGE_SYNTAX', `can not parse the script of page[${where}]: ${err.message}`)
    }
    if (names.length > 0) {
        return rejectWpt('WPT_PAGE_UNDEFINED', `names used but not defined in page[${where}]: ${names.join(', ')}; load them in opt.head, or list them in opt.globalNames if the page does have them`, { names })
    }

    //prettyhtml
    h = prettyhtml(h, {
        tabWidth: 4,
    })
    h = h.contents //取contents
    //console.log('prettyhtml', h)

    //write html, 寫檔錯誤原樣往外拋(reject), 呼叫端才能得知產製失敗
    if (fpHtml !== null) {
        fs.writeFileSync(fpHtml, h, 'utf8')
    }

}


export default extractHtml
