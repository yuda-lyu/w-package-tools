# 規則帳本:內附 wsemi 之取用站點與換版判準

本檔由 `rulebook_clean.md` 於 2026-12-30 續拆(只搬移,標題與內容不變),索引見 `rulebook.md`.內文之「本檔」「上節」「下表」等為拆分前之說法.

以下各條原在 〈R18〉 之下.

#### wsemip 站點全集與判準(2026-10-16 任務20261016181137 run01 審計:內附 1.9.16 → 1.9.17;盤點指令見頂部表)

站點 109(15 檔、19 個函數;`file:line` 以頂部 `git grep` 輸出為準;2026-10-17 因 R19 站點 29 增為 111,新增者為 `rollupFiles.mjs` 之 `isarr`、`isobj` 各 1,屬純函數,1.9.18 差異探測 3059 格 0 差異)。1.9.17 對本套件所用函數之變更只有兩類:①`fsCleanFolder`/`fsCreateFolder` 之前置檢查失敗由同步拋出改回傳 `{ error }`、`error` 恆 truthy;②A-lite 包裝物件判定(`isestr(new String(''))` 由 true 改 false)。其餘(isbol 之 JSDoc、fsGetFilesInFolder 之 JSDoc、pmSeries 之 isfun 外提)無可觀察差異。

| 函數(站點數) | 站點 | 1.9.17 變更 | 判準 |
|---|---|---|---|
| fsCleanFolder(5) | `src/buildCheck.mjs:600`(cleanFolderStrict,呼叫端 `cleanFolder.mjs:17`、`rollupFiles.mjs`;原 :573,行號隨 2026-10-17 改動位移);`gRollupCode.mjs:10`、`gRollupFile.mjs:8`、`gRollupParfor.mjs:10`、`gRollupWorker.mjs:15` | 前置檢查失敗 拋出→`{ error }`;error 恆 truthy | **不受影響**:cleanFolderStrict 兩形狀同判(注入 EBUSY/EPERM/ENOENT/EACCES/EIO × once/always × 2 目標共 20 格,新舊逐格相同);gRollup* 不取回傳值(範例/產製腳本,僅注入式前置失敗由崩潰改為續行,刻意不套) |
| fsCreateFolder(2) | `src/rollupFile.mjs:110`、`src/rollupVueToHtml.mjs:105` | 同上 | **不受影響**:兩處皆不取回傳值,失敗由其後之判定處理(rollupFile:112 之 fsIsFolder 檢查與 R14 reject;rollupVueToHtml 由其後 rollupFiles 之 cleanFolderStrict)。僅「前置 lstat 失敗」之競態下訊息由原始錯誤變為 `invalid opt.fdTar`,真 fs 近乎不可達 |
| fsGetFilesInFolder(1) | `src/getFiles.mjs:9` | 只改 JSDoc | 不受影響 |
| pmSeries(1) | `src/rollupFiles.mjs:45` | isfun 外提至迴圈外 | 不受影響(依序、reject 即停、reject 原值,探測 13 格 0 差異) |
| isestr(19) | `extractHtml.mjs:47,112`、`rollupCode.mjs:32`、`rollupFile.mjs:87,105,110,154,178`、`rollupFiles.mjs:34`、`rollupParfor.mjs:210,222,228`、`rollupWorker.mjs:102,117`、`rollupWorkerCore.mjs:888,924,945,968` | 僅 `new String('')` 由 true 改 false | 不受影響:下游 119 個 toolg 目錄之建置腳本 0 處 `new String/Number/Boolean(` |
| isbol(22)、isarr(10;2026-10-17 增 `rollupFiles.mjs` 1 處)、isearr(6)、isobj(5;同增 1 處)、fsIsFile(4)、fsIsFolder(3)、genID(4)、getFileName(11)、getFileTrueName(1)、getPathParent(1)、strright(6)、strdelright(5)、strleft(4)、strdelleft(1) | 見頂部取用總數 | 無碼變更(isbol 只改 JSDoc) | 不受影響(差異探測:純函數 3059 格僅包裝物件之 24 格不同,其中本套件只用 isestr) |

