# 規則帳本:入口選項、替換表與 babel 轉譯

本檔為 `rulebook.md` 之分冊(2026-12-26 起,只搬移),總說明與〈分冊索引〉見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依〈分冊索引〉找到所在之檔.

### R25 babel 轉譯不讀使用端設定、外掛以模組物件傳入、以自帶 rollup 外掛轉譯(Babel 8)

(2026-11-10 主控任務20261110095259 bb02 新增;排程第 372 項 @babel 7 → 8。主控裁定:A 以自帶外掛 `src/rollupBabel.mjs` 取代 `@rollup/plugin-babel`〔其 peer 至 7.1.0 仍為 `@babel/core ^7`,上游 Babel 8 支援未合併〕;C 移除未使用之 `@babel/cli`、`@babel/node`、`@babel/register`、`@babel/plugin-transform-regenerator`、`@babel/polyfill`、`core-js`、`@rollup/plugin-babel`、`@babel/plugin-proposal-export-default-from`〔全庫 `export x from` 語法 0 處〕;D `@babel/eslint-parser` 維持 7〔eslint 8 維持〕並以 `overrides` 使用本套件之 `@babel/core`。使用端 `babel.config.js` 之改法(B)由主控於連動時統一處理,寫法見 README〈Breaking changes〉。調查與副本驗證見任務之 bb01 審計報告。)

- **規則**(`src/rollupFile.mjs` 之 `rollupFileCore` 內 `babelOpt`,與 `src/rollupBabel.mjs`):
  ①`babelrc: false`、`configFile: false`:建置**不讀使用端之 babel 設定**(`babel.config.{js,json,cjs,mjs,cts,ts,mts}`、`.babelrc{,.json,.js,.cjs,.mjs,.cts}`、`package.json` 之 `babel` 鍵、`.babelignore`),其內容與其以字串指名之外掛皆不影響產物;轉譯等級只由 `opt.targets`:**頂層與 preset 皆給 `targets`,並設 `browserslistConfigFile: false`**——core 於無頂層 `targets` 時會自 cwd 讀使用端之 browserslist 設定(`package.json#browserslist`、`.browserslistrc`、環境變數 `BROWSERSLIST`),兩檔並存或查詢無效即建置失敗(`contains both .browserslistrc and package.json with browsers`、`Unknown browser …`;改前 Babel 7 亦然,2026-11-10 外審 terra F1 指出、實測重現),且讀 `api.targets()` 之外掛所見與 preset 不同。兩項設定任一即足以擋住(變異 m14、m15 各自存活、m16 兩者皆移除即殺),並存為雙重保險(preset 層之 `targets` 亦同:未給時 preset-env 沿用頂層,變異 m05 存活)。
  ②preset 與外掛一律傳本檔 import 之**模組物件**(`presetEnv`、`pluginTransformRuntime`),不以字串指名(字串自 babel 之 root=cwd 解析,版本取決於使用端之安裝擺放)。
  ③轉譯外掛為 `src/rollupBabel.mjs`(輸入端 `transform`),其 `import '@babel/core'` 自本套件位置解析。篩選同 `@rollup/plugin-babel` 6.1.0(其 `dist/es/index.js:268,273` 與 `@rollup/pluginutils` 之 `createFilter`):非字串或含 `\0` 之 id 不處理;去 `?` 後之 bareId 以 `@babel/core` 之 `DEFAULT_EXTENSIONS`(`.js .jsx .es6 .es .mjs .cjs`)結尾(區分大小寫)才處理——故 `.vue` 與其區塊(`x.vue?rollup-plugin-vue=script.js`)不經 babel、`x.js?query` 經 babel;caller 為 `{ name: '@rollup/plugin-babel', supportsStaticESM, supportsDynamicImport, supportsTopLevelAwait, supportsExportNamespaceFrom }`(皆 true,保留 ES 模組語法交 rollup);`sourceMaps: true`;`loadPartialConfigAsync` 回 null 時不處理;不做 plugin-babel 之 preflight(只驗 babelHelpers 與外掛相符,不影響產物)。
  ④helpers 由 `@babel/plugin-transform-runtime` 以引用 `@babel/runtime/helpers/*` 提供(等同原 `babelHelpers: 'runtime'`)。
  ⑤不用 `useBuiltIns`、`corejs`(Babel 8 已移除,傳入即拋 `The 'useBuiltIns' option has been removed`);不用 export-default-from。
  ⑥本套件 `babel.config.js` 為 `module.exports = {}`,只供 eslint 之 `@babel/eslint-parser` 讀取。
