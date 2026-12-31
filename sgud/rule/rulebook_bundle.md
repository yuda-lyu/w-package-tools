# 規則帳本:打包產物與建置期檢查

本檔為 `rulebook.md` 之分冊(2026-12-26 起,只搬移),總說明與〈分冊索引〉見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依〈分冊索引〉找到所在之檔.

本檔於 2026-12-30 續拆為 `rulebook_bundle.md`(本檔)、`rulebook_runtime.md`(只搬移,標題與內容不變);各條所在之檔見 `rulebook.md` 之索引,或以條號 Grep 本資料夾.

### R5 rollupFile 之補全解析採 fallback-first

- **規則**:`bResolveExtPath`(預設 true)之 resolve-ext-subpath 插件,只對「裸套件＋深層子路徑＋無副檔名」引用,且**原樣解析失敗或解析出不存在之實體路徑時**才補 `.js` 重試;原樣解析成功且(external 或檔案存在)即不介入;重試結果須實體存在才採用;`\0` 虛擬模組不介入。
- **理由**:被引用套件 exports 末端萬用對應 `"./*": "./*"` 原樣輸出不補副檔名(echarts-gl → zrender 之 ENOENT);搶答補 `.js` 會劫持條件式 exports(如 `@babel/runtime` 之 import 條件映射 esm 版)。
- **站點**:`src/rollupFile.mjs:284`(已套)。
- **測試**:**無**(已知缺口;2026-08-19 僅以 w-echarts-vue 依賴樹實測)。

### R6 parseVueCode 解析前先正規化換行為 CRLF

- **規則**:先轉 LF 再轉 CRLF,再以 `split('\r\n')` 解析。
- **理由**:repo blob 為 LF、Windows `core.autocrlf=true` 工作區為 CRLF、`.editorconfig` 寫 lf;LF 輸入整份成單行,tmp/data/methods 靜默成空殼且不拋錯。
- **站點**:`src/parseVueCode.mjs` 之 `parseVueCode` 首列(已套)。
- **測試**:`test/unit-parseVueCode.test.mjs`「LF、CRLF與混合換行之解析結果相同」(2026-12-22 補;原為已知缺口)。

### R11 使用者可控之名稱只作為資料,不成為膠水碼之識別子或語法

(2026-10-13 run02 新增。)

- **規則**:opt.name、funNames、evNames 為使用者可控之字串。產碼模板只把它們當資料使用——以 `JSON.stringify` 插入為字串常值,或作為物件之字串鍵(`ev[funName]`、`ww[funName]`、`instance[data.fun]`);**不得**宣告為具名函數或變數、拼接為識別子(`function ${funName}`、`ev.${funName}`、`let ${name}`),亦不得以引號拼接進字串常值。opt.name 只用於 outer 之 UMD/IIFE 全域名(交 rollup 處理)與產物檔名,不進 inner。內部協定不經對外之 ev:呼叫結果以 id 登記於 `pendings` 由 `recvMessage` settle,內部發送事件一律經 `emitEv`(以 `evEmit(ev, name, [msg])` 派發,R34;`funNames` 不得含 `emit`,故掛載 funNames 不影響它)。**使用者自行覆寫回傳物件之 `emit` 者,內部事件改經覆寫版**(整次呼叫一次,不逐一隔離監聽者;2026-12-23 pt1494 前為取得原 `emit` 之綁定而不經覆寫版,README 已載明)。結構上無法共存者——funNames 與回傳物件(eventemitter3 實體)之對外介面同名:原型方法(`emit`、`on`、`once`、`off`、`removeAllListeners` 等)、實例欄位(`_events`、`_eventsCount`)、`terminate`、`__proto__`——於建置期 reject;保留名由 eventemitter3 之原型與實例推導(`funNamesReserved`),不手寫清單。
- **理由**:原 outer 以 `function ${funName}(){}` 宣告轉送函數並 `ev.${funName} = ${funName}`,funNames 含 `init` 宿主行程 exit 1(worker 未初始化,轉送之 promise 成宿主未處理 rejection)、含 `terminate` 每次新建之 worker 永不終止而宿主無法退出、含 `emit` 回傳路徑改為再送呼叫而無限往返(懸置且耗 CPU);evName 含 `'` 使 inner 執行期 SyntaxError;opt.name 進 inner 之 `let ${name}` 遮蔽 `self`(懸置)或含 `-` 即語法錯誤。以結構消除整類撞名(名稱只作資料),優於維護 outer 內部名稱之保留清單(主控裁決 2026-10-13);只有對外介面這類「結構上避不掉」者才於建置期 reject。
- **站點全集與判準**:

| 站點 | 判準 |
|---|---|
| inner 事件轉送 `genInnerWebWorkerCodeEv`(:28–:50,evName 以 JSON 插入) | 已套 |
| inner 呼叫分派(`instance[data.fun]`,:278) | 已套(字串鍵) |
| outer `cfns`(:411,funNames 以 JSON 陣列插入) | 已套 |
| outer object ByInstance 之轉送(:479–:490,`ww[funName]`) | 已套 |
| outer wrapWorker 之 `genCaller`(:720)與掛載(:824–:827)、`emitEv`(:624)、`pendings` 依 id settle(:783–:797) | 已套 |
| funNames 之型別與保留名檢查(:921–:930;function ByInstance 不掛 funNames 故不檢查) | 已套 |
| opt.name:inner 不再使用;outer 經 rollupCode 之 `name` 交 rollup | 已套 |
| rollupWorker 合併層、rollupParfor 外層之模板插值 | 不適用:只插入內部產生之暫存路徑與 runin(盤點指令 R11 輸出為證) |

- **測試**:`test/unit-workerScope.test.mjs` 之「worker選項」:S43、S46(funNames 含 init、recvMessage、genPm、rejectPendings 與非識別子 `my-fn` 皆可呼叫,宿主不崩潰、子程序自行結束)、S44、S45(emit、once、terminate、`__proto__`、工廠模式之 on 於建置期 reject 且不產出)、非字串 funNames reject、S49(evName 含引號照常轉送)、S41、S42(opt.name 為 `self`、含 `-`);`test/e2e-workerBrowser.test.mjs` 之 S41、S43、S49。

### R12 建置期檢查:不產出執行期才以誤導訊息失敗之產物

(2026-10-13 run02 新增。)

- **規則**:rollupWorkerCore 於產出前檢查,不通過即 reject 且不寫產物:①funNames(function ByInstance 以外)各為非空字串且非保留名(R11);②evNames 只支援 type function 且 `execFunctionByInstance:false`(工廠,由工廠回傳物件之 `on` 轉送),其餘模式給予即 reject(type object 不新增轉送能力,JSDoc 載明),各 evName 須為非空字串;③匯出:type function 須有預設匯出,type object 須有預設或具名匯出,判定依 rollup 之 `chunk.exports`(非文字比對);chunk 資訊由內部函數 `rollupFileCore` 交出,**不經公開 opt**(原型之 `cbOutput` 會經 rollupCode 之 opt 轉交而外漏,不採);④inner(以 base64 內嵌、不經 rollup 解析)以 `new vm.Script(inner)` 只編譯不執行,語法錯誤即 reject。
- **理由**:同 R9 之精神(產製錯誤於建置期回報)。修前之對應格:evNames 用於 function ByInstance 每次呼叫 reject `r.on is not a function`;type object 之 evNames 靜默無效;缺預設匯出者採包裝後會建置成功而呼叫時才 `fun is not a function`;evName 含引號或 opt.name 含 `-` 建置成功而執行期 SyntaxError。
- **站點**:`src/rollupWorkerCore.mjs` 之參數檢查 :921–:948、匯出檢查 :1108–:1115、語法檢查 :1121–:1127;`src/rollupFile.mjs` 之 `rollupFileCore`(回傳 `{ bReturnCode, code, exports }`,`export { rollupFileCore }`)(皆已套)。
- **測試**:`test/unit-workerScope.test.mjs`:S26、S27(type function 只有具名、無匯出 → reject 且訊息含 `default export`、不產出)、type object 無任何匯出(reject 且訊息含 `has no export`、不產出;修前亦 reject,但訊息為誤導之 `can not clear export default of name[…]`)、S25(type object 只有具名 → 可用)、S44、S45、非字串 funNames、S47、S48(evNames 於 function ByInstance、type object → reject 且不產出)。語法檢查之觸發格(evName、opt.name)已由 R11 之結構修法消除,現行無可觸發之輸入,屬守門;以 S49、S42 證其不誤擋。