**1.9.17 → 1.9.18(2026-10-17 任務20261017051850 run01 審計;站點全集同上表,盤點指令輸出 110/10 行不變)**:wsemi 1.9.18 改 pmChain/pmMap/pmSeries(容器於進入時取值、讀取拋錯一律 reject,wsemi R-PM-SETTLE-01 規則 17)與以 lodash 陣列樣函數迭代使用端物件者(clearXSS 等,wsemi R-OBJ-ITER-01)。差異探測(`tmp/t55/p4/probe.mjs`,沿用 2026-10-16 之作法:舊＝HEAD 之 1.9.17、新＝1.9.18,同一組輸入):純函數 3059 格、fs 127 格(結果與案後目錄樹)、cleanFolderStrict 22 格、注入失敗(`fs.lstatSync` 拋 EBUSY/EACCES 等)60 格,**0 差異**;pm 32 格(原 13＋新增 19:`fns` 為帶 `length` 鍵之物件、類陣列物件、`Symbol.toStringTag` 偽稱陣列、元素 getter 拋錯、已撤銷 Proxy、稀疏陣列、陣列子類、凍結陣列、迴圈中改動陣列、thenable 回傳、reject 字串/undefined、同步拋字串等)6 格有差——皆為 `fns` 傳入物件容器之誤用輸入(舊:依 `length` 索引迭代或同步拋 TypeError;新:依自有鍵迭代或 reject);pmSeries 之 reject 原值、依序、reject 即停等 13 格與 1.9.17 逐格相同。站點 `src/rollupFiles.mjs:45` 之 `fns` 契約為 `String|Array`,`_.isString` 先轉陣列;下游呼叫 rollupFiles 之 121 個檔案(自有套件庫各 repo,排除 node_modules/dist/docs/tmp):`fns` 為字串字面 86、陣列字面 13、`getFiles(fdSrc)`(回傳陣列)18、`fns.filter(…)` 3、經設定模組傳入之字串 4(w-gis、w-ui-loginout),傳物件 0 處。**不受影響**。守門:`test/unit-wsemipContract.test.mjs` 18 條對 1.9.17、1.9.18 皆綠;本次不新增版本判別格(本套件未依賴 1.9.18 之新語意)。三檔逐位元組同 wsemi repo 之 `toolfp/dist`、`toolparfor/dist` 與 `npm pack wsemi@1.9.18` 解出者。

