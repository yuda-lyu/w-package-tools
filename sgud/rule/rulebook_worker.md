# 規則帳本:worker 包裝與生命週期

本檔為 `rulebook.md` 之分冊(2026-12-26 起,只搬移),總說明與〈分冊索引〉見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依〈分冊索引〉找到所在之檔.

## 〇、輸入空間之軸(worker 包裝類規則建表之起點)

凡要對 worker 包裝(rollupWorkerCore/rollupWorker/rollupParfor/parfor)建笛卡兒表(全域 §2.1 第 3 條),軸取自下表;成員以 grep 自碼取得,不憑記憶。

| 軸 | 成員 | 取得方式 |
|---|---|---|
| 產製路徑 | rollupWorkerCore 直呼/rollupWorker(runin nodejs、browser、both)/rollupParfor(內部經 rollupWorker,預設 both;parforCore 為 function ByInstance)/下游再打包內嵌(註冊數＝內嵌份數) | `src/rollupWorker.mjs` 之 runin 分支(core() 內兩次呼叫 rollupWorkerCore 後合併) |
| outer 數 | runin both 之產物含 **2 個** outer(nodejs 版與 browser 版),其餘 1 個 | 同上 |
| type × 實體模式 | function＋ByInstance/function 工廠(`execFunctionByInstance:false`,如 w-pubsub client)/object＋ByInstance/object 持久(**import 時即建 worker**) | `src/rollupWorkerCore.mjs` 之 `cwt` 分支 |
| 輸出格式 × runin | umd/es 各 runin 皆可;iife **只支援 runin browser**(external 之 `worker_threads` 以全域識別子傳入 iife,nodejs/both 之產物載入即 ReferenceError),其餘 runin 於參數檢查即 reject(R9);中介產物於 iife 時改用 es | formatOut、runin |
| 使用者頂層宣告 × inner 名稱(R7) | 宣告種類 let/const/class、var、function(含被當值取用);inner 名稱 `instance`、`initFail`、`init`、`sendMessage`、`run`、`recvMessage`、`parentPort`、`mdDefault`;worker 全域 `self`、`postMessage`、`onmessage`、`process`、`console`、`String`;方向 使用者→inner(宣告、覆寫)/inner→使用者(自由參照、自由賦值) | `addInnerWebWorkerCode` 模板 |
| 壓縮與名稱保留(R7) | bMinify false/true × keepFnames × mangleReserved × 使用者碼含直接 eval × opt.name 是否與 inner 名稱或原始碼預設匯出同名 | terser 選項(`src/rollupFile.mjs` 之 terser) |
| 匯出形狀(R7、R12) | 具名宣告之預設/匿名預設/物件常值預設/預設＋具名/只有具名/無匯出/CJS 原始碼/字串常值含 `module.exports=`/內嵌已壓縮 CJS 相依;判定依 rollup `chunk.exports` | `rollupFileCore` 回傳之 exports |
| 執行環境語意(R7、R13) | 嚴格與否、方法之 this(物件方法、class 實例方法、function ByInstance)、`module`/`exports` 之有無、nodejs `module.require`、相依之隱式全域 | inner 模板之 `cthis`、`cmd` |
| 使用者可控名稱 × 插入位置(R11) | opt.name、funNames、evNames × 字元(引號、`-`、與 outer 內部函數同名、與 EventEmitter 介面同名、非字串) × 位置(inner、outer、合併層、parfor 外層) | `git grep` 模板內之 `${…}`(見盤點指令 R11) |
| evNames × 實體模式(R12) | function ByInstance/工廠/object(ByInstance、持久);只有工廠支援 | `rollupWorkerCore` 之 evNames 檢查 |
| 使用者碼干預 worker 生命週期 | 註冊 uncaughtException、瀏覽器 error 事件 preventDefault、`self.close()`、`process.exit`(設計限制,見四之二) | 使用者程式碼 |
| 模組實例 | UMD(CJS)以**檔名**快取,加查詢字串不重新求值頂層;ESM 以完整 URL 快取 | Node 模組載入語意 |
| 宿主環境 | Node 主執行緒/瀏覽器(無 process)/瀏覽器＋打包器注入之 process shim(noop 或 EventEmitter)/window＋真 process(Electron renderer、jsdom)/worker 執行緒(巢狀產物) | `isWindow()` 只看 window.document;outer 頂層碼在 `protectShell()` 之外,環境不符仍執行 |
| 宿主 execArgv | 一般/`--input-type=module`(**設計限制**:eval worker 繼承,inner 之 cjs `require` 失效,見四之二)/`--pending-deprecation`(R7 ④) | `new Worker(code, { eval: true })` 未指定 execArgv |
| 宿主既有 process 監聽 | 無/uncaughtException/unhandledRejection/uncaughtExceptionMonitor/capture callback;另有 `--unhandled-rejections` 模式 | Node 語意 |
| 錯誤來源 | 宿主同步例外/宿主未處理 rejection/使用者事件監聽器拋錯/worker 內未捕捉例外/worker 內未處理 rejection/worker 內 exit(n,含 0)/worker 載入期錯誤/worker 建立失敗/inner 初始化失敗(工廠函數拋錯)/結構化複製失敗(宿主→worker:呼叫引數、工廠初始化引數;worker→宿主:回傳值、reject 值、事件內容、初始化錯誤、messageerror 通知)/messageerror(兩方向)/worker 內使用者程式碼自送非協定訊息(含 null)/主動 terminate(有無 pending)/terminate 後呼叫/呼叫不存在之方法 | 逐一對照 `wrapWorker`、inner 模板、`src/parfor.mjs` |
| 產製 API | rollupFile/rollupCode/rollupWorkerCore/rollupWorker/rollupParfor/rollupFiles/rollupVueToHtml/extractHtml(R9) | `git ls-files src` 中產出檔案者 |