### R14 rollupFile 回傳程式碼模式對 cwd 零寫入;產製路徑不可用即 reject,不靜默改道

(2026-10-13 run02 新增。)

- **規則**:①模式只依參數判定:給了 fdTar(非空字串)即寫檔模式,資料夾不存在則建立,為檔案或無法建立即 reject(訊息含 `opt.fdTar`);未給才為回傳程式碼模式。②回傳程式碼模式以 `bundle.generate()` 於記憶體產出,**不寫任何檔案**(成功與失敗皆然),不產生 sourcemap(無檔可指;bSourcemap 之任何值皆不產),回傳碼與寫檔模式(bSourcemap false)之檔案內容逐位元組相同。③generate 產出多於 1 項(外掛 emitFile 之 asset、sourcemap 資產)即 reject,不靜默丟失。④未給 fpSrc 時,fdSrc 給定即須為既存資料夾,否則 reject(訊息含 `opt.fdSrc`),不改用 `'./'`;未給才為 `'./'`。⑤內部呼叫須能回傳程式碼者明給 `fdTar: ''`(rollupCode、rollupParfor 之最終 rollupFile;rollupParfor 展開之 opt 若帶 fdTar,原會寫檔並把字串 `'finish'` 寫入產物);rollupWorkerCore 之 rpOpt 不展開 opt,未給 fdTar 即回傳模式。
- **理由**:原回傳模式以 `bundle.write` 寫 `./temp-<id>` 再讀回,bSourcemap 預設 true 時遺留 `temp-<id>.map`,回傳碼末行指向已刪之暫存檔;行程中止於寫後讀前則主檔亦遺留;cwd 唯讀即失敗;給了 fdTar 而不可用時靜默改走回傳模式(呼叫端以為已寫檔,等同吞錯,全庫連動時會帶舊產物發布)。對標:rollup `generate`、esbuild `write:false` 皆於記憶體產出。
- **站點**:`src/rollupFile.mjs` 之 `rollupFileCore`(fdTar 之建立、`generate` 與守門、`write`)、`findFpSrc`(fdSrc、fn、fpSrc)、`rollupFile`(公開)與 `rollupFileAt`、`rollupFileCore`(內部,R12、R38)之分工;`src/rollupCode.mjs`、`src/rollupParfor.mjs` 明給 `fdTar: null`;`src/rollupFiles.mjs` 逐檔呼叫 `rollupFileAt`,未給 fdTar 即回傳模式(皆已套)。
- **建立 fdTar 之時點**(晚於 1.1.45):來源檔、`replace`、檔名回呼皆通過之後(R39)。
- **殘餘(設計事實,見四之二)**:rollupCode 仍把輸入寫成 cwd 暫存檔(`./temp-<id>-<name>.js`,供合併碼之相對路徑解析,finally 刪除);rollupFile 恆讀 cwd 之 `package.json`(banner 用)。暫存檔名之 `name` 中不宜作檔名之字元一律換為 `_` 且至多 64 字,`formatIn` 不是英數字者視為未給(`js`);不影響產物(晚於 1.1.45)。整個檔名(含 `temp-`、id 與副檔名)至多 150 位元組(UTF-8),逐字累加而不切斷字元;`formatIn` 至多 16 字,超過者視為未給(晚於 1.1.46;檔案系統之檔名上限以位元組計,64 個多位元組字元即逾 255;測試 `test/unit-outputNames.test.mjs`)。
- **測試**:`test/unit-rollupFileReturnCode.test.mjs`「rollupFile回傳程式碼模式」11 條(format es/umd/iife/cjs × bSourcemap 未給/false/true/'inline':cwd 不新增、無指向檔案之 sourceMappingURL、與寫檔模式逐位元組相同;同 cwd 並發 3 個;.vue;bMinify false＋css;建置失敗;format 不支援;rollupFiles 未給 fdTar;rollupWorkerCore bReturnCode),「產製路徑不可用即reject」中 fdTar 為檔案、fdTar 上層為檔案、fdSrc 非資料夾、rollupParfor 帶 fdTar 4 條。每案於 `test/_tmp/rollupFileReturnCode/<案>/` 之隔離 cwd 以乾淨子程序執行(cwd 之副作用不可在 mocha 行程內量測)。③之守門於現行外掛組合不可達(回傳模式 sourcemap 恆 false、postcss 為注入、`inlineDynamicImports:true`),無測試;觸發條件以探測證之(rollup 3.30.0:sourcemap true 時 generate 產出 chunk＋`.map` asset,外掛 emitFile 時產出 chunk＋asset)。