**1.9.18 → 1.9.80(2026-11-26 排程第 667 項 m667a;站點全集同上表,盤點指令輸出 112/10 行不變;wsemi 破壞性變更紀錄第 83 項)**:列舉函數(`fsTreeFolder`、`fsTreeFolderWithHash`、`fsGetFilesInFolder`、`fsGetFilesWithHashInFolder`、`fsGetFoldersInFolder` 及各 `*Core`)之第 2 參數由 `levelLimit`(舊預設 1 層)改為 `opt = {}`:`opt.levelLimit` 為有效正整數才限層,**未給即窮舉全部**;第 2 參數給了而非物件(如舊寫法之數字)拋 `invalid opt: must be an object`,第 3 個引數有給拋 `invalid arguments: must be fd and opt only`。本套件只取用 `fsGetFilesInFolder` 1 站(`src/getFiles.mjs:9`,原省略第 2 參數而依賴舊預設 1 層),**改為 `{ levelLimit: 1 }`(行為不變)**,其餘 4 個列舉函數與各 `*Core` 本套件 0 取用(頂部表 `git grep`)。**舊 bundle(1.9.18)遇物件之第 2 參數仍取 1 層**,故 `{ levelLimit: 1 }` 於新舊 bundle 皆為 1 層(實測:換回 1.9.18 之 bundle 而保留新寫法,getFiles 之只取第 1 層 2 案仍綠,其餘 4 案紅〔窮舉、`{ levelLimit: 2 }`、訊息、同版守門〕——測試能分辨 bundle 版本);**反之換 bundle 而不改呼叫點會靜默變窮舉**(變異 M1,見測試段)。
  差異探測(舊＝HEAD 之 1.9.18、新＝1.9.80,同一組輸入;wsemip 本套件所用 19 函數 4208 格,含純函數值矩陣〔字串、數字、布林、陣列、物件、包裝物件、已撤銷 Proxy 等〕、fs 夾具〔不存在、空、有檔、為檔案、上層為檔案、連結、懸空連結、cwd 相對、`.`、尾斜線〕與案後目錄樹、pmSeries 之容器×函數軸):
  - **純函數與 fs 判斷於本套件實際輸入域 0 差異**(`isbol`、`isestr`、`isarr`、`isearr`、`isobj`、`getFileName`、`getFileTrueName`、`getPathParent`、`genID`、`strleft`、`strright`、`strdelleft`、`strdelright`、`fsIsFile`、`fsIsFolder`):有差者只有三類誤用輸入——①包裝物件(`new String`、`new Boolean`、`new Number`)由視為原始值改為非原始值(`isbol`/`isestr` false、`getFileName`/`getFileTrueName` 回 `''`);②已撤銷之 Proxy 由拋 TypeError 改回 false 或 `''`;③`strleft`/`strright`/`strdelleft`/`strdelright` 之 n 為負數、小數、NaN、null、undefined、`''`、true(strdel* 另含 Infinity、4294967296)由回 `''` 改回整串(strdel* 為原字串),`genID(Infinity)`、`genID(4294967296)` 由拋 RangeError 改為預設 32。本套件之 n 皆為字面 1 或 `_.size(字串)`(非負整數),`genID()` 不給參數,其餘引數為內部組成之字串或經 `isestr` 等守門之 opt 值 → **不受影響**。
  - **`pmSeries`**:`rs` 非陣列/物件(字串、數字、null、undefined;32 格皆此一類)之拒絕字串由 `rs is not an array or object` 改 `invalid rs: must be an array or an object`;`src/rollupFiles.mjs:41` 先以 `isarr`/`isobj` 檢查並以 `WPT_INVALID_FNS` 帶碼 Error 拒絕,**不可達**(R19 站點 29 之歷史敘述所引之舊字串即此);依序、reject 原值即停、容器軸其餘格 0 差異。
  - **`fsCleanFolder`、`fsCreateFolder`**(各 41 格有差):①無效輸入(非字串、空字串、含 NUL、Buffer、URL、已撤銷 Proxy)由「交給 fs 而回 Node 之 TypeError 或接受 Buffer/URL」改為回傳說明字串 `invalid fd: must be a non-empty string`/`must not contain a NUL character`——`cleanFolderStrict` 於呼叫前已拒絕非字串與空字串、NUL 路徑於前置 `lstat` 即拒;`rollupFile.mjs:92`、`rollupVueToHtml.mjs:84` 之 `fsCreateFolder` 不取回傳值且新舊皆不拋(回傳 `{ error }`)→ **不可達或無差**;②目標為檔案或連結:字串由 `input path is not a folder`／`input path already exists: <路徑>` 改 `invalid fd: must be a folder or not exist`(`cleanFolderStrict` 對無 `code` 之字串只併入訊息、不重試,測試只斷言「訊息帶該字串」→ 無差;新字串不再帶路徑);③**fs 錯誤由原錯誤改為去除路徑之新建 Error**:`message` 為 `operation failed (code <code>)`,保留 `code`,不保留 `path`、`syscall`、`errno`、`cause`。`cleanFolderStrict` 之重試判定只讀 `code`(EBUSY、EPERM、ENOTEMPTY、ENOENT)→ **不受影響**;訊息 `can not clean folder[<路徑>]: code[<code>] syscall[<syscall>] attempts[<n>]` 之 `syscall` 段(`describe` 對無 `syscall` 者本即省略)於 wsemip 回傳之錯誤不再出現(`unit-rejectShape` 之 Windows「實測」案由 `syscall[\w+]` 改無該段,並斷言 `cause.message` 為 `operation failed (code EPERM)`、無 `path`/`syscall`;注入假錯誤之案不經 wsemip,仍帶 `syscall`)。**R19 已知限制①**(`console.log(err)` 於 Windows 路徑含非 ASCII 時 `cause` 仍展開 Node 原錯誤、其 `message`/`path` 仍為亂碼)對 **wsemip 之 `fsCleanFolder` 失敗**起不再成立;**前置 `lstat` 失敗**(`cleanFolderStrict` 自呼叫 `fs.lstatSync`)之 `cause` 仍為 Node 原錯誤,限制仍在該處。
  - **`fsGetFilesInFolder`**(唯一站點 `getFiles`):簽章見上;fd 無效(含不存在、為檔案)同步拋 `invalid fd: must be an existing folder`(原 `fd[<路徑>] is not a folder`,新訊息不帶路徑),未給 fd 拋 `invalid fd: must be a non-empty string`;回傳項目之 `level`/`path`/`name` 三鍵與檔名取得(`w.getFileName(item.path)`)新舊逐格相同。
  - **wpf(`wpf.umd.js`、`wpf_pmSeries.umd.js`)同換**(依下節版本更新規則與「三個 bundle 同版」守門:wsemi 同一輪發布同時重產,三檔須同版)。差異探測 581 格(模板用 7 函數 `cint`、`isbol`、`isfun`、`ispint`、`iseobj`、`isearr`、`pmMap` 與 `pmSeries` 預設匯出),38 格有差,皆為:(a)包裝物件/已撤銷 Proxy 之誤用輸入(`ispint(new Number(3))` 由 true 改 false,`takeLimit` 為包裝物件時由採用改為用預設 4;`isbol(new Boolean(false))` 同);(b)`pmMap` 之 `takeLimit` 為 1.5 或 Infinity 時之並行度與完成數(`ispint(1.5)`、`ispint(Infinity)` 兩版皆 false,模板於其前攔下改用預設 4 → **不可達**);(c)`pmMap`/`pmSeries` 非陣列/物件輸入之拒絕字串改 `invalid rs: must be an array or an object`(模板以 `iseobj`/`isearr` 擋掉 → 不可達)。`test/unit-wpfContract.test.mjs` 6 條對 1.9.18、1.9.80 皆綠(版本中立契約)。**只影響新產製之 parfor 產物**(同 R1)。三檔逐位元組同 wsemi repo 之 `toolfp/dist`、`toolparfor/dist` 與 `npm pack wsemi@1.9.80` 解出者(sha256:`wsemip.umd.js` 33dd39df…8dea、`wpf.umd.js` 1293bebf…6446、`wpf_pmSeries.umd.js` 0cf86c6d…5f55)。
  - **測試與變異**(`test/unit-wsemipContract.test.mjs` 之 getFiles 站點 5 案;夾具各層檔名逐一相異、每層檔數不同〔第 1 層 2、第 2 層 3、第 3 層 1〕):①資料夾含子資料夾內之檔時只回第 1 層(`a1.txt`、`b1.txt`);②第 1 層無檔而子資料夾有檔 → 空陣列;③目標非資料夾(檔案、不存在)拋 `invalid fd: must be an existing folder`;④`w.fsGetFilesInFolder(fd, { levelLimit: n })` 之 n=1、2 與項目之 `level`/`path`/`name`(同時守住「bundle 已換為 opt 版」,1.9.18 之 bundle 取 1 層而忽略 `opt.levelLimit`);⑤未給 opt 或 `{}` 窮舉全部、第 2 參數為數字拋 `invalid opt: must be an object`(刻意舊形)。對 `src/getFiles.mjs:9` 植入 4 項變異:**M1 省略第 2 參數(＝換 bundle 而不改呼叫點之修前狀態)→ 2 紅(①②)、M2 `{ levelLimit: 2 }` → 2 紅(①②)、M3 傳數字 1(舊寫法)→ 3 紅(①②,及③:新 bundle 對第 2 參數之檢查先於 fd 之存在檢查,訊息變 `invalid opt: must be an object`)、M4 `{}` → 2 紅(①②)**,4/4 擊殺;M5 換回 1.9.18 之 wsemip 而保留新寫法 → ①②仍綠(行為保持)、③④⑤與同版守門紅(4 紅),證明遷移與換 bundle 可分先後、且測試分辨得出 bundle 版本。
  - **其他受測試釘住之改動**:`test/unit-rejectShape.test.mjs` 之 Windows「實測」案(見上 `fsCleanFolder` ③);`src/buildCheck.mjs:615` 註解之範例字串更新為新訊息。

