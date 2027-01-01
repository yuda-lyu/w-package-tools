# 規則帳本

本檔為套件設計與開發階段之規則帳本,為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.

## 分冊索引

2026-12-26 起依類型分冊(只搬移,條號、節號、標題與內容不變).他處所引之「rulebook.md 之某條」依下表找到所在之檔.新增規則時編號續用、寫入所屬分冊,並更新本表.

| 檔 | 內容 | 條號或節 |
|---|---|---|
| `rulebook.md`(本檔) | 總說明、分冊索引、已確立的單一擁有者、已知缺陷與限制 | 〈二、已確立的單一擁有者〉、〈四之一、缺陷〉、〈四之二、設計限制〉 |
| `rulebook_inventory.md` | 各條之盤點指令、測試指令與現值(改動涉及某條時,動工前後各跑一次) | 〈盤點指令總表〉 |
| `rulebook_worker.md` | 輸入空間之軸、worker 之監聽與終止、隔離、資源釋放、方法呼叫之 this、事件、parfor | 〈〇、輸入空間之軸〉、R1～R4、R7、R8、R10、R13、R34、R41、R42 |
| `rulebook_bundle.md` | 補全解析、換行、名稱只作資料、建置期檢查、回傳程式碼模式、targets、匯出形狀、外部套件預設匯入、Node 內建模組自動列入、內嵌於 html、說明文件之記憶體 | R5、R6、R11、R12、R14、R15、R29、R32、R46、R35、R36 |
| `rulebook_runtime.md` | 引用類(無法解析之裸引用、動態 require 樁)、import.meta 與其墊片、建置機路徑、打包之 lodash、未給 runin 之警告、Node 全域之警告 | R16、R17、R30、R37、R43、R44 |
| `rulebook_option.md` | babel 轉譯隔離、`opt.replace`、公開入口之 opt 檢測、進入時取定工作目錄與輸入 | R25、R27、R33、R38 |
| `rulebook_clean.md` | 清空失敗即錯誤、暫存檔清理留痕、路徑在基準夾內之判定、輸入檢測先於清空與來源重疊、輸出檔相同即拒 | R18、R20、R26、R39、R40 |
| `rulebook_wsemip.md` | 內附 wsemi 之取用站點全集、逐版之差異與判準(`wsemip.umd.js`、`wpf.umd.js`、`wpf_pmSeries.umd.js`) | R18〈wsemip 站點全集與判準〉、R18〈wpf 內嵌 bundle 站點全集與判準〉 |
| `rulebook_error.md` | 錯誤一律往外拋、`WPT_` 碼 | R9、R19 |
| `rulebook_docs.md` | genDocsExams、genDocsDist、gh-pages、modifyReadme 與 API 標記區、動作檔 | R21、R23、R24、R22、R28、R31 |
| `rulebook_page.md` | 由元件產製之範例頁:最外層宣告、元件選項、頁面沒有之名稱 | R45 |
| `rulebook_tool.md` | 供各套件測試使用之工具:攔截對外連線、掃描伺服器日誌之引數 | R47、R48 |
| `rulebook_test.md` | 測試須有哪些、e2e 落地映射 | 〈三、測試須有哪些〉、〈服務與 port〉、〈契約映射〉、〈案例〉、〈已知缺口〉 |
| `rulebook_breaking.md` | 破壞性變更紀錄 | 〈五、破壞性變更紀錄〉 |

## 一、規則

本節各條已分冊,所在之檔見〈分冊索引〉.

## 二、已確立的單一擁有者

