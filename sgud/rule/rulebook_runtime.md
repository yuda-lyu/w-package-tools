# 規則帳本:產物之引用、import.meta 與執行端

本檔由 `rulebook_bundle.md` 於 2026-12-30 續拆(只搬移,標題與內容不變),索引見 `rulebook.md`.內文之「本檔」「上節」「下表」等為拆分前之說法.

### R16 引用類:產物仍引用之無法解析裸引用一律建置失敗(Node 內建模組除外);commonjs 動態 require 樁之未受守衛呼叫即失敗;瀏覽器 worker 之 inner 不得引用外部模組

(2026-10-16 run02 新增;主控裁示 Q1=U4、Q2=U8、Q7;外審 opus/sol/muse 修正後定稿。)

- **規則**:①`rollupFileCore` 以 `onwarn`(log 掛鉤只此一個;2026-10-16 訂此規則時因下游實裝之 rollup 最舊為 3.20.2 而不用 onLog,2026-11-11 pt395 起依 rollup 4、2026-12-30 pt1932 起依 rollup 5,onLog 雖可用仍不並用)記錄 rollup 之 `UNRESOLVED_IMPORT`(照常輸出警告),由檢查外掛 `genBuildCheck` 於 `renderChunk` 依**產物**判定:來源仍在 `chunk.imports`/`chunk.dynamicImports`(被 tree-shaking 移除者不擋,如 sideEffects:false 套件未被使用之子模組)且非 Node 內建模組即 `this.error`(pluginCode `UNRESOLVED_IMPORT`,訊息附 `opt.external` 之全名/RegExp 指引);只以動態 `import()` 引用且各處皆受守衛(同一函數內之 try 區塊、`.catch`、`.then` 第二參數)者為選用相依,只警告(`WPT_UNRESOLVED_OPTIONAL`)。Node 內建模組之判定:執行建置之 Node 之 `module.isBuiltin`(含 `node:` 前綴與 `stream/promises` 等子路徑;**不可**以 `node:` 前綴一律視為內建:不存在之 `node:xxx` 會被放行而產物載入即 `No such built-in module`)。確為執行期由使用端提供之模組以既有之 `opt.external` 明列(external 先於解析,不發警告),不新增選項。②**產物不可能取得內建模組者不豁免**:format 為 iife(external 以全域識別子傳入),或 runin browser 且 bNodePolyfill(polyfill 未涵蓋者成為瀏覽器內之 require)時,產物之外部引用中有未明列於 external 之內建模組即 `this.error`(`WPT_BUILTIN_UNAVAILABLE`)。③commonjs 動態 require 樁:@rollup/plugin-commonjs 把 `require(非字面值)` 與非呼叫之 `require` 參照換成引用 `\0commonjs-dynamic-modules` 之 `commonjsRequire`(呼叫即拋 `Could not dynamically require`);該模組在產物內時,引用它之模組有未受守衛之呼叫或非呼叫之參照(`typeof` 不計)即 `this.error`(`WPT_DYNAMIC_REQUIRE`,列出模組);只在 try 區塊內呼叫者只警告(`WPT_DYNAMIC_REQUIRE_GUARDED`,catch 必走)。④rollupWorkerCore 以 `rollupFileCore(rpOpt, { workerInner: runin })`(第二參數,不經公開 opt)建 inner;runin browser 之 inner 有任何外部引用(含內建模組與列於 external 者)或未受守衛之 free `require`(ESM 原始碼直寫者不經 commonjs 而原樣保留;排除 `typeof require`、以 `typeof require` 為條件之分支與 try 區塊內者)即 `this.error`(`WPT_WORKER_EXTERNAL`)。
- **理由**:rollup 對裸引用解析失敗只警告並當 external(rollup.js:26041-26057),建置 exit 0 而產物載入即 `Cannot find module`(瀏覽器 worker 內為 `require is not defined`);w-pksupdate 以離開碼與 `[RollupError]` 判定,看不到警告。以 `this.error` 拋出者為 RollupError,呼叫端自接 catch 印出時輸出仍含 `[RollupError]`。對標:vite 7 對 UNRESOLVED_IMPORT 一律 throw(僅 `?commonjs-external` 例外),esbuild 與 webpack 對**未受守衛**者為錯誤、對 try 內之選用相依放行或降為警告(vite 8 亦放行);本規則與後者一致。內建模組豁免:全庫 23 套件以預設 runin browser 建置 Node 用之 umd,不豁免即全數誤傷(run01 全庫實跑)。commonjs 動態 require 樁:建置無任何警告而執行期必拋,全庫 w-orm-reladb、w-orm-mdb 之 dist 因此壞(`src/requireModel.js:2`)。
- **站點**:`src/buildCheck.mjs`(`isNodeBuiltin`、`isListedExternal`、`genBuildCheck`、`getDynImportSites`、`getStubRefs`、`findFreeRequires`);`src/rollupFile.mjs`(`onwarn`、外掛置於 terser 之前、`rollupFileCore` 之第二參數);`src/rollupWorkerCore.mjs`(`workerInner`)(皆已套)。全部建置入口經 `rollupFileCore`,一處生效。
- **已知限制**:`opt.external` 以全名比對(陣列元素可為 RegExp),列套件名不涵蓋其深層子路徑;rollupFile 只接受陣列之 external(函數被忽略,下游現無);非字面值之動態 `import(變數)` 不經解析,建置不擋(執行期相對產物位置解析);commonjs 於 try 內之字面 `require('x')` 預設保留原生(`ignoreTryCatch`),不經解析;bNodePolyfill 把 `fs` 等映射為空殼,呼叫其成員仍壞(屬 polyfill 之設計);內建模組之判定依執行建置之 Node 版本(`module.isBuiltin` 需 Node ≥18.6);受守衛之判定以同一函數內之語法位置為準,不追跨函數之控制流;runin browser 之一般產物(非 worker、未開 bNodePolyfill)引用內建模組照常建置(Node 用之 umd 合法,瀏覽器用途屬呼叫端以 runin、external、bNodePolyfill 設定之責任)。
- **語法樹之走訪**(2026-12-30 pt1932,晚於 1.1.47):`src/buildCheck.mjs` 之 `walkAst` 以 `for…in` 列舉欄位(含原型上者),略過 `walkKeysSkip`(`loc`、`range`、`start`、`end`、`parent`)。rollup 5 交給外掛之 `info.ast`,其節點自有之鍵只有 `start`、`end`,其餘欄位在原型上:以 `Object.keys`、展開、`JSON.stringify`、`hasOwn` 讀取者取不到子節點,檢查即漏擋(動態 require、受守衛之判定)或誤擋(選用相依)而不報錯。acorn 與 `this.parse` 所得仍為一般物件,兩種皆須走得到。盤點:`git grep -nE "Object\.(keys|entries|values)\(" -- src/buildCheck.mjs src/externalInterop.mjs`,命中者不得以語法樹節點為引數。
- **測試**:`test/unit-buildCheck.test.mjs` 之「引用類」10 條與「語法樹之走訪」1 條。