**1.9.80 → 1.9.123(2026-12-23 排程第 818、1210、1440 項 pt1494)**:使用者 2026-12-21 裁示「若有重複撰寫 那應該統一由wsemi供給即可」,換版同批刪除自寫版改用 wsemi 之函數。新舊兩檔對拍(本套件實際使用之輸入域):
  - **既有站點**:純函數、fs 判斷與列舉、清空與建立資料夾、`pmSeries`、wpf 模板用函數共 1278 組,3 組不同,皆為 `getFileName`、`getFileTrueName`、`getPathParent` 之輸入恰為單一反斜線者(本套件不產生)→ **不受影響**。
  - **`fsCleanFolder`、`fsCreateFolder` 之前置狀態讀取失敗**(EBUSY、EACCES 等)由帶 `code` 之 Error 改為說明字串 `invalid fd: must be a folder or not exist`:`cleanFolderStrict` 對無 `code` 者不重試、直接拒絕(原對 EBUSY 會重試),仍為 `WPT_CLEAN_FOLDER` 且不清空;該函數於其前已以 `fsGetEntryKind` 判過種類(失敗時保有 `code`),此路徑只在兩次讀取之間狀態改變時可達。
  - **改用 wsemi 而刪除之自寫版**(對拍:自寫對 wsemi):