- **理由**:Babel 8 之 preset-env 拒收 `useBuiltIns`/`corejs`,而原設定未關 `configFile`,使用端標準版 `babel.config.js`(含此二鍵)被讀入即建置失敗;Babel 8 外掛裝在本套件之下(使用端根目錄另有 Babel 7 時為巢狀),以字串指名會自使用端根目錄解析到他版本或找不到;`@rollup/plugin-babel` 與使用端根目錄之 core 7 同層提升時取得 core 7,Babel 8 外掛跑在 core 7 上即失敗(bb01 於 vue-cli 使用端重現)。三者皆使建置隨使用端之設定與擺放而變,本規則使建置只取決於本套件之相依與 `opt`。
- **站點全集與判準**:babel 設定只在 `rollupFileCore` 之 `babelOpt` 一處、轉譯外掛只在 `src/rollupBabel.mjs`;各入口(`rollupFiles`、`rollupCode`、`rollupWorker`/`rollupWorkerCore`、`rollupParfor`、`rollupVueToHtml`)皆經 `rollupFileCore`(`src/rollupCode.mjs:4`、`src/rollupFiles.mjs:3`、`src/rollupParfor.mjs:7`、`src/rollupVueToHtml.mjs:4`、`src/rollupWorkerCore.mjs:6`)。盤點指令見頂部表(5 行)。
- **已知限制**:①helper 引用之 `@babel/runtime` 由 rollup 自**被轉譯檔之位置**解析:使用端根目錄為 runtime 7(由 `@vue/cli-plugin-babel` 帶入)時,transform-runtime 8 產生之引用解析到 runtime 7。2026-11-10 兩個下游(wsemi、w-component-vue)之產物 helper 引用 0 個(`targets` 為 `defaults`/`last 2 Chrome versions`,現行原始碼幾乎不需轉譯);只有需 helper 之新語法才觸發,解析不到時依 R16 建置失敗(不靜默)。②sourcemap 之 `names`/`mappings` 與 Babel 7 不同(Babel 8 產生器對成員運算式之名稱記錄不同),JS 逐位元組相同。③`@babel/eslint-parser` 7 跑在 core 8 為上游未支援之組合(peer `^7.11.0`);本套件以 `overrides` 解,使用端安裝時 npm 印 `ERESOLVE overriding peer dependency` 警告;本套件、wsemi、w-component-vue 之 lint 輸出與改前逐行相同。④Node 須 `^22.18.0 || >=24.11.0`(`@babel/core` 8 之 engines);本套件 `package.json` 無 `engines` 欄位,寫於 README。⑤`core-js` 不再隨本套件安裝:wsemi `test/b642u8arr.test.mjs:124-136` 之 core-js 對拍案取不到即略過(2026-11-10 下游副本由通過變為略過;是否由 wsemi 自宣告相依待主控裁示)。⑥**自由全域 `regeneratorRuntime` 不再被改寫**:Babel 7 之 transform-runtime(`regenerator: true`)會把原始碼或被打包相依中之自由變數 `regeneratorRuntime` 換成打包進產物之 `@babel/runtime/regenerator`,Babel 8 移除該選項(`node_modules/@babel/plugin-transform-runtime/lib/index.js:36-37`),產物保留自由全域引用、建置成功但執行期 `regeneratorRuntime is not defined`(實測);2026-11-10 掃全庫已提交之 140 個 dist,含 regenerator runtime 特有字串 `Generator is already running` 者 0 個(改前 B7 探測產物有此字串,判準有效)→ 現有產物無一依賴此改寫。恢復改寫(加 `babel-plugin-polyfill-regenerator`)或建置期偵測自由 `regeneratorRuntime` 而拒絕,待主控裁示。⑦舊 import assertion 語法 `assert { type: 'json' }` 於 Babel 8 解析失敗(建置期報錯,非靜默);全庫 src/toolg/test/examples 靜態與動態 import attributes 皆 0 處;rollup 3 對 external 之 attributes 輸出 `assert` 屬 rollup 既有限制(rollup 4 另輪)。⑧preset-env 8 之 bugfix 外掛恆開(Babel 7 為選用、預設關),某些語法之產物可能比改前少轉譯;transform-runtime 8 之預設 `version` 為 `8.0.0-beta.0`,較新之 helper 改為內嵌。兩包下游 JS 0 差異,不推廣為所有語法皆相同。⑨helper 解析之補充:使用端根目錄完全沒有 `@babel/runtime`(本套件之 runtime 8 只在巢狀)時,使用端原始碼之 helper 引用亦解析不到 → R16 建置失敗;但解析到他版本(runtime 7)時不檢查版本,`opt.external` 明列 helper 時亦不檢查。以 `absoluteRuntime` 錨定本套件之 runtime 為可行方向(會改走其 CJS/ESM 條件解析,須另測),待主控裁示。
- **測試**:`test/unit-rollupBabel.test.mjs`(16;夾具於 `test/_tmp/rollupBabel/`,建置於乾淨子程序以使用端資料夾為 cwd,可另給子程序環境變數):對照組 1;①使用端設定 10 種(`babel.config.js` 拋錯、使用端標準版、`babel.config.json`、`.babelrc`、`.babelrc.js`、`package.json#babel`、`package.json#browserslist`、`.browserslistrc`、兩者並存、環境變數 `BROWSERSLIST` 無效)建置成功且產物與無設定時逐字相同;②`.vue` 主檔建置之 script 區塊不經 babel、其引用之 .js 經 babel,外掛層 id 表(DEFAULT_EXTENSIONS 6 種、`x.js?query`、`.vue`、`.vue?…script.js` 2 種、`\0` 2 種、`.ts`/`.css`/`.json`、`.JS`)與 6.1.0 相同、經 babel 者帶 sourcemap,轉譯保留 ES 模組語法,caller 與 6.1.0 逐鍵相同(spy 外掛以 `api.caller` 取出),sourcemap 指向原始檔且產物各行對應回原始碼同一行(測試內自寫 VLQ 解碼,不依賴傳遞相依);③使用端根目錄放會拋錯之假 `@babel/core` 7、`@babel/preset-env` 7、`@babel/plugin-transform-runtime` 7(並依「peer 接受 core 7 者同層提升」複製本套件相依),本套件與其 Babel 8 巢狀安裝(轉接模組計數 core、preset-env、transform-runtime 之呼叫)時,建置成功、core 與兩者皆被呼叫、產物與直接建置者相同。觀察方式:babel 重印模組(函數本體縮排 2 格、補分號),rollup 只改寫頂層宣告,故函數本體之行可判定該模組是否經 babel。