| 決定 | 擁有者 | 備註 |
|---|---|---|
| 自有套件網址之樣式、能否改寫之判定與 GitHub 擁有者之取得(R21、R22) | `src/ownPkg.mjs` 之 `newCdnUrlRegex()`、`parseCdnUrl(url, pkName, pth)`、`getRepoOwner(pks)` | genDocsExams 與 modifyReadme 共用;新增 CDN 主機/形態只改此處;內部用,不入 jsdoc |
| 產物檔名(`<名稱>.<格式>.<副檔名>`)(R40) | `src/rollupFile.mjs` 之 `getOutName` | `rollupFileCore` 與 `rollupFiles` 之相撞檢查共用;`hookNameDist` 只在其內呼叫 |
| 未給 `runin` 之警告(R43) | `src/browserFiles.mjs` 之 `genBrowserWarning` | 內部用,不入 jsdoc;只由 `rollupFileCore` 呼叫 |
| `import.meta.url` 之墊片運算式(R17) | `src/buildCheck.mjs` 之 `genImportMetaUrl` | 只由 `genBuildCheck` 之 `resolveImportMeta` 掛鉤呼叫;改其形者同改 `findShims`、`isShimFileUrl` 與 `shimNames` |
| 瀏覽器產物之 Node 全域名單與判定(R44) | `src/buildCheck.mjs` 之 `nodeGlobals`、`findNodeGlobals` | 只由 `genBuildCheck` 之 `renderChunk` 呼叫 |
| 範例頁 `app.html` 之文字(R35 ⑥) | `src/rollupVueToHtml.mjs` 之 `genAppHtml` | 檔名之三種寫法(網址、行內程式、註解)只在其內 |
| README API 標記區之辨識、公開函數之收集與表格產生(R28) | `src/readmeApi.mjs` 之 `applyReadmeApi` | 內部用(以 `//` 註解,不入 jsdoc);`modifyReadme` 只呼叫它 |
| 範例頁之產製(R21) | `src/genDocsExams.mjs` 之 `genDocsExams` | 各套件 `toolg` 只呼叫它,不自寫複製與取代;**不複製 dist、不複製他自有套件**(他自有套件一律改寫為其 gh-pages 網址) |
| 複製 `./dist/` 至 `./docs/dist/`(R24) | `src/genDocsDist.mjs` 之 `genDocsDist` | 各有 dist 之套件 `toolg/genDocsDist.mjs` 一行呼叫;dist 不存在或為空即拋錯;`bin/gh-pages.mjs` 與 `genDocsExams` 皆不複製 dist |
| 部署 `-d` 資料夾至 gh-pages(R23) | `bin/gh-pages.mjs` | 各套件 `package.json` 之 `"deploy": "gh-pages -d docs"` 解析至此 bin;**職責僅部署**,不提供 dist(`--no-dist`、`--dist-map` 已移除) |
| `genDocsExams`／`genDocsDist` 共用之走訪(連結不跟進)、複製、opt 讀取(R21、R24) | `src/docsCommon.mjs` 之 `toPosix`、`isInside`、`walk`、`copyFile`、`readOpt` | 內部用,不入 jsdoc;為內附 wsemi 函數之轉接(2026-12-23 pt1494 起,對照見 R18 末段);兩函數不各自再寫一份;`isInside` 為路徑在基準夾內之判定單一擁有者(R26) |
| lstat 為資料夾而實際位於他處(掛載點型目錄連結)之判定(R18) | 內附 wsemi 之 `fsGetEntryKind`(2026-12-23 pt1494 起;原就地之 `isRedirectDir` 已刪除) | 只供 `cleanFolderStrict`;判準之契約由 `unit-cleanFolder`、`unit-wsemipContract` 守 |
| `opt.replace` 之讀取與檢測(R27) | `src/wptCommon.mjs` 之 `readOptReplace`(常數 `KEY_NODE_ENV`、`MSG_INVALID_REPLACE`) | 內部用,不入 jsdoc;`rollupFile`、`rollupFiles`、`rollupCode` 三處呼叫,不各自再寫 |
| 公開入口 `opt` 之檢測與快照、寫入位置之判定與訊息(R33) | `src/wptCommon.mjs` 之 `snapOpt`、`isPathStr`、`msgOptPath`、`MSG_INVALID_OPT`(以 wsemi `getOptReader` 讀取) | 內部用,不入 jsdoc;9 個入口之第一步,不各自再寫;`genDocs*` 用 `docsCommon.readOpt` |
| 外部套件預設匯入之取值(R32)、Node 內建模組自動列入(R46) | `src/externalInterop.mjs` 之 `genExternalInterop` | 內部用,不入 jsdoc;由 `rollupFileCore` 取用其 `plugin`、`external` 與 `globals` |
| 元件之最外層宣告與選項之取得(R45) | `src/parseVueCode.mjs` 之 `getDeclare`、`getOptions`(支援清單為 `optsBase`、`optsMore`、`optsSkip`) | 呼叫端不自行切字串取元件內容 |
| 頁面上有哪些名稱、用到而沒有者之判定(R45) | `src/pageNames.mjs` 之 `findMissingNames` | 內部用,不入 jsdoc;只由 `extractHtml` 呼叫;引用之走訪沿用 `buildCheck.mjs` 之 `findFreeRefs`(R44) |
| 程式碼內嵌於 html 之 script 標籤(R35) | `src/genInlineScript.mjs`、`src/splitInlineScripts.mjs` | 公開;他處不得自行拼 `<script>` 加程式碼,不得以 `data:` 網址內嵌 |
| 產生說明文件之記憶體用量(R36) | `src/jsdocInlineTags.cjs` | 公開,供各套件之 `.jsdoc` 載入;各套件不得自備同類外掛(wsemi 於 1.9.128 之 `toolg/jsdocInlineTags.cjs` 為先行版,其下一版改用本檔並刪除) |
| 被打包之 lodash-es 與原始碼形式同一行為(R37) | `src/lodashPatch.mjs` 之 `lodashPatch` | 內部用,不入 jsdoc;由 `rollupFileCore` 掛於 commonjs 外掛之前;各套件不得於自己之建置腳本另改 lodash |
| 測試期間攔截對外之連線、UDP 傳送與網域查詢(R47) | `src/installNetGuard.mjs` | 公開;只匯入 Node 內建模組,供各套件測試單獨匯入;不得改為匯入本套件其餘檔案 |
| 伺服器日誌呼叫之引數掃描(R48) | `src/scanLogArgs.mjs` | 公開;只匯入 Node 內建模組與 `eslint`;使用端之例外名單與站點數不收入 |
| worker 產物發送事件(R34) | `wrapWorker` 之 `emitEv` | outer 不直接 `ev.emit(…)` |
| worker 致命失敗之處置(標記死亡、整批 reject、emit error) | `wrapWorker` 之 `emitFatal` | 新增致命路徑一律經此 |
| pending 之登記與 settle | `wrapWorker` 之 `pendings`(以呼叫 id 為鍵):正常 settle 在 `recvMessage` 之 return,異常清理在 `rejectPendings` | emitError、terminate、messageerror 皆經 rejectPendings;不經對外之 ev |
| 死後呼叫之 reject 原因 | `wrapWorker` 之 `errDead` | 建立失敗、terminate 處設定;崩潰沿用 `worker is dead` |
| 呼叫函數之產生 | `wrapWorker` 之 `genCaller(funName)` | funNames 以字串鍵掛到 ev;不宣告具名函數 |
| inner 與 outer 之訊息協定 | outer `recvMessage` 之 mode:`emit`(事件)、`return`(呼叫結果)、`messageerror`(worker 端收不到宿主訊息);非協定訊息(含 null)略過 | 新增 mode 須兩端同改並補測試 |
| inner 之送出與無法複製之兜底 | inner `sendMessage(data, desc)` | 送出原語(csm)只在其內;新增送出點一律經它並給描述 |
| inner 初始化失敗之記錄 | inner `initFail` | call 分支以其原始錯誤回應 |
| 使用者模組之執行與預設匯出 | inner 模板之 CommonJS 模組包裝(`mdUser` → `mdDefault`) | 新增輸出形狀時不加文字比對;以 `__esModule` 與 module.exports 判定 |
| 方法呼叫之 this | inner `run` 之 `Reflect.apply(fun, ${cthis}, input)` | 唯一呼叫點 |
| funNames 之保留名 | `funNamesReserved`(由 eventemitter3 原型與實例推導) | 不手寫清單 |
| worker 建置期檢查 | `rollupWorkerCore` 之參數檢查、匯出檢查(`rollupFileCore` 之 exports)、`vm.Script` 語法檢查 | 新增可於建置期判定之錯誤一律在此 |
| rollup chunk 資訊之取得 | `rollupFileCore`(內部函數) | 不經公開 opt 交出 |
| 回傳程式碼模式之產出 | `rollupFileCore` 之 `bundle.generate` | 不寫檔;多項即 reject |
| 建置期檢查(引用、import.meta、worker inner、入口匯出形狀 R29、Node 全域 R44) | `src/buildCheck.mjs` 之 `genBuildCheck`(onwarn 記錄、`plugin` 於 terser 之前依產物判定、`pluginMin` 於其後再核對墊片) | 新增可依產物判定之建置期錯誤一律在此,以 `this.error` 拋 RollupError 並給 pluginCode;依本套件之 rollup ^5.2.1 之外掛 API;走訪語法樹一律經 `walkAst`(R16) |
| vue 單檔元件之轉譯(R30) | `src/rollupVue.mjs` 之 `rollupVue` | 內部用;`rollupFile` 只呼叫它,不直接 `vue()` |
| Node 內建模組之 polyfill(R30) | `src/rollupNodePolyfills.mjs` 之 `rollupNodePolyfills` | 內部用;`rollupFile` 只呼叫它,不直接 `nodePolyfills()` |
| 清空資料夾 | `src/buildCheck.mjs` 之 `cleanFolderStrict` | cleanFolder 與 rollupFiles 皆經它;不得再直呼 `w.fsCleanFolder` |
| 來源檔之定位與存在檢測(R39) | `src/rollupFile.mjs` 之 `findFpSrc` | 內部用;`rollupFile`、`rollupFiles` 共用 |
| 進入時之工作目錄(R38) | 各公開入口之 `cwd`,經 `internal.cwd` 傳入 `rollupFileAt`、`rollupCodeAt`、`rollupWorkerCoreAt` | 內部用;不經公開 `opt` |
| 陣列、物件類選項之複製(R38) | `src/wptCommon.mjs` 之 `KEYS_COPY`、`copyValue`(於 `snapOpt` 內) | 各入口不另行複製 |
| 瀏覽器 blob URL 之釋放 | outer `revokeUrlBlob`(nodejs 為空函數)＋inner 開頭自行 revoke | emitFatal、terminate 皆經它 |
| 產製 API 之暫存檔清理 | `src/wptCommon.mjs` 之 `rmTempFile`(R20),由各 API 之 finally 呼叫 | 不得 catch 主錯誤;失敗只留一行警告,不印 Error 物件、不拋 |
| 產製 API 之錯誤物件(`WPT_` 碼) | `src/wptCommon.mjs` 之 `wptError`、`rejectWpt`(R19) | 不得 `Promise.reject('字串')`、`throw '字串'`;新增錯誤一律給 `WPT_` 碼 |
| parfor 整批結束與 terminate | `src/parfor.mjs` 之 `succeed`、`fail`(決定結果)與其後之 `finally`(terminate 並等其結束) | 所有異常路徑皆經 `fail` |
| outer/inner 模板 | `addOuterWebWorkerCode`/`addInnerWebWorkerCode` | 兩模板之同族註解須對稱處置 |
| runin both 合併 | `src/rollupWorker.mjs` 之 mergeBoth | |
| 宿主隔離之量測 | `test/tools/hostProbe.mjs` | 兩測試檔共用,勿另寫近似實作;子程序之啟動經 `test/tools/childRun.mjs` |
| 乾淨子程序(宿主能否自行退出、輸出通道、cwd 副作用、execArgv) | `test/tools/childRun.mjs`(opt.cwd、opt.execArgv) | CommonJS `-e`;逾時以 timedOut 回報 |
| 攔截 worker_threads.Worker(建立失敗、取得實體、等待結束) | `test/tools/workerCtor.mjs` 之 withCtorFail、withCtorSpy、waitExit | 勿於測試檔內另寫 |
| 瀏覽器端之模擬 | `test/tools/browserSim.mjs` | vm 頁面＋worker 兩 context;記錄 URL 建立/撤銷與 terminate |
| worker 作用域、匯出、選項之 fixture | `test/tools/workerFx.mjs` | unit 與 e2e 共用;格號 S## 對應 R7、R11–R13 |
| 真瀏覽器 | `test/e2e-workerBrowser.test.mjs`(Playwright,devDependency) | 見六 |