| 站點 | 刪除之自寫版 | 改用 | 對拍與差異 |
|---|---|---|---|
| `src/wptCommon.mjs` | `isPlainObject` | `isPlainObj` | 31 種值 0 差異 |
| `src/wptCommon.mjs`(`snapOpt`)、`src/docsCommon.mjs`(`readOpt`) | 就地讀取 | `getOptReader` | 只讀自有屬性、每鍵只取一次;警告不用 `getOptReader` 之主控台輸出(每行程只一次),仍由 `readOpt` 收入 `warnings` |
| `src/docsCommon.mjs` | `toPosix` 之實作 | `getClearPathName(s, { sep: '/' }).path` | 4 萬組中尾端帶分隔字元者與**連續分隔字元者**不同(`a//b`、`a\\\\b` 今得 `a/b`;走訪與 `path.relative` 之結果兩者皆不含) |
| `src/docsCommon.mjs` | `isInside` 之實作 | `isPathInside(…, { includeSelf: true })` | 2 萬組 0 差異(輸入不含延伸長度路徑);`\\?\C:\a\b` 對 `C:\a` 由「不在內」變「在內」(較嚴) |
| `src/docsCommon.mjs` | `walk` 之實作 | `fsTreeFolder` | 10 種目錄樹 0 差異(先取起點之實際位置,見上);POSIX 之具名管線會列為檔案(原略過),複製時失敗;讀不到之子夾:wsemi 之錯誤不含路徑,`walk` 補上走訪之資料夾路徑與碼(`can not read folder[<資料夾>] or its subfolders: code[<code>]`,無碼者 `WPT_DOCS_READ`;2026-12-23 pt1494b) |
| `src/docsCommon.mjs` | `copyFile` 之實作 | `fsCopyFile` | 內容與唯讀屬性同;目標為硬連結時先移除該名稱再寫(原寫進共用之內容,新版較正確);失敗訊息改為 R19 ④ 之形式(`WPT_DOCS_COPY`,有 fs 碼者 `code` 沿用) |
| `src/buildCheck.mjs` | `sleepSync` | `delay(ms, { useSync: true })` | 等待時間同 |
| `src/buildCheck.mjs` | `isRedirectDir` 與前置 `lstat` | `fsGetEntryKind` | 31 種路徑 0 差異;拒絕條件未放寬。POSIX 下上層為檔案者由前置判定改為清空步驟拒絕,碼同 |
| `src/genDocsDist.mjs` | `realPath` | `fsRealPath` | 既存、不存在、懸空連結之結果同;取不到時回 `null`(原往上層退而回字面路徑)→ 本套件拋 `WPT_CLEAN_FOLDER`,不清空(較嚴) |
| `src/rollupWorkerCore.mjs` | `str2b64` | `str2b64` | 有效字串同;含落單代理字元者回 `''`(原以取代字元編碼,內容毀損)→ `codeToB64` 拋 `WPT_WORKER_ENCODE`;4.3 MB 之字串約 0.2 秒(原約 5 毫秒) |

  - **維持自寫**:`src/wptCommon.mjs` 之 `rmTempFile`(非同步重試、失敗只印一行警告並以已知之路徑與碼組成,R20):wsemi 之 `fsDeleteFile` 為單次同步刪除,無重試;以其包一層重試並不減少本檔之碼。
  - **測試**:`test/unit-wsemipContract.test.mjs`〈取代自寫版之函數〉10 案、`test/unit-wpfContract.test.mjs` 之 `evEmit` 案;四個 bundle 同版之守門同檔。

