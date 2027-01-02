# 規則帳本:由元件產製之範例頁

本檔為 `rulebook.md` 之分冊(2027-01-01 起),總說明與〈分冊索引〉見該檔.相關者另見 R31(不帶動作檔、`<template>` 之範圍,`rulebook_docs.md`)、R6(換行,`rulebook_bundle.md`)、R33(`opt` 之檢測,`rulebook_option.md`)、R19(錯誤碼,`rulebook_error.md`).

### R45 範例頁自成一體:元件之最外層宣告與所支援之選項一併帶入,頁面沒有之名稱於產製時拋錯

(2027-01-01 pk2104 新增,晚於 1.1.49。需求出處:使用端——元件於 `<script>` 最外層宣告之變數、`watch` 等選項未帶入頁面,產製成功而頁面載入或操作時才 `x is not defined`。)

- **規則**:
  1. `parseVueCode(h, fn)` 以 `vue-eslint-parser` 之語法樹取 `<script>`,回傳 `{ tmp, data, mounted, computed, methods, extra }`;前五段中,改前取得到之寫法(縮排 4 格之 `data: function() {`、`mounted: function() {`、`computed: {`、`methods: {`)文字與改前相同,改前取不到而靜默給預設值者(`data() {}`、箭頭函數、`async`、字串鍵、其他縮排)改為取出;值外加之括號一併取出。`extra` 為 `{ fn, imports, declare, options }`,由呼叫端原樣交給 `extractHtml` 之 `opt.extra`。
  2. **最外層宣告**(`extra.declare`):`let`、`const`、`var`、`function`、`class` 依原文次序全取,`export const` 等取其宣告;`import`、`export default`、匯出清單不取。其餘最外層敘述只於用到這些宣告者(如對其加掛內容)才取,並於前加分號。頁面內宣告與 `new Vue` 置於同一函數內,同元件之模組作用域:不與頁面全域(如 `top`、`status`、`name`)相衝,也不外漏;並同模組為嚴格模式。
  3. **元件選項**:

     | 選項 | 處置 |
     |---|---|
     | `data`、`mounted`、`computed`、`methods` | 恆輸出,沒有者用預設值 |
     | `watch`、`props`、`created`、`beforeDestroy` | 有內容者經 `extra.options` 帶入;空物件、空陣列、無敘述之函數不帶入 |
     | `components`、`name`、`template` | 不帶入:元件由頁面之 `installVue` 註冊,`name` 只供顯示,`template` 由 `<template>` 取代 |
     | 其餘選項、展開運算(`...x`)、計算鍵、getter,以及 `export default` 不是物件常值(或 `Vue.extend` 之物件常值)、以 `export { x as default }` 匯出者 | 拋 `WPT_VUE_OPTION`,列來源檔名與全部名稱 |

     新增支援之選項只改 `src/parseVueCode.mjs` 之 `optsMore`。
  4. **名稱檢查**:`extractHtml` 於 `opt.procHtml` 之後、寫檔之前,查建立 vue 實例之行內 script 用到而頁面沒有之名稱,有即以 `WPT_PAGE_UNDEFINED` 拒絕,不寫檔、不只印警告;訊息列來源檔名(未知者依序為輸出檔名、標題)與名稱,另置於 `err.names`。該 script 無法解析者為 `WPT_PAGE_SYNTAX`。
  5. `extra` 未給、宣告與選項皆空者,前五段相同即頁面逐位元組同改前。
  6. **同名之先後**:`opt.newVue` 在前、元件之選項在後,同名者以元件為準;`opt.newVue` 內之名稱與最外層宣告同名者取宣告。