### R27 `rollupFile`、`rollupFiles`、`rollupCode` 之 `opt.replace`:自訂替換表,給了而無效即拒,檢測先於任何副作用

(2026-12-02 任務 pt808 新增;排程第 808 項之前置。需求出處:使用端(無 Gitea 編號,由排程派工)——被打包之相依於執行期讀 `process.env.<名>`,瀏覽器版須於建置時替換,否則載入後每次呼叫 `ReferenceError: process is not defined`。)

- **規則**:
  1. `opt.replace` 為一般物件,鍵為原始碼(含被打包之相依)內之運算式字串、值為替換後之程式碼字串;經 `@rollup/plugin-replace`(`preventAssignment: true`)與內建之 `process.env.NODE_ENV` 並存。**替換表以外掛之 `values` 選項傳入,不展開於選項頂層**:頂層形式下使用者之鍵若為 `include`、`exclude`、`delimiters`、`sourceMap`、`sourcemap`、`objectGuards`、`preventAssignment`(外掛 6.0.3 於 `getReplacements` 刪除之鍵)或 `values`,會被當外掛選項而非替換項。
  2. 未給(`opt.replace` 為 `undefined`、`null`;V5)、或 `{}`:不替換,產物與未有此選項時**逐位元組相同**(對拍見下)。
  3. **K3 例外**(本選項決定產物內容):給了而無效即 reject,不視為未給。無效:非一般物件(陣列、函數、數字、字串、布林、類別實例、`Map`、`Date`、包裝物件、原型為一般物件之物件;判定同 wsemi `isPlainObj`:原型為 `Object.prototype` 或 `null`,含他 realm 之原生 `Object` 原型,不讀 `Symbol.toStringTag`);鍵為空字串;鍵為 `__proto__`(外掛以 `Object.assign({}, values)` 複製值表,此自有鍵被當原型設定而靜默遺失);鍵與內建同(`process.env.NODE_ENV`,不得覆蓋內建;只比對完整字串,尾端空白等不同者為另一鍵);值非原始字串(空字串有效,表示刪除該運算式);讀取拋錯(存取器、已撤銷之 Proxy、陷阱拋錯;V11)。任一項無效整體 reject,不部分套用。
  4. 失敗通道:`Promise` reject,`WPT_INVALID_REPLACE` 碼之 `Error` 物件(R19),訊息固定 `invalid opt.replace: must be an object of non-empty keys and string values`(V19),**不含傳入之鍵與值**(V20)。
  5. **檢測先於任何副作用**(V17):`rollupFile` 於建立 `fdTar` 之前;`rollupFiles` 於清空 `fdTar` 之前;`rollupCode` 於寫暫存檔之前。`rollupFiles`、`rollupCode` 以檢測當下之快照轉傳給 `rollupFile`(各檔用同一份、`{ ...opt }` 不含繼承者)。
  6. opt 本身:一般物件只讀自有屬性 `replace`(存取器以 opt 為 `this` 呼叫一次);**非一般物件之 opt(類別實例、函數等)沿用本檔其餘鍵之讀法(`opt.replace`,含繼承者),不拒絕**——否則 V4 丙(K3 例外之鍵自動拒非一般物件之 opt)會改變既有非一般物件 opt 之呼叫行為(任務〈不得改變〉),見下〈待裁示〉。**2026-12-23 pt1494 起本項由 R33 取代**:非一般物件或不可讀之 opt 一律以 `WPT_INVALID_OPT` 拒絕,`readOptReplace` 只收 `snapOpt` 之快照。
  7. `rollupWorker`、`rollupWorkerCore`、`rollupParfor`、`rollupVueToHtml` **不支援**:前二者本即不沿用此鍵,`rollupParfor` 以 `replace: null` 明示不轉傳給其末段之 `rollupFile`(否則只替換外層 wrapper 而 worker 內之碼不被替換,產物前後不一致);`rollupVueToHtml` 本即不轉傳 opt。
