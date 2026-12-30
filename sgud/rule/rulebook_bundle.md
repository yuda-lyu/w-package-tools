# 規則帳本:打包產物與建置期檢查

本檔為 `rulebook.md` 之分冊(2026-12-26 起,只搬移),總說明與〈分冊索引〉見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依〈分冊索引〉找到所在之檔.

### R5 rollupFile 之補全解析採 fallback-first

- **規則**:`bResolveExtPath`(預設 true)之 resolve-ext-subpath 插件,只對「裸套件＋深層子路徑＋無副檔名」引用,且**原樣解析失敗或解析出不存在之實體路徑時**才補 `.js` 重試;原樣解析成功且(external 或檔案存在)即不介入;重試結果須實體存在才採用;`\0` 虛擬模組不介入。
- **理由**:被引用套件 exports 末端萬用對應 `"./*": "./*"` 原樣輸出不補副檔名(echarts-gl → zrender 之 ENOENT);搶答補 `.js` 會劫持條件式 exports(如 `@babel/runtime` 之 import 條件映射 esm 版)。
- **站點**:`src/rollupFile.mjs:284`(已套)。
- **測試**:**無**(已知缺口;2026-08-19 僅以 w-echarts-vue 依賴樹實測)。

### R6 parseVueCode 解析前先正規化換行為 CRLF

- **規則**:先轉 LF 再轉 CRLF,再以 `split('\r\n')` 解析。
- **理由**:repo blob 為 LF、Windows `core.autocrlf=true` 工作區為 CRLF、`.editorconfig` 寫 lf;LF 輸入整份成單行,tmp/data/methods 靜默成空殼且不拋錯。
- **站點**:`src/parseVueCode.mjs:35`(已套)。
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
- **墊片之檢查**:`checkShims` 以 acorn 解析輸出、eslint-scope 7 分析作用域(`fallback:'iteration'`、`ignoreEval:true`)。①錨點:`new URL('<本產物檔名>', X.baseURI)` 往外找「一分支為檔案網址」之條件運算式(`findShims`);只有單獨之 `pathToFileURL(__filename)` 者為使用者自己之呼叫,不是墊片。②壓縮前找到之個數少於所給者即 `WPT_IMPORT_META_SHIM_UNKNOWN`(fail-closed,逐處核對,不以「至少一處」為足)。③墊片內之識別字,除快照須有宣告外,皆須在 `shimNames` 內且未綁到產物內之宣告,否則 `WPT_IMPORT_META_SHIM`(訊息含宣告種類與輸出行號)——**依輸出之實際綁定判定,不依原始碼之宣告**;cjs 沒有包裝函數,其最外層宣告於 eslint-scope 不作靜態解析(`resolved` 為 null),另查 `globalScope.set`。④壓縮後(`pluginMin`,置於 terser 之後)再做③,並以「有錨點而認不出墊片者多於壓縮前」判 UNKNOWN;墊片可能因死碼移除而變少,故不比個數。分析器拋錯為 `WPT_CHECK_PARSE`。
- **理由**:rollup 之預設墊片於 umd 先判有無 `document`:Node 內已有全域 `document` 者(測試環境、伺服端渲染、假 DOM),`document.baseURI` 為 `about:blank` 時 `new URL` 拋 `ERR_INVALID_URL` 而整個產物載入失敗,為 `http://localhost/` 之類時得到錯的位置,其後之 `fileURLToPath`、`createRequire` 才失敗。CommonJS 之 `__filename` 即產物檔本身,不必看瀏覽器全域。多數 Node 端套件以預設之 `browser` 建置,故 `browser` 亦須先判 Node。url 以外屬性,rollup 於非 es 格式一律換成 `undefined`。
  - **rollup 之避讓範圍**(5.2.1 實測;4.67.4 起相同):`document`、`require`、`URL` 於使用 import.meta 處之各層作用域皆改名避讓,不會被綁走;`__filename` 只於模組頂層改名(`__filename$1`),函數參數、區域宣告、catch 參數、區塊、迴圈內者不改名;`location`、`globalThis`、`encodeURI`、`encodeURIComponent` 皆不避讓。
  - **terser 會改綁**:預設參數內之 `import.meta.url` 與函數本體之同名 `var` 並存時,未壓縮正確,terser(5.51.2)把預設參數內之全域參照改綁到本體之 `var`;只在壓縮後看得到,故須查兩次。