## 四、已知缺陷與限制(未修)

### 四之一、缺陷(待討論)

原列六項(吞建置錯誤與 iife、inner 回傳值不可複製、呼叫引數不可複製、parfor worker 端反序列化失敗、blob URL 未 revoke、monitor 走 stdout)已於 2026-10-13 修畢,見 R2、R3 ⑥⑦、R8、R9、R10 與五;其後列之「rollupFile 回傳模式遺留 `temp-<id>.map`」與「inner 與使用者 bundle 共用 CJS 頂層作用域」已於 2026-10-13 run02 修畢,見 R14、R7(原敘述「terser 對 CJS 預設不改頂層名稱」有誤:terser 之 cjs 為 `toplevel:true`,但 keepFnames、直接 eval、mangleReserved 時保留頂層名稱,見 R7 理由)。

| 缺陷 | 位置 | 建議分類 |
|---|---|---|
| w-pksupdate 之 ectScripts 原忽略 exit code、只搜 `[RollupError]`,非 RollupError 類之產製失敗(字串 reject、fs 錯誤)偵測不到 | 他 repo:w-pksupdate `src/ectScripts.mjs`(當版 `detectPrintedFailure`,其 R15 以堆疊框與固定字串判定) | 本套件側已於 2026-10-17 改字串 reject 為帶碼 Error 並使清理失敗不印 Error 物件(R19、R20);其餘屬該 repo |
| (已修,2026-10-17 run01)rollupCode 之輸入暫存檔清理以 `unlinkSync` 並印出 Error 物件,與 R9 ② 之 `rmSync force` 寫法不一致 | 原 `src/rollupCode.mjs:138-148` | 已齊為 `rmTempFile`(R20) |
| rollupFile 未呼叫 `bundle.close()` | `src/rollupFile.mjs` 之 generate/write 後 | 已知不修(全 src 無 closeBundle 外掛,現無後果;依 Rollup 文件應呼叫) |
| (已修,2026-12-30 pu1974)(2026-11-11 pt395 外審 terra F1)**壓縮後墊片被改綁**:預設參數使用 `import.meta.url`、函數本體另以 `var` 宣告墊片所引用之名稱時,未壓縮產物正確,terser 把預設參數內之全域參照改綁到本體之宣告,呼叫即 `ReferenceError` | terser 5.16.8、5.46.1、5.51.2 皆重現 | 換用自給之墊片後仍在,故於 terser 之後再核對一次(R17 之 `pluginMin`),命中即 `WPT_IMPORT_META_SHIM` |
| (已修,2026-12-30 pu1974)(2026-11-11 pt395 外審 terra F3)**墊片錨點過寬**:使用者自己之 `.pathToFileURL(__filename)` 被當墊片,位於參數 `__filename` 之函數內即被誤擋;真墊片改形而另有使用者之同名呼叫時不觸發 `WPT_IMPORT_META_SHIM_UNKNOWN` | 原 `findShimRanges` | 錨點改為墊片才有之形,並與所給之個數逐處核對(R17 之 `findShims`);兩格各有測試 |

