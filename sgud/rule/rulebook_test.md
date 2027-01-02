# 規則帳本:測試項目與 e2e 落地映射

本檔為 `rulebook.md` 之分冊(2026-12-26 起,只搬移),總說明與〈分冊索引〉見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依〈分冊索引〉找到所在之檔.

## 三、測試須有哪些(由規格產出)

| 項目 | 說明 | 流程/護欄 | 檔案 |
|---|---|---|---|
| 外部套件之預設匯入(R32;2026-12-23 pt1494) | 各形狀 × umd/cjs 實際呼叫;各匯入寫法;同一外部並存預設匯入與被打包之 CommonJS `require`;相對與絕對路徑之外部;使用端再打包後之靜態成員;循環引用;sourcemap;全域變數用法;各產出 API;無預設匯入者逐位元組不變 | 夾具套件建於 `test/_tmp/`,不連網;產物於乾淨子程序載入 | `test/unit-externalInterop.test.mjs` |
| 公開入口之 opt、null 取預設、版本字串(R33;2026-12-23 pt1494) | 11 入口 × 無效 opt;一般物件與無原型物件;每鍵只取一次、不讀繼承者、不改寫呼叫端;`extractHtml` 16 鍵、`rollupVueToHtml` 6 鍵給 `null`;`addVersion` 有效與無效版本 | 無效者斷言固定訊息、碼、輸出夾內既有檔不動;9 個嚴格鍵 × 12 種無效值於子行程之沙箱實跑(pt1494b);`rollupVueToHtml` 之建立、清空位置以替身記錄,不動磁碟根;`parfor`、`rollupCode`、`rollupFile` 之必須參數 | `test/unit-optCheck.test.mjs` |
| worker 監聽者拋錯(R34;2026-12-23 pt1494) | 首個監聽者拋錯時其餘照收、呼叫照常、宿主不中止;錯誤交 `error` 監聽者;無者只印安全摘要;`error` 監聽者自身拋錯 | nodejs 以乾淨子程序,瀏覽器以 vm 模擬 | `test/unit-workerListener.test.mjs` |
| opt.replace(R27;2026-12-02 pt808) | ①鍵於主模組、ESM 相依、CJS 相依、壓縮與 umd、寫檔與回傳模式、`rollupFiles`、`rollupCode` 皆被替換,與內建 `NODE_ENV` 並存,外掛選項名作鍵為替換項,識別字界(`.length`);②未給、`undefined`、`null`、`{}`、`Object.create(null)`、不命中之鍵:4 format × 壓縮 2 之產物逐位元組相同,`rollupFiles`、`rollupCode` 同,呼叫端 opt 不被改寫;③賦值左側保留、`==` 左側替換、`+=` 建置失敗;④無效輸入 32 項(非一般物件 12、空鍵 2、值非字串 11、`__proto__` 1、讀取拋錯 5〔含已撤銷與陷阱拋錯之 Proxy、拋錯之存取器〕、存取器回傳無效值 1)× 3 API;⑤與內建同鍵(單獨、並存、三 API、尾端空白不算同鍵);V17(`fdTar` 不建立、`fdTar` 既有檔不清、`rollupCode` 不寫暫存檔);非一般物件 opt(類別實例)沿用;`rollupParfor` 不轉傳 | 夾具(主模組＋ESM 相依＋CJS 相依)寫於 `test/_tmp/rollupReplace/`;無效輸入帶標記字串 `CANARY-PT808`,斷言訊息逐字等於固定訊息且錯誤物件之 `util.inspect` 不含之;`rollupCode` 不寫暫存檔以子程序包覆 `fs.writeFileSync` 觀察(含有效輸入之對照);修前紅以 `git archive HEAD src` 之副本為鏡像根(`tmp/…/pre/{src,test}`,不建連結);變異 25 個(`tmp/…/mutate.mjs`,鏡像根逐一植入、`--bail`)皆殺,對照組(僅附加註解)全綠 | `test/unit-rollupReplace.test.mjs` |
| 宿主隔離(R1) | 各型產物 import 不增宿主 process 監聽;宿主錯誤只由 Node 印一次並 exit 1 | ①乾淨子程序,且以 **CommonJS `-e`** 起(`--input-type=module` 會被子程序內之 eval worker 繼承而壞掉)②全部事件增量,非絕對值 ③子程序回報匯出型別作正向對照 ④錯誤先建立再拋,計 `Error: <訊息>` 行 ⑤只計數之子程序主動 exit ⑥spawnSync 帶 timeout ⑦產物明文靜態守門 | `test/rollupWorker.test.mjs`、`test/rollupParfor.test.mjs`、`test/tools/hostProbe.mjs` |
| 生命週期(R3 ①~④) | terminate 時 pending、terminate 後呼叫、三模式建立失敗 | 持久實體須取新實例(`impCopy` 複製為新檔名再 import,UMD 以檔名快取);建立失敗以 `withCtorFail` 暫換 `worker_threads.Worker`(UMD 於呼叫時才取用模組物件之 Worker),finally 必還原 | `test/rollupWorker.test.mjs` |
| messageerror(R3 ⑤) | 兩方向 × 持久／每次新建 | 真實之反序列化失敗難以製造,以 Node 於該情形發出之事件模擬:宿主端以 `withCtorSpy` 攔截 Worker 建構取得實體後 `emit('messageerror', err)`;worker 端由 fixture(`tmsgerr`)於 worker 內 `parentPort.emit('messageerror', err)`;斷言 reject、error 事件、之後仍可呼叫 | `test/rollupWorker.test.mjs`、`test-code-in/gWorker7_ObjCrash.mjs`、`test-code-in/gWorker8_FunCrash.mjs`(`hang`) |
| 作用域與預設匯出(R7) | 使用者頂層宣告 × inner 名稱(S01–S07)、bMinify/keepFnames/eval/opt.name(S08–S12)、worker 全域遮蔽(S13、S14)、雙向隔離(S15、S16)、匯出形狀(S24–S31)、嚴格模式與 module(S17、S18、S21–S23) | nodejs 以乾淨子程序(`childRun`,呼叫後不主動 exit,以能否自行結束判 worker 遺留;S23 帶 `execArgv: ['--pending-deprecation']` 驗 stderr 無 DEP0111);browser 以 vm 模擬;以 settle 4 秒判懸置;產製前刪檔、失敗時斷言不產出 | `test/unit-workerScope.test.mjs`、`test/tools/workerFx.mjs`、`test/rollupWorker.test.mjs`(R7 2 條) |
| 選項與建置期檢查(R11、R12) | funNames 與 outer 內部名稱(S43、S46)、對外介面保留名(S44、S45)、非字串、evNames × 實體模式(S47、S48)、evName 含引號(S49)、opt.name(S41、S42)、缺預設匯出(S26、S27) | 斷言 reject 訊息含關鍵字且 `exists === false`;S43 以子程序能自行結束證 worker 終止 | `test/unit-workerScope.test.mjs` |
| this 與不存在之方法(R13) | S19、S20、S52、S53 | 兩 runin;工廠呼叫後 terminate | `test/unit-workerScope.test.mjs` |
| 回傳程式碼模式與路徑(R14) | 見 R14 之測試 | 每案一個隔離 cwd(含 package.json)於乾淨子程序呼叫,比對呼叫前後 `readdirSync('.')`;sourceMappingURL 以 `/\/\/# sourceMappingURL=(?!data:)/` 判(data: 內嵌自足,不屬之);逐位元組對照取寫檔模式 bSourcemap false 之產物 | `test/unit-rollupFileReturnCode.test.mjs` |
| opt 不被改寫(R15) | rollupCode 呼叫前後 opt 之 JSON 相同 | | `test/unit-rollupFileReturnCode.test.mjs` |
| rollupCode 產物(R15;2026-11-11 pt395 改寫 2 案) | gVue1(.vue → 預設 umd、壓縮):單行(terser 預設輸出,壓縮之可觀察表現)、元件選項(props 型別與預設值、data、methods 與 mounted 之呼叫輸出,鍵不依順序)、render 以假 vm 呼叫得與 template 相同之節點樹、`_scopeId` 與同雜湊之樣式 id、beforeCreate 注入一個含文字之 style、非 SSR/functional、無 CommonJS 時掛全域名;gAsync2(es、targets new、壓縮):無 import(相依已打包)、預設匯出、**預設匯出本身為 AsyncFunction** 且無 regenerator、以 data: URL 載入呼叫得原始碼之回傳值 | 語意斷言版本中立:rollup 3.30.0 與 4.67.4 皆 5/5(原以長度與逐字比對預期檔,rollup 4 剪除 normalizeComponent 之 SSR/shadow/functional 分支、內聯常數別名而轉紅)。外審 terra F5 之反例(方法改輸出、預設匯出改為同步函數而另放無關 async 函數)以變體輸入實跑:強化後 2 案皆紅。**驗不到**:真 vue 2 之掛載、資料更新、DOM patch、scoped 屬性之套用與 CSS 解析(`test-code-in/gVue1.vue` 之 scoped style 為空),由下游 w-component-vue 之真瀏覽器冒煙補;gBase1、gBase2、gAsync1 仍逐字比對 `test-code-out-cp`(現狀指紋,rollup 4 下位元組相同,已知缺口) | `test/rollupCode.test.mjs` |
| 真瀏覽器(R7、R11、R13、R9 iife) | 15 案(見六) | 每案新瀏覽器;page.route 供檔不開埠;真滑鼠點擊後讀畫面文字;頁面內 6 秒判 hang;斷言無 pageerror | `test/e2e-workerBrowser.test.mjs` |
| parfor fail-fast(R8) | 中途 exit(0)、cb 拋錯、job 不可複製、建立失敗、worker 端反序列化失敗(協定第 6 條) | 一律以 5 秒 settle 判懸置;建立失敗以 `syncBuiltinESMExports()` 令 parfor.mjs 之 ESM 具名匯入同步替換之 Worker,finally 還原;worker 端 messageerror 以計時器發出(同步 emit 會被 entry 之 try 接住而變單 job 失敗) | `test/parfor.test.mjs`、`test/fixtures/parfor_worker.mjs`(`exit0`、`msgerr` job) |
| parfor 之落定(R8;2026-12-28) | async 之 `cb` 被拒、稍後拋錯、同步拋錯、以 `undefined` 等為原因;reject 與 resolve 時 worker 皆已結束;非協定訊息 9 種;`jobs` 於呼叫後改寫;失敗之 job 不為缺項 | 以攔截之 Worker 建構記錄存活數;未處理之拒絕自行收集(mocha 不判為失敗) | `test/unit-parforSettle.test.mjs` |
| parfor 之索引(R8;2026-12-29) | 重複、未派出、範圍外、於 `cb` 尚未完成時重送之索引皆拒;一個 worker 先後送兩個已派出之索引者照常 | fixture 之 `raws` 令 worker 送出指定之訊息序列 | `test/unit-parforSettle.test.mjs`、`test/fixtures/parfor_worker.mjs` |
| 輸出檔相同即拒、暫存檔名(R40、R14;2026-12-29) | kebabCase 後同名、副檔名不同、只差大小寫、`hookNameDist` 同名、同檔列兩次、多組;`hookNameDist` 呼叫次數與拋錯;`rollupWorker`、`rollupWorkerCore` 之 `hookNameDist` 為 umd 之全域名稱;`rollupFile` 與回傳模式不受限;`fns` 不隨各檔複製;暫存檔名之位元組上限與 `formatIn` | 每案斷言輸出夾內既有之檔逐一不變;複製次數以陣列元素之 getter 計數 | `test/unit-outputNames.test.mjs` |
| rollupParfor 之內附檔與合併層(R41;2026-12-29) | 工作目錄未安裝本套件、`src` 內另有同名檔、安裝形態、路徑含空白與 `$` 與單引號;`external` 為字串、RegExp、無效值;`globals` | 以子行程於 `test/_tmp/` 之假專案建置後載入產物執行 | `test/unit-parforBundle.test.mjs` |
| 語法樹走訪(R16;2026-12-30) | 欄位為自有鍵、在原型上而只有 `start` 與 `end` 為自有鍵、帶可列舉之 `parent`,三種存放形式 | 直接呼叫 `genBuildCheck`,以前置改寫 `info.ast` 之形式,判定須相同;不依賴所裝之 rollup 版本 | `test/unit-buildCheck.test.mjs` |
| rollupWorker 之 external(R41;2026-12-30) | `external` 之 RegExp 比中合併層之暫存檔名 × 三種 runin、比中套件之引用寫法、比中進入檔 | 以子行程於 `test/_tmp/` 之假專案建置後載入產物執行 | `test/unit-workerExternal.test.mjs` |
| 部署時分支有無之判定(R23 ⑤;2026-12-30) | 分支存在、不存在、遠端不存在、分支存在而複製失敗 | 遠端為本機裸倉庫,不連網;複製失敗以損壞該分支之物件製造 | `test/unit-ghPagesDeploy.test.mjs` |
| 失敗時等 worker 結束(R42;2026-12-29) | function、object 之 ByInstance × 拋錯、崩潰、引數不可複製、建立失敗;成功與同時進行者不受影響;工廠模式之 `terminate` | 以攔截之 Worker 建構記錄存活數,於拒絕之當下斷言為 0 | `test/unit-workerEnd.test.mjs` |
| 未給 runin 之警告、polyfill 範圍(R43、R30;2026-12-29) | 替代檔之各種寫法、不警告之各種情形、只警告而產物不變;polyfill 之路徑大小寫 | 假套件置於 `test/_tmp/` 之 `node_modules`;攔截 console | `test/unit-browserFiles.test.mjs` |
| 版號取代、網址判定、`files` 絕對路徑(R22、R21;2026-12-29) | 名稱前後邊界、名稱與版號作字面;同一網址於 README 與範例頁得同一結果;`files` 之相對與絕對路徑 | 於假套件夾執行 | `test/unit-ownPkgText.test.mjs` |
| 範例頁之最外層宣告、元件選項、頁面沒有之名稱(R45;2027-01-01) | 宣告之各種形式與次序、相鄰敘述之界線、與頁面全域同名、不外漏、嚴格模式、`static` 區塊;四個選項 × 各種函數寫法,值外加括號、含冒號之註解,不支援之選項、非物件常值、語法有誤;匯入名稱於五段與宣告與選項內、遮蔽、與內建同名、守衛(含 `$` 之名稱)、同名於 `self` 等之區域變數、外部檔之檔名推得全域、標籤之各種寫法、行內 script 之宣告、`globalNames`、`procHtml` 之後判定;無效之 `extra` | 頁面以 vm 執行,取傳入 `Vue` 之選項實際呼叫;被拒者斷言碼、訊息、`names` 與不寫檔;沒有宣告與選項者以改前之字面逐位元組比對 | `test/unit-vuePageNames.test.mjs` |
| `rollupFiles` 自動列入 Node 內建模組(R46;2027-01-01) | umd、cjs、es × 手列與不列;多入口、壓縮、sourcemap;手列名稱優先;`runin` 為 browser 與未給、`iife`、不存在之 `node:` 模組不變 | 兩種方式之產物逐位元組比對並實際載入執行;攔截 console 斷言無警告 | `test/unit-nodeBuiltin.test.mjs` |
| `<template>` 之範圍、範例頁之檔名(R31、R35;2026-12-29) | 程式、樣式、註解內之 `</template>`,內層 `<template>`,無區塊;檔名含 `:`、`<`、`>`、`-->` 等 | 頁面以 html 解析器取其 script 與註解,行內程式以 vm 執行 | `test/unit-vuePage.test.mjs` |
| 進入時取定(R38;2026-12-28) | 各產製 API × 呼叫返回後立即改變工作目錄、改寫所給之陣列與物件 | 以子行程執行;期望為未改變者之產物,並斷言兩個工作目錄內之檔案清單 | `test/unit-entryFixed.test.mjs` |
| 輸入檢測先於清空、來源重疊(R39;2026-12-28) | `rollupFiles`、`rollupVueToHtml`、`rollupFile` × 無效輸入與來源在輸出夾內(含經連結);有效用法不變;`rollupCode` 之 `name`、`formatIn`;`rollupWorkerCore` 之 `keepFnames`、`mangleReserved`;`getReadme` 之換行;README 範例 | 夾具皆在 `test/_tmp/` 內,斷言既有檔逐一不變 | `test/unit-inputBeforeWrite.test.mjs` |
| 結構化複製失敗(R3 ⑥⑦) | worker 送出之回傳值、reject 值、事件內容(路徑內/外)、初始化錯誤;宿主送出之呼叫引數、工廠初始化引數 | 須先紅:回傳/reject 值斷言新訊息前綴與下一呼叫可用(修前已以空訊息 Error reject);事件須於呼叫路徑外(計時器)emit 才測得到崩潰;引數案以 withCtorSpy＋waitExit 驗該 worker 被終止,持久實體以 terminate 後未處理 rejection 數為 0 驗不殘留 pending | `test/rollupWorker.test.mjs`、`test-code-in/gWorker9_FunClone.mjs`(工廠)、`test-code-in/gWorker8_FunCrash.mjs`(`retfn`) |
| 產製 API 錯誤回報(R9) | 七個產製 API 失敗皆 reject;iife × nodejs/both reject | 缺漏模組以**相對路徑**引用;暫存資料夾 `test/_tmp/buildError`、`test/_tmp/buildIife`;攔截 console 斷言無 ENOENT;斷言 cwd 無 temp-* 殘留 | `test/unit-buildError.test.mjs` |
| 引用類建置期檢查(R16) | 裸名/子路徑/動態/不存在之 `node:` × 入口(rollupFile、rollupFiles、rollupCode、rollupWorkerCore、rollupWorker);內建豁免;external 全名/RegExp;tree-shaking 移除與受守衛之選用相依不擋;iife、瀏覽器+bNodePolyfill 之內建;動態 require 樁(未受守衛 reject、try 內只警告、typeof 不計);瀏覽器 inner 之外部引用與 free require | 每案先刪目標後建置,失敗時斷言 `exists === false`;錯誤碼以 `e.pluginCode \|\| e.code` 斷言;resolve 者載入產物呼叫斷言值(端到端);fixture 與假套件(`node_modules/fakelib-se`,sideEffects:false)落 `test/_tmp/buildCheck/`;產物名須為合法識別子(iife 之全域名) | `test/unit-buildCheck.test.mjs` |
| import.meta 類建置期檢查(R17) | 頂層各宣告形式(rollup 4 改名者照常、`location` reject)、跨模組、頂層區塊/for/箭頭參數、函數參數(含 `location`)、區域、catch 參數 × umd/cjs;genBuildCheck 同輸入只改輸出綁定之對照;被打包 commonjs 相依之頂層 var;非 url 屬性未受守衛、別名、解構、計算屬性、寫入 × umd/cjs/iife;對照(cjs 頂層、只 `__dirname`、改名、document/URL、未使用之宣告、class static block、受守衛、死碼);worker inner(url reject、只判斷存在之守衛照常) | resolve 者載入產物斷言取得之位置為產物所在資料夾或 `pathToFileURL(產物)`;class static block 一格守 eslint-scope 版本(5.1.1 會誤判) | `test/unit-buildCheck.test.mjs` |
| `import.meta.url` 之取值與墊片之檢查(R17;2026-12-30) | Node 之 5 種全域環境(無 `document`、`about:blank`、`http://localhost/`、另有 `location` 等)× runin × umd、cjs × 壓縮與否皆為產物檔之網址;三種取用寫法;特殊字元、長路徑前綴、網路分享、posix 路徑;沒有 `__filename` 之環境與 rollup 預設墊片逐值相同;不含 `require` 而可再打包;同名宣告、改形、使用者自己之同名呼叫,壓縮前後各驗;es、system、iife 與沒有使用者逐字相同 | 直接載入產物取值;以 rollup 之預設墊片作對照;壓縮後改綁以真的 terser 觸發 | `test/unit-importMetaUrl.test.mjs` |
| `import.meta.url` 於真瀏覽器之取值(R17;2026-12-30) | `<script>`(runin 為 browser、nodejs 各一)、動態插入、內嵌、頁面自備 `process` 替代物、classic worker 之 `importScripts` | 與 rollup 預設墊片之產物於同一頁對照;page.route 供檔不開埠 | `test/e2e-importMetaUrl.test.mjs` |
| 瀏覽器產物之 Node 全域警告(R44;2026-12-30) | 命中(列模組檔與名稱、只印一則、產物不變)、受 `typeof` 守衛、`try`、死碼、匯入與區域宣告、物件屬性、各格式與壓縮、未開 `bNodePolyfill`、worker inner | 攔截 console;產物以逐位元組比對 | `test/unit-nodeGlobals.test.mjs` |
| 產物不含建置機路徑、可重現(R30;2026-12-17 pt1277) | 兩個名稱與層數皆異之專案資料夾各建 9 列(vue 之 umd 壓縮與否、es、`<style module>`、同名元件、外部樣式元件、bNodePolyfill):產物與 `.map` 不含建置機路徑之任何寫法(斜線、反斜線、跳脫、去磁碟代號、任何磁碟代號起頭);兩夾逐位元組相同;scoped 選擇器＝元件與子元件之 `_scopeId`(以假 `document` 載入 umd 並建立元件)、跨資料夾相同;同名異碼、sfc 同而外部樣式異者 id 相異且樣式皆注入;類名與 `$style` 一致;`__dirname` 為相對路徑、虛擬模組不入 sources;ssr 之 render 碼 id 一致;跨根之 sources 只留檔名(win32) | 子程序以專案夾為 cwd 建置(不在 mocha 行程內 chdir);偵測器以正例自檢後才採信空結果;夾具落 `test/_tmp/buildPath/` 由 `after` 刪除 | `test/unit-buildPath.test.mjs` |
| 匯出形狀類建置期檢查(R29) | 混用 6 形(`export const`、`as default`、`export *` 本地與外部、`export * as`、轉出 default)× umd/cjs/iife × 寫檔(不產出)與回傳模式;訊息之入口名、具名清單(不含 default)、format、改法;bMinify、amd、commonjs;`.vue` 混用;es/esm 照常且匯出可用;只有 default/只有具名/只有 `export *`/無匯出/CommonJS 照常且形狀如原;`.vue` 只有 default 與無 `<script>` 照常(轉譯器之 `export *` 虛擬模組不算具名);`rollupFiles`、`rollupCode`;worker inner 除外且產物可用 | 夾具寫於 `test/_tmp/mixedExports/`,`after` 清除;回傳程式碼以 `vm` 模擬 CommonJS 與 iife 載入比形狀;錯誤碼以 `e.pluginCode \|\| e.code` 斷言 | `test/unit-mixedExports.test.mjs` |
| 拒絕值形狀(R19) | 27 個字串拒絕站點(＋間接站點 29)逐站改為帶碼 Error(`instanceof Error`、`code`、訊息與 R19 站點表逐字相同、堆疊含呼叫處框);`cleanFolderStrict` 訊息格式(絕對路徑、code、syscall、attempts,不含 Node 之 `message`)與 Windows 非 ASCII 路徑下不含亂碼;靜態守門(`src` 無字串 reject/throw) | 站點 4(不可達)以 `src` 副本注入使 `generate` 多回一項;站點 26 以注入 `vm.Script`;站點 27 以新產製之 parfor 產物呼叫;訊息以逐字相等斷言;亂碼路徑以子程序 cwd 占用製造(Windows;POSIX 以假 `w` 斷言格式);fixture 落 `test/_tmp/rejectShape/` 由測試自刪 | `test/unit-rejectShape.test.mjs` |
| 暫存檔清理失敗之留痕(R20) | 三個 API × 清理持續失敗(一行警告/檔、含絕對路徑與 code、無亂碼訊息、無堆疊框、不印 Error 物件、建置結果不變)/暫時失敗重試後成功(無警告)/建置失敗兼清理失敗(reject 真因、警告照留) | 注入 `fs.rmSync` 於暫存檔路徑拋 EPERM(帶亂碼訊息)並還原於 finally;`rmTempFile` 另逐一注入 EBUSY、EPERM、EACCES(皆重試 3 次)與 EIO、ENOTDIR(不重試);攔截 `console.log` 逐引數檢查型別;`mocha --no-parallel` 下不互相干擾 | `test/unit-tempCleanup.test.mjs` |
| 攔截對外連線(R47;2027-01-01) | 各入口(`net` 之數字與字串之埠、選項、已正規化之引數、`path`;`tls`、`http`、`https`、`http2`、`fetch`、`WebSocket`;`dgram`;`dns`、`dns.promises`、`Resolver`)× 對外與本機;本機位址之各種寫法;錯誤之形狀與事件順序;`allow`、`onBlock` 之有效、拋錯、非同步與無效值;`take`、`assertNone`、`restore`;巢狀安裝以各種次序還原;還原後與安裝前為同一參照 | 底層連線與查詢換成只記錄之替身,**不得真的對外**;子行程實連本機之 http 伺服器(`127.0.0.1`、`::1`、`localhost`)、UDP 與具名管道;以另一層守門執行時亦通過 | `test/unit-installNetGuard.test.mjs`、`test/tools/netGuardChild.mjs` |
| 掃描伺服器日誌之引數(R48;2027-01-01) | 各違規類別與不誤報之正負例;兩類處置函數;行號、鍵名、別名與非呼叫式取用;語法錯誤即拋錯;資料夾走訪 | 程式片段以字串給入;走訪之夾具建於 `test/_tmp/` | `test/unit-scanLogArgs.test.mjs` |
| 清空失敗即錯誤(R18) | 工作目錄及其上層之 8 種寫法(pt1494b;沙箱前後皆有兄弟項)、不存在可建立、目標為檔案、上層為檔案、未給、根目錄/cwd/上層、目標為連結、懸空 junction、被占用(持續→拋、中途釋放→成功)、並發清空、裸呼叫腳本離開碼、rollupFiles(為檔案、被占用) | 被占用以子程序之工作目錄製造(Windows;POSIX skip);中途釋放由子程序自行結束(同步重試期間本行程計時器不觸發);並發以 3 子程序清 2,500 檔 | `test/unit-cleanFolder.test.mjs` |
| 瀏覽器端(R3、R9、R10) | iife × browser 可用;無法複製不懸置;blob URL 於各路徑撤銷;執行期錯誤主動終止 | vm 模擬(`test/tools/browserSim.mjs`),撤銷記錄撤銷者(page/worker),載入前撤銷視為載入失敗 | `test/rollupWorker.test.mjs`、`test/rollupParfor.test.mjs` |
| 診斷輸出通道(R2) | monitor 走 stderr | 乾淨子程序,崩潰後稍候 500ms(worker stdio 非同步轉送) | `test/rollupWorker.test.mjs` |
| 產物須確實產出 | 建置失敗時不覆寫目標檔 | 產製前先刪目標檔,產後斷言存在且非空 | 各 before |
| worker 失敗 settle(R3) | 崩潰、exit(0)、exit(5)、死後呼叫 | settle 4 秒內須有結果 | `test/rollupWorker.test.mjs` |
| async cb(R4) | 見 R4 | | `test/rollupParfor.test.mjs` |
| 發布前閘門(模板變更時) | 下游全部 worker 產製(2026-10-13 為 10 處:w-pubsub 2、w-json-stream、w-cluster、w-gis、w-conver-hapi 3、w-component-vue 2 之 rollupWorkerCore 直呼)以新 src 重產,Node 與真 Chromium 之呼叫結果與修前逐項相同 | 他 repo 唯讀,參數照抄其 toolg,產物落 `./tmp/`;w-pubsub 須起 server(埠 8700–8749 內)、子程序 NODE_PATH 指其 node_modules;未壓縮產物含隨機暫存名,逐位元組比對前正規化 `temp[A-Za-z0-9]{20,}` | 臨時腳本(不入版控;作法見 `sgud/exp/experience_20261017.md` 十六) |
| babel 轉譯隔離(R25) | 使用端設定 10 種(含 browserslist 兩檔並存、`BROWSERSLIST` 無效)不影響產物;id 篩選表同 plugin-babel 6.1.0;保留 ES 模組語法;caller 逐鍵同 6.1.0;sourcemap 行對應;使用端根目錄有 Babel 7 時仍用本套件之 core、preset-env、transform-runtime(計數呼叫) | 乾淨子程序以假使用端資料夾為 cwd;以「函數本體是否被重印」判定是否經 babel(頂層 `let` 會被 rollup 補分號,不可作觀察點);假 Babel 7 被載入即拋錯;本套件之 Babel 8 以轉接模組巢狀安裝;修前紅燈須於 HEAD 副本(Babel 7 之 node_modules)跑,因本 repo 之 node_modules 已換 Babel 8 | `test/unit-rollupBabel.test.mjs` |
| README API 標記區(R28) | 無標記(逐位不變、不讀 src);圍欄與行內程式碼內之標記字樣(結束圍欄縮排、資訊字串含反引號);成對(預設/具名匯出、物件成員、轉出追讀、`export * from` 之遮蔽與不轉出 default、循環、參數與說明、跳脫、CRLF/BOM、與網址改寫併用);`files=`(所列順序、不存在、資料夾、套件根外〔含 `..` 夾在中間、同前綴之相鄰資料夾、絕對路徑〕、src 外而套件根內之入口及其追讀範圍、非 `.mjs`/`.js`/`.vue`、空;src 為目錄連結、檔案為連結〔以 `lstat` 替身〕者照讀——範圍判定依字面路徑,不解析連結);公開入口(`_` 起首、子資料夾、示範頁、非 `.mjs`/`.vue`);無可用 JSDoc(含無 src、解析失敗);標記不合格 16 形;無變動不寫檔(mtime);`.vue` 元件(`props` 物件與陣列寫法、中括號判準、事件、有無 JSDoc、`@private`、各種匯出寫法、`<script setup>`、CRLF/BOM、解析失敗、註冊檔);工廠函數(⑩:甲/乙各匯出寫法、有 JSDoc 之負對照、回傳變數之各寫法、不展開之 23 形、函數內遮蔽、宣告處範圍、巢狀與遞迴、`export * from` 遮蔽) | `test/_tmp/modifyReadmeApi/` 內以假套件夾(README、package.json、src/)比對整份 README 與回傳值;「不執行」以載入即寫檔並拋錯之模組驗 | `test/unit-modifyReadmeApi.test.mjs` |
| 相依升版之下游等價(R25 類) | 改相依或建置設定時,下游套件之建置列產物與改前逐位元組相同 | 下游以 `git ls-files` 自工作樹逐位元組建副本(不用 `git archive`)、`npm ci --min-release-age=0`、先跑改前基準並快照、再 `npm i -D <tgz>`;同路徑之改前基準與改後比(含路徑相依之 `data-v-*` 雜湊與內嵌絕對路徑者,對正式 repo 只能正規化後比);跑全套、lint 對照 | 臨時腳本(作法見 `sgud/exp/experience_20261110.md` 二十四) |