**rollupFile 類(R14、R15)另有之軸**:入口(rollupFile 未給 fdTar/rollupFiles 未給 fdTar/rollupCode/rollupWorkerCore bReturnCode/rollupWorker 與 rollupParfor 之內部)× bSourcemap(未給/false/true/'inline')× format(es/umd/iife/cjs/不支援之值)× 輸入(mjs/vue/含 css)× bMinify × 結果(成功/解析失敗/輸出選項錯誤)× cwd(有 package.json/無/唯讀)× **fdTar 狀態**(未給/空字串/既有資料夾/不存在而可建立/為檔案/上層為檔案)× **fdSrc 狀態**(未給/資料夾/檔案/不存在)× 並發 × 輸出項數 × targets(未給/'new'/'old'/其他值)× 層(inner、outer、rollupCode)。

**建置期檢查類(R16–R18)另有之軸**(run01 審計表 A–E 與 run02 三方外審補軸;建表全文見 `tmp/bx01/validate-plan.md` 之作法):入口(全部經 rollupFileCore;worker inner 另有 workerInner)× format(umd/cjs/iife/es;system/amd 未列於 JSDoc)× runin × bNodePolyfill × **rollup 版本**(2026-11-11 pt395 起本套件依 `^4.67.4`,使用端根目錄之 rollup 3 不影響——npm 為本套件另裝巢狀之 4;避讓範圍與產物形狀依版本,見 R17 理由)× **建置機 Node 版本**(isBuiltin、prefix-only 內建、旗標關閉之內建)× specifier 角色(裸名/子路徑/`node:`/內建子路徑/相對/虛擬 `\0`/`?query`/非字面值動態)× **引用或節點之保留狀態**(tree-shaking 後是否存活)× **守衛**(try、`.catch`、typeof、`??`、`?.`)× 操作種類(讀、呼叫、寫入、解構、別名)× commonjs 轉換(字面/非字面 require、try 內保留原生、typeof require)× polyfill 能力(真 polyfill/空殼/未涵蓋)× 宣告形式與作用域(頂層、跨模組、函數參數、區域、catch 參數、import 綁定、class static block、直接 eval)× 清空狀態(不存在/為檔案/上層為檔案/連結/占用/並發/根目錄或 cwd)× 呼叫端形態(浮動/await/自接 catch)。

**匯出形狀類(R29)另有之軸**(2026-12-08 wp1018):入口 API(rollupFile/rollupFiles/rollupCode/rollupVueToHtml/rollupWorker 與 rollupWorkerCore 之 inner 及 outer/rollupParfor)× format(umd/cjs/iife/amd/es/system 與別名 commonjs、esm、module、systemjs;rollup 先正規化)× 入口匯出形狀(混用:`export const`+default、`export { x as default }`、`export * from` 本地、`export * from` 外部〔`chunk.exports` 記為 `'*<id>'`〕、`export * as`、轉出他模組之 default 併具名、`.vue` 之 `<script>` 具名、`.json` 入口;不混用:只有 default、只有具名、只有 `export *`、無匯出、CommonJS 原始碼、`.vue` 只有 default 或無 `<script>`)× 模式(寫檔/回傳程式碼)× bMinify。

**已知的軸間耦合**(列表時不可當成獨立軸):

- 實體模式 × 時序:object 持久於 import 時即建 worker,「import 未用」對它不成立;只量測不拋錯之子程序須主動 exit,否則懸置
- 實體模式 × terminate:只有持久與工廠模式會由使用者呼叫 terminate;ByInstance 只在 finally 內 terminate(此時 pending 已 settle)
- 實體模式 × messageerror 之波及:無法得知失敗訊息屬哪個呼叫而整批 reject,ByInstance 每實例只有一個呼叫故無波及;持久與工廠模式同時進行中之其他呼叫會一併 reject
- 實體模式 × 送出失敗之回報:呼叫函數(回傳 promise)以 reject 回報;工廠函數(同步回傳)之初始化引數無法複製時維持同步拋錯(只修 worker 遺留,R3 ⑦);ByInstance 與持久之初始化不帶使用者引數,不會失敗
- 實體模式 × this(R13):function ByInstance 之 instance 為合成之 `{ main }`,不得作為 this;其餘以 instance 為 this
- 實體模式 × funNames 檢查(R11):function ByInstance 之 outer 只用內部 `main`,funNames 不掛到回傳物件,故不檢查保留名
- 宿主環境 × 錯誤語意:worker 內未處理 rejection——Node 預設轉為未捕捉例外 → worker 崩潰 → error 事件;瀏覽器只在 worker 內發 unhandledrejection,Worker 物件**不發** error → 呼叫永久懸置。worker 內未捕捉例外——Node worker 結束;瀏覽器 worker **不結束**(R10 標死後主動 terminate)。只在 Node 驗證必漏瀏覽器之懸置
- 宿主環境 × 全域語意:vm 模擬(`test/tools/browserSim.mjs`)不代表真瀏覽器之全域物件與 polyfill 偵測(w-json-stream 於 vm 誤報、Chromium 正常),瀏覽器格以 `test/e2e-workerBrowser.test.mjs` 實跑
- runin × outer 數:both 為 2,任何 outer 頂層副作用在 Node 發生兩次
- 宿主既有監聽 × 輸出次數:宿主若掛 unhandledRejection 或非 throw 模式,rejection 不轉為未捕捉例外
- 宿主 monitor 總數 × MaxListeners:門檻為同事件總監聽數 >10(含宿主自有)