- **站點全集與判準**:

| 站點 | 判準 |
|---|---|
| `src/wptCommon.mjs` `readOptReplace`(收 `snapOpt` 之快照;一般物件以 wsemi `isPlainObj` 判)、`KEY_NODE_ENV`、`MSG_INVALID_REPLACE` | 單一擁有者;其餘檔不得自寫讀取或判定 |
| `src/rollupFile.mjs` `rollupFileCore`(bLog 讀取之後、`getPks` 之前) | 已套:檢測;外掛 `values` 傳入 |
| `src/rollupFiles.mjs`(`fns` 檢查之後、`cleanFolderStrict` 之前) | 已套:檢測、快照轉傳 |
| `src/rollupCode.mjs`(`bLog` 之後、寫暫存檔之前) | 已套:檢測、快照轉傳 |
| `src/rollupParfor.mjs` 末段 `rollupFile({ ...opt, replace: null, … })` | 已套:不轉傳 |

- **盤點指令**:見頂部表 R27 列。
- **測試**:`test/unit-rollupReplace.test.mjs`(見三)。**對拍(L3,2026-12-02 pt808;工具 `tmp/` 臨時腳本,不入版控)**:修前(HEAD 之 `src`)與修後同一組輸入逐位元組比對——①樣本 `test-code-in/` 6 檔 × format es/umd/iife/cjs × bMinify 開關 × runin browser/nodejs × `NODE_ENV` 未設與 `production` 之回傳模式、寫檔模式(整個輸出樹雜湊,含 `.map`)、`rollupFiles` 寫檔與回傳模式、`rollupCode` 4 格,共 156 格 0 差異;`replace` 為 `undefined`、`null`、`{}` 各 36 格對修前 0 差異;②原樣本不含 `process.env.NODE_ENV`,內建替換路徑於其上不可觀察,另以含該運算式之 5 個樣本(直接引用、條件、CJS、`$process.env.NODE_ENV`、後接 `.length`、賦值、`==`、`typeof`、`node_modules` 內之 CJS 套件之 `NODE_ENV` 分支)× format 4 × bMinify 2 × runin 2 × `NODE_ENV` 4 種(未設、`production`、`development`、含引號與反斜線者)共 320 格 0 差異,植入「NODE_ENV 值改變」之變異則 288 格有差(證該路徑於此輸入下可觀察)。工具自證:改一格、少一格、多一格、多寫一檔、少寫一檔、改一個字元皆被判為不同;正對照(`exports`→`exports2`)24 格有差、負對照(替換為自身、無命中之鍵)0 差。
- **已知限制**:
  - 原〈待裁示 1〉(就地實作)、〈待裁示 2〉(非一般物件之 opt)已於 2026-12-23 pt1494 落實:換入 wsemi 1.9.123 後改用 `getOptReader`、`isPlainObj` 並刪除就地版(R18 末段);opt 依 V4 拒絕非一般物件(R33)。
  - 外掛只保護 `=` 賦值左側;`process.env.X += 1` 之左側仍被替換,成為無效賦值目標而**建置失敗**(rollup 解析錯誤,不靜默產出錯誤之碼;測試釘住)。
  - 外掛之識別字界線:鍵之前不得緊接識別字字元,之後不得緊接識別字字元或 `.`;故 `process.env.X` 不替換 `process.env.X.length` 內之該段,須另給 `'process.env.X.length'` 之鍵。
  - 值為使用者提供之程式碼,不做語法檢查;不合法者由 rollup 解析時失敗。
  - 存取器型之 `opt.replace`(於 `rollupFiles`、`rollupCode` 之 `{ ...opt }` 展開時再被讀一次)以快照覆蓋,下游只見檢測當下之值;展開時之該次讀取拋錯屬病態輸入,不處理。