**紅燈之跑法**:新測試須先證其能分辨修前與修後。src 已改者**不用 stash/checkout**:以 `git show HEAD:src/<檔>` 把 `git ls-files src` 全部取出至 `./tmp/<案名>/head/src`,把工作區之 `test`、`test-code-in`、`test-code-out-cp`、`package.json` 複製至該副本根目錄,以副本為 cwd 跑 mocha(測試以 `../src` 引用副本之 src;node_modules 由上層解析)——各測試檔以 `path.resolve('./src/…')` 取模組者亦因 cwd 而指向副本。改碼前之紅燈若會遺留存活 worker(懸置之持久實體、懸置之 parfor),以 `mocha --exit` 跑,否則 mocha 不結束;綠燈則不加 `--exit` 跑一次,能自行結束即證明無遺留。**測試行程執行中(含啟動載入之數十秒)不得改任何受測檔案**(2026-10-13 曾因此載入半改之模板而產出壞產物)。

## 六、e2e 落地映射(規則帳本之一節;對應全域技能 role-coder-for-test-e2e §3 契約)

本套件為無 UI 之函式庫;e2e 之「使用者路徑」為「頁面程式於使用者操作時呼叫瀏覽器 worker 產物」。只寫名稱與模式,不寫行號。

### 服務與 port