### R1 產物 outer 層不得於宿主註冊任何 process 監聽

- **規則**:產碼模板中會在宿主求值的頂層程式碼(outer 層、both 合併層、parfor 外層),不得註冊 `process.on/once/addListener/prependListener/prependOnceListener`(含 uncaughtException、unhandledRejection、uncaughtExceptionMonitor)。宿主未捕捉錯誤之處置屬宿主:函式庫不攔截(維持 Node 預設之印出並 exit 1)、不重印。
- **理由**:吞噬型監聽劫持宿主全域錯誤語意(只印不終止);monitor 雖不改終止,但每支產物各註冊一次(both 兩次),只會把與本函式庫無關之宿主錯誤重印至 stdout,N 支即 N 份,總數 >10 觸發 MaxListenersExceededWarning;且它對 worker 錯誤**零作用**(worker 錯誤經 Worker 之 error/exit 事件,不經宿主未捕捉例外)。對標 piscina、workerpool、tinypool、Vite inline worker 皆不在宿主註冊 process 監聽;threads.js 於 import 時註冊 SIGINT/SIGTERM 為反例。
- **範圍收斂**:本規則只約束 process 監聽。「import 不改變任何宿主全域狀態」**不成立**,勿如此宣稱:瀏覽器 UMD 會掛全域模組名、object 持久實體 import 即建 worker、瀏覽器端建 Blob URL。
- **只約束新產製之產物**:產物自含,舊產物照舊註冊;模板修正須以新產製之產物驗證,不可拿下游既有產物驗。
- **站點全集與判準**:

| 站點 | 判準 |
|---|---|
| outer 模板(`addOuterWebWorkerCode`,nodejs 與 browser 兩版;說明註解可搜「刻意不註冊任何process監聽」) | 已套 |
| both 合併層(`src/rollupWorker.mjs` mergeBoth) | 已套 |
| parfor 外層(`src/rollupParfor.mjs` genParforCode) | 已套 |
| `src/parfor.mjs`(免編譯 pool,非產物) | 已套 |
| inner 模板 `src/rollupWorkerCore.mjs:341`(worker 執行緒內,掛 worker 自己的 process) | 刻意不套,見 R2 |

- **測試**:`test/rollupWorker.test.mjs` 之「宿主隔離」4 條(import 十支各型產物(含工廠 nodejs 與 browser)後宿主 process 全部事件監聽增量為 `{}`;宿主未捕捉例外與未處理 rejection 皆 exit 1、`Error: <訊息>` 於 stderr 1 次 stdout 0 次;產物明文無 process 監聽註冊——涵蓋 Node 跑不到之瀏覽器與類 Electron 路徑),iife × browser 產物之明文守門 1 條;`test/rollupParfor.test.mjs` 之 parfor umd＋es 1 條。量測一律走 `test/tools/hostProbe.mjs`(見三)。

### R2 inner 層(worker 內)不得註冊吞噬型監聽,只留 uncaughtExceptionMonitor

- **規則**:inner 模板只可註冊 `uncaughtExceptionMonitor`(觀測);不得註冊 uncaughtException、unhandledRejection。monitor 以 `console.error` 輸出(診斷走 stderr,不混入宿主 stdout 之資料流,同 Node 未捕捉錯誤之慣例)。
- **理由**:吞噬型監聽阻止 worker 依預設終止 → 外層收不到 error/exit → 呼叫中之 promise 永久懸置,殭屍 worker 令宿主無法退出(曾令 mocha 300 秒不返)。保留 monitor 是因無 pending 且呼叫端未監聽 error 時(eventemitter3 無監聽者 emit 不拋),此輸出為崩潰唯一痕跡。
- **限制**:monitor 於被包裝程式碼執行之後才安裝(使用者模組之求值為 inner 函數之引數,先於 inner 函數本體),載入期錯誤不經此記錄;瀏覽器 worker 無 process,本來就不生效;輸出經 worker stdio 進宿主 stderr。monitor 位於 inner 函數作用域內,使用者頂層之 `process`、`console` 宣告不再遮蔽之(R7)。
- **站點**:`src/rollupWorkerCore.mjs:335-346`(已套);同類之執行期診斷 `src/parfor.mjs:97`(單 job 失敗,已改 console.error)。
- **測試**:`test/rollupWorker.test.mjs` 之 worker 內 uncaughtException/exit(0)/exit(5) 各案須 reject;「診斷輸出通道」1 條(乾淨子程序,崩潰之 monitor 輸出 stderr 1 次、stdout 0 次);`test/parfor.test.mjs`「單 job 失敗不炸批」攔截 console.error。

### R3 worker 生命週期任何終止路徑,呼叫端必有結果