### R15 targets 依值生效、預設產物不變;rollupCode 不改寫呼叫端之 opt

(2026-10-13 run02 新增。)

- **規則**:①rollupCode:`targets` 為 `'new'` 或 `'old'` 即依值,其餘為 `'old'`。②rollupWorkerCore:給 `'new'`/`'old'` 時 inner(使用者程式碼)與 outer 皆依值;未給時 inner `'new'`、outer `'old'`(與修前產物逐位元組相同)。③rollupWorker:給值時合併層亦依值,未給為 `'old'`;各層之 rollupWorkerCore 呼叫照傳 opt.targets。④rollupCode 以 `{ ...opt, … }` 另建物件交 rollupFile,不改寫呼叫端之 opt。
- **理由**:原以 `w.isbol` 檢查字串,給值恆被重設(rollupWorker、rollupWorkerCore 恆 `'new'`,rollupCode 恆 `'old'`,故 outer 恆以 `'old'` 轉譯)——有參數卻無效屬半吊子(全域 §2.1 第 6 條)。下游盤點無人傳 targets(只有 w-json-stream、w-cluster 之註解行 `// target: 'old'`),故修為依值生效而預設不變。
- **站點**:`src/rollupCode.mjs:46-50`、`:113-134`;`src/rollupWorkerCore.mjs:992-1000`、`:1075`、`:1138`;`src/rollupWorker.mjs:141-146` 與合併之 rollupCode 呼叫(皆已套)。
- **測試**:`test/unit-rollupFileReturnCode.test.mjs`「rollupCode不改寫呼叫端之opt」1 條。預設產物不變以發布前閘門證之(2026-10-13 run02:下游 10 處以定稿與「targets 正規化回復修前」之變體各產一次,7 處逐位元組相同,3 處未壓縮產物只差 rollupCode 輸入暫存檔名衍生之隨機變數名,正規化後相同);給值生效之產物差異無自動測試(下游無人傳,已知缺口)。

### R29 匯出形狀類:非 es 格式之入口不得同時有 default 匯出與具名匯出

(2026-12-08 排程第 1018 項 wp1018 新增。需求出處:使用端建置入口同時有 default 與具名匯出,umd 產物之 `module.exports` 成為物件,建置 exit 0 而 `require()` 與 `<script>` 用法皆壞。)