**1.9.123 → 1.9.128(晚於 1.1.42;2026-12-27 四個內附 bundle 已換入)**:對本套件可觀察之差異:
  - **狀態不合由說明字串改為帶 `code` 之 Error**(訊息一字不改;`fsCleanFolder`、`fsCreateFolder` 目標為檔案 `ENOTDIR`,`fsCopyFile` 來源不存在 `ENOENT`,`fsTreeFolder` 不存在 `ENOENT`、為檔案 `ENOTDIR`):`cleanFolderStrict` 與 `docsCommon.reasonOf` 經 `msgFsState` 寫出同一文字(R19 ④),新舊 bundle 之對外訊息相同;`docsCommon` 之對外 `code` 由 `WPT_DOCS_COPY`、`WPT_DOCS_READ` 變為該碼(R19 站點 44、46「沿用 fs 碼」)。
  - **`fsCopyFile` 之目標為資料夾**:碼由 `EPERM`(Windows)變為 `EISDIR`。
  - **前置狀態讀取失敗**(EBUSY 等)由說明字串 `invalid fd: must be a folder or not exist` 改為帶該碼之 Error(訊息 `operation failed (code EBUSY)`):`cleanFolderStrict` 對 EBUSY、EPERM 恢復重試,對外只寫碼(R19 ④)。
  - **`fsGetEntryKind` 於目標仍存在而取實際路徑或列舉上層得 ENOENT、ENOTDIR、EISDIR 者回 `EINVAL`**:原以 `ENOENT` 視為並發移除而續行清空者改為拒絕(不清空為安全側);目標確已移除者仍續行。
  - **同批已改**:`test/unit-wsemipContract.test.mjs` 4 案之期望由字串改為帶 `code` 之 Error(〈w.fsCleanFolder〉之目標為檔案、前置檢查失敗,〈w.fsCreateFolder〉之前置檢查失敗,〈取代自寫版之函數〉之 `fsCopyFile` 來源不存在).期望之訊息原文以 wsemi 之原始碼為準,不憑推測.