- **規則**:
  ①worker 之 error 事件、非 terminate 造成之 exit(含 code 0)→ 標記死亡並整批 reject 登記中之 pending;
  ②主動 `terminate()` → 標記死亡、以 `worker has been terminated` reject 呼叫中之 pending,**不 emit error**(預期操作);
  ③worker 建立失敗 → 保存原始錯誤、**仍回傳 ev(不回傳 null)**;
  ④死亡後之新呼叫一律立即 reject(原因依序為:建立失敗之原始錯誤/`worker has been terminated`/`worker is dead`),不得懸置、不得同步拋錯;
  ⑤訊息反序列化失敗(messageerror)兩方向——worker 回傳之訊息於宿主端解不開、宿主送去之訊息於 worker 端解不開(worker 以 `{ mode: 'messageerror' }` 通知外層)——皆無法得知屬哪個呼叫,一律整批 reject 呼叫中之 pending 並 emit error;worker 仍可服務故**不標死亡**。代價:持久與工廠模式同時進行中之其他呼叫一併 reject(以不懸置為優先),其後到之回傳因已不在登記表而略過。精確歸屬可依 MessagePort 之 FIFO 與「messageerror 就地觸發」以序號達成(宿主→worker 方向零額外訊息,2026-10-13 審查者以真實反序列化失敗實測),因罕見且成熟產品(piscina、workerpool)皆未處理 messageerror 而**不實作**;
  ⑥worker 送出之內容無法結構化複製(回傳值、reject 值、事件內容、初始化錯誤、messageerror 通知)→ inner `sendMessage` 兜底改送可複製之字串說明(`<描述> could not be cloned: <原因>`,描述為 `return value of function[x]`/`rejected value of function[x]`/`payload of event[x]`/`init error`):return → 該呼叫以說明 reject;emit → 改發 error 事件(原事件不送達);messageerror 通知 → 以字串重送(不可略過)。worker **不崩潰、不標死**;兜底再失敗即放棄(不遞迴);
  ⑦宿主送出之內容無法結構化複製:呼叫引數 → 回傳 rejected promise(不同步拋錯),且**送出成功才登記 pending**(不殘留,否則日後 terminate 時成宿主未處理 rejection);每次呼叫新建模式因而必接上 finally 而終止該 worker。工廠函數之初始化引數 → **維持同步拋錯**(工廠為同步回傳 API 之既有契約,同 Node `new Worker(…, { workerData: fn })`),拋出前 terminate 已建之 worker。與 ③ 之區隔:③ 為環境造成之建立失敗(CSP、資源),回傳 ev 使呼叫以原始錯誤 reject;⑦ 為呼叫端之引數錯誤,依各 API 之錯誤回報慣例(promise → reject、同步 → throw)。
  另:inner 初始化失敗(工廠函數拋錯等)→ 記錄於 `initFail`,其後呼叫以初始化之原始錯誤回應(同 ③ 之理由,不得為對 null 取值之 TypeError);funNames 之函數可為非 async(以 `await` 取值);呼叫不存在之方法以 `function[x] is not a function in worker` reject(R13);outer 收到非協定訊息(含 worker 內使用者自送之 null)一律略過,不得於宿主拋錯。
- **單一擁有者**:pending 以呼叫 id 登記於 `pendings`(內部協定,不經對外之 ev,R11);正常 settle 只在 `recvMessage` 之 return(`src/rollupWorkerCore.mjs:783-797`),異常清理只在 `rejectPendings`(:632),`emitError`(:641)與 `terminate`(:682)皆經它;致命失敗只經 `emitFatal`(:649);死後呼叫之原因只存於 `errDead`(宣告 :629,於建立失敗 :666、:678 與 terminate :687 設定);呼叫函數之死後檢查 :727(`genCaller` 內);inner 送出只經 `sendMessage`(:175,兜底同處);初始化失敗只存於 `initFail`(:160)。
- **站點全集(終止與送出路徑)與判準**:

| 路徑 | 判準 |
|---|---|
| worker error 事件(nodejs :504;browser :509,另見 R10 主動 terminate) | 已套 |
| 非主動 exit(含 0)(:524) | 已套 |
| 主動 `terminate()` 時有呼叫中之 pending(:682) | 已套(2026-10-13) |
| terminate 後之新呼叫(:727) | 已套(2026-10-13) |
| worker 建立失敗(:666、:678,綁定與 init 在 `if (wk)` 內,:807) | 已套(2026-10-13) |
| messageerror,worker→宿主(nodejs :531、browser :540) | 已套(2026-10-13;browser 原以規範上為 null 之 `e.data` reject,改為固定訊息 `worker messageerror`) |
| messageerror,宿主→worker(worker 端 nodejs :134、browser :144 通知,宿主端 :800 處理) | 已套(2026-10-13) |
| 重複 terminate(wk 已釋放) | 既有行為:emit error `worker has been terminated`,不改 |
| 呼叫引數無法複製(:745-751) | 已套(2026-10-13,⑦) |
| 工廠初始化引數無法複製(:709-715) | 已套(2026-10-13,⑦) |
| 回傳值、reject 值無法複製(call 分支之 sendMessage) | 已套(2026-10-13,⑥) |
| 事件內容無法複製,呼叫路徑內與路徑外(事件轉送之 sendMessage) | 已套(2026-10-13,⑥) |
| 初始化錯誤無法複製(init catch 之 sendMessage) | 已套(2026-10-13,⑥) |
| messageerror 通知無法複製(兜底不略過 :206) | 已套(2026-10-13,⑥) |
| inner 初始化失敗後之呼叫(:273) | 已套(2026-10-13) |
| 非 async 之 funNames 函數(:287) | 已套(2026-10-13) |
| 呼叫不存在之方法(:278-281) | 已套(2026-10-13 run02,R13) |
| worker 內使用者自送非協定訊息(含 null)(:770) | 已套(2026-10-13) |