### R33 公開入口之 opt:給了而非一般物件即拒,只讀自有屬性,每鍵只取一次;鍵為 null 取預設

(2026-12-23 排程第 818、1441 項 pt1494 新增;依主控 dspec〈輸入參數之檢測機制〉V4、V11、V17、V19、V20。)

- **規則**:
  1. 收 `opt` 之公開入口,第一步即 `snapOpt(opt, 嚴格鍵)`:`undefined`、`null` 視為未給(得空物件);給了而非一般物件(陣列、函數、類別實例、`Map`、`Date`、包裝物件、字串、數字、布林)或不可讀(已撤銷之 Proxy 等)以 `rejectWpt('WPT_INVALID_OPT', …)` 拒絕,訊息固定(`MSG_INVALID_OPT`)、不含傳入之值,先於任何副作用。`genDocsExams`、`genDocsDist` 為同步,經 `readOpt` 拋 `WPT_DOCS_INVALID_OPT`(同一訊息)。**沒有嚴格鍵之入口(`parfor`、`rollupVueToHtml`)依規格 V4「丙」視為未給,不拒**(2026-12-23 pt1494b)。
  2. 其後只用快照:只含自有屬性,每鍵只取一次;某鍵讀取拋錯者視為未給(K3),`opt.replace`(R27)與第 5 點之嚴格鍵例外(無效即拒)。不改寫呼叫端之 `opt`。
  3. 鍵為 `null` 同 `undefined`,取預設:不寫 `_.get(o, k, 預設)`(對 `null` 回 `null`),寫 `opt.k ?? 預設` 或於其後以型別判定。
  4. `addVersion`:版本字串非三段非負整數即拋 `WPT_INVALID_VERSION`,不寫檔。
  5. **決定寫入或清空位置之選項為嚴格鍵**(規格 §11〈寫入或刪除目標之路徑 opt 比照〉;2026-12-23 pt1494b):`undefined`、`null` 為未給;給了而非非空原始字串、含 NUL、或讀取拋錯即拒,先於任何讀寫與清空,訊息 `invalid opt.<鍵>: must be a non-empty string`。判定單一處為 `wptCommon.isPathStr`。
  6. 必須參數無效時之訊息寫明應為何種、不回顯傳入之值(R19 站點表)。
