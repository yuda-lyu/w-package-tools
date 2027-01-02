import path from 'path'
import fs from 'fs'
import vm from 'vm'
import w from './wsemip.umd.js'
import rollupFiles from './rollupFiles.mjs'
import genInlineScript from './genInlineScript.mjs'
import { rejectWpt, isPathStr, snapOpt } from './wptCommon.mjs'


//globalRef, 於頁面取得umd產物所掛全域變數之運算式: rollup以點分段掛載(a.b掛於window.a.b); 名稱為合法識別字且非保留字者直接寫名稱, 其餘以字串取鍵
function globalRef(name) {
    if (/^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u.test(name)) {
        try {
            new vm.Script(`var ${name}`) // eslint-disable-line no-new
            return name
        }
        catch (err) {
            //保留字, 不能直接寫名稱
        }
    }
    return `window${name.split('.').map((s) => `[${JSON.stringify(s).replace(/</g, '\\x3C')}]`).join('')}` //<寫為跳脫碼, 字串值不變而不含</script>、<!--等會改變行內程式範圍之字樣(同genInlineScript, 帳本R35)
}


//encodeName, 檔名作為網址片段時, 只編碼會改變網址或屬性值意義之字元(含冒號: 其前之文字會被當成協定), 其餘(含中文)原樣
function encodeName(name) {
    return name.replace(/[%#?&"<>\\:\s]/g, encodeURIComponent)
}


//genAppHtml, 內部用(非公開API, 匯出供測試): 產生頁面內容; tarName為主檔名, hVue為載入vue之html, hApp為載入程式之html(null者為引用同目錄之js檔), 其餘同rollupVueToHtml之opt
function genAppHtml({ tarName, htmlLang, title, head, newVue, hVue, hApp }) {
    return `
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${htmlLang}">
<head>
    <meta http-equiv="content-type" content="text/html; charset=UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, minimal-ui">
    <meta http-equiv="X-UA-Compatible" content="ie=edge">
    <title>${title}</title>

${hVue}

    ${head}

    <!-- ${tarName.replace(/[<>]/g, encodeURIComponent)} -->
    ${hApp ?? `<script src="${encodeName(tarName)}.umd.js?${Date.now()}"></script>`}

</head>
<body style="font-family:'Microsoft JhengHei','Avenir','Helvetica'; padding:0px; margin:0px;">

    <div id="app">
        <w-app></w-app>
    </div>

    <script>

        //install app
        Vue.component('w-app',${globalRef(tarName)})

        //initialize
        new Vue({
            el: '#app',
            ${newVue}
        })

    </script>

</body>
</html>
`
}


/**
 * 使用rollup轉譯Vue檔案並產生瀏覽用的html檔
 *
 * @param {String} [src='./src/App.vue'] 輸入欲打包Vue檔案(*.vue)的位置字串，預設'./src/App.vue'
 * @param {String} [tar='./docs/examples/app.html'] 輸入輸出html的位置字串，並於該目錄下會出現打包後的js檔與map檔，檔名皆取其主檔名(只去除最後一個副檔名，可含點、連字號等)，html之副檔名固定為.html；該目錄會先被清空(opt.bInline為true者不清空)，故不得為工作目錄或其上層(如只給'app.html')，src亦不得位於該目錄之內，否則reject(WPT_CLEAN_FOLDER)且不刪除任何檔；給了而無效(空字串、非字串、含NUL字元、以分隔字元結尾、檔名以點起首)即reject(WPT_INVALID_FPTAR)，所在目錄建不起來(如其上層為檔案，或Windows上名稱為con等保留名、以點或空白結尾而不存在者)即reject(WPT_INVALID_FDTAR)，預設'./docs/examples/app.html'
 * @param {Object} [opt={}] 輸入其他設定物件，給了而非一般物件(陣列、函數、字串等)或不可讀者視為未給，預設{}
 * @param {String} [opt.htmlLang='zh-tw'] 輸入所產生html的lang字串，預設'zh-tw'
 * @param {String} [opt.title=''] 輸入標題字串，預設''
 * @param {String} [opt.head=''] 輸入head內額外html字串，預設''
 * @param {String} [opt.newVue=''] 輸入初始化(new Vue)內額外設定字串，預設''
 * @param {Array} [opt.globals={}] 輸入rollup不打包套件時內外部套件關聯性設定物件，預設{}
 * @param {Array} [opt.external=[]] 輸入rollup不打包套件清單陣列，預設[]
 * @param {Boolean} [opt.bInline=false] 輸入是否產生可離線開啟之單一html檔布林值，true時將vue與打包後之程式皆以明文內嵌(genInlineScript)，只寫出html而不寫js檔與map檔、不自CDN載入、不清空所在目錄；head、globals與external所引用者仍由使用者自行內嵌，預設false
 * @param {String} [opt.fpVue='./node_modules/vue/dist/vue.min.js'] 輸入opt.bInline為true時所內嵌之vue檔案位置字串，不為既有檔即reject(WPT_INVALID_FPVUE)，預設'./node_modules/vue/dist/vue.min.js'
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
    let tarName = path.parse(tar).name //'app', 只去除最後一個副檔名
    if (/[/\\]$/.test(tar) || tarName === '' || tarName.startsWith('.')) {
        return rejectWpt('WPT_INVALID_FPTAR', 'invalid tar: must be a path of an html file')
    }

    //check, src須為既有檔: rollupFiles會先清空fdTar才逐檔轉譯, 故須於此先查, 否則輸入檔打錯時既有產物已被清掉; 絕對路徑置於錯誤物件(同rollupFile)
    if (!w.fsIsFile(src)) {
        return rejectWpt('WPT_INVALID_FPSRC', 'invalid src: must be an existing file', { fpSrc: path.resolve(src) })
    }

    //param, 於進入時即取絕對路徑(帳本R38); 不含資料夾者之所在夾為工作目錄, Windows下兩種分隔字元皆可
    let fdSrc = path.dirname(path.resolve(src))
    let fdTar = path.dirname(path.resolve(tar))
    let srcName = path.basename(src) //'App.vue'

    //opt, 各鍵為undefined或null皆取預設(以??判定; lodash之get對null回null, 會內插成字串null)
    let htmlLang = opt.htmlLang ?? 'zh-tw'
    let title = opt.title ?? ''
    let head = opt.head ?? ''
    let newVue = opt.newVue ?? ''
    let globals = opt.globals ?? {}
    let external = opt.external ?? []
    let bInline = opt.bInline === true
    let fpVue = opt.fpVue ?? './node_modules/vue/dist/vue.min.js'

    //check, 所內嵌之vue須為既有檔, 先於轉譯與任何寫入; 絕對路徑置於錯誤物件(同src)
    if (bInline && !isPathStr(fpVue)) {
        return rejectWpt('WPT_INVALID_FPVUE', 'invalid opt.fpVue: must be a non-empty string')
    }
    fpVue = bInline ? path.resolve(fpVue) : fpVue
    if (bInline && !w.fsIsFile(fpVue)) {
        return rejectWpt('WPT_INVALID_FPVUE', 'invalid opt.fpVue: must be an existing file', { fpVue })
    }

    //optRollup
    let optRollup = {
        fns: `${srcName}`,
        fdSrc,
        nameDistType: 'kebabCase',
        hookNameDist: () => {
            return tarName
        },
        globals,
        external,
    }

    //hVue, hApp, vue自CDN載入而程式為同目錄之js檔; bInline時皆以明文內嵌
    let hVue = `    <!-- @babel/polyfill已廢棄 -->
    <script nomodule src="https://cdn.jsdelivr.net/npm/@babel/polyfill@7.12.1/dist/polyfill.min.js"></script>
    
    <!-- vue -->
    <script src="https://cdn.jsdelivr.net/npm/vue@2.x/dist/vue.min.js"></script>`
    let hApp = null
    if (bInline) {
        let codes = await rollupFiles(optRollup) //未給fdTar為回傳程式碼, 不清空亦不寫檔
        hVue = `    <!-- vue -->
    ${genInlineScript(fs.readFileSync(fpVue, 'utf8'))}`
        hApp = genInlineScript(codes[0])
    }

    //h
    let h = genAppHtml({ tarName, htmlLang, title, head, newVue, hVue, hApp })

    //fsCreateFolder, 失敗時不拋錯(回傳error物件), 由其後之檢查判定(同rollupFile)
    w.fsCreateFolder(fdTar)
    if (!w.fsIsFolder(fdTar, { followLink: true })) {
        return rejectWpt('WPT_INVALID_FDTAR', 'invalid tar: the folder containing it is not a folder and can not be created', { fdTar })
    }

    //rollupFiles
    if (!bInline) {
        await rollupFiles({ ...optRollup, fdTar })
    }

    //app.html
    fs.writeFileSync(path.join(fdTar, `${tarName}.html`), h, 'utf8')

}


export { genAppHtml }
export default rollupVueToHtml