- **規則**:檢查外掛 `genBuildCheck` 於 `renderChunk`(置於 terser 之前,寫檔與回傳程式碼模式皆經之)判定:非 worker 之 inner、format(rollup 正規化後)非 `es`、非 `system`,且 `chunk.exports` 含 `default` 與其他任一項,即 `this.error`(pluginCode `WPT_MIXED_EXPORTS`),不產出。訊息列入口檔、全部具名匯出名(外部模組之 `export *` 寫為 `* from '<id>'`)、format,與改法(入口只留 default;具名者移至另一模組,或掛在 default 之物件/函數上)。只有 default、只有具名(刻意之命名空間形狀)、無匯出者照常;`es`、`system` 原樣保留匯出形狀,不擋。**無允許清單、無公開選項**(預設拒絕;確需混用之入口回報裁示,不自開開關)。
- **理由**:rollup 之 `output.exports` 預設 `'auto'`,混用時改以 named 模式輸出:`module.exports`(iife 之全域、amd 之模組值)成為 `{ default, ...具名 }`,原為建構子或函數之 default 須經 `.default` 取得;rollup 只印 `MIXED_EXPORTS` 警告、建置成功,以離開碼判定之連動建置看不到,`main` 指向該 umd 之使用端與 `<script>` 用法載入後才壞。rollup 自身之 `output.exports: 'default'` 遇混用即建置錯誤,但亦拒「只有具名」,故以檢查達成而不設 `output.exports`。判定條件同 rollup 之 `getExportMode`。
- **站點**:`src/buildCheck.mjs` 之 `genBuildCheck`(已套,單一站點;`rollupFile`、`rollupFiles`、`rollupCode`、`rollupVueToHtml`〔經 rollupFiles〕、`rollupWorker`、`rollupParfor` 之建置皆經 `rollupFileCore` 掛此外掛)。**刻意不套**:`rollupWorkerCore` 建 inner 之該次建置(`workerInner`)——使用者原始碼以 CommonJS 包裝取用(R7),default 併具名為既支援之形狀(`rollupWorker` 之匯出形狀軸);其 outer、合併層、parfor 外層之產物原即只有 default。
- **盤點指令**:見頂部表 R29 兩列。**下游入口之盤點**:匯出形狀以原始碼判定,不以 dist 判定(dist 可能舊於原始碼);要判「本檢查上線後某套件是否建置失敗」,以本套件之 `rollupFile`(不給 `fdTar`,回傳程式碼模式,不寫任何檔)照該套件建置腳本之參數建其入口。
- **已知限制**:CommonJS 原始碼之入口(含 `module.exports = fn` 後掛屬性、`exports.default` 併具名而無 `__esModule`)經 commonjs 外掛後匯出只有 `default`,產物形狀由該外掛決定,本規則不涉。`.json` 入口之頂層鍵中屬合法識別子者(保留字與含 `-` 等字元者除外)各為具名匯出,併 default 即混用而擋(非 es、system),無此類鍵者照常;要以 umd 發布 JSON 者以一個 `.mjs` 入口 `export default` 之。以字串命名且以 `*` 起首之匯出(`export { x as '*foo' }`)照擋,惟訊息會把它標成 `* from`。rollup 自身先行拒絕之入口(如 cjs 之 top-level await)回 rollup 之錯誤碼,不是本代碼。
- **測試**:`test/unit-mixedExports.test.mjs`(14 案)。`test/unit-buildCheck.test.mjs` 之「具名匯出 `__filename`」夾具改為只有具名匯出(原併 default,於 umd 即被本規則擋)。

### R32 外部套件之預設匯入:umd、cjs、amd、iife 產物取其 default,無者取整體

(2026-12-23 排程第 1494 項 pt1494 新增,同日 pt1494b 改機制。需求出處:使用端(由排程派工)——引用只有 ESM 之外部套件者,產物載入後 `X is not a constructor`。)

- **規則**:
  1. **原始碼(ES 模組)** 以預設匯入(`import X`、`import { default as X }`、`export { default } from`、`export { default as X } from`,含與具名、命名空間並列者)引用而比中 `external` 者,取值為:`require()` 或全域變數取得之整體為物件且有 `default`,或為帶 `__esModule` 之函數且有 `default` 時,取其 `default`;其餘取整體。
  2. 其餘外部引用(具名、`import * as`、只為副作用、被打包之 CommonJS 模組之 `require()`)維持 rollup 之預設(整體);沒有預設匯入外部套件之建置,產物逐位元組不變。**被打包之 CommonJS 之 `require('ext')` 恆得整體,不因原始碼另以預設匯入引用同一套件而改變**。
  3. 單一處定義(`src/externalInterop.mjs` 之 `genExternalInterop`),由 `rollupFileCore` 取用(外掛列於轉譯類外掛之後,並以其 `external` 取代原陣列);不開放選項給呼叫端;不用 rollup 之 `output.interop`。