- **測試**:`test/rollupWorker.test.mjs` 之 function、object、object 持久三組(崩潰、exit、死後呼叫、error 事件、不外溢 uncaught);「生命週期」5 條(持久實體 terminate 時 pending reject 且不發 error;terminate 後呼叫立即 reject 不同步拋錯;建立失敗於三模式皆以原始錯誤 reject、持久匯出不為 null);「訊息反序列化失敗」3 條(宿主端:持久實體 reject＋error 事件＋之後仍可呼叫、function 每次新建 reject;worker 端:持久實體 reject＋之後仍可呼叫);「worker 回傳之內容無法複製」9 條(⑥,工廠:回傳值、reject 值、呼叫路徑外與內 emit、可複製事件基準、非 async、初始化失敗可複製與不可複製;function 每次新建:回傳值);「宿主送出之引數無法複製」4 條(⑦,持久:不同步拋錯＋之後可呼叫＋terminate 無未處理 rejection;function、object 每次新建:該 worker 被終止;工廠初始化:同步拋錯＋worker 被終止);「非協定訊息」1 條;瀏覽器端(vm 模擬)見 R10;`test/rollupParfor.test.mjs`「job 無法結構化複製」1 條(乾淨子程序,宿主可自行退出);呼叫不存在之方法見 R13。

### R4 rollupParfor 之 cb 一律 await

- **規則**:parfor resolve 前所有 cb 已完成;cb 拋錯或 reject 傳染至 parfor;cb 之非同步並行度受 takeLimit 節流;組內依 k 序。
- **站點**:`src/rollupParfor.mjs:154` 模板之 `await cb(pr.r, pr.k)`(已套)。
- **測試**:`test/rollupParfor.test.mjs`「async cb 會被 await」。

### R7 使用者程式碼以 CommonJS 模組包裝執行,與 inner 雙向隔離;預設匯出取 module.exports

(2026-10-13 run02 改寫;原 R7「clearExportCode:bMinify 不影響產物正確性,找不到一律明確失敗」連同七個比對器一併移除。)

- **規則**:
  ①inner 模板中,使用者程式碼(rollup 之 cjs 輸出)置於 CommonJS 模組包裝函數 `(function (module, exports) { … }).call(exports, module, exports)` 內執行;inner 之名稱(`instance`、`initFail`、`init`、`sendMessage`、`run`、`recvMessage`、`parentPort`)置於另一個兄弟函數作用域。兩者皆不在腳本頂層,互不可見:使用者頂層宣告不與 inner 名稱或 worker 全域(`self`、`postMessage`、`onmessage`、`process`、`console`)共用作用域,使用者程式碼亦看不到、改不到 inner 之名稱(雙向隔離)。
  ②預設匯出取 `module.exports`;rollup 以 `__esModule` 標示預設與具名並存者,取其 `default`;只有具名匯出者為命名空間物件。**不以 opt.name 或文字比對辨識匯出**,故 bMinify、keepFnames、mangleReserved、直接 eval、opt.name 皆不影響正確性;`mangleReserved` 不再加入 opt.name。
  ③腳本開頭 `'use strict'`:inner 與使用者程式碼皆為嚴格模式(同 rollup 一般輸出;原本 inner 之敘述在使用者之 `'use strict'` 之前,該指令失效而整份為非嚴格)。
  ④nodejs 版之 `module` 沿用 eval worker 提供之 Node CommonJS 模組物件(`module.require`、`module.id` 可用;lodash 等以 `module.require('util').types` 取型別判斷,不改走已棄用之 `process.binding`);瀏覽器無 module 才新建 `{ exports: {} }`。
  ⑤nodejs 之 `parentPort` 以 inner 函數之引數傳入(引數由左至右求值,於使用者程式碼之前取得,維持原取得順序),不成為頂層名稱。