- **理由**:原對陣列、類別實例等照物件讀取或當成未給,誤用不被發現;`extractHtml`、`rollupVueToHtml` 之鍵給 `null` 時頁面出現字串 `null`;版本為預發布形式時寫出 `x.y.NaN` 而發布流程續行。寫入目標給錯型別、空字串或讀取拋錯時取預設,會清空並寫入使用者沒有指定之資料夾(`genDocsDist({ fdTar: '' })` 清空 `./docs/dist`)。
- **決定寫入、清空位置之選項全集**(2026-12-23 pt1494b 逐入口盤點):

| 鍵 | 入口 | 未給時 | 無效時之碼 |
|---|---|---|---|
| `fdTar` | `rollupFile` | 回傳程式碼 | `WPT_INVALID_OPT`(含 NUL 者原為 `WPT_INVALID_FDTAR`) |
| `fdTar` | `rollupFiles` | 回傳程式碼、不清空 | `WPT_INVALID_OPT` |
| `fdTar` | `genDocsDist`、`genDocsExams` | `./docs/dist/`、`./docs/examples/` | `WPT_DOCS_INVALID_OPT` |
| `fdTarDist` | `genDocsExams` | `./docs/dist/`(原地改寫時略過之範圍) | `WPT_DOCS_INVALID_OPT` |
| `fpHtml` | `extractHtml` | 不寫檔 | `WPT_INVALID_OPT` |
| `fpTar` | `rollupWorker`、`rollupParfor`、`rollupWorkerCore` | 必須,拒絕 | `WPT_INVALID_FPTAR`(既有碼) |
| 位置參數 `tar` | `rollupVueToHtml` | `./docs/examples/app.html` | `WPT_INVALID_FPTAR` |

  **刻意不列為嚴格**:`rollupWorkerCore` 於 `bReturnCode` 為 `true` 時之 `fpTar`(不使用);`nameDistType`、`hookNameDist`、`ext`、`rollupCode` 之 `name`、`formatIn`(只影響檔名或 cwd 內之暫存檔名,不決定資料夾);`genDocsExams` 之 `bInplace`(布林,K3);`fdSrc`、`fdDist`、`fnPks`(只讀);位置參數 `modifyReadme(fnRM)`、`addVersion(fnPks)`、`setPks(pks, fn)`(非 `opt`,依各自之位置參數規則)。
- **以 `/` 切路徑取所在夾之寫法**(同日盤點):只有 `rollupVueToHtml` 一處,已改 `path.dirname`;`tar` 不含資料夾(`'app.html'`)時原得 `/`,今得工作目錄,兩者皆由 `cleanFolderStrict` 拒清而不刪任何檔(原寫法不會寫到磁碟根,只先對 `/` 呼叫一次建立資料夾)。`rollupFile` 以 `getPathParent` 取 `fpSrc` 之所在夾,不含資料夾者得空字串而視為工作目錄,正確。
- **站點全集與判準**:`snapOpt` 9 站、`readOpt` 2 站(頂部表 R33);`modifyReadme`、`getFiles`、`getPks`、`setPks`、`parseVueCode`、`cleanFolder`、`getReadme`、`kebabPropsVueTemp`、`addVersion` 不收 `opt`(不套)。產製之 parfor 執行期函數 `parfor(pgs, opt)`(`genParforCode` 模板)未套:屬產物之介面,不在本規則範圍。`_.get(opt, 鍵, null)` 其後皆有型別判定並取預設(不改);無型別判定而內插者(`extractHtml` 14 鍵、`rollupVueToHtml` 6 鍵)已改 `??`。
- **盤點指令**:見頂部表 R33 兩列。
- **測試**:`test/unit-optCheck.test.mjs`(48 案;嚴格鍵 9 × 無效值 12 於子行程之沙箱實跑,斷言預設資料夾內之檔逐一不變;`rollupVueToHtml` 之位置以替身記錄,不動磁碟根)。