- **站點**:`src/buildCheck.mjs`(`genBuildCheck` 之 `plugin` 與 `pluginMin`、`genImportMetaUrl`、`findShims`、`checkShims`、`getMetaUses`、`isTestContext`、`analyzeScope`);`src/rollupFile.mjs`(`plugin` 在 terser 之前、`pluginMin` 在其後);`src/rollupWorkerCore.mjs`(`workerInner`)(皆已套)。相依:`acorn`、`eslint-scope`(直接相依;**頂層須為 7.x**:5.1.1 不認得 class static block 而誤判劫持)。
- **已知限制**:產物以外部引用載入之相依有其自己之墊片,該相依未以新版重建者,於有全域 `document` 之 Node 仍載入失敗(pu1974 實測,失敗之堆疊指向相依之 `dist`),故重建須依相依順序;受守衛之判定以模組為單位(同模組有一處受守衛之 P,其他 P 之取用亦放行);同名宣告之值與全域相同者(如 `const location = globalThis.location`)亦擋(保守);`import.meta.url` 為產物檔之 URL,不是原始碼位置(見四之二);再經 webpack、vite 打包者得瀏覽器分支之值;由 `<script>` 載入而頁面同時有真的 Node 與 `__filename`(如開啟 Node 整合之桌面殼層)者得 `__filename` 所指之檔。升級 rollup、terser 時跑下列測試即可知避讓範圍與墊片之形有無改變。
- **測試**:`test/unit-importMetaUrl.test.mjs`(Node 之 5 種全域環境 × runin × umd、cjs × 壓縮與否;特殊字元與各種路徑;沒有 `__filename` 之環境與再經打包之 worker 和 rollup 預設墊片逐值相同;改綁、改形、無法解析、使用者自己之同名呼叫,壓縮前後;他區塊之同名宣告與直接 `eval`)、`test/e2e-importMetaUrl.test.mjs`(真瀏覽器之 `<script>`、動態插入、內嵌、classic worker 之 `importScripts`,與 rollup 預設墊片同頁對照)、`test/unit-buildCheck.test.mjs` 之「import.meta 類」12 條(各宣告形式、跨模組、非 url 屬性、worker inner)。再打包以 webpack 5 手動驗(本套件未裝 webpack),自動測試以「產物不含 `require` 與 `pathToFileURL`、於沒有任何 Node 名稱之環境可載入」代之。

### R29 匯出形狀類:非 es 格式之入口不得同時有 default 匯出與具名匯出

(2026-12-08 排程第 1018 項 wp1018 新增。需求出處:使用端建置入口同時有 default 與具名匯出,umd 產物之 `module.exports` 成為物件,建置 exit 0 而 `require()` 與 `<script>` 用法皆壞。)

- **規則**:檢查外掛 `genBuildCheck` 於 `renderChunk`(置於 terser 之前,寫檔與回傳程式碼模式皆經之)判定:非 worker 之 inner、format(rollup 正規化後)非 `es`、非 `system`,且 `chunk.exports` 含 `default` 與其他任一項,即 `this.error`(pluginCode `WPT_MIXED_EXPORTS`),不產出。訊息列入口檔、全部具名匯出名(外部模組之 `export *` 寫為 `* from '<id>'`)、format,與改法(入口只留 default;具名者移至另一模組,或掛在 default 之物件/函數上)。只有 default、只有具名(刻意之命名空間形狀)、無匯出者照常;`es`、`system` 原樣保留匯出形狀,不擋。**無允許清單、無公開選項**(預設拒絕;確需混用之入口回報裁示,不自開開關)。
- **理由**:rollup 之 `output.exports` 預設 `'auto'`,混用時改以 named 模式輸出:`module.exports`(iife 之全域、amd 之模組值)成為 `{ default, ...具名 }`,原為建構子或函數之 default 須經 `.default` 取得;rollup 只印 `MIXED_EXPORTS` 警告、建置成功,以離開碼判定之連動建置看不到,`main` 指向該 umd 之使用端與 `<script>` 用法載入後才壞。rollup 自身之 `output.exports: 'default'` 遇混用即建置錯誤,但亦拒「只有具名」,故以檢查達成而不設 `output.exports`。判定條件同 rollup 之 `getExportMode`。
- **站點**:`src/buildCheck.mjs` 之 `genBuildCheck`(已套,單一站點;`rollupFile`、`rollupFiles`、`rollupCode`、`rollupVueToHtml`〔經 rollupFiles〕、`rollupWorker`、`rollupParfor` 之建置皆經 `rollupFileCore` 掛此外掛)。**刻意不套**:`rollupWorkerCore` 建 inner 之該次建置(`workerInner`)——使用者原始碼以 CommonJS 包裝取用(R7),default 併具名為既支援之形狀(`rollupWorker` 之匯出形狀軸);其 outer、合併層、parfor 外層之產物原即只有 default。
- **盤點指令**:見頂部表 R29 兩列。**下游入口之盤點**:匯出形狀以原始碼判定,不以 dist 判定(dist 可能舊於原始碼);要判「本檢查上線後某套件是否建置失敗」,以本套件之 `rollupFile`(不給 `fdTar`,回傳程式碼模式,不寫任何檔)照該套件建置腳本之參數建其入口。
- **已知限制**:CommonJS 原始碼之入口(含 `module.exports = fn` 後掛屬性、`exports.default` 併具名而無 `__esModule`)經 commonjs 外掛後匯出只有 `default`,產物形狀由該外掛決定,本規則不涉。`.json` 入口之頂層鍵中屬合法識別子者(保留字與含 `-` 等字元者除外)各為具名匯出,併 default 即混用而擋(非 es、system),無此類鍵者照常;要以 umd 發布 JSON 者以一個 `.mjs` 入口 `export default` 之。以字串命名且以 `*` 起首之匯出(`export { x as '*foo' }`)照擋,惟訊息會把它標成 `* from`。rollup 自身先行拒絕之入口(如 cjs 之 top-level await)回 rollup 之錯誤碼,不是本代碼。
- **測試**:`test/unit-mixedExports.test.mjs`(14 案)。`test/unit-buildCheck.test.mjs` 之「具名匯出 `__filename`」夾具改為只有具名匯出(原併 default,於 umd 即被本規則擋)。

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
