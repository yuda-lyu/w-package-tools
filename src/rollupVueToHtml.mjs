import path from 'path'
import fs from 'fs'
import _ from 'lodash-es'
import w from './wsemip.umd.js'
import rollupFiles from './rollupFiles.mjs'
import { rejectWpt, isPathStr, snapOpt } from './wptCommon.mjs'


/**
 * 使用rollup轉譯Vue檔案並產生瀏覽用的html檔
 *
 * @param {String} [src='./src/App.vue'] 輸入欲打包Vue檔案(*.vue)的位置字串，預設'./src/App.vue'
 * @param {String} [tar='./docs/examples/app.html'] 輸入輸出html的位置字串，並於該目錄下會出現打包後的js檔與map檔；該目錄會先被清空，故不得為工作目錄或其上層(如只給'app.html')，否則reject(WPT_CLEAN_FOLDER)且不刪除任何檔；給了而無效(空字串、非字串、含NUL字元、以分隔字元結尾、無檔名)即reject(WPT_INVALID_FPTAR)，預設'./docs/examples/app.html'
 * @param {Object} [opt={}] 輸入其他設定物件，給了而非一般物件(陣列、函數、字串等)或不可讀者視為未給，預設{}
 * @param {String} [opt.htmlLang='zh-tw'] 輸入所產生html的lang字串，預設'zh-tw'
 * @param {String} [opt.title=''] 輸入標題字串，預設''
 * @param {String} [opt.head=''] 輸入head內額外html字串，預設''
 * @param {String} [opt.newVue=''] 輸入初始化(new Vue)內額外設定字串，預設''
 * @param {Array} [opt.globals={}] 輸入rollup不打包套件時內外部套件關聯性設定物件，預設{}
 * @param {Array} [opt.external=[]] 輸入rollup不打包套件清單陣列，預設[]
 */
async function rollupVueToHtml(src = './src/App.vue', tar = './docs/examples/app.html', opt = {}) {

    //snapOpt, opt之檢測與快照(帳本R33), 其後只用快照; 無嚴格鍵, 給了而非一般物件或不可讀者視為未給(取其空物件, 不拒)
    opt = snapOpt(opt).opt

    //check src
    if (!isPathStr(src)) {
        return rejectWpt('WPT_INVALID_FPSRC', 'invalid src: must be a non-empty string')
    }

    //check tar, 決定清空與寫入之位置: 以分隔字元結尾者path.dirname會取到再上一層而清錯資料夾, 故不收
    if (!isPathStr(tar)) {
        return rejectWpt('WPT_INVALID_FPTAR', 'invalid tar: must be a non-empty string')
    }
    let tarName = _.head(_.split(path.basename(tar), '.')) //'app'
    if (/[/\\]$/.test(tar) || tarName === '') {
        return rejectWpt('WPT_INVALID_FPTAR', 'invalid tar: must be a path of an html file')
    }

    //check, src須為既有檔: rollupFiles會先清空fdTar才逐檔轉譯, 故須於此先查, 否則輸入檔打錯時既有產物已被清掉; 絕對路徑置於錯誤物件(同rollupFile)
    if (!w.fsIsFile(src)) {
        return rejectWpt('WPT_INVALID_FPSRC', 'invalid src: must be an existing file', { fpSrc: path.resolve(src) })
    }

    //param, 不含資料夾者之所在夾為工作目錄('.'), Windows下兩種分隔字元皆可
    let fdSrc = path.dirname(src)
    let fdTar = path.dirname(tar)
    let srcName = path.basename(src) //'App.vue'

    //opt, 各鍵為undefined或null皆取預設(以??判定; lodash之get對null回null, 會內插成字串null)
    let htmlLang = opt.htmlLang ?? 'zh-tw'
    let title = opt.title ?? ''
    let head = opt.head ?? ''
    let newVue = opt.newVue ?? ''
    let globals = opt.globals ?? {}
    let external = opt.external ?? []

    //h
    let h = `
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${htmlLang}">
<head>
    <meta http-equiv="content-type" content="text/html; charset=UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, minimal-ui">
    <meta http-equiv="X-UA-Compatible" content="ie=edge">
    <title>${title}</title>

    <!-- @babel/polyfill已廢棄 -->
    <script nomodule src="https://cdn.jsdelivr.net/npm/@babel/polyfill@7.12.1/dist/polyfill.min.js"></script>
    
    <!-- vue -->
    <script src="https://cdn.jsdelivr.net/npm/vue@2.x/dist/vue.min.js"></script>

    ${head}

    <!-- ${tarName} -->
    <script src="${tarName}.umd.js?${Date.now()}"></script>

</head>
<body style="font-family:'Microsoft JhengHei','Avenir','Helvetica'; padding:0px; margin:0px;">

    <div id="app">
        <w-app></w-app>
    </div>

    <script>

        //install app
        Vue.component('w-app',${tarName})

        //initialize
        new Vue({
            el: '#app',
            ${newVue}
        })

    </script>

</body>
</html>
`

    //fsCreateFolder
    w.fsCreateFolder(fdTar)

    //rollupFiles
    await rollupFiles({
        fns: `${srcName}`,
        fdSrc,
        fdTar,
        nameDistType: 'kebabCase',
        hookNameDist: () => {
            return tarName
        },
        globals,
        external,
    })

    //app.html
    fs.writeFileSync(path.join(fdTar, `${tarName}.html`), h, 'utf8')

}


export default rollupVueToHtml