- **理由**:原作法(inner 與使用者 bundle 共用 CJS 頂層、以正規式清除匯出敘述後以 `let ${name} = …` 取值)之後果有三類:載入即 SyntaxError(let/const 撞名)、靜默錯值(function 撞名、被當值取用)、**永久懸置**(使用者 `var run = …` 反蓋 inner 收訊函數;瀏覽器端使用者頂層 `function postMessage`、`var self`、opt.name 為 `self` 遮蔽全域)。terser 對 cjs 之 `toplevel:true` **不保證**不撞名:keepFnames、使用者碼含直接 eval、名稱列於 mangleReserved(原含 opt.name)時頂層名稱照樣保留。對標:Node 之模組包裝(`(function (exports, require, module, __filename, __dirname) { … })`)、Vite 之 iife worker、workerize/greenlet 皆以函數作用域隔離使用者程式碼;rollup 之一般輸出皆為嚴格模式。
- **站點**:`addInnerWebWorkerCode`(`src/rollupWorkerCore.mjs:63`):模板 :153–:359(`'use strict'` :153、inner 函數 :157、使用者模組包裝 :348–:359、預設匯出 :357)、nodejs `module` :123–:127、parentPort 引數 :68–:80(皆已套)。三條產製路徑(rollupWorkerCore 直呼、rollupWorker、rollupParfor)皆經此單一擁有者。
- **已知限制**:錯誤堆疊之行號較原始 bundle 位移數行(使用者碼前多 3–5 行,推導);瀏覽器 worker 內 `typeof module`/`typeof exports` 由 undefined 改為 object(環境偵測改走 CommonJS 分支,下游之 lodash 式偵測結果不變,見五)。
- **測試**:`test/unit-workerScope.test.mjs` 之「worker之使用者程式碼與inner雙向隔離」13 條(S01–S16;nodejs 與 vm 模擬瀏覽器 × bMinify/keepFnames/eval/opt.name)、「worker之預設匯出取用與建置期檢查」7 條(S24–S31 與 type object 無匯出)、「worker內之執行環境」中 S17、S18、S21、S22、S23;`test/e2e-workerBrowser.test.mjs`(真 Chromium:S01、S04、S06、S13、S14、S15、S17、S24、S41、iife、es);`test/rollupWorker.test.mjs`「預設匯出取自CommonJS模組之exports: bMinify與name不影響產物正確性」2 條。

### R8 src/parfor.mjs:任何 worker 異常一律整批 fail-fast,不懸置、不遺留

- **規則**:整批完成前之任何異常——worker error、任何 exit(**含 code 0**)、worker 建立失敗、messageerror、job 無法結構化複製(postMessage 同步拋錯)、`cb` 拋錯或回傳被拒之 Promise、worker 送來非協定之訊息(非物件,或 `k` 不是已派出而未完成之 job 索引:已收過結果者、未派出者、範圍外者皆是〔晚於 1.1.46,原只查範圍〕;`WPT_PARFOR_MESSAGE`)——一律經 `fail(err)` 以該錯誤 reject,並 terminate 全部已建 worker;建立迴圈每輪先查 settled;settle 後陸續到達之結果略過(不再呼叫 `cb`),尚在進行之 `cb` 其後被拒亦已有處理者,不成為未處理之拒絕。單 job 失敗(worker 回 `{k, err}`)不在此列,維持記錄後續跑,`results` 該項為 `undefined`(不是缺項)。
- **`cb` 一律 await**(晚於 1.1.45;同 R4、wsemi 之 parfor 類函數):`cb` 完成才計該 job 完成並派下一個工作給該 worker,故同時進行之 `cb` 數不超過 `takeLimit`。
- **落定時全部 worker 已結束**(晚於 1.1.45):resolve 與 reject 皆先等全部 `terminate()` 完成。
- **單一擁有者**:`src/parfor.mjs` 之 `succeed`、`fail` 只決定結果,其後之 `finally` 為唯一之 terminate 點。
- **站點全集與判準**:派工 try(已套)、建立迴圈 try(已套)、message 監聽之 settled 檢查與 cb try(已套)、messageerror(已套)、exit(已套);宿主送去之 job 於 worker 端反序列化失敗 → **worker 協定第 6 條**(JSDoc 之 worker 協定):entry 綁 `parentPort.on('messageerror', (err) => { throw err })`,拋出成 worker 未捕捉例外,經既有 error 路徑整批 fail-fast(帶原始錯誤),parfor.mjs 不需改碼(2026-10-13,已套於 JSDoc 與測試 fixture)。
- **未實作協定第 6 條之 entry**:遇此情形整批懸置(設計限制,見四之二)。不採「函式庫自帶 bootstrap 代綁」:會改變 worker 之載入方式(argv、錯誤堆疊),且下游零引用 src/parfor.mjs。
- **單 job 失敗之記錄**:以 `console.error` 輸出(診斷走 stderr,同 R2)。
- **對稱**:與 rollupWorkerCore 之 R3 ①(非主動 exit 含 0 皆為異常)、rollupParfor 之 R4(cb 錯誤傳染至 parfor)一致;job 之傳輸失敗不論於哪一端偵測(宿主端 postMessage 同步拋錯、宿主端 messageerror、worker 端 messageerror)皆整批 fail-fast,與協定第 5 條一致。
- **測試**:`test/parfor.test.mjs` 之「worker 載入失敗」與 2026-10-13 新增 5 條(中途 exit(0)、cb 拋錯、job 不可複製、第 2 個 worker 建立失敗時已建者被 terminate 且失敗後不再呼叫 cb、job 於 worker 端反序列化失敗依協定第 6 條 fail-fast);fixture `test/fixtures/parfor_worker.mjs` 實作協定第 6 條(`msgerr` job 以計時器發出 messageerror 模擬)。 整批落定(等 worker 結束、async 之 `cb`、非協定訊息〔含重複、未派出之索引〕、`jobs` 取定、`results` 無缺項)見 `test/unit-parforSettle.test.mjs`(15 案)。

### R41 rollupParfor、rollupWorker 之合併層:內附執行碼取自本套件之位置,沿用呼叫端之 external、globals

(2026-12-29 pt1875 新增,晚於 1.1.46;外審 D4、D5.2026-12-30 pt1932:第 3 點擴及 `rollupWorker`,晚於 1.1.47;外審 F1.)