### R38 產製 API 於進入時即取定工作目錄與輸入

(2026-12-28 排程第 1743 項新增,晚於 1.1.45;外審 A7、A8.)

- **規則**:
  1. 非同步之產製 API 於第一個 `await` 之前取 `process.cwd()`,其後之相對路徑(來源、輸出、暫存檔、`package.json`)一律以它起算;呼叫內部之另一產製 API 時,以內部參數 `internal.cwd` 傳入(`rollupFileAt`、`rollupCodeAt`、`rollupWorkerCoreAt`),不經公開之 `opt`.
  2. 值為陣列或一般物件而於途中逐次取用之鍵(`wptCommon.KEYS_COPY`:`fns`、`funNames`、`evNames`、`globals`、`external`、`mangleReserved`、`mainFields`)由 `snapOpt` 複製一層;`replace` 由 `readOptReplace` 自建快照.位置參數 `parfor` 之 `jobs` 亦複製一層(各 job 之內容於派工時才複製).
  3. 新增此類鍵者須加入 `KEYS_COPY` 並於測試之表加一列.
- **理由**:建置期間宿主改變工作目錄時,原會把暫存檔留在原處、把產物寫到別處;改寫所給之陣列時,尚未轉譯之檔會被跳過或換掉.
- **站點全集與判準**:`rollupFile`、`rollupFiles`、`rollupCode`、`rollupWorker`、`rollupWorkerCore`、`rollupParfor`、`rollupVueToHtml`、`parfor`(`jobs`)已套.其餘匯出函數(`extractHtml`、`genDocsDist`、`genDocsExams`、`modifyReadme`、`addVersion`、`cleanFolder`、`getFiles`、`getPks`、`setPks`、`getReadme`、`parseVueCode`、`genInlineScript`、`splitInlineScripts`、`kebabPropsVueTemp`、`pathResolve`)為同步,或於第一個 `await` 之前已完成讀寫,不適用.
- **刻意之界限**:第三方外掛自行讀取 `process.cwd()` 而只影響訊息或本套件未啟用之功能者不改(`@rollup/plugin-node-resolve` 之 `rootDir` 只用於無匯入者之裸名,入口一律給絕對路徑;`@rollup/plugin-commonjs` 之 `dynamicRequireRoot` 只用於 `dynamicRequireTargets`;`rollup-plugin-postcss` 之 `humanlizePath` 只用於警告與 map).`rollup-plugin-postcss` 於 js 直接匯入 `.scss`、`.less`、`.styl` 時,先自該外掛所在處、再自當下之工作目錄尋找 `sass`、`less`、`stylus`,途中改變工作目錄且兩處皆無該套件者建置失敗(不會產出不同之結果),不改.會改變產物者由本套件之包裝收 `cwd` 自行判定:`rollupNodePolyfills` 之注入範圍與 `__dirname` 值(該外掛之預設 `include` 為相對樣式,於建立當下解析;以其 `include: null` 關閉後由包裝之 `transform` 過濾);`buildCheck` 之 `relId` 只供訊息.`parfor` 之 `initData`、函數與類別實例(如 `RegExp`)不複製.
- **測試**:`test/unit-entryFixed.test.mjs`(各 API × 改變工作目錄、改寫輸入,與未改變者逐位元組相同,且兩個工作目錄皆不多出檔案).