| 項目 | 值 |
|---|---|
| 後端/前端 | 無。測試頁與產物以 Playwright `page.route('http://wpt.test/**')` 攔截供檔,**不開埠**、不出網 |
| e2e 執行 | 單檔:`npx mocha --no-parallel test/e2e-workerBrowser.test.mjs --timeout 180000`;全套經 `npm test`(同一 mocha 指令,`test/*.test.mjs`) |
| 瀏覽器 | `playwright`(devDependency `^1.65.1`;2026-11-24 由 1.63.0 對齊全庫之 1.65.1〔chromium-1255〕——全庫升級後舊版所需之 chromium-1243 已不在本機,1.63.0 時本檔 e2e 啟動即失敗);Chromium headless |
| 共用實作 | 不引用 w-package-tools-e2e:本檔只需 launch 與 page.route,無截圖、紅框、比對需求 |

### 契約映射

| 契約 | 本專案實名 / 模式 | 偏離與依據 |
|---|---|---|
| C1 launch wrapper | `chromium.launch({ headless: true })`,兩個 e2e 檔各一處:`test/e2e-workerBrowser.test.mjs` 之 beforeEach、`test/e2e-importMetaUrl.test.mjs` 之各案內 | 無確定性渲染旗標組:無 pixel 比對,只讀畫面文字 |
| C2 server lifecycle | 不適用 | 無服務 |
| C3/C4/C5 | 不適用 | 無設定、無資料庫、無登入與語系 |
| C6/C7/C8/C9 截圖、紅框、遮罩、比對 | 不適用 | 受測對象為函式庫產物;測試頁為測試自建之最小頁(一顆「執行」按鈕與一個輸出區),非產品畫面,無操作手冊用圖;以 baseline 凍結測試頁之長相只是現狀指紋(全域 §16.1)。語意斷言:畫面輸出文字之 JSON 等於規格觀察值,且無 pageerror |
| C10 輸入 | 不適用 | 無文字輸入 |
| C11 偵測等待 | `page.locator('#out[data-done="1"]').waitFor({ state: 'attached', timeout: 20000 })`;頁面內以 6 秒 settle 把懸置轉為畫面文字 `hang` | |
| C12 settle 訊號 | 不適用 | 無動畫容器 |
| C13 regen 入口 | 不適用 | 無 baseline |
| C14 端點 | `http://wpt.test`(攔截) | |
| act | `page.getByRole('button', { name: '執行' }).click()`(L3 真滑鼠) | |
| 隔離 | 每案 beforeEach 新瀏覽器、afterEach 關閉;產物於 before 以 `rollupWorker` 產製至 `test/_tmp/e2eWorkerBrowser/out/`,after 刪除;各案之建置錯誤記於該案、由該案之 it 回報(不使整批於 before 失敗) | |
| case 單位 | 帳本格號(S##)為 id,非 E2E-NNN | 本套件無 e2e 流程 spec,規格即本帳本 R7、R11、R13 之格 |

### 案例(15)

S01、S04、S06、S13、S14、S15、S17、S24、S19、S20、S41、S43、S49、iife、es(fixture 取自 `test/tools/workerFx.mjs`;期望值與 unit 相同)。

### 已知缺口

- 只跑 Chromium;WebKit(R10 之「建構後立即 revoke 會壞 WebKit」)、Firefox 未驗。
- 瀏覽器格之 R3 終止路徑、R10 撤銷仍只在 vm 模擬(`test/rollupWorker.test.mjs` 瀏覽器端 7 條),未於真瀏覽器實跑。

### 案例之二:`test/e2e-importMetaUrl.test.mjs`(6;2026-12-30 pu1974)

script、scriptNodejs、dynamic、inline、processShim、worker。契約同上表(真滑鼠點擊「執行」按鈕、每案新瀏覽器、`page.route` 供檔),產物產製至 `test/_tmp/e2eImportMetaUrl/`。期望值為同一頁內 rollup 預設墊片之值與寫定之網址。

改動範圍 → 須跑之 e2e 檔:`src/buildCheck.mjs` 之墊片、`src/rollupFile.mjs` 之外掛順序 → 本檔;worker 三支產製函數與模板 → `test/e2e-workerBrowser.test.mjs`;rollup、terser 升版 → 兩檔。