- **機制**:外掛於 `transform` 把預設匯入改自虛擬模組取得;虛擬模組以 `syntheticNamedExports` 交出持有 `default` 之物件,引用處寫成「持有物件.default」而於使用時才取值(外部與本產物循環引用時不於載入時取值);未被使用者照常移除。虛擬模組之識別字以 `\0` 起首,不入 sourcemap 之 sources;改寫後既有程式碼之列與欄皆不變,故沿用原 sourcemap。
- **理由**:rollup 之預設把取得之整體當成預設匯入,外部套件只有 ESM(Node 之 `require(esm)`、打包工具皆給命名空間物件)或為帶 `__esModule` 之 CommonJS 時不能用。`output.interop` 以外部模組為單位,有兩處無解:①同一外部套件另被打包之 CommonJS `require` 時,commonjs 外掛之代理模組亦寫成 `export { default } from 'ext'`,兩者只能同取 `default`,CommonJS 端之具名成員全為 `undefined`;②相對路徑之外部模組,rollup 產生輔助函數時改以輸出路徑查詢,與記錄之識別字對不上而不生效。函數須帶 `__esModule` 才取 `default`:一般函數另掛之 `default` 多指向自身或為無關之屬性;帶者為 rollup 之 commonjs 外掛把 `default` 為函數或類別之 ESM 命名空間包成之函數,取整體則靜態成員遺失。
- **站點全集與判準**:

| 產出路徑 | 判準 |
|---|---|
| `src/rollupFile.mjs` `rollupFileCore`(全套件唯一之 `rollup()` 呼叫;寫檔與回傳模式共用) | 已套 |
| `rollupFiles`、`rollupCode`、`rollupWorker`(合併 `both` 者各段)、`rollupWorkerCore`(inner、outer)、`rollupParfor`(core、worker、末段)、`rollupVueToHtml` | 皆經 `rollupFile` 或 `rollupFileCore`,已套 |
| `es`、`system` 格式 | 不套(保留匯入敘述,由使用端之模組系統取預設匯出) |
| `test-code-in`、`gRollup*.mjs` | 皆經上列 API |

- **已知限制**:
  1. 與 Node 直接執行原始碼不同:CommonJS 套件之 `module.exports` 為物件且有 `default` 時,Node 之 `import X` 得整個 `module.exports`,產物得其 `default`(語意屬定案,README 已載明;2026-12-23 全庫試建取值會變之 CommonJS 外部只有 `mqtt`、`opencc-js`,所取成員在 `default` 上皆有)。
  2. `import * as ns` 之 `ns.default` 為整體(純 ESM 之外部亦然),要取預設匯出須用預設匯入。
  3. umd、iife 未給 `globals` 而同一外部以多個不同名稱匯入時,推得之全域變數名為首個引用處之名稱(原為引用次數最多者);應明給 `globals`。
  4. `X()` 於產物內寫成 `持有物件.default()`,以 `this` 取自身之非嚴格函數得持有物件(pt1494 版亦同)。
  5. 正規式之 `external` 只比中套件之 `import` 入口路徑而 `require` 入口在他處者(雙入口套件),不經虛擬模組而得整體(同已發布版)。
  6. 被打包之 CommonJS 以**相對路徑** `require` 外部檔者,產物內為建置機之絕對路徑(commonjs 外掛之既有行為,已發布版亦同,不屬本規則)。