### R17 import.meta 類:非 es 格式之 url 以外屬性未受守衛即失敗;`import.meta.url` 用本套件之墊片,於 Node 依 `__filename`、與有無全域 `document` 無關;墊片被劫持即失敗(壓縮前後各查一次);worker inner 不得使用 import.meta.url

(2026-10-16 run02 新增;主控裁示 Q3=T1、Q4;外審修正後定稿。2026-11-11 pt395 依 rollup 4 改寫②之理由與測試。2026-12-30 pu1974 改寫:墊片由 rollup 預設者改為本套件自給,②之錨點與名稱改寫,並於壓縮後再查一次;四之一之[壓縮後墊片被改綁][墊片錨點過寬]兩項由此結案。)

- **規則**:檢查外掛 `genBuildCheck`(置於 terser 之前)以 rollup 之 `resolveImportMeta` 掛鉤記錄**存活**之 import.meta 取用——rollup 只對 tree-shaking 後存活者呼叫此掛鉤(帶屬性名;裸用或非常值計算屬性為 null),故死碼內之取用不誤擋。①format 非 es、非 system(兩者原樣保留 import.meta)時:存活之 url 以外屬性 P,若同模組內 P 無任何受守衛之取用(`typeof`、if／三元／while 之條件、`&&`／`||`／`??` 之左運算元、相等比較、其後為可選鏈 `?.`)即 `this.error`(`WPT_IMPORT_META_PROP`)——涵蓋 `dirname`、`filename`、`resolve`、`main` 與未受守衛之 `env.X`、`glob()`、`hot` 等;對 import.meta 成員之寫入(賦值、遞增減、delete)一律錯誤;存活之裸用依 AST 分類:只判斷存在與解構只取 `url` 者照常,解構取出其他屬性、rest、別名或非常值計算屬性即錯誤。②umd、cjs 之 url 見下〈墊片〉〈墊片之檢查〉。③`workerInner` 時掛鉤回 null(交還 rollup 之預設),存活之 url(含經別名、解構取得者)即 `this.error`(`WPT_WORKER_IMPORT_META`);只判斷存在之守衛(如 `import.meta.hot ? 1 : 7`)照常。
- **墊片**(單一擁有者 `src/buildCheck.mjs` 之 `genImportMetaUrl`;掛鉤對 `import.meta.url` 回傳運算式,對裸用回傳 `({ url: 運算式 })`;`document.currentScript` 之快照由 `intro` 掛鉤補上,只在該次產出用到墊片時才加):

  | runin | 條件 | 有 `__filename` 時之值 | 其餘(同 rollup 預設墊片之瀏覽器分支) |
  |---|---|---|---|
  | `nodejs` | `typeof __filename === 'string'` | `require('u' + 'rl').pathToFileURL(__filename).href` | umd 無 `document` 者 `location.href`;有者 `document.currentScript` 之 `src`,沒有則以 `document.baseURI` 求 |
  | `browser`(含未給) | 同上,且(沒有 `document`〔umd 另沒有 `location`〕,或 `globalThis.process.versions.node` 為字串) | 由 `__filename` 自行換算(`file:` + `encodeURI` …),不引用 `require` | 同上 |

  - es、system 原樣保留,iife 交還 rollup,三者之產物與不掛檢查外掛者逐字相同。
  - `browser` 不寫 `require('url')`:webpack 5 之 web 目標找不到 `url` 即建置失敗(rollup 之預設墊片即有此問題)。換算涵蓋磁碟代號、`\\?\` 與 `\\?\UNC\` 前綴、網路分享、posix 路徑,經 `fileURLToPath` 還原皆同 Node 之 `pathToFileURL`;`~` 是否編碼依 Node 版本而異,還原相同。
  - 判斷 Node 用 `globalThis.process`,不用裸名 `process`、`module`:Node 端套件常有 `import process from 'process'`,裸名會綁到該匯入,原可建置者即失敗。
  - 不用 `?.` 等新語法:掛鉤之回傳值不經 babel 轉譯。
- **墊片之檢查**:`checkShims` 以 acorn 解析輸出、eslint-scope 7 分析作用域(`fallback` 逐鍵走訪而略過 `parent`、`ignoreEval:true`)。**有無產生墊片決定是否核對**(2027-01-02):只取用 `import.meta` 本身而未取 `url` 者(`typeof import.meta`、`if (import.meta)`)亦由掛鉤給墊片,同樣可能被劫持;沒有墊片者不解析產物。①錨點:`new URL('<本產物檔名>', X.baseURI)` 往外找「一分支為檔案網址」之條件運算式(`findShims`);檔案網址之形由 `isShimFileUrl` 認定,含其值不被使用時壓縮器只留下之 `<路徑>.replace(/[?#]/g, …)`;只有單獨之 `pathToFileURL(__filename)` 者為使用者自己之呼叫,不是墊片。②壓縮前找到之個數少於所給者即 `WPT_IMPORT_META_SHIM_UNKNOWN`(fail-closed,逐處核對,不以「至少一處」為足)。③墊片內之識別字,除快照須有宣告外,皆須在 `shimNames` 內且未綁到產物內之宣告,否則 `WPT_IMPORT_META_SHIM`(訊息含宣告種類與輸出行號)——**依輸出之實際綁定判定,不依原始碼之宣告**;cjs 沒有包裝函數,其最外層宣告於 eslint-scope 不作靜態解析(`resolved` 為 null),另查 `globalScope.set`。④壓縮後(`pluginMin`,置於 terser 之後)再做③,並以「有錨點而認不出墊片者多於壓縮前」判 UNKNOWN;墊片可能因死碼移除而變少,故不比個數。分析器拋錯為 `WPT_CHECK_PARSE`。
- **理由**:rollup 之預設墊片於 umd 先判有無 `document`:Node 內已有全域 `document` 者(測試環境、伺服端渲染、假 DOM),`document.baseURI` 為 `about:blank` 時 `new URL` 拋 `ERR_INVALID_URL` 而整個產物載入失敗,為 `http://localhost/` 之類時得到錯的位置,其後之 `fileURLToPath`、`createRequire` 才失敗。CommonJS 之 `__filename` 即產物檔本身,不必看瀏覽器全域。多數 Node 端套件以預設之 `browser` 建置,故 `browser` 亦須先判 Node。url 以外屬性,rollup 於非 es 格式一律換成 `undefined`。
  - **rollup 之避讓範圍**(5.2.1 實測;4.67.4 起相同):`document`、`require`、`URL` 於使用 import.meta 處之各層作用域皆改名避讓,不會被綁走;`__filename` 只於模組頂層改名(`__filename$1`),函數參數、區域宣告、catch 參數、區塊、迴圈內者不改名;`location`、`globalThis`、`encodeURI`、`encodeURIComponent` 皆不避讓。
  - **terser 會改綁**:預設參數內之 `import.meta.url` 與函數本體之同名 `var` 並存時,未壓縮正確,terser(5.51.2)把預設參數內之全域參照改綁到本體之 `var`;只在壓縮後看得到,故須查兩次。
- **站點**:`src/buildCheck.mjs`(`genBuildCheck` 之 `plugin` 與 `pluginMin`、`genImportMetaUrl`、`findShims`、`checkShims`、`getMetaUses`、`isTestContext`、`analyzeScope`);`src/rollupFile.mjs`(`plugin` 在 terser 之前、`pluginMin` 在其後);`src/rollupWorkerCore.mjs`(`workerInner`)(皆已套)。相依:`acorn`、`eslint-scope`(直接相依;**頂層須為 7.x**:5.1.1 不認得 class static block 而誤判劫持)。
- **已知限制**:產物以外部引用載入之相依有其自己之墊片,該相依未以新版重建者,於有全域 `document` 之 Node 仍載入失敗(pu1974 實測,失敗之堆疊指向相依之 `dist`),故重建須依相依順序;受守衛之判定以模組為單位(同模組有一處受守衛之 P,其他 P 之取用亦放行);同名宣告之值與全域相同者(如 `const location = globalThis.location`)亦擋(保守);`import.meta.url` 為產物檔之 URL,不是原始碼位置(見四之二);再經 webpack、vite 打包者得瀏覽器分支之值;由 `<script>` 載入而頁面同時有真的 Node 與 `__filename`(如開啟 Node 整合之桌面殼層)者得 `__filename` 所指之檔。升級 rollup、terser 時跑下列測試即可知避讓範圍與墊片之形有無改變。
- **測試**:`test/unit-importMetaUrl.test.mjs`(Node 之 5 種全域環境 × runin × umd、cjs × 壓縮與否;只取用 `import.meta` 本身者之改綁、照常與壓縮後墊片之值不被使用;沒有墊片者不解析;特殊字元與各種路徑;沒有 `__filename` 之環境與再經打包之 worker 和 rollup 預設墊片逐值相同;改綁、改形、無法解析、使用者自己之同名呼叫,壓縮前後;他區塊之同名宣告與直接 `eval`)、`test/e2e-importMetaUrl.test.mjs`(真瀏覽器之 `<script>`、動態插入、內嵌、classic worker 之 `importScripts`,與 rollup 預設墊片同頁對照)、`test/unit-buildCheck.test.mjs` 之「import.meta 類」12 條(各宣告形式、跨模組、非 url 屬性、worker inner)。再打包以 webpack 5 手動驗(本套件未裝 webpack),自動測試以「產物不含 `require` 與 `pathToFileURL`、於沒有任何 Node 名稱之環境可載入」代之。

### R30 建置產物不得含建置機路徑,且同一原始碼於不同資料夾建置之產物相同

(2026-12-17 排程第 1277 項 pt1277 新增。需求出處:外部審計:vue 建置之產物(樣式之 inline source map、`<style>` 內之 sourceURL)含建置機之完整路徑,scopeId 隨建置資料夾而異。)

- **規則**:經 `rollupFile` 之建置,其產物(含 `.map`)不含建置機之完整路徑(任何寫法,含去磁碟代號者);同一原始碼、同一建置參數、同一版相依,於兩個不同絕對路徑之專案資料夾建置,vue 與 polyfill 之產物逐位元組相同。
- **作法與理由**:
  - ① vue(`src/rollupVue.mjs`):rollup-plugin-vue 5.1.9 預設(非 production)之 scopeId 為 hash(完整路徑+原始碼);樣式 map 之 sources 為完整路徑並含整份 sfc 原始碼而嵌入產物;`<style module>` 類名以相對 cwd 之資料夾組成(跨磁碟機即完整路徑)。以外掛正式選項處理:`beforeAssemble` 移除樣式 map、scopeId 改為 sha256(檔名、原始碼、編譯後之模板與樣式〔不含舊 id〕);`style.postcssModulesOptions.generateScopedName` 改為「檔名-類名-雜湊」。檔名與原始碼由包住 `transform` 之 `AsyncLocalStorage` 帶入(多檔並行轉譯各自獨立)。script 之 `needMap` 保留,產物 `.map` 之 sources 不變(壓縮產物只有 mappings 隨內容改變)。
  - **scopeId 不可只取檔名+原始碼**(該外掛 production 時之取法):`<style src>`、`<template src>` 之內容不在原始碼內,兩元件 sfc 逐字相同時同 id,樣式注入器依 id 去重,後者之樣式不被注入。
  - ② bNodePolyfill(`src/rollupNodePolyfills.mjs`):原外掛以 baseDir '/' 算 `__dirname`、`__filename`,得建置機路徑(去磁碟代號、反斜線未跳脫而值毀損),其虛擬模組 id 為隨機字串並寫入 `.map` 之 sources。改為相對 cwd 之 posix 路徑(`JSON.stringify` 跳脫)、id 由相對路徑決定、不入 sources;`__filename` 沿用原外掛行為(值同 `__dirname`)。注入範圍(cwd 之 `node_modules` 內之 `.js`)由包裝以字串前綴判定(2026-12-28 排程第 1743 項;R38):原外掛以 glob 判定,資料夾路徑含圓括號、大括號時被當成樣式語法而完全不注入。win32 之比對不分大小寫(晚於 1.1.46;工作目錄之大小寫依啟動方式而異,與模組識別字不同時原本一個都不注入而不報錯),其餘平台照字面。
  - ④ `.map` 只含來源對應,不含 `scopes`、`ranges`(`src/rollupFile.mjs` 之 `sourcemapScopes: false`;晚於 1.1.47):rollup 5 預設開啟,map 約大一成而沒有讀取者,且只對未經外掛改寫之模組寫入。
  - ③ `.map` 之 sources(`src/rollupFile.mjs` 之 `sourcemapPathTransform`):來源與輸出分屬不同根(跨磁碟機)時 rollup 只能給完整路徑,改只留檔名;相對路徑者原樣。
- **站點全集**(產生產物之路徑皆經 `rollupFileCore`;`rollupFiles`、`rollupVueToHtml` 經 `rollupFile`):

| 產物來源 | 狀態 | 判準/證據 |
|---|---|---|
| `.vue`(含 `rollupVueToHtml` 之 app.umd.js) | 已套① | `test/unit-buildPath.test.mjs` |
| bNodePolyfill 之 `__dirname`、`__filename` | 已套② | 同上 |
| 各產物 `.map` 之 sources | 已套③ | 同根時本即相對;跨根之案見同上 |
| `.js`、`.mjs`、`.json` 之一般打包 | 未套(本即無路徑) | `.map` 為相對路徑、模組 id 不寫入程式;兩資料夾建置之探測逐位元組相同(pt1277) |
| `.css`、`.module.css`(rollup-plugin-postcss 之 inject) | 未套(本即無路徑) | 類名不隨資料夾;探測逐位元組相同;不附樣式 map |
| commonjs 之動態 require 樁 | 未套(本即無路徑) | 訊息不含路徑(未提供 `dynamicRequireTargets`,故無虛擬資料夾) |
| worker、parfor(`rollupWorker`、`rollupParfor`、`rollupWorkerCore`) | 未套(本即無路徑) | 兩資料夾建置之探測逐位元組相同;inner 以 base64 內嵌之碼亦出自上列打包 |
| `rollupCode` | 未套(非路徑) | 不含路徑;`bMinify: false` 時隨機之暫存檔名成為變數名,產物不可重現(四之二) |
| `rollupVueToHtml` 之 html | 未套(非路徑) | `?${Date.now()}` 快取版號使 html 逐次不同;不含路徑 |

- **盤點指令**:見頂部表 R30 兩列。改打包外掛或其版本時重跑本表之測試。
- **測試**:`test/unit-buildPath.test.mjs`(17 案;以子程序於兩個不同名稱、層數之專案資料夾建置後比對,洩漏偵測器另有自檢)。
- **不在本規則內**:原始碼換行(CRLF、LF)不同之兩份 checkout 屬不同原始碼;原始碼與 `opt.replace` 之值自行寫入之路徑字面值照原樣進產物。

### R37 被打包之 lodash-es:產物與原始碼形式同一行為

(2026-12-28 排程第 1696 項新增;緣由:w-orm 系列發現打包後之 `cloneDeep` 使 `Buffer` 共用記憶體.)

- **原因**:`_cloneBuffer.js`、`isBuffer.js`、`_nodeUtil.js` 以 `typeof exports` 判斷自己是否為 CommonJS 模組.原始碼為 ES 模組,為否;umd、cjs 產物於 Node 載入時看得到產物外層之 `exports` 與 `module`,變為是,`Buffer` 改走 `buffer.slice()`(同一塊記憶體).各套件之測試多以 `src` 執行,測不出.
- **規則**:
  1. 打包 lodash-es 一律經 `lodashPatch`:含該判斷之檔最前方宣告同名區域變數 `exports`、`module`(值為 `undefined`),rollup 合併時自動改名.不比對其程式碼之寫法,lodash 改版不會使修正靜默失效.
  2. `Buffer` 因此由 `_cloneTypedArray.js` 複製;其 `new typedArray.constructor(` 對 `Buffer` 為已棄用之 `new Buffer()`(產物不在 `node_modules` 內者印一次 DEP0005),改用 `Buffer.from(緩衝區, 位移, 長度)`.字樣對不上時不改,只多一次警告.
  3. 兩者加於首列之前而不增列.
  4. 只處理 `node_modules/lodash-es/` 直下之 `.js`;使用者自己之程式碼與其他套件不變.
- **已知限制**:CommonJS 版之 `lodash` 經 commonjs 外掛打包者不在此內(自有套件只有 w-auto-sequelize 使用,且其不複製 `Buffer`).lodash 不支援之型別(`BigInt64Array` 於最外層得空物件)照舊.
- **盤點**:`git grep -n "typeof exports" -- src`(本庫自己之產碼模板除外,不得另有判斷 lodash 環境之處);lodash-es 升版後以 `grep -l "typeof exports" node_modules/lodash-es/*.js` 核對仍為上列三檔.
- **測試**:`test/unit-lodashPatch.test.mjs`(9 案:umd、cjs × 壓縮與否於 Node 載入,各函數之結果與原始碼形式逐項相同;瀏覽器環境;不印警告;使用者程式碼不受影響;不增列).對 1.1.43 之 `src`:標[紅]之 5 案皆紅,標[對照]之 3 案皆綠.

### R43 未給 runin 而產物實為 Node 端者:依賴以瀏覽器版被打包時警告

(2026-12-29 pt1875 新增,晚於 1.1.46;排程第 1865 項.)

- **規則**:
  1. `runin` 未給(或給了而無效)即取預設 `browser`,依賴之 `browser` 欄位因而生效.此時產物引用 Node 內建模組,又含某依賴之瀏覽器版檔案者,建置完成後印一則 `warning: …`,列出內建模組與該等依賴之名稱,並說明 Node 端套件應給 `runin: 'nodejs'`.只警告,產物、回傳值、離開碼不變.
  2. 不警告者:已給 `runin`(含明給 `browser`)、`bNodePolyfill` 為 `true`、產物不引用內建模組、產物不含任何瀏覽器版檔案.`util`、`events`、`buffer` 等另有同名套件供瀏覽器使用者,不視為內建模組.
  3. 瀏覽器版檔案之判定:檔案位於 `node_modules` 且有程式碼進入產物,而相對路徑之某段為 `browser`(以 `/`、`.`、`-`、`_` 分段),或為該依賴 `package.json` 之 `browser` 欄位所指.兩版無差異者列於 `depsSame`,執行時才擇一者列於 `depsBoth`(產物兼含其 Node 版即不列);兩表與主控之打包檔盤點工具相同,增列時兩處同改.
- **單一擁有者**:`src/browserFiles.mjs` 之 `genBrowserWarning`,只由 `rollupFileCore` 於產出後呼叫.`rollupCode` 先補了 `runin` 預設值,以內部參數 `bRuninDefault` 告知.`rollupWorker`、`rollupWorkerCore`、`rollupParfor` 之內部建置皆明給 `runin`,不警告.
- **理由**:以預設之瀏覽器版打包 Node 端套件時建置成功,而依賴少了檔案、串流等功能,只在執行到該處才失敗.
- **測試**:`test/unit-browserFiles.test.mjs`(8 案,含純瀏覽器套件不警告、產物逐位元組不變).

### R44 瀏覽器產物直接使用 Node 全域者警告

(2026-12-30 pu1974 新增,晚於 1.1.48。需求出處:使用端於瀏覽器執行到某分支才得 `ReferenceError`,建置時沒有任何提示。)

- **規則**:
  1. `runin` 為 `browser` 且 `bNodePolyfill` 為 `true` 時,產物內有未匯入即使用而未受守衛之 Node 全域(`process`、`global`、`Buffer`、`setImmediate`、`__dirname`、`__filename`)者,以 `this.warn` 印一則警告(`WPT_NODE_GLOBAL`),逐模組列出檔與名稱。只警告,產物、回傳值不變。瀏覽器 worker 之 inner 亦查。
  2. 不警告者:只以 `typeof` 判斷;位於以 `typeof <同一名稱>` 為條件之分支內(含該分支內所建立之函數);位於 `try` 區塊內;經 tree-shaking 移除;由模組匯入、參數或區域變數宣告;物件屬性(含 `globalThis.process`)。
  3. `bNodePolyfill` 未開者不查:以全庫 138 個套件之現行設定實際建置(169 份產物)統計,若一併查則命中 70 個套件,其中 63 個之產物引用 `fs` 等 Node 專屬模組,是未給 `runin` 而以預設之 `browser` 建置之 Node 端套件,使用 `process` 為正常;其餘 7 個有 5 個只於 Node 執行,1 個之命中在寫檔用之函數內,1 個與前述各套件所含之 `echarts`、`axios`、`entities`、`hash-wasm`、`zstddec` 皆先以他法確認環境才使用。每次建置固定出現之警告會被忽略。`bNodePolyfill` 為 `true` 者已表明供瀏覽器使用,現有 1 個套件(4 份產物),命中 0。
- **判定**:逐模組以 tree-shaking 後之程式碼(`chunk.modules[id].code`)找自由參照,再以整個產物確認該名稱確為全域(他模組匯入之 `process` 於打包後成為頂層變數)。作用域分析、`try` 與 `typeof` 守衛之判定沿用 R16、R17 所用之 `analyzeScope`、`inTryBlock`、`guardedByTypeof`,不另寫一套;差別只在本條之守衛可跨函數邊界(`bCrossFun`)。
- **單一擁有者**:`src/buildCheck.mjs` 之 `findNodeGlobals`(名單為 `nodeGlobals`),只由 `genBuildCheck` 之 `renderChunk` 呼叫。
- **理由(警告而不注入)**:`rollup-plugin-node-polyfills` 之 `include` 選項給了值即不限注入範圍,可把注入擴及自己之原始碼,但不採用(以同一支小樣本注入與不注入各建一次,實測):①注入後 `typeof process !== 'undefined'` 恆成立,原始碼以它區分 Node 與瀏覽器者於瀏覽器改走 Node 分支(回傳值由 `browser` 變 `node`);②每個用到之名稱都帶入 polyfill:壓縮後用 `Buffer` 者由 0.3 KB 增為 21.8 KB,既有套件之產物隨之改變;③`__dirname`、`__filename` 得到建置機之路徑,牴觸 R30,且錯得更晚;④`setImmediate` 不在其可注入之名單,仍須另行提示。警告則不改任何產物,由作者決定匯入或加守衛。
- **已知限制**:守衛只認上列語法位置;先以變數記下判斷結果(`let isNode = typeof process !== 'undefined'`)、或以 `if (typeof process === 'undefined') return` 提前返回者仍會警告。polyfill 外掛不在工作目錄之 `node_modules` 內時(如安裝於上層資料夾),外掛自己之模組不會被注入而列入警告,其產物於瀏覽器確會失敗(注入範圍見 R38)。
- **盤點**:`git grep -n -e findNodeGlobals -e WPT_NODE_GLOBAL -- src`,只在 `src/buildCheck.mjs`:定義、呼叫、警告與檔頭說明。
- **測試**:`test/unit-nodeGlobals.test.mjs`(11 案:命中、受守衛、`try`、死碼、不是 Node 全域、各格式與壓縮、未開選項、產物無法解析、worker inner)。