- **規則**:
  1. 產物所打包之內附執行碼(`wpf_pmSeries.umd.js`、`wpf.umd.js`)以本模組自己之位置(`import.meta.url`)取得,不看工作目錄:專案之 `src` 內另有同名檔者不被採用,本套件不在工作目錄之 `node_modules` 者照常建置.路徑以 `JSON.stringify` 寫入中介程式碼,可含空白、`$`、單引號.
  2. 合併層(把 parforCore 之 worker 產物與 parfor 外層打包成一檔者)之 `external`、`globals` 為內建之 `worker_threads` 併入呼叫端所給者;呼叫端給了而非陣列、非物件者視為未給.未給者產物不變.
  3. 合併層之檔案引用(絕對路徑、`./`、`../`)只有內附執行碼與暫存檔,一律打包:`external` 之 RegExp 只以引用寫法比對套件名,不比檔案位置(`rollupFileCore` 之內部參數 `bExternalBare`).`rollupWorker` 之合併層同此,經 `rollupCodeAt` 之內部參數轉傳;原以 `external` 之 RegExp 比中該層之暫存檔名(如 `/-nw\.js$/`)時,建置回報成功而產物引用已刪除之暫存檔;RegExp 比中進入檔者(如 `/temp-/`)仍以 `UNRESOLVED_ENTRY` 失敗.公開之 `rollupCode` 不受影響(未給內部參數者照既有之比對).worker 層照既有之比對方式,但內附之 `wpf*.umd.js` 不因 `external` 而成為外部引用(`externalInterop.mjs` 之 `isOwnRuntime`);RegExp 比中該層之進入檔(中介檔名 `temp-<id>-parforCore-src.mjs`)者同 `rollupFile` 之入口被比中,以 rollup 之 `UNRESOLVED_ENTRY` 失敗.
- **理由**:原以「工作目錄有同名檔即用它」取得,同一專案由不同目錄執行得不同產物;合併層原只列 `worker_threads`,worker 層已留為外部引用之套件於此又被打包,`external` 等於沒有作用.
- **站點**:`src/rollupParfor.mjs` 之 `fpWpfPmSeries`、`fpWpf`、末段 `rollupFileAt`;`src/rollupWorker.mjs` 之 `mergeCore`、`src/rollupCode.mjs` 之 `rollupCodeAt`;`src/externalInterop.mjs` 之 `isOwnRuntime`、`isPathRef`(皆已套).`src/rollupWorkerCore.mjs` 之 `wpf_evEmit.umd.js` 本即以自己之位置取得並以文字內嵌(R34).其他以工作目錄組路徑者皆為使用端之檔.
- **測試**:`test/unit-parforBundle.test.mjs`(6 案;產物之外部引用除外層外,另解開 base64 檢查其內之 worker 程式碼)、`test/unit-externalInterop.test.mjs` 之「使用端自己之檔名為 wpf*.umd.js 者」、`test/unit-workerExternal.test.mjs`(5 案;`rollupWorker` 之 `external`).

### R42 worker 產物:每次呼叫新建 worker 之 nodejs 產物,失敗時等該 worker 結束才落定

(2026-12-29 pt1875 新增,晚於 1.1.46;外審 D6.)

- **規則**:每次呼叫新建 worker 之 nodejs 產物(`type: 'function'` 而 `execFunctionByInstance: true`,或 `type: 'object'` 而 `execObjectFunsByInstance: true`),呼叫失敗(函數拋錯、worker 崩潰、建立失敗、引數無法複製)時,先等該次之 worker 結束(`await terminate()`)才以原錯誤拒絕;成功者照舊不等,只多佔一個行程內之收尾.瀏覽器產物(`terminate` 為同步)、持久與工廠模式之模板文字不變;公開之 `terminate` 仍無回傳值.
- **理由**:失敗快於 worker 之結束,呼叫端逐一 `await` 而失敗時,尚未結束之 worker 隨次數累積.改前連續 8、32、64 次快速失敗,同時存在之 worker 最多 8、32、64 個(每個約數 MB);改後 500 次最多 1 個.成功路徑量得至多 2 個,不必等.
- **站點**:`src/rollupWorkerCore.mjs` 之 `bWaitEnd`(唯一判定)、`genCallOnce`、`terminate`(已套).`src/parfor.mjs` 本即於落定前等全部 worker 結束(R8).
- **測試**:`test/unit-workerEnd.test.mjs`(崩潰、拋錯、建立失敗、成功、工廠模式).

### R10 瀏覽器端 worker 資源於任何終止路徑皆釋放(blob URL 與執行緒)