**1.9.129 → 1.9.138(晚於 1.1.51;2027-01-02 四個內附 bundle 已換入)**:
  - **匯出**:`wsemip` 由 75 增為 76,只多 `foldFileName`;`wpf` 三檔之匯出不變。
  - **對拍**:`wsemip` 之匯出函數以本套件之輸入域新舊逐格比對,只有 `fsGetEntryKind` 給 `{ followLink: true }` 之 2 格不同,本套件未用該選項 → **不受影響**;`wpf` 三檔(純函數、`pmMap`、`pmSeries` 之容器 × 函數 × 並行度、`evEmit` 之監聽者 × 事件名 × 引數)1,261 格 0 差異。
  - **改用 wsemi 之站點**(各站以其實際收到之輸入新舊對拍):

| 站點 | 原寫法 | 改用 | 差異 |
|---|---|---|---|
| `rollupFiles.mjs` 之相撞鍵 | `toLowerCase` | `foldFileName` | `Σ`、`σ`、`ς` 與 `İ` 之名稱(R40) |
| `rollupNodePolyfills.mjs` 之注入範圍 | 小寫化後 `startsWith` | `isPathInside` | 以 `/` 分隔者改為在內,含 `..` 而實在夾外者改為不在內(R30 ②) |
| `rollupNodePolyfills.mjs` 之分隔字元 | `split(path.sep).join('/')` | `docsCommon.toPosix` | 無 |
| `genDocsDist.mjs`、`genDocsExams.mjs`、`readmeApi.mjs` 之「存在且為檔案或資料夾」 | `existsSync` 加 `statSync` | `fsIsFile`、`fsIsFolder`(`followLink: true`) | 靜止之輸入無;兩次查詢之間被移除者由拋錯改為視為不存在 |
| `modifyReadme.mjs`、`genDocsExams.mjs` 之字串判定 | `typeof … === 'string'` | `isestr`、`isstr` | 無 |
| `extractHtml.mjs`、`rollupFile.mjs`、`rollupWorker.mjs`、`rollupWorkerCore.mjs` 之函數判定 | lodash `isFunction` | `isfun` | 已撤銷之 Proxy 由拋錯改為 `false` |
| `readmeApi.mjs` 之主檔名 | `basename` 加正規式 | `getFileTrueName` | 磁碟根與非字串,皆不可達 |

  - **維持自寫**:`rollupFile.mjs` 之 `existsSync` 2 處(解析模組之熱路徑,且資料夾亦須為 `true`);`parseVueCode.mjs` 之正規式、`parfor.mjs`(免編譯之單檔);內附檔未匯出者(`chkPath`、`iseint`、`fsReadJson`、`fsWriteJson`、`fsDeleteFileSafe`、`mdTable`、`sanitizeFileName` 等)。

#### wpf 內嵌 bundle 站點全集與判準(同 R18 之版本更新規則;2026-12-23 pt1494:1.9.80 → 1.9.123,結論見上〈1.9.80 → 1.9.123〉;2026-10-16 任務20261016181137 run02:1.8.42 → 1.9.17;2026-10-17 任務20261017051850 run01:1.9.17 → 1.9.18;2026-11-26 排程第 667 項 m667a:1.9.18 → 1.9.80,結論見上〈1.9.18 → 1.9.80〉之 wpf 條)

`src/wpf.umd.js`、`src/wpf_pmSeries.umd.js` 是 `rollupParfor` 產物內嵌之 parfor 執行期,**與 wsemip 為不同之 bundle、版本各自獨立**(來源 wsemi `toolparfor/dist/`,匯出只有 `pmMap、ispint、isfun、iseobj、isearr、isbol、cint` 與 pmSeries 預設匯出)。**升級 wsemip 時須一併評估 wpf**(wsemi 之同一輪發布會同時重產兩者)。使用處不在 `src/*.mjs` 之執行路徑,而在產碼模板:

| 使用處 | 取用 | 判準 |
|---|---|---|
| `src/rollupParfor.mjs` 之 `genParforCode` 模板(`function genParforCode(` 至其結尾 `}`;`import w from '{fpWpf}'`) | `w.cint`×2、`w.isbol`、`w.isearr`、`w.iseobj`、`w.isfun`×2、`w.ispint`×2、`w.pmMap`(共 10 取用、7 函數);指令見頂部表 | 已套(1.9.17);`w.pmMap(gpgs, asyncFn, takeLimit)` 為 R4 之並行度與「resolve 前所有 cb 已完成」之擁有者 |
| `src/rollupParfor.mjs` 之 `genParforCoreCode` 模板(`import pmSeries from '{fpPmSeries}'`) | `pmSeries(pgs, async fn)` 預設匯出 | 已套(1.9.17) |
| `src/rollupWorkerCore.mjs` 之 outer 模板(`let evEmit = <內嵌文字>`,`codeEvEmit`) | `evEmit(ev, name, [msg], { tag })`,`module.exports` | 已套(1.9.123),見 R34;檔案自本模組位置讀入並以文字內嵌,不經 `import`(2026-12-23 pt1494b) |
| `src/rollupParfor.mjs:261-262` | 取得兩檔路徑(存在於 cwd 則用之,否則改為 `w-package-tools/src/…` 供下游解析) | 路徑常值,不隨版本變 |

1.9.17 對 wpf 之變更與本套件(差異探測 `tmp/run02/probe-wpf2.mjs`,舊=HEAD 之 1.8.42,184 格,3 格不同):①`pmMap` 改為不經 queue、以索引派發(完成計數、只 resolve 一次、輸入進入時取值)——模板用法(陣列輸入、async fn、takeLimit 1/2/3/4/0/10/-1/1.5/'2'/NaN/undefined/null/Infinity、中途 reject、物件輸入、群組陣列)之最大並行數、啟動/完成順序、結果、reject 值**逐格相同**;②**空輸入**舊永遠懸置、新 resolve `[]`——不可達(模板以 `iseobj/isearr` 擋掉空輸入並拋 `pgs is not an effective array or object`);③不給 fn 之 Promise 陣列含一般值:舊同步拋 `f.then is not a function`、新可用——模板恆給 fn,不可達;④`isfun(generator 函數)` 舊 false、新 true——影響 cb 為 generator 函數時之前置檢查,不屬實際用法(cb 為 async 函數)。不受影響;守門:`test/unit-wpfContract.test.mjs` 6 條(自模板推導所用名稱須皆為匯出之函數、pmSeries 預設匯出、選項判定語意、pmMap 並行度與全部完成才 resolve 與結果依索引序、reject 原值且停止派發、pmSeries 依序與 reject;對舊 1.8.42 亦全綠=版本中立之契約,變異 5/5 被殺)。換入後之 parfor 相關測試:全套 `npm test` 綠(見頂部表之現值)。**只影響新產製之 parfor 產物**(產物自含,已發布者不變,同 R1)。

**1.9.17 → 1.9.18(2026-10-17)**:差異探測 `tmp/t55/p4/probe-wpf.mjs`(同 1.9.17 評估之輸入軸,184 格)無穩定差異——重跑 4 次,3 次各有 1 格之 `pmMap` 完成順序紀錄(`log`)不同(兩個近乎同時完成之計時器先後,每次落在不同格),1 次 0 差異;最大並行數、結果、reject 值逐格相同,屬計時器順序雜訊。模板取用 7 函數 10 取用不變(頂部表)。`test/unit-wpfContract.test.mjs` 6 條對 1.9.17、1.9.18 皆綠。只影響新產製之 parfor 產物。