### 四之二、設計限制(文件化,不修)

| 限制 | 說明 |
|---|---|
| 宿主不得以 `--input-type=module` 啟動 | inner 以 `new Worker(code, { eval: true })` 執行,eval 字串預設以 CommonJS 解析,inner 依此設計使用 `require`(`src/rollupWorkerCore.mjs:73-79` 註解)。eval 字串之格式**與 package.json 之 type 無關,僅由 `--input-type` 決定**(2026-10-13 實測:cwd 在 `type:"module"` 目錄時 eval worker 內 `typeof require` 仍為 function;宿主帶 `--input-type=module` 時 worker 拋 `require is not defined in ES module scope`)。worker 預設繼承宿主 execArgv,故該啟動方式不支援(使用者 2026-10-13 裁示屬非設計之支援範圍) |
| messageerror 整批 reject(R3 ⑤) | 無法得知失敗訊息屬哪個呼叫,持久與工廠模式同時進行中之其他呼叫一併 reject(可能其實已成功,含副作用者會被誤報失敗),其後到之回傳略過;序號法可精確歸屬但不實作(理由見 R3 ⑤) |
| parfor 之 worker entry 未實作協定第 6 條 | job 於 worker 端反序列化失敗時整批懸置(主程序無從得知);實作者整批 fail-fast |
| `modifyReadme` 之 API 表,集中轉出之每個 API 各走訪一次來源模組(R28) | 走訪次數為匯出數與模組數之積:80 個匯出約 30 毫秒,8,000 個約 2 秒;自有套件至多數百個,不改(2026-12-29 pt1875,外審 D8) |
| 無法複製之事件內容改發 error 事件 | 原事件不送達;呼叫端未監聽 error 時(eventemitter3 不拋)該說明亦遺失 |
| worker 內使用者程式碼註冊 `process.on('uncaughtException')`,或瀏覽器 `error` 事件呼叫 `preventDefault`(S50) | 錯誤不會使 worker 結束,外層收不到 error/exit,呼叫懸置(nodejs、真 Chromium 實測)。inner 依 R2 刻意不註冊吞噬型監聽,outer 無逾時;JSDoc 載明 |
| 瀏覽器 worker 內以 `self.close()` 自行結束(S51) | 瀏覽器無 exit 事件,外層無從得知,呼叫懸置;nodejs 之 `process.exit` 則以 `worker exit, code[n]` reject(兩端不對稱);JSDoc 載明 |
| evNames 只支援工廠(R12) | type object 不轉送事件(建置期 reject,JSDoc 載明);function ByInstance 無可監聽之回傳物件 |
| rollupCode 之輸入暫存檔寫在 cwd(R14 殘餘) | `./temp-<id>-<name>.js`(`src/rollupCode.mjs`,供合併碼之相對路徑解析),finally 刪除;cwd 唯讀時 rollupCode、rollupWorker、rollupWorkerCore、rollupParfor 仍失敗;行程中止於其間則殘留 |
| rollupFile 恆讀 cwd 之 package.json | banner 用,回傳模式與 `bBanner:false` 亦讀;cwd 無 package.json 即 reject ENOENT(可選改為 bBanner 為真才讀,未做) |
| 未壓縮產物不可重現(逐位元組) | rollupCode 之輸入暫存檔名含隨機 id,commonjs 外掛以檔名衍生變數名(`temp<隨機>`),bMinify false 之產物每次建置不同(修前即如此;壓縮後被 mangle 而相同) |
| 以具名匯入取 CJS 模組不存在之匯出得 undefined(R16 外) | commonjs 互通無法靜態得知 CJS 之匯出;Node 原生 ESM 為 SyntaxError。建置不擋 |
| umd/cjs 之 `import.meta.url` 為產物檔之 URL(R17) | 非原始碼位置(打包後模組位置為 bundle 所在資料夾);iife 依 `document.currentScript`,於 Node 或瀏覽器 worker 載入即 `document is not defined`。umd、cjs 於 Node 依 `__filename`,不受全域 `document`、`location` 影響(2026-12-30 pu1974 起;此前 umd 於 Node 有此二者之一即得錯值);瀏覽器之 classic worker 以 `importScripts` 載入 umd 時得 worker 本身之 `location.href`(非該 umd 檔) |
| rollupFile 直呼之 iife × 明列之 Node 外部模組 | external 以全域識別子傳入,Node 端載入即 ReferenceError(w-batch 以 `toolg/assignNodePks.mjs` 後處理,刻意);未明列者建置即失敗(R16 ②) |
| runin browser 之一般產物引用 Node 內建模組 | Node 端可用(全庫 23 套件以此建 Node 用之 umd),瀏覽器分支取全域為 undefined;屬呼叫端以 runin、external、bNodePolyfill 設定之責任(R16 ①豁免) |
| 非字面值之動態 `import(變數)`、try 內之字面 `require`(commonjs 預設保留原生) | 不經解析,建置不擋(R16 已知限制) |
| 清空失敗時已刪之項目不還原;同一輸出資料夾之並發建置不支援 | 同 vite、webpack(R18 已知限制) |
| `.mjs`/`.js` 入口匯入或轉出之 `.vue` 不追讀 | 元件只經 `.vue` 入口(`files=` 或 src 第一層)列出(R28) |
| 註冊檔只認 `install` 內之 `*.component(名, 匯入綁定)` | `Vue.use(子外掛)`、以物件迴圈註冊等不追,該檔視為一個元件(通常得「無公開 API 說明」之列)(R28) |
| 元件之 `mixins`/`extends` 不追讀;`lang="ts"` 之 `<script>` 無法解析 | 前者之 prop 須寫在本元件之 `@vue-prop` 才列;後者警告略過(R28) |
| 元件列之參數欄可能很長;說明照元件 JSDoc 第一行 | 大型元件 `@vue-prop` 上百個時一格數千字元(2026-12-07 實測最長約 5.7 千);第一行若是補充事項而非元件簡介亦照列,由該套件改其 JSDoc(R28) |
| 頂層縮排 4 格以上之孤立圍欄字樣 | 視為清單內圍欄之起始(清單內之圍欄縮排常逾 3 格,不解析清單結構即無法分辨);其後之標記被視為在圍欄內而不更新,不改壞內容(R28) |
| 工廠只展開能靜態確定回傳單一物件常值者(R28 ⑩) | 回傳事件物件等非常值(建立後掛方法)、事後以 `r.x = …` 加掛之成員、匯入之工廠之呼叫(`import mk …; export default mk()`)、async 工廠不展開;有 JSDoc 之工廠只列一項,其回傳物件之方法不列(如資料庫操作物件之 select);兩個工廠回傳同一函數時只列最先之路徑(④ 同一定義);「未重新指派」只看工廠本身範圍之指派運算式,內層函數內之指派與 `for…of`／`for…in` 以該變數為迴圈目標者不計 |
| API 表之名稱不含來源檔 | 不同檔之同名具名匯出會出現兩列同名;以 `files=` 限定公開入口(R28) |
| API 表之預設公開入口含 src 第一層全部非 `_` 起首之 `.mjs` | 內部模組未以 `_` 起首且有 JSDoc 者會被列入;由該套件以 `files=` 限定(R28) |
| API 表之讀檔範圍依字面路徑判定,不解析符號連結 | 套件根(或 src)內之連結指向範圍外者照讀;`files=` 指入套件根內之 `node_modules` 亦照讀(R28) |
| src 內之檔匯入恰指向 src 資料夾本身(`'../src'`)時,補副檔名得套件根之 `src.mjs` | 該檔在 src 外而在套件根內,照讀(wp981 起如此,wp981c 未改);實務上無此寫法(R28) |
| 物件成員只展開一層 | 物件常值內之巢狀物件常值、展開運算子(`...x`)與計算鍵之成員不列(成員為工廠呼叫或無 JSDoc 之工廠者依 ⑩ 接著展開)(R28) |
| `export * as 名稱 from` 不追讀 | 命名空間匯出之函數不列(2026-12-07 全部自有套件 0 處使用;R28) |