- **規則**:①worker 以 blob URL 載入,inner(瀏覽器版)開頭即自行 `revokeObjectURL(self.location.href)`(同 Vite 之 inline worker);②outer 保存 `urlBlob`,於 `emitFatal`(載入失敗、建立失敗)與 `terminate()`(含未載入即中止,如引數無法複製而立即中止)時 revoke,重複 revoke 為 no-op;③瀏覽器 worker 內之未捕捉錯誤不會使 worker 結束,onerror 經 emitFatal 標死後須主動 `wk.terminate()`,且**不清空 wk**,使使用者其後之 terminate 照常而不誤發 error 事件。
- **理由**:不 revoke 則 ByInstance 每次呼叫留一個 blob(整份 worker 程式碼),長時運行之頁面隨呼叫次數成長;標死而不 terminate 則底層 worker 繼續執行至頁面卸載。不採「建構後立即 revoke」:Vite 註解指明會壞 WebKit;不採「Blob 每產物只建一份」:revoke 補齊後每次之 Blob 皆可回收,只省配置,屬優化。
- **站點**:inner :87(位於腳本開頭、使用者程式碼之前,使用者頂層宣告不再使其落入 TDZ,R7)、outer `urlBlob` 設定 :424、`revokeUrlBlob` 定義 :433/:441 與呼叫 :656、:691、瀏覽器 onerror :509-516(皆已套)。
- **測試**:`test/rollupWorker.test.mjs`「瀏覽器端」7 條(vm 模擬瀏覽器,`test/tools/browserSim.mjs`):回傳值與 reject 值無法複製不懸置、呼叫路徑外 emit 不標死、正常呼叫由 worker 自行撤銷、引數無法複製時未載入即終止且由頁面撤銷、載入失敗由頁面撤銷且終止、new Worker 同步拋錯由頁面撤銷、執行期未捕捉錯誤時主動終止且其後 terminate 不誤發 error;`test/rollupParfor.test.mjs` iife × browser 1 條(每個 worker 皆終止、URL 皆撤銷)。模擬器限制:非真瀏覽器,worker 內未處理 rejection 在此成為 Node 宿主之 unhandledRejection。

### R13 方法呼叫之 this 與呼叫不存在之方法

(2026-10-13 run02 新增。)

- **規則**:inner 以 `Reflect.apply(fun, thisArg, input)` 呼叫:type object 之方法、工廠回傳物件(含 class 實例)之方法以所屬物件為 this(同 `obj.method()`);type function 且 `execFunctionByInstance:true` 時 instance 為合成之 `{ main }`,this 為 `undefined`(同直接呼叫使用者函數)。呼叫前檢查 `typeof fun === 'function'`,否則以 `function[x] is not a function in worker` reject。
- **理由**:原以 `fun(...input)` 呼叫(sloppy 下 this 為全域物件):物件方法用 this 靜默回錯值、工廠回傳 class 實例(class 本體恆嚴格)一律 TypeError;不存在之方法得誤導之 TypeError。對標 comlink 之 `apply(parent)` 以所屬物件為 this。
- **站點**:`cthis` :116–:121、檢查 :277–:281、呼叫 :287(唯一呼叫點,已套)。
- **測試**:`test/unit-workerScope.test.mjs`:S19(物件方法 this,nodejs 與 vm)、S20(工廠回傳 class 實例)、S52(function ByInstance 之 this 為 undefined)、S53(不存在之方法具名 reject);`test/e2e-workerBrowser.test.mjs` 之 S19、S20。

### R34 worker 產物之事件:監聽者拋錯不中斷其餘派發,亦不使宿主中止

(2026-12-23 排程第 1210 項 pt1494 新增。)

- **規則**:outer 模板發送事件一律經 `emitEv(name, msg)`,由內附 wsemi 之 `evEmit`(`src/wpf_evEmit.umd.js`,以文字內嵌於 outer,不經 `import`)逐一派發:某監聽者拋錯時其餘照收;其錯誤以 `{ fun: 'listener', name, msg, args }` 交 `error` 監聽者,無 `error` 監聽者時以 `console.error` 印一行安全摘要(不含拋出之訊息)。不直接寫 `ev.emit(…)`。監聽者回傳被拒之 promise 比照拋錯(自行處理該拒絕者 `error` 監聽者仍收到一次);`error` 監聽者自身拋錯只印一行,宿主不結束(要使行程失敗須於監聽者內自行結束行程);使用者覆寫 `emit` 者改為整次呼叫覆寫版,不逐一隔離(R11)。
- **以文字內嵌之理由**(2026-12-23 pt1494b):原以絕對路徑 `import` 內附檔,使用者之 `external` 為正規式(如 `/node_modules/`)時比中其安裝位置,產物即引用建置機之絕對路徑而不能載入。內嵌時以區域之 `module`、`exports` 與遮蔽 `define` 之函數包住,不讀寫宿主之全域。
- **理由**:eventemitter3 之 `emit` 於首個拋錯處中斷其餘監聽者,且本模板於 worker 之 message 回呼內發送,錯誤拋出即成宿主之未捕捉例外(nodejs 宿主因而結束)。
- **站點全集與判準**:`src/rollupWorkerCore.mjs` 之 `emitError`(`error` 事件)與 `recvMessage`(使用者事件)兩處,已套;inner 之事件經 `sendMessage` 送往 outer(不直接派發);使用者自行呼叫回傳物件之 `emit` 為 eventemitter3 之原行為(不套)。只影響新產製之產物(同 R1)。
- **代價**:每份 worker 產物內嵌一份 `wpf_evEmit.umd.js`(內附 wsemi 1.9.128 起約 24 KB,1.9.123 為 57 KB),`runin: 'both'` 為兩份。以下為 1.9.123 之量:2026-12-23 全庫試建:獨立之 worker 產物增 57～117 KB(原大小之 8%～52%);把 worker 內嵌於主產物者依其數量增加。
- **盤點指令**:見頂部表 R34。
- **測試**:`test/unit-workerListener.test.mjs`(15 案:nodejs 三種 worker 模式與瀏覽器模擬;以安裝形態之副本驗 `external` 為 `/node_modules/`、`/evEmit/` 時產物不含本機路徑、可載入、可呼叫)。