- **盤點指令**:見頂部表 R32 三列。
- **測試**:`test/unit-externalInterop.test.mjs`(173 案):外部套件之形狀(純 ESM 之函數與類別、`module.exports = 函數`、`__esModule`＋`default`、`__esModule` 而無 `default`、函數另掛 `default`、帶 `__esModule` 之函數)× umd/cjs,於 Node `require` 產物後實際呼叫;各預設寫法、具名、命名空間、並列;同一外部並存預設匯入與被打包之 CommonJS `require`(字串、錨定與未錨定之正規式、帶 `g` 者;預設匯入未被使用者);相對與絕對路徑之外部(外部、引用處各在子夾);rollup＋commonjs 之使用端打包後靜態成員仍在;循環引用之延後取值;sourcemap 之列欄;未使用者移除;umd/iife 全域變數、amd;各產出 API;無預設匯入者逐位元組相同。

### R46 rollupFiles 於 Node 端自動列入 Node 內建模組

(2027-01-01 pk2104 新增,晚於 1.1.49。需求出處:使用端——每新增一個內建模組之引用即須於建置腳本之 `external` 與 `globals` 各補一列,漏列者由 rollup 猜名而產物隨之改變。)

- **規則**:
  1. `rollupFiles` 之 `runin` 為 `'nodejs'` 時,打包途中實際遇到之 Node 內建模組(`fs`、`node:fs`、`fs/promises` 等,以 `isNodeBuiltin` 判定)而未明列於 `external` 者,視同明列:為外部,預設匯入同 R32 取值,全域名稱為模組名稱去除 `node:`(`node:fs/promises` 為 `fs/promises`,同各套件手列之慣例)。
  2. 手列者照舊有效且優先:`globals` 所給之名稱照用;只列於 `external` 而未給名稱者由 rollup 決定,同改前。
  3. `runin` 為 `'browser'`(含未給)者不變;`format` 為 `iife` 者不變(產物不可能取得內建模組,仍由 R16 擋下);`rollupFile`、`rollupCode`、`rollupWorker` 等直呼者不變。
- **機制**:`rollupFiles` 以內部參數 `bNodeBuiltin` 交給 `rollupFileCore`,由 `genExternalInterop` 於各模組之匯入處判定,回傳之 `globals` 為函數(rollup 之 `output.globals` 收函數)。不預先列出全部內建模組,故產物與摘要不出現未用到者。
- **站點**:`src/externalInterop.mjs`(`isAutoBuiltin`)、`src/rollupFile.mjs`(`bNodeBuiltin`)、`src/rollupFiles.mjs`(已套)。
- **判準**:同一套件以手列與不列兩種方式建置,umd、cjs、es 產物須逐位元組相同;手列時全域名稱另取他名者(如 `stream/promises` 列為 `streamPromises`)只差 umd 於瀏覽器分支之全域名稱,Node 端之 `require` 不受影響。
- **盤點指令**:見 `rulebook_inventory.md` 之 R46 各列。
- **測試**:`test/unit-nodeBuiltin.test.mjs`(9 案)。

### R35 程式碼內嵌於 html:以明文置於 script 標籤,改寫會改變標籤結束判定之字樣