- **頁面上之名稱從何而來**(2026-12-31 盤點 14 個元件套件、543 個範例元件、2,065 頁):

  | 來源 | 判定 |
  |---|---|
  | JavaScript 與瀏覽器之內建 | 有轉交 `extra` 者:元件內之名稱不是匯入、不是宣告,即為執行環境之全域,不查;未轉交者以 eslint 之 `browser`、`es2024` 名稱表判定 |
  | `opt.head` 與版型所載入之外部程式檔 | 全域名稱為主檔名去除 `@版本`、`.umd`、`.min`、`.prod`、`.global`(自有套件與本套件之 umd 產物皆如此命名);不同者列於 `srcNames`(`vue` 為 `Vue`、`lodash` 為 `_`) |
  | 頁面之行內 script | 最外層宣告、未宣告即賦值者(嚴格模式內者不計:含 `'use strict'` 之程式或函數、class 本體,瀏覽器於該處拋錯而不建立全域;依 `eslint-scope` 之 `scope.isStrict`;2027-01-02)、對 `window`、`self`、`globalThis` 之屬性賦值者(須為頁面之全域;`let self = this` 等同名之區域變數不計) |
  | 呼叫端之 `opt.globalNames` | 照列;供外部檔之全域名稱與檔名不同等認不出者(如 `jquery.min.js` 之 `$`、`d3.v7.min.js` 之 `d3`)。14 個元件套件現皆不需要,故不為個別檔名增列規則 |

  註解內之標籤、`nomodule`、`type` 不是一般程式者不計;語法有誤之行內 script 於瀏覽器整段不執行,不提供名稱。
- **查哪些名稱**:有轉交 `extra` 者只查元件之匯入名稱,與瀏覽器必無之 Node 全域(`nodeGlobals` 與 `require`);匯入名稱與瀏覽器內建同名(如 `import name`)者,頁面取到的是內建者,仍列為沒有。以 `typeof` 或 `try` 守衛者不計(同 R44)。
- **為何不一律以名稱表判定**:Chromium 之 `window` 有 1,256 個名稱,eslint 之表缺其中 452 個(如 `showOpenFilePicker`、`EyeDropper`、`webkitURL`),會誤擋可用之頁面。未轉交 `extra` 者分不出匯入與全域,只能以表判定,另以 `opt.globalNames` 補列。
- **為何不查元件原始碼而查頁面**:`opt.procHtml` 會改寫內容,如圖示之匯入名稱於頁面已換成路徑字串,查原始碼即全數誤判。
- **站點**:`src/parseVueCode.mjs`、`src/extractHtml.mjs`、`src/pageNames.mjs`(已套)。使用端為 14 個元件套件之 `toolg/gExtractHtml.mjs`,須把 `fn` 給 `parseVueCode`、把 `extra` 給 `extractHtml` 才帶入宣告與選項;未改者只受第 3、4 點之檢查。
- **已知限制**:
  1. 沒有用到所宣告名稱之最外層敘述(如 `dayjs.extend(x)`、`window.foo = 5`)不帶入,須寫在 `opt.installVue`。元件以 `foo` 取用而頁面因此沒有者,有轉交 `extra` 時不會列出:它不是匯入,無從與瀏覽器之全域區分。不改為一律帶入:現有元件有供他用之 `window.inZone = true`,帶入即改變其頁面。
  2. `<script setup>` 不支援:沒有 `export default`,各選項取預設值而不拋錯。
  3. 外部檔有無真的提供該全域不查證(不下載);檔名與全域名稱湊巧相同而實際不同者不會被發現。
  4. `<template>` 內之運算式不查:Vue 以實例之屬性取值,不讀最外層宣告與匯入。
  5. 匯入之套件於頁面以全域另載入一份者,與元件套件內部所打包者不是同一實例;須同一實例者(如地圖類別之 `instanceof`)由該元件套件提供。
  6. 未轉交 `extra` 而頁面用到 eslint 8 認不得之語法(ES2025 起,如正規式之 `(?i:…)`)者,名稱表判定不出結果,該頁不檢查。元件之 `<script>` 用到此類語法者,`parseVueCode` 即拋 `WPT_VUE_SCRIPT`,故只會來自呼叫端自行組成之程式碼。
- **盤點指令**:見 `rulebook_inventory.md` 之 R45 各列。
- **測試**:`test/unit-vuePageNames.test.mjs`(37 案)、`test/unit-parseVueCode.test.mjs`、`test/unit-vuePage.test.mjs`(程式區塊語法不完整者)、`test/unit-optCheck.test.mjs`(`extra`、`globalNames` 給 `null`)。頁面以 vm 執行行內 script,取傳入 `Vue` 之選項實際呼叫,不比對產製之文字。