(2026-12-26 排程第 1666 項新增,Gitea #425.)

- **規則**:
  1. 程式碼內嵌於 html 一律經 `genInlineScript`,以明文置於 `<script data-code="inline">`;不以 `data:` 網址內嵌(瀏覽器每次呼叫其事件監聽都須處理該網址,10 MB 程式配 200 個監聽時每次約 1 秒),不以 base64 或壓縮內容於開啟時解開執行(與惡意 html 附件之特徵相同).
  2. 「`</script`」「`<!--`」(不分大小寫)之「`<`」寫為 `\x3C`;前有奇數個反斜線者只補 `x3C`.「`<script`」不改寫:只於「`<!--`」之後才有影響,而一併改寫會使 `i<scripts.length` 成為語法錯誤.
  3. 改寫後以 `vm.Script` 只編譯不執行.不過者,正規式之否定後查 `(?<!--` 改寫為 `(?<!\x2D-` 再試一次(「`<`」為語法之一部分);該寫法於字元集合內會改變範圍,故不作為第一選擇.仍不過即拋 `WPT_INLINE_SCRIPT`,不產出.
  4. 含 NUL 或不成對代理字元者拒收:寫檔或瀏覽器解析 html 時會被換成其他字元.
  5. `rollupVueToHtml` 之 `bInline` 為 `true` 時只寫一個 html,不清空所在目錄;未給或非 `true` 者產物不變.
  6. `rollupVueToHtml` 之 `tar` 只去最後一個副檔名(`my.app.html` → `my.app.umd.js`),不在第一個 `.` 截斷;檔名不是 JavaScript 識別字時,頁面以 `window["<名稱>"]` 取元件(含點者依 umd 之掛載方式逐段取),是識別字者頁面內容不變;頁面引用程式檔之網址只編碼會改變網址或屬性值意義之字元(晚於 1.1.45;含 `:`,否則以「字母加冒號」起首之檔名被當成協定,晚於 1.1.46)。檔名於行內程式中之「`<`」寫為 `\x3C`,於註解中之「`<`」「`>`」以實體表示,不提前結束標籤或註解(晚於 1.1.46)。去副檔名後為空或以 `.` 起首者拒絕(`WPT_INVALID_FPTAR`)。頁面文字由 `src/rollupVueToHtml.mjs` 之 `genAppHtml` 單一處組成。
- **已知限制**:`String.raw` 與 `RegExp` 之 `source` 讀得出 `\x3C` 與 `\x2D`(後者只於第 3 點之後備改寫出現);`head`、`globals`、`external` 所引用之檔案由使用端自行內嵌;嚴格之 CSP(禁止 inline script)頁面不適用.
- **盤點**:`git grep -nE "data:text/javascript|<script" -- src ':!src/*.umd.js'`(worker 之 `data:` 網址為另一用途,網址短且不掛頁面事件).
- **測試**:`test/unit-inlineScript.test.mjs`(9 案,含固定種子 3000 組隨機字樣之對拍)、`test/e2e-inlineHtml.test.mjs`(真瀏覽器以 `file://` 開啟,含「只處理 `</script`」之對照;另以 8 種檔名 × 內嵌與否各載入一次);檔名含 `:`、`<`、`>` 者(Windows 不能建立)以 `test/unit-vuePage.test.mjs` 對 `genAppHtml` 之輸出驗.

### R36 產生說明文件之記憶體用量:jsdoc 之標籤替換不得留住整頁內容

(2026-12-27 排程第 1690 項新增;緣由:wsemi 發布至 jsdoc 一列時堆積用盡而中止.)

- **原因**:jsdoc 之 `replaceInlineTags` 把每個 `{@link}` 等標籤之比對結果收進陣列;V8 取子字串時引用原字串而不複製,故每個標籤各留住一份比對當時之整頁內容.用量約為標籤數 × 整頁大小(含中文者每字 2 位元組):560 個標籤 × 7.3 MB 約 4 GB.
- **規則**:
  1. `src/jsdocInlineTags.cjs` 只把比對到之片段換成獨立之複本,尋找與替換仍由 jsdoc 原函數為之;產出須與未用外掛者逐檔相同.
  2. jsdoc 不再匯出該函數者,載入時即拋固定訊息,不靜默失效.
  3. 為 `.cjs`:jsdoc 以 `require` 載入外掛,且只有經其載入者才解析得到 jsdoc 內部之模組.
  4. 各套件於 `.jsdoc` 之 `plugins` 加 `node_modules/w-package-tools/src/jsdocInlineTags.cjs`(本套件為 `src/jsdocInlineTags.cjs`).
- **測試**:`test/unit-jsdocInlineTags.test.mjs`(2 案:八種標籤寫法之產出逐檔相同;堆積上限 320 MB 時未用外掛者中止而用外掛者完成).
- **升級 jsdoc 時**:重跑上列測試;第 2 案之「未用外掛者中止」轉紅者,表示 jsdoc 已自行修正,可移除本外掛.
