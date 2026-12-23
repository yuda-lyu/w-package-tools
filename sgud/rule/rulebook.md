# 規則帳本

本檔為套件設計與開發階段之規則帳本,為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.

**盤點指令**(改動涉及某條規則時,動工前跑一次對照數字,改完再跑一次並於回報附輸出;行號為 2026-10-17 任務20261017051850 run01 重跑之值(本次新增 import 與改寫 R19/R20 站點,位移 rollupFile、rollupCode、rollupWorker、rollupParfor、rollupWorkerCore、buildCheck),會隨改動位移,以指令輸出為準;git grep 只搜受追蹤之檔,新增檔須先加入版控,或在 `git grep` 加 `--untracked`):

| 規則 | 指令 | 現值(2026-10-16 run02) |
|---|---|---|
| R1/R2 產碼模板之 process 監聽註冊 | `git grep -n -E "process\.(on\|once\|addListener\|prependListener\|prependOnceListener)\(" -- src` | 1 處:`src/rollupWorkerCore.mjs:342`(inner,worker 執行緒內,刻意保留)。出現第 2 處即違反 R1 或 R2 |
| R1/R2/R3/R7/R10 worker 包裝 | `npx mocha --no-parallel test/rollupWorker.test.mjs test/rollupParfor.test.mjs --timeout 180000` | 53 passing(rollupWorker 46、rollupParfor 7) |
| R7/R11/R12/R13 作用域、匯出、選項 | `npx mocha --no-parallel test/unit-workerScope.test.mjs --timeout 180000` | 35 passing |
| R14/R15 回傳程式碼模式、路徑、opt | `npx mocha --no-parallel test/unit-rollupFileReturnCode.test.mjs --timeout 180000` | 16 passing |
| R7/R11/R13 真瀏覽器 | `npx mocha --no-parallel test/e2e-workerBrowser.test.mjs --timeout 180000` | 15 passing(Chromium,不開埠) |
| R8 免編譯 parfor | `npx mocha --no-parallel test/parfor.test.mjs --timeout 180000` | 12 passing |
| R9 產製 API 錯誤回報 | `npx mocha --no-parallel test/unit-buildError.test.mjs --timeout 180000` | 11 passing |
| 全套回歸 | `npm test` | **應為 1129 passing、1 pending**(共 1130 案;pending 同下)。2026-12-23 pt1494b 實跑為 1128 passing、1 failing、1 pending(exit 1,整機滿載下 19 分);紅案為 `unit-buildError` 之 rollupVueToHtml 案,其後已修,**修後之全套尚未跑**。此前 **1023 passing、1 pending**(2026-12-23 pt1494 實跑 exit 0,約 5 分;pending 為 unit-pathInside 之 posix 大小寫列)。此前 **842 passing、1 pending**(2026-12-08 wp1018 實跑 exit 0,約 5 分;828＋unit-mixedExports 14)。此前 **828 passing、1 pending**(2026-12-07 wp981d 實跑 exit 0,約 5 分;816＋unit-modifyReadmeApi 99 → 111)。此前 **816 passing、1 pending**(2026-12-07 wp981c 實跑 exit 0,約 4 分;807＋unit-modifyReadmeApi 90 → 99)。此前 **807 passing、1 pending**(2026-12-07 wp981b 實跑 exit 0,約 4 分;778＋unit-modifyReadmeApi 61 → 90)。此前 **778 passing、1 pending**(2026-12-07 wp981 實跑 exit 0,約 4 分;717＋unit-modifyReadmeApi 61)。此前 **586 passing、1 pending**(2026-11-30 pt737c 實跑 exit 0,約 5 分;574＋unit-cleanFolder 44 → 56)。此前 **574 passing、1 pending**(2026-11-30 pt737b 實跑 exit 0,約 5 分;556＋unit-cleanFolder 26 → 44)。此前 **556 passing、1 pending**(2026-11-30 pt737 實跑 exit 0,約 5 分;451＋unit-pathInside 88〔1 pending〕＋unit-cleanFolder 8 → 26)。此前 **451 passing**(2026-11-26 排程第 667 項 m667a 內附 wsemi bundle 1.9.18 → 1.9.80 實跑 exit 0,約 4 分;447＋`unit-wsemipContract` 4〔18 → 22:原 getFiles 1 案改為 5 案〕)。此前 **447 passing**(2026-11-11 pt395 rollup 4.67.4 實跑 exit 0,約 4 分;444＋unit-buildCheck 3〔20→23〕;修前同日 rollup 3.30.0 實跑 444 passing)。此前 **444 passing**(2026-11-10 bb02 實跑 exit 0,約 4 分;428＋unit-rollupBabel 16)。此前 **428 passing**(2026-11-02 wpt268 實跑 exit 0,約 3 分;407〔wpt257b〕＋unit-genDocsDist 30＋unit-genDocsExams 由 77 改 72〔−5〕＋unit-ghPagesDeploy 由 14 改 10〔−4〕;wpt257b 時為 407＝原 284＋unit-genDocsExams 77＋unit-modifyReadme 32＋unit-ghPagesDeploy 14,wpt257 時為 376)。原 284 passing(rollupWorker 46、rollupParfor 7、parfor 12、unit-buildError 11、rollupCode 5、unit-workerScope 35、unit-rollupFileReturnCode 16、e2e-workerBrowser 15、unit-buildCheck 20、unit-cleanFolder 8、unit-wsemipContract 18、unit-wpfContract 6、unit-rejectShape 68、unit-tempCleanup 17;不加 `--exit` 能自行結束;2026-10-17 任務20261017051850 run01 換 wsemip 與 wpf 為 1.9.18 並套 R19/R20 後實跑,exit 0;修前基準 198) |
| R3 pending 清理單一擁有者 | `git grep -n -E "delete pendings\[" -- src/rollupWorkerCore.mjs` | 2 處:`rejectPendings`(異常 settle,:637)與 `recvMessage` 之 return(正常 settle,:789)。出現第 3 處即為手寫第二份清理 |
| R3 ⑦ 先送後登記 | `git grep -n -E "wk\.postMessage\(dataSend\)\|pendings\[id\] = pm" -- src/rollupWorkerCore.mjs` | 呼叫函數(`genCaller`)之 postMessage :747 須在登記 :755 之前;工廠 init 之 postMessage :711(失敗時 terminate 後重拋) |
| R3 ⑥ inner 送出兜底單一擁有者 | `git grep -n -E "(parentPort\|self)\.postMessage\(\|could not be cloned" -- src/rollupWorkerCore.mjs` | 送出原語只在 csm(:97、:99),只被 `sendMessage`(:176)內聯使用;兜底訊息 1 處(:185)。inner 他處出現 postMessage 即為繞過兜底 |
| R3 messageerror 綁定 | `git grep -n -E "messageerror" -- src/rollupWorkerCore.mjs` | worker 端 nodejs :135、browser :145;宿主端 nodejs :532、browser :541;宿主端處理 worker 通知 :801;inner 兜底不略過 messageerror 通知 :207 |
| R5 補全解析插件 | `git grep -n "name: 'resolve-ext-subpath'" -- src` | 1 處:`src/rollupFile.mjs:295` |
| R6 換行正規化 | `git grep -n "h = h.replace" -- src/parseVueCode.mjs` | 1 處:`src/parseVueCode.mjs:35` |
| R32 互通之單一定義 | `git grep -n --untracked -E "genExternalInterop\(\|^\s+interop:" -- src ':!src/*.umd.js'` | 2 行:`src/externalInterop.mjs` 定義 1、`src/rollupFile.mjs` 呼叫 1(2026-12-23 pt1494b 起不用 rollup 之 `output.interop`;出現 `interop:` 即為第二份定義) |
| R32 rollup 之 output 選項站點 | `git grep -n --untracked -E "bundle\.(generate\|write)\(\|await rollup\(" -- src ':!src/*.umd.js'` | 3 行,皆在 `src/rollupFile.mjs` 之 `rollupFileCore`(rollup 1、generate 1、write 1,共用同一個 `outputOptions`)。他處出現即為新的產出路徑,須套 R32 |
| R32 互通 | `npx mocha --no-parallel test/unit-externalInterop.test.mjs --timeout 180000` | 172 passing(2026-12-23 pt1494b;對 pt1494 版 41 紅,餘為行為保持) |
| R33 公開入口之 opt 檢測 | `git grep -n --untracked -E "= snapOpt\(opt[,)]\|= readOpt\(opt\)" -- src ':!src/*.umd.js'` | 11 行:`snapOpt` 9(`rollupFile`、`rollupFiles`、`rollupCode`、`rollupWorker`、`rollupWorkerCore`、`rollupParfor`、`rollupVueToHtml`、`extractHtml`、`parfor`)、`readOpt` 2(`genDocsExams`、`genDocsDist`)。新增收 `opt` 之公開入口須加入 |
| R33 寫入、清空位置之嚴格鍵 | `git grep -n --untracked -E "snapOpt\(opt, \[\|= pathOpt\('\|!isPathStr\(fpTar\)" -- src ':!src/*.umd.js'` | 9 行 = 9 個嚴格鍵:`fdTar`(`rollupFile`、`rollupFiles`、`genDocsDist`、`genDocsExams`)、`fdTarDist`(`genDocsExams`)、`fpHtml`(`extractHtml`)、`fpTar`(`rollupWorker`、`rollupWorkerCore`、`rollupParfor`)。新增決定寫入或清空位置之選項須加入 |
| R33 opt 檢測、null 取預設、addVersion | `npx mocha --no-parallel test/unit-optCheck.test.mjs --timeout 180000` | 48 passing(2026-12-23 pt1494b;對 pt1494 版 21 紅) |
| R34 事件派發函數以文字內嵌 | `git grep -n -E "wpf_evEmit\.umd\.js" -- src/rollupWorkerCore.mjs` | 程式行只有 `codeEvEmit` 之 `readFileSync` 1 處(另註解)。outer 模板出現 `import evEmit from` 即使使用者之 `external` 可比中本套件之安裝位置 |
| R34 worker 發送事件之唯一出口 | `git grep -n -E "evEmit\(\|ev\.emit\(" -- src/rollupWorkerCore.mjs` | 1 行:outer 之 `emitEv` 內。出現 `ev.emit(` 即為繞過 |
| R34 監聽者拋錯 | `npx mocha --no-parallel test/unit-workerListener.test.mjs --timeout 180000` | 15 passing(2026-12-23 pt1494b:加 `external` 為正規式 4 案等;對 pt1494 版 4 紅) |
| R31 範例頁不帶動作檔 | `git grep -n -E "'actions'\|fpAction\|'action'" -- src` | 0 處 |
| R7 不以文字比對取匯出 | `git grep -n -E "clearExportCode\|let cle[a-z]+ = " -- src` | 0 處(七個比對器已移除;出現即為回到文字比對) |
| R7 模組包裝與預設匯出 | `git grep -n -E "mdUser\|mdDefault" -- src/rollupWorkerCore.mjs` | inner 函數引數 :158;使用者模組包裝 :352–:355;預設匯出 :358;取用 :107、:113、:245 |
| R9 iife 限 browser | `git grep -n "formatOut\[iife\] only supports" -- src` | 3 處:`src/rollupWorker.mjs:158`、`src/rollupParfor.mjs:250`、`src/rollupWorkerCore.mjs:1015` |
| R9 不吞產製錯誤 | `git grep -n -A2 -E "\.catch\(\|catch \(err\) \{" -- src ':!src/*.umd.js'` | 產製 API 無 `.catch`,各 API 之 catch 已無 `console.log(err)`(2026-10-17 起暫存檔清理全經 `src/wptCommon.mjs` 之 `rmTempFile`,其 catch 只印一行警告,見 R20;原 `src/rollupCode.mjs:148`、`src/rollupWorker.mjs:303`、`src/rollupParfor.mjs:336` 已移除;rollupFile 之讀回清理已隨 R14 移除),其餘為 worker 包裝內部之錯誤轉交與建置期語法檢查(`src/rollupWorkerCore.mjs:1129`);`src/buildCheck.mjs` 之 catch 皆把錯誤轉為 RollupError 或重試判定,不印出;`src/wptCommon.mjs` 之 `snapOpt`(R33)、`readOptReplace`(R27)與 `src/docsCommon.mjs` 之 `readOpt` 之 catch為判定輸入無效(讀取拋錯即無效,reject `WPT_INVALID_REPLACE`,V11),非吞建置錯誤 |
| R10 blob URL 釋放 | `git grep -n -E "revokeObjectURL\|revokeUrlBlob\(\)" -- src/rollupWorkerCore.mjs` | inner 自行 revoke :88;outer `revokeUrlBlob` 呼叫 2 處(emitFatal :657、terminate :692),定義 :434(nodejs 空函數)、:442(browser) |
| R11 使用者可控名稱只作資料 | `git grep -n -E 'JSON\.stringify\((funNames\|evName)\|\$\{(funName\|evName\|name\|nameDist)\}' -- src/rollupWorkerCore.mjs src/rollupWorker.mjs src/rollupParfor.mjs` | 插入模板者只有 `JSON.stringify`:evName :32、:33,funNames :412;`${funName}`/`${evName}` 只出現於錯誤訊息(:926、:929、:947)。出現於模板即違反 |
| R11/R12 建置期檢查 | `git grep -n -E "has no default export\|has no export,\|evNames only supports\|is reserved by\|has syntax error\|is not a non-empty string" -- src` | 7 處,皆在 `src/rollupWorkerCore.mjs`:funNames :926、:929;evNames :943、:947;匯出 :1115、:1118;inner 語法 :1130 |
| R13 方法呼叫之 this | `git grep -n -E "Reflect\.apply\|cthis = " -- src/rollupWorkerCore.mjs` | `cthis` :119、:121;呼叫 :288(唯一呼叫點) |
| R14 回傳模式與路徑 | `git grep -n -E "bundle\.(generate\|write)\(\|output\.length\|fsIsFolder\(fd(Tar\|Src)\)\|fdTar: null" -- src` | `src/rollupFile.mjs`:fdTar 檢查 :89、:92,fdSrc 檢查 :112,generate :437,守門 :440,write :452;明給 `fdTar: null`(2026-12-23 pt1494b 起;原 `''`,空字串今為無效):`src/rollupCode.mjs`、`src/rollupParfor.mjs` |
| R15 targets 依值生效 | `git grep -n -E "targets (!==\|===) '(new\|old)'" -- src` | `src/rollupCode.mjs:51`、`src/rollupFile.mjs:161`、`src/rollupWorker.mjs:146`、`src/rollupWorkerCore.mjs:999` |
| R15 不改呼叫端 opt | `git grep -n -E "^\s+opt\.\w+ = " -- src/rollupCode.mjs` | 0 處 |
| R16/R17 建置期檢查 | `npx mocha --no-parallel test/unit-buildCheck.test.mjs --timeout 180000` | 23 passing(引用類 10、import.meta 類 12、runin 訊息 1;2026-11-11 pt395 rollup 4.67.4,原 20) |
| R16/R17 建置期錯誤碼 | `git grep -n -o -E "fail\('[A-Z_]+'" -- src/buildCheck.mjs` | 12 處(2026-12-08 wp1018 起;原 11):WPT_MIXED_EXPORTS(R29)、UNRESOLVED_IMPORT、WPT_BUILTIN_UNAVAILABLE、WPT_DYNAMIC_REQUIRE、WPT_WORKER_EXTERNAL ×2、WPT_CHECK_PARSE ×2、WPT_IMPORT_META_PROP、WPT_WORKER_IMPORT_META、WPT_IMPORT_META_SHIM_UNKNOWN、WPT_IMPORT_META_SHIM(以指令輸出為準);新增檢查一律經 `fail` |
| R29 匯出形狀 | `npx mocha --no-parallel test/unit-mixedExports.test.mjs --timeout 180000` | 14 passing(約 12 秒;2026-12-08 wp1018;修前版 9 紅,餘 5 案為行為保持) |
| R29 判定單一站點 | `git grep -n --untracked -E "WPT_MIXED_EXPORTS\|chunk\.exports" -- src ':!src/*.umd.js'` | 程式行只有 `src/buildCheck.mjs` 之 `genBuildCheck` 內 3 行(`if` 條件、具名清單、`fail('WPT_MIXED_EXPORTS', …)`);其餘命中為註解(R12 之匯出檢查用 `rollupFileCore` 交回之 exports,判的是「有無預設匯出」,非本規則)。他處另寫匯出形狀之混用判定即分歧 |
| R30 vue 與 node polyfill 之外掛只經包裝取用 | `git grep -n --untracked -E "from 'rollup-plugin-vue'\|from 'rollup-plugin-node-polyfills'\|sourcemapPathTransform" -- src ':!src/*.umd.js'` | 3 行:`src/rollupVue.mjs` 之 `rollup-plugin-vue` import、`src/rollupNodePolyfills.mjs` 之 `rollup-plugin-node-polyfills` import、`src/rollupFile.mjs` 之 `sourcemapPathTransform`。他處直接 import 此二外掛即繞過本規則 |
| R30 建置產物不含建置機路徑 | `npx mocha --no-parallel test/unit-buildPath.test.mjs --timeout 180000` | 16 passing(約 12 秒;2026-12-17 pt1277,Windows;POSIX 略過跨根 1 案)。修前版 8 紅,餘 8 案為偵測器自檢與行為保持(同批元件之 scopeId 對應、外部樣式與外部模板兩元件之 scopeId 相異、render 與 functional 元件、模板提示、node 內建模組 polyfill、`.map` 相對路徑) |
| R16 log 掛鉤只用 onwarn | `git grep -n -E "onLog\|onwarn:" -- src` | `onwarn:` 1 處(`src/rollupFile.mjs` inputOptions),`onLog` 0 處(2026-11-11 pt395 起依 rollup ^4.67.4,onLog 可用但不並用;原因 rollup 3.20.2 無此選項之舊限制已不適用)。出現第二個 log 掛鉤即須重驗 `UNRESOLVED_IMPORT` 之記錄 |
| R18 清空單一擁有者 | `git grep -n -E "fsCleanFolder\(\|cleanFolderStrict\(" -- src ':!src/*.umd.js'` | `w.fsCleanFolder` 只在 `src/buildCheck.mjs` 之 `cleanFolderStrict` 內;`cleanFolderStrict(` 呼叫 2 處(`src/cleanFolder.mjs`、`src/rollupFiles.mjs`)。他處直呼 fsCleanFolder 即繞過拋錯與重試 |
| R18 清空 | `npx mocha --no-parallel test/unit-cleanFolder.test.mjs --timeout 180000` | **74 passing**(2026-12-23 pt1494b:加工作目錄及其上層之 8 種寫法 × 2、經連結進入之工作目錄、識別取不到;對 pt1494 版 14 紅);此前 56 passing(2026-11-30 pt737c;Windows。POSIX 略過被占用 1 條與掛載點型連結 15 條) |
| R26 路徑在基準夾內以分段判定 | `npx mocha --no-parallel test/unit-pathInside.test.mjs --timeout 180000` | **2026-12-23 pt1494 起判定由內附 wsemi 之 `isPathInside` 供給,案數不變**;87 passing、1 pending(2026-11-30 pt737,Windows;pending 為 posix 大小寫列) |
| R26 站點盤點 | `git grep -n --untracked -E "isInside\(\|isOutside\(\|path\.relative\(\|startsWith\([^)]*(\.\.\|path\.sep)" -- src bin ':!src/*.umd.js'` | 28 行(2026-12-23 pt1494;原 30)。見 R26 站點表;新增之路徑內外判定一律經 `docsCommon.isInside` 或等價之分段判定 |
| R27 opt.replace 讀取與檢測單一擁有者 | `git grep -n --untracked -E "readOptReplace\(" -- src ':!src/*.umd.js'` | 4 行:`src/wptCommon.mjs` 定義 1、呼叫 3(`src/rollupFile.mjs`、`src/rollupFiles.mjs`、`src/rollupCode.mjs`);其餘檔不得自寫讀取 `opt.replace` |
| R27 替換表以 `values` 傳外掛 | `git grep -n -E "'values': \{" -- src/rollupFile.mjs` | 1 行(不得展開於 `replace({…})` 之頂層) |
| R27 rollupParfor 不轉傳 | `git grep -n -E "replace: null" -- src/rollupParfor.mjs` | 1 行 |
| R27 opt.replace | `npx mocha --no-parallel test/unit-rollupReplace.test.mjs --timeout 180000` | **130 passing**(2026-12-23 pt1494:非一般物件之 `opt` 改為一律拒絕〔R33〕,原「沿用既有讀法」與「給了無效之 replace 亦 reject」2 案併為 1 案);此前 131 passing(約 15 秒;①替換 12、②未給 11、③賦值 2、④無效輸入 32 項 × 3 API ＋ 2、⑤內建同鍵 4、V17 3、rollupParfor 1);修前原始碼 13 passing(②之 11 案行為保持、有效輸入對照 1、rollupParfor 不轉傳 1)、118 failing |
| R18 wsemip 取用總數 | `git grep -n -o -E "\bw\.[A-Za-z0-9]+" -- 'src/*.mjs' 'gRollup*.mjs' \| grep -v -E "^src/rollupParfor\.mjs:(4[7-9]\|[5-9][0-9]\|1[0-6][0-9]\|17[0-8]):" \| wc -l`(**用 Git Bash 之管線**,不用 PowerShell) | **2026-12-23 pt1494 起樣式改為 `\b(w\|wsemip)\.[A-Za-z0-9]+`(`buildCheck` 直接 import 之名為 `wsemip`)並加 `--untracked`,得 137 = 站點 117＋import 之檔名 `wsemip.umd` 19＋註解 1**(2026-12-23 pt1494b;pt1494 時為 141 = 122＋18＋1);站點增減見〈wsemip 站點全集與判準〉末段。原樣式之舊值:112 = 站點 111(含 `src/buildCheck.mjs:628`,其 `w` 由 `cleanFolder.mjs:17`、`rollupFiles.mjs` 傳入;2026-10-17 `rollupFiles.mjs` 增 `w.isarr`、`w.isobj` 各 1 處供 `fns` 檢查(R19 站點 29),原為 110＝109＋1)＋註解 1(`src/rollupWorkerCore.mjs:371`);`src/rollupParfor.mjs:47-178` 為 genParforCode 模板(自 `function genParforCode(` 至其結尾 `}`),其 `w` 是 `wpf.umd.js`,不計。數字變動即有新站點,須補下方〈wsemip 站點全集與判準〉 |
| R18 wsemip 版本敏感站點 | `git grep -n -E "\bw\.(fsCleanFolder\|fsCreateFolder\|fsGetFilesInFolder\|pmSeries\|pmMap)\(" -- 'src/*.mjs' 'gRollup*.mjs'` | 輸出 10 行 = 9 處 wsemip 站點(`gRollup{Code,File,Parfor,Worker}.mjs` 之 fsCleanFolder ×4、`src/buildCheck.mjs:639`、`src/getFiles.mjs:9`〔須帶 `{ levelLimit: 1 }`,見下一列〕、`src/rollupFile.mjs:110`、`src/rollupFiles.mjs:67`、`src/rollupVueToHtml.mjs:100`)＋ 1 行 `src/rollupParfor.mjs:137` 之 pmMap(模板內,屬 wpf,非 wsemip) |
| R18 wsemip 契約守門 | `npx mocha --no-parallel test/unit-wsemipContract.test.mjs --timeout 180000` | **32 passing**(2026-12-23 pt1494:加〈取代自寫版之函數〉10 案,同版守門改為四個 bundle);此前 22 passing(2026-11-26 m667a;含內附三 bundle 同版 1 條、getFiles 站點 5 條);升級內附 wsemip 時,紅燈處即須逐站重評之處 |
| R18 列舉函數第 2 參數(wsemi 1.9.80 起為 `opt`;`opt.levelLimit` 為有效正整數才限層,**未給即窮舉全部**) | `git grep -nE "\b(fsTreeFolder\|fsTreeFolderWithHash\|fsGetFilesInFolder\|fsGetFilesWithHashInFolder\|fsGetFoldersInFolder)(Core)?\s*\(" -- . ':!dist' ':!docs' ':!*.md'` | **2026-12-23 pt1494 起 14 行 = 正式站點 2 處**(加 `src/docsCommon.mjs` 之 `walk`:`w.fsTreeFolder(fdReal, { useLinkKind: true, useLinkKindUnknown: true })`,有意窮舉全部層而不給 `levelLimit`)＋測試 12 行(加 `walk` 契約案 3 行)。原 10 行 = **正式站點 1 處**(`src/getFiles.mjs:9` 為 `w.fsGetFilesInFolder(fd, { levelLimit: 1 })`,保持原預設 1 層之行為)＋ `test/unit-wsemipContract.test.mjs` 之 9 行(describe／it 標題 3、帶 `{ levelLimit }` 之呼叫 3、`(fd, {})` 1〔新語意:空 opt 即窮舉〕、**刻意舊形 2**:省略第 2 參數 `(fd)` 與數字 `(fd, 1)`,用以證明新語意〔前者窮舉全部、後者拋 `invalid opt: must be an object`〕,非遷移對象,以行內註解標明)。出現第 2 處正式站點即須確認第 2 參數為 `{ levelLimit: n }` 或有意窮舉而省略並於此註明 |
| R18 內嵌 bundle 版本(wsemip、wpf 兩檔須同版;不同版即須說明) | `git grep -n -E "^ \* (wsemip\|wpf\|wpf_pmSeries\|wpf_evEmit) v[0-9.]+" -- src/wsemip.umd.js src/wpf.umd.js src/wpf_pmSeries.umd.js src/wpf_evEmit.umd.js`(樣式之名稱另加 `wpf_evEmit`) | **4 行皆 `v1.9.123`**(2026-12-23 pt1494 自 1.9.80 換入,並加 `wpf_evEmit.umd.js`)。此前 3 行皆 `v1.9.80`(2026-11-26 排程第 667 項 m667a 自 1.9.18 換入;此前 3 行皆 `v1.9.18`,2026-10-17 任務20261017051850 run01;`test/unit-wsemipContract.test.mjs` 之「三個 bundle 同版」守門) |
| R19 字串拒絕(應 0) | `git grep -n --untracked -E "Promise\.reject\(['\"\`]\|throw ['\"\`]" -- src ':!src/*.umd.js'` | 0 行(修前 27 處,見 R19 站點表);出現即為以字串 reject/throw |
| R19 Promise.reject 全部 | `git grep -n --untracked -E "Promise\.reject\(" -- src ':!src/*.umd.js'` | 2 行:`src/wptCommon.mjs:36`(`rejectWpt`)與 `src/rollupParfor.mjs:70`(parfor 模板內就地建立之 Error);他處新增 reject 一律經 `rejectWpt` |
| R19 單一擁有者 | `git grep -n --untracked -E "rejectWpt\(\|wptError\(" -- src ':!src/*.umd.js'` | **2026-12-23 pt1494b 起 65 行**(加 `parfor` 之 `WPT_INVALID_FPWORKER`、`WPT_INVALID_JOBS`、`rollupCode` 之 `WPT_INVALID_CODESRC`、`rollupVueToHtml` 之 `WPT_INVALID_FPSRC` 2 與 `WPT_INVALID_FPTAR` 2、`rollupFile` 之 `fn`、`docsCommon` 之 `WPT_DOCS_READ` 與 `pathOpt`;減 `parfor`、`rollupVueToHtml` 之 `WPT_INVALID_OPT`)。2026-12-23 pt1494 時 58 行(＝44 行＋`WPT_INVALID_OPT` 9 站〔R33〕＋`addVersion` 之 `WPT_INVALID_VERSION`、`docsCommon.copyFile` 之 `WPT_DOCS_COPY`、`genDocsDist` 取不到實際位置之 `WPT_CLEAN_FOLDER`、`rollupWorkerCore.codeToB64` 之 `WPT_WORKER_ENCODE` 各 1＋`wptCommon` 說明註解 1)。**2026-12-02 pt808 起 44 行**(＝2026-11-02 起之 40 行＋R27 之 `rejectWpt('WPT_INVALID_REPLACE', …)` 3 站〔`src/rollupFile.mjs`、`src/rollupFiles.mjs`、`src/rollupCode.mjs`〕＋`src/wptCommon.mjs` 之 `MSG_INVALID_REPLACE` 說明註解內之呼叫示例 1 行)。**2026-11-02 起 40 行**(＝下列 30 行＋R21/R24 之 `wptError` 10 處:`src/genDocsExams.mjs` 5、`src/genDocsDist.mjs` 4、`src/docsCommon.mjs` 1〔`readOpt` 之 `WPT_DOCS_INVALID_OPT`,兩函數共用〕)。原 30 行 = `src/wptCommon.mjs` 定義 2(:19、:25)＋呼叫 28(`rejectWpt` 27(含 `src/rollupFiles.mjs:42` 之 `WPT_INVALID_FNS`)、`wptError` 1 於 `src/buildCheck.mjs:571` 之 `fail`);第一引數須為 `'WPT_…'` 字面值(`test/unit-rejectShape.test.mjs` 靜態守門) |
| R19/R20 拒絕值形狀與暫存檔清理 | `npx mocha --no-parallel test/unit-rejectShape.test.mjs test/unit-tempCleanup.test.mjs --timeout 180000` | **88 passing**(2026-12-23 pt1494:unit-rejectShape 71〔加站點 30 `WPT_INVALID_OPT` 2 案、上層為檔案 1 案〕、unit-tempCleanup 17);此前 85 passing(unit-rejectShape 68:站點 28 × 2 組(訊息鎖定、帶碼 Error)＋站點 29 之 fdTar 不被清空 1＋靜態守門 1＋cleanFolderStrict 10(格式 5、輸入檢查 1、前置 lstat 失敗 1、NUL 與無原型物件 1、win32 大小寫別名 1(POSIX 略過)、Windows 實測 1(POSIX 略過));unit-tempCleanup 17:3 API × 3＋靜態守門 1＋rmTempFile 重試與路徑語意 7) |
| R20 暫存檔清理單一擁有者 | `git grep -n --untracked -E "rmTempFile\(\|console\.log\(\s*err\s*\)" -- src ':!src/*.umd.js'` | `rmTempFile(` 4 行:`src/wptCommon.mjs:34` 定義＋`src/rollupCode.mjs:146`、`src/rollupWorker.mjs:301`、`src/rollupParfor.mjs:337` 呼叫;`console.log(err)` 0 行(修前 3 處) |
| R18 wpf 模板取用(`w` 為 wpf,非 wsemip) | `sed -n '/^function genParforCode(/,/^}/p' src/rollupParfor.mjs \| grep -o -E "\bw\.[A-Za-z0-9]+" \| sort \| uniq -c` | `cint`×2、`isbol`×1、`isearr`×1、`iseobj`×1、`isfun`×2、`ispint`×2、`pmMap`×1(10 取用、7 函數);出現第 8 個函數即須確認 wpf 已匯出(`unit-wpfContract` 自模板推導,會紅) |
| R18 wpf 契約守門 | `npx mocha --no-parallel test/unit-wpfContract.test.mjs --timeout 180000` | **7 passing**(2026-12-23 pt1494:加 `evEmit` 契約 1 案);此前 6 passing(對新舊 wpf 皆綠,為版本中立之契約;升級 wpf 時紅燈處即須重評) |
| R21 範例頁自給自足 | `npx mocha --no-parallel test/unit-genDocsExams.test.mjs --timeout 180000` | **71 passing**(2026-12-23 pt1494b:`fdTar`、`fdTarDist` 之無效值改由 `unit-optCheck` 測);此前 73 passing(2026-12-23 pt1494:加陣列選項之值不可讀 1 案);此前 72 passing(2026-11-02 wpt268;wpt257b 時 77,wpt257 時 60。wpt268 變異:genDocsExams 本體 e01–e14 與共用 `docsCommon` c01–c09 共 23 個全殺〔e01 為整檔回 HEAD〕,對修前 HEAD 之 genDocsExams 跑同一測試檔:47 紅 25 綠;wpt257/wpt257b 之變異見 `sgud/exp/experience.md` 二十一、二十二) |
| R23 gh-pages 只部署 -d | `npx mocha --no-parallel test/unit-ghPagesDeploy.test.mjs --timeout 180000` | 10 passing(2026-11-02 wpt268;約 20 秒,子行程實跑 bin 對本機 bare 倉庫;對修前 HEAD 之 bin:4 紅 6 綠;變異 g01–g03 全殺〔g01 為整檔回 HEAD〕;wpt257b 時 14 案,28 變異 27 殺 1 存活〔b10b 跨磁碟機分支,隨 `isSubPath` 移除不再適用〕) |
| R23 不提供 dist(應 0) | `git grep -n --untracked -E "planProjDist\|provideProjDist\|no-dist\|dist-map" -- bin` | 0 行(出現即為恢復在部署時提供專案根 `./dist/`;dist 由 R24 `genDocsDist` 複製到 `docs/dist/`) |
| R24 複製 dist 至 docs/dist | `npx mocha --no-parallel test/unit-genDocsDist.test.mjs --timeout 180000` | **32 passing**(2026-12-23 pt1494b:加讀不到子夾 1 案,`fdTar` 之無效值改由 `unit-optCheck` 測);此前 33 passing(2026-12-23 pt1494:加改用 wsemi 函數後之複製與連結判定 3 案);此前 30 passing(2026-11-02 wpt268;約 2 秒。變異:genDocsDist d01–d17〔含拿掉「為空拋錯」d01、拿掉 `.map` d02〕與共用 `docsCommon` c01–c09,共 26 個全殺〔c01–c09 與 R21 共用,兩測試檔一併跑〕) |
| R24 複製 dist 之邏輯單一擁有者 | `git grep -n --untracked -E "copyFile\(" -- src bin ':!src/*.umd.js'` | 4 行:`src/docsCommon.mjs:44` 定義＋`src/genDocsDist.mjs:110` 呼叫(dist)＋`src/genDocsExams.mjs:308、:316` 呼叫(範例檔複製,非 dist)。`bin/gh-pages.mjs` 與 `genDocsExams` 他處複製 `./dist/` 即為分歧 |
| R22 README 改指 gh-pages | `npx mocha --no-parallel test/unit-modifyReadme.test.mjs --timeout 180000` | 32 passing(2026-11-01 wpt257;對修前〔HEAD〕之 modifyReadme 跑同一測試檔:31 紅 1 綠,綠者為固定走工作樹 src 之 toolg 腳本案) |
| R21/R24 錯誤碼 | `git grep -n --untracked -o -E "wptError\('WPT_DOCS_[A-Z_]+'" -- src/genDocsExams.mjs src/genDocsDist.mjs src/docsCommon.mjs` | 11 行(2026-12-23 pt1494 起加 `src/docsCommon.mjs` 之 `WPT_DOCS_COPY` 1) = `src/docsCommon.mjs` `WPT_DOCS_INVALID_OPT` 1(opt 為非一般物件,兩函數共用)；`src/genDocsExams.mjs` `WPT_DOCS_INVALID_PKG` 2、`WPT_DOCS_PATH_OVERLAP` 1、`WPT_DOCS_SRC_NOT_FOUND` 2；`src/genDocsDist.mjs` `WPT_DOCS_DIST_NOT_FOUND` 1、`WPT_DOCS_DIST_EMPTY` 1、`WPT_DOCS_PATH_OVERLAP` 2(新增錯誤一律經 `wptError` 並給 `WPT_DOCS_` 碼;opt 各鍵型別不符不拋錯,依 K3 改用預設) |
| R21/R22 網址樣式、擁有者、gh-pages 網址組成之單一擁有者 | `git grep -n --untracked -E "newCdnUrlRegex\(\|getRepoOwner\(\|ghPagesUrl\(" -- src ':!src/*.umd.js'` | 9 行:`src/ownPkg.mjs` 定義 3(:9、:21、:31)＋`src/genDocsExams.mjs:144、:226、:290`(getRepoOwner、newCdnUrlRegex(owner)、ghPagesUrl)、`src/modifyReadme.mjs:65、:66、:82`(getRepoOwner、newCdnUrlRegex()、ghPagesUrl;行號 2026-12-07 wp981 後)。他處出現第二份 CDN 網址正規式或自行以 `.github.io` 組網址即為分歧(wpt257b 起 gh-pages 網址組成收於 `ghPagesUrl`;變異 o01–o05 全殺) |
| R25 babel 轉譯隔離(不讀使用端設定、外掛模組物件、自帶外掛) | `npx mocha --no-parallel test/unit-rollupBabel.test.mjs --timeout 180000` | 16 passing(2026-11-10 任務20261110095259 bb02;約 30 秒;對修前 HEAD:5 綠 11 紅〔綠者為對照、使用端標準版 babel.config.js〔Babel 7 接受〕、browserslist 有效設定 2 案〔改前 preset 亦不採用,屬回歸鎖〕、.vue 篩選〔與 6.1.0 同規則〕〕;變異 m01–m20:17 殺、3 等價存活〔m05 移除 preset 層 targets、m14 只移除 `browserslistConfigFile`、m15 只移除頂層 targets——三者互為備援,m16 兩者皆移除即殺〕,見 `sgud/exp/experience.md` 二十四) |
| R25 babel 設定與轉譯外掛之單一擁有者 | `git grep -n --untracked -E "^[^/]*(from '@babel/\|from '@rollup/plugin-babel'\|babelrc:\|configFile:\|browserslistConfigFile:\|useBuiltIns:\|corejs:\|'@babel/(preset\|plugin)-)" -- src ':!src/*.umd.js'` | 6 行:`src/rollupBabel.mjs:1`(`@babel/core`)、`src/rollupFile.mjs:15`(preset-env)、`:16`(transform-runtime)、`:347`(`babelrc: false`)、`:348`(`configFile: false`)、`:349`(`browserslistConfigFile: false`;其下 `:350` 為頂層 `targets,`)。出現 `@rollup/plugin-babel`、`useBuiltIns`、`corejs`、以字串指名之 preset/外掛(`'@babel/preset-…'`、`'@babel/plugin-…'`),或他檔另 import `@babel/core` 即違反 |
| R21/R22 不寫死套件名與擁有者 | `git grep -n --untracked -E "w-fft\|w-demores\|yuda-lyu" -- src/genDocsExams.mjs src/modifyReadme.mjs src/ownPkg.mjs` | 6 行,程式邏輯只有 `src/genDocsExams.mjs:121` 之 `keepCdn` 預設值 `['w-demores']`;其餘為 JSDoc 與註解之說明文字。程式邏輯出現其他套件名或 `yuda-lyu` 即違反(變異 g31、m01 已證測試分得出) |
| R28 API 標記區單一入口 | `git grep -n --untracked -E "applyReadmeApi\(\|wpt:api" -- src ':!src/*.umd.js'` | `applyReadmeApi(` 2 行(`src/readmeApi.mjs` 定義、`src/modifyReadme.mjs` 呼叫);`wpt:api` 之比對樣式只在 `src/readmeApi.mjs` 之 `reMarkLoose`、`reMarkLine`(`modifyReadme.mjs` 只出現於 JSDoc)。他處另寫標記解析即為分歧 |
| R28 API 表 | `npx mocha --no-parallel test/unit-modifyReadmeApi.test.mjs --timeout 180000` | 111 passing(2026-12-07 wp981d;約 1 秒;wp981d 增 12 案:工廠函數之展開(R28 ⑩),12 案於改前版皆紅、其餘 99 案兩版皆綠)。wp981c 增 9 案:`files=` 指向 src 外、套件根內,其中 7 案與改寫之 1 案於改前版紅、2 案守「行為不得改變」)。wp981 之 61 案:改前版 `modifyReadme` 61 紅;拿掉 `api` 欄位之斷言後仍 56 紅,餘 5 案守「行為不得改變」——無標記、標記字樣在程式碼內、表已是現行不寫檔。wp981b 之 `.vue` 案:加 `.vue` 前之版本全紅 |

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

## 一、規則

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

- **規則**:整批完成(finish)前之任何異常——worker error、任何 exit(**含 code 0**)、worker 建立失敗、messageerror、job 無法結構化複製(postMessage 同步拋錯)、cb 拋錯——一律經 `finish(err)` reject 並 terminate 全部已建 worker;建立迴圈每輪先查 settled;settle 後陸續到達之結果略過(不再呼叫 cb)。單 job 失敗(worker 回 `{k, err}`)不在此列,維持記錄後續跑。
- **單一擁有者**:`finish`(`src/parfor.mjs:55`)為唯一之結束與 terminate 點。
- **站點全集與判準**:派工 try(已套)、建立迴圈 try(已套)、message 監聽之 settled 檢查與 cb try(已套)、messageerror `:122`(已套)、exit(已套);宿主送去之 job 於 worker 端反序列化失敗 → **worker 協定第 6 條**(`src/parfor.mjs:20`):entry 綁 `parentPort.on('messageerror', (err) => { throw err })`,拋出成 worker 未捕捉例外,經既有 error 路徑整批 fail-fast(帶原始錯誤),parfor.mjs 不需改碼(2026-10-13,已套於 JSDoc 與測試 fixture)。
- **未實作協定第 6 條之 entry**:遇此情形整批懸置(設計限制,見四之二)。不採「函式庫自帶 bootstrap 代綁」:會改變 worker 之載入方式(argv、錯誤堆疊),且下游零引用 src/parfor.mjs。
- **單 job 失敗之記錄**:以 `console.error` 輸出(`src/parfor.mjs:97`,診斷走 stderr,同 R2)。
- **對稱**:與 rollupWorkerCore 之 R3 ①(非主動 exit 含 0 皆為異常)、rollupParfor 之 R4(cb 錯誤傳染至 parfor)一致;job 之傳輸失敗不論於哪一端偵測(宿主端 postMessage 同步拋錯、宿主端 messageerror、worker 端 messageerror)皆整批 fail-fast,與協定第 5 條一致。
- **測試**:`test/parfor.test.mjs` 之「worker 載入失敗」與 2026-10-13 新增 5 條(中途 exit(0)、cb 拋錯、job 不可複製、第 2 個 worker 建立失敗時已建者被 terminate 且失敗後不再呼叫 cb、job 於 worker 端反序列化失敗依協定第 6 條 fail-fast);fixture `test/fixtures/parfor_worker.mjs` 實作協定第 6 條(`msgerr` job 以計時器發出 messageerror 模擬)。

### R9 產製 API 之錯誤一律往外拋;formatOut × runin 不支援之組合於參數檢查即明確拒絕

- **規則**:①產製 API(rollupFile、rollupCode、rollupWorkerCore、rollupWorker、rollupParfor、rollupFiles、rollupVueToHtml、extractHtml)遇建置或寫檔錯誤一律 reject 原始錯誤,不得 catch 後只印出;內層 API 之錯誤原樣往外拋,不得被吞後於外層出現次生錯誤(如 rollupParfor 找不到暫存產物)。②暫存檔清理放 finally,以 `fs.rmSync(fp, { force: true })` 略過尚未建立者,不印 ENOENT(會被誤認為真因);清理本身之失敗依 R20(一行警告,不印 Error 物件,不覆蓋原始錯誤)。③`formatOut: 'iife'` 只支援 `runin: 'browser'`:rollupWorker、rollupParfor、rollupWorkerCore 對其餘 runin 於參數檢查即 reject `formatOut[iife] only supports runin[browser], but runin is [x]`;rollupWorker 呼叫 rollupWorkerCore、rollupParfor 呼叫 rollupWorker 產製中介產物時,iife 改用 es(iife 無 export,合併層無法 import),其餘格式沿用使其產物不變。
- **理由**:①吞錯使下游產製腳本照常往下(如 w-conver-hapi 先以 rollupWorker 產 worker 再打包 dist),失敗時發布舊產物或缺產物;兄弟 API(rollupFile、rollupCode、rollupWorkerCore)本即 reject,對標 rollup、esbuild 之 build API 亦以 reject 回報。③iife 以全域識別子傳入 external 模組(結尾 `}(worker_threads);`),nodejs 版 outer 引用之 worker_threads 於任何環境皆非全域變數,產物建置成功而載入即 ReferenceError;UMD 以 `global.x` 屬性取值故不受影響。
- **影響範圍**(2026-10-13 審查者盤點全部自有套件,本人以較窄樣式重算得 121 處/111 套件、套件數相符):呼叫 134 處/111 套件(rollupFiles 113、rollupVueToHtml 13、rollupWorker 8、rollupParfor 0);行為改變者 113 處/92 套件(未 await 之浮動 promise 100 處、未接 catch 之 await 13 處),失敗時由「印出後 exit 0」改為「Node 印出於 stderr 並 exit 1」;自接 `.catch` 之 21 處維持 exit 0。下游 `formatOut: 'iife'` 用法 0 處。
- **下游偵測**:w-pksupdate 之 ectScripts 不看 exit code、只搜合併輸出之 `[RollupError]`(其 `src/ectScripts.mjs:44-58`),改後 Node 印出之 `Error [RollupError]` 仍可命中;非 RollupError 類失敗(字串 reject、fs 錯誤)修前修後該工具皆偵測不到(另案,屬該 repo)。
- **既有行為(文件化)**:rollupFiles 給定 fdTar 時開頭即清空目標資料夾(清空失敗即 reject,見 R18),建置失敗時其內為空或僅有先前檔案之產物;rollupVueToHtml 建置失敗時不寫 html(改後);其 `src` 不存在者於清空之前即拒,輸出夾不動(2026-12-23 pt1494b)。
- **站點**:`src/rollupWorker.mjs` 之 core().finally(已套)、`src/rollupParfor.mjs` 之 core().finally(已套)、`src/rollupFiles.mjs` pmSeries(已套)、`src/extractHtml.mjs` 寫檔(已套)、iife 檢查三處(見盤點指令,已套);rollupCode 之輸入暫存檔清理(`src/rollupCode.mjs:138-148`)以 `unlinkSync` 並印出,與 ② 之寫法不一致(未套,見四之一;該檔恆於呼叫前寫入,ENOENT 只在外力刪除時發生)。rollupFile 原有之讀回暫存檔清理已隨 R14(不寫檔)整段移除。
- **測試**:`test/unit-buildError.test.mjs` 11 條(七個產製 API 皆 reject 且錯誤指明缺漏者:缺漏模組由訊息,rollupVueToHtml 之輸入檔不存在由 `err.fpSrc`〔訊息不回顯路徑,R33〕;rollupWorker/rollupParfor 另斷言不印 ENOENT、不殘留暫存檔、不產出產物;rollupVueToHtml 不寫 html;extractHtml 寫檔失敗 reject;iife × nodejs/both 於三 API 皆 reject);iife × browser 之可用性見 `test/rollupWorker.test.mjs`、`test/rollupParfor.test.mjs` 之 vm 模擬瀏覽器各 1 條與 `test/e2e-workerBrowser.test.mjs` 之 iife 1 條。本檔之缺漏模組以相對路徑引用(rollup 本即錯誤);裸套件名之缺漏原只警告並視為 external,2026-10-16 起亦建置失敗,其測試見 R16(`test/unit-buildCheck.test.mjs`)。

### R10 瀏覽器端 worker 資源於任何終止路徑皆釋放(blob URL 與執行緒)

- **規則**:①worker 以 blob URL 載入,inner(瀏覽器版)開頭即自行 `revokeObjectURL(self.location.href)`(同 Vite 之 inline worker);②outer 保存 `urlBlob`,於 `emitFatal`(載入失敗、建立失敗)與 `terminate()`(含未載入即中止,如引數無法複製而立即中止)時 revoke,重複 revoke 為 no-op;③瀏覽器 worker 內之未捕捉錯誤不會使 worker 結束,onerror 經 emitFatal 標死後須主動 `wk.terminate()`,且**不清空 wk**,使使用者其後之 terminate 照常而不誤發 error 事件。
- **理由**:不 revoke 則 ByInstance 每次呼叫留一個 blob(整份 worker 程式碼),長時運行之頁面隨呼叫次數成長;標死而不 terminate 則底層 worker 繼續執行至頁面卸載。不採「建構後立即 revoke」:Vite 註解指明會壞 WebKit;不採「Blob 每產物只建一份」:revoke 補齊後每次之 Blob 皆可回收,只省配置,屬優化。
- **站點**:inner :87(位於腳本開頭、使用者程式碼之前,使用者頂層宣告不再使其落入 TDZ,R7)、outer `urlBlob` 設定 :424、`revokeUrlBlob` 定義 :433/:441 與呼叫 :656、:691、瀏覽器 onerror :509-516(皆已套)。
- **測試**:`test/rollupWorker.test.mjs`「瀏覽器端」7 條(vm 模擬瀏覽器,`test/tools/browserSim.mjs`):回傳值與 reject 值無法複製不懸置、呼叫路徑外 emit 不標死、正常呼叫由 worker 自行撤銷、引數無法複製時未載入即終止且由頁面撤銷、載入失敗由頁面撤銷且終止、new Worker 同步拋錯由頁面撤銷、執行期未捕捉錯誤時主動終止且其後 terminate 不誤發 error;`test/rollupParfor.test.mjs` iife × browser 1 條(每個 worker 皆終止、URL 皆撤銷)。模擬器限制:非真瀏覽器,worker 內未處理 rejection 在此成為 Node 宿主之 unhandledRejection。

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

### R13 方法呼叫之 this 與呼叫不存在之方法

(2026-10-13 run02 新增。)

- **規則**:inner 以 `Reflect.apply(fun, thisArg, input)` 呼叫:type object 之方法、工廠回傳物件(含 class 實例)之方法以所屬物件為 this(同 `obj.method()`);type function 且 `execFunctionByInstance:true` 時 instance 為合成之 `{ main }`,this 為 `undefined`(同直接呼叫使用者函數)。呼叫前檢查 `typeof fun === 'function'`,否則以 `function[x] is not a function in worker` reject。
- **理由**:原以 `fun(...input)` 呼叫(sloppy 下 this 為全域物件):物件方法用 this 靜默回錯值、工廠回傳 class 實例(class 本體恆嚴格)一律 TypeError;不存在之方法得誤導之 TypeError。對標 comlink 之 `apply(parent)` 以所屬物件為 this。
- **站點**:`cthis` :116–:121、檢查 :277–:281、呼叫 :287(唯一呼叫點,已套)。
- **測試**:`test/unit-workerScope.test.mjs`:S19(物件方法 this,nodejs 與 vm)、S20(工廠回傳 class 實例)、S52(function ByInstance 之 this 為 undefined)、S53(不存在之方法具名 reject);`test/e2e-workerBrowser.test.mjs` 之 S19、S20。

### R14 rollupFile 回傳程式碼模式對 cwd 零寫入;產製路徑不可用即 reject,不靜默改道

(2026-10-13 run02 新增。)

- **規則**:①模式只依參數判定:給了 fdTar(非空字串)即寫檔模式,資料夾不存在則建立,為檔案或無法建立即 reject(訊息含 `opt.fdTar`);未給才為回傳程式碼模式。②回傳程式碼模式以 `bundle.generate()` 於記憶體產出,**不寫任何檔案**(成功與失敗皆然),不產生 sourcemap(無檔可指;bSourcemap 之任何值皆不產),回傳碼與寫檔模式(bSourcemap false)之檔案內容逐位元組相同。③generate 產出多於 1 項(外掛 emitFile 之 asset、sourcemap 資產)即 reject,不靜默丟失。④未給 fpSrc 時,fdSrc 給定即須為既存資料夾,否則 reject(訊息含 `opt.fdSrc`),不改用 `'./'`;未給才為 `'./'`。⑤內部呼叫須能回傳程式碼者明給 `fdTar: ''`(rollupCode、rollupParfor 之最終 rollupFile;rollupParfor 展開之 opt 若帶 fdTar,原會寫檔並把字串 `'finish'` 寫入產物);rollupWorkerCore 之 rpOpt 不展開 opt,未給 fdTar 即回傳模式。
- **理由**:原回傳模式以 `bundle.write` 寫 `./temp-<id>` 再讀回,bSourcemap 預設 true 時遺留 `temp-<id>.map`,回傳碼末行指向已刪之暫存檔;行程中止於寫後讀前則主檔亦遺留;cwd 唯讀即失敗;給了 fdTar 而不可用時靜默改走回傳模式(呼叫端以為已寫檔,等同吞錯,全庫連動時會帶舊產物發布)。對標:rollup `generate`、esbuild `write:false` 皆於記憶體產出。
- **站點**:`src/rollupFile.mjs`:fdTar :76–:90、fdSrc :95–:111、sourcemap :408、generate 與守門 :418–:431、write :433–:438;`rollupFile`(公開)與 `rollupFileCore`(內部,R12)之分工 :48–:62;`src/rollupCode.mjs:116`、`src/rollupParfor.mjs:296`(明給 `fdTar: ''`);`src/rollupFiles.mjs`(逐檔呼叫 rollupFile,未給 fdTar 即回傳模式)(皆已套)。
- **殘餘(設計事實,見四之二)**:rollupCode 仍把輸入寫成 cwd 暫存檔(`./temp-<id>-<name>.js`,供合併碼之相對路徑解析,finally 刪除);rollupFile 恆讀 cwd 之 `package.json`(banner 用)。
- **測試**:`test/unit-rollupFileReturnCode.test.mjs`「rollupFile回傳程式碼模式」11 條(format es/umd/iife/cjs × bSourcemap 未給/false/true/'inline':cwd 不新增、無指向檔案之 sourceMappingURL、與寫檔模式逐位元組相同;同 cwd 並發 3 個;.vue;bMinify false＋css;建置失敗;format 不支援;rollupFiles 未給 fdTar;rollupWorkerCore bReturnCode),「產製路徑不可用即reject」中 fdTar 為檔案、fdTar 上層為檔案、fdSrc 非資料夾、rollupParfor 帶 fdTar 4 條。每案於 `test/_tmp/rollupFileReturnCode/<案>/` 之隔離 cwd 以乾淨子程序執行(cwd 之副作用不可在 mocha 行程內量測)。③之守門於現行外掛組合不可達(回傳模式 sourcemap 恆 false、postcss 為注入、`inlineDynamicImports:true`),無測試;觸發條件以探測證之(rollup 3.30.0:sourcemap true 時 generate 產出 chunk＋`.map` asset,外掛 emitFile 時產出 chunk＋asset)。

### R15 targets 依值生效、預設產物不變;rollupCode 不改寫呼叫端之 opt

(2026-10-13 run02 新增。)

- **規則**:①rollupCode:`targets` 為 `'new'` 或 `'old'` 即依值,其餘為 `'old'`。②rollupWorkerCore:給 `'new'`/`'old'` 時 inner(使用者程式碼)與 outer 皆依值;未給時 inner `'new'`、outer `'old'`(與修前產物逐位元組相同)。③rollupWorker:給值時合併層亦依值,未給為 `'old'`;各層之 rollupWorkerCore 呼叫照傳 opt.targets。④rollupCode 以 `{ ...opt, … }` 另建物件交 rollupFile,不改寫呼叫端之 opt。
- **理由**:原以 `w.isbol` 檢查字串,給值恆被重設(rollupWorker、rollupWorkerCore 恆 `'new'`,rollupCode 恆 `'old'`,故 outer 恆以 `'old'` 轉譯)——有參數卻無效屬半吊子(全域 §2.1 第 6 條)。下游盤點無人傳 targets(只有 w-json-stream、w-cluster 之註解行 `// target: 'old'`),故修為依值生效而預設不變。
- **站點**:`src/rollupCode.mjs:46-50`、`:113-134`;`src/rollupWorkerCore.mjs:992-1000`、`:1075`、`:1138`;`src/rollupWorker.mjs:141-146` 與合併之 rollupCode 呼叫(皆已套)。
- **測試**:`test/unit-rollupFileReturnCode.test.mjs`「rollupCode不改寫呼叫端之opt」1 條。預設產物不變以發布前閘門證之(2026-10-13 run02:下游 10 處以定稿與「targets 正規化回復修前」之變體各產一次,7 處逐位元組相同,3 處未壓縮產物只差 rollupCode 輸入暫存檔名衍生之隨機變數名,正規化後相同);給值生效之產物差異無自動測試(下游無人傳,已知缺口)。

### R16 引用類:產物仍引用之無法解析裸引用一律建置失敗(Node 內建模組除外);commonjs 動態 require 樁之未受守衛呼叫即失敗;瀏覽器 worker 之 inner 不得引用外部模組

(2026-10-16 run02 新增;主控裁示 Q1=U4、Q2=U8、Q7;外審 opus/sol/muse 修正後定稿。)

- **規則**:①`rollupFileCore` 以 `onwarn`(log 掛鉤只此一個;2026-10-16 訂此規則時因下游實裝之 rollup 最舊為 3.20.2 而不用 onLog,2026-11-11 pt395 起本套件依 `rollup ^4.67.4`,onLog 雖可用仍不並用)記錄 rollup 之 `UNRESOLVED_IMPORT`(照常輸出警告),由檢查外掛 `genBuildCheck` 於 `renderChunk` 依**產物**判定:來源仍在 `chunk.imports`/`chunk.dynamicImports`(被 tree-shaking 移除者不擋,如 sideEffects:false 套件未被使用之子模組)且非 Node 內建模組即 `this.error`(pluginCode `UNRESOLVED_IMPORT`,訊息附 `opt.external` 之全名/RegExp 指引);只以動態 `import()` 引用且各處皆受守衛(同一函數內之 try 區塊、`.catch`、`.then` 第二參數)者為選用相依,只警告(`WPT_UNRESOLVED_OPTIONAL`)。Node 內建模組之判定:執行建置之 Node 之 `module.isBuiltin`(含 `node:` 前綴與 `stream/promises` 等子路徑;**不可**以 `node:` 前綴一律視為內建:不存在之 `node:xxx` 會被放行而產物載入即 `No such built-in module`)。確為執行期由使用端提供之模組以既有之 `opt.external` 明列(external 先於解析,不發警告),不新增選項。②**產物不可能取得內建模組者不豁免**:format 為 iife(external 以全域識別子傳入),或 runin browser 且 bNodePolyfill(polyfill 未涵蓋者成為瀏覽器內之 require)時,產物之外部引用中有未明列於 external 之內建模組即 `this.error`(`WPT_BUILTIN_UNAVAILABLE`)。③commonjs 動態 require 樁:@rollup/plugin-commonjs 把 `require(非字面值)` 與非呼叫之 `require` 參照換成引用 `\0commonjs-dynamic-modules` 之 `commonjsRequire`(呼叫即拋 `Could not dynamically require`);該模組在產物內時,引用它之模組有未受守衛之呼叫或非呼叫之參照(`typeof` 不計)即 `this.error`(`WPT_DYNAMIC_REQUIRE`,列出模組);只在 try 區塊內呼叫者只警告(`WPT_DYNAMIC_REQUIRE_GUARDED`,catch 必走)。④rollupWorkerCore 以 `rollupFileCore(rpOpt, { workerInner: runin })`(第二參數,不經公開 opt)建 inner;runin browser 之 inner 有任何外部引用(含內建模組與列於 external 者)或未受守衛之 free `require`(ESM 原始碼直寫者不經 commonjs 而原樣保留;排除 `typeof require`、以 `typeof require` 為條件之分支與 try 區塊內者)即 `this.error`(`WPT_WORKER_EXTERNAL`)。
- **理由**:rollup 對裸引用解析失敗只警告並當 external(rollup.js:26041-26057),建置 exit 0 而產物載入即 `Cannot find module`(瀏覽器 worker 內為 `require is not defined`);w-pksupdate 以離開碼與 `[RollupError]` 判定,看不到警告。以 `this.error` 拋出者為 RollupError,呼叫端自接 catch 印出時輸出仍含 `[RollupError]`。對標:vite 7 對 UNRESOLVED_IMPORT 一律 throw(僅 `?commonjs-external` 例外),esbuild 與 webpack 對**未受守衛**者為錯誤、對 try 內之選用相依放行或降為警告(vite 8 亦放行);本規則與後者一致。內建模組豁免:全庫 23 套件以預設 runin browser 建置 Node 用之 umd,不豁免即全數誤傷(run01 全庫實跑)。commonjs 動態 require 樁:建置無任何警告而執行期必拋,全庫 w-orm-reladb、w-orm-mdb 之 dist 因此壞(`src/requireModel.js:2`)。
- **站點**:`src/buildCheck.mjs`(`isNodeBuiltin`、`isListedExternal`、`genBuildCheck`、`getDynImportSites`、`getStubRefs`、`findFreeRequires`);`src/rollupFile.mjs`(`onwarn`、外掛置於 terser 之前、`rollupFileCore` 之第二參數);`src/rollupWorkerCore.mjs`(`workerInner`)(皆已套)。全部建置入口經 `rollupFileCore`,一處生效。
- **已知限制**:`opt.external` 以全名比對(陣列元素可為 RegExp),列套件名不涵蓋其深層子路徑;rollupFile 只接受陣列之 external(函數被忽略,下游現無);非字面值之動態 `import(變數)` 不經解析,建置不擋(執行期相對產物位置解析);commonjs 於 try 內之字面 `require('x')` 預設保留原生(`ignoreTryCatch`),不經解析;bNodePolyfill 把 `fs` 等映射為空殼,呼叫其成員仍壞(屬 polyfill 之設計);內建模組之判定依執行建置之 Node 版本(`module.isBuiltin` 需 Node ≥18.6);受守衛之判定以同一函數內之語法位置為準,不追跨函數之控制流;runin browser 之一般產物(非 worker、未開 bNodePolyfill)引用內建模組照常建置(Node 用之 umd 合法,瀏覽器用途屬呼叫端以 runin、external、bNodePolyfill 設定之責任)。
- **測試**:`test/unit-buildCheck.test.mjs` 之「引用類」10 條。

### R17 import.meta 類:非 es 格式之 url 以外屬性未受守衛即失敗;墊片被劫持即失敗;worker inner 不得使用 import.meta.url

(2026-10-16 run02 新增;主控裁示 Q3=T1、Q4;外審修正後定稿。)

(2026-11-11 任務20261111182635 pt395:rollup 3.30.0 → 4.67.4,②之判定程式不變——原即依輸出之實際綁定;理由、已知限制與測試改寫,見下。)

- **規則**:檢查外掛 `genBuildCheck`(置於 terser 之前)以 rollup 之 `resolveImportMeta` 掛鉤記錄**存活**之 import.meta 取用——rollup 只對 tree-shaking 後存活者呼叫此掛鉤(帶屬性名;裸用或非常值計算屬性為 null),掛鉤回 null 交還 rollup 之預設墊片,故死碼內之取用不誤擋。①format 非 es、非 system(兩者原樣保留 import.meta)時:存活之 url 以外屬性 P,若同模組內 P 無任何受守衛之取用(`typeof`、if／三元／while 之條件、`&&`／`||`／`??` 之左運算元、相等比較、其後為可選鏈 `?.`)即 `this.error`(`WPT_IMPORT_META_PROP`)——涵蓋 `dirname`、`filename`、`resolve`、`main` 與未受守衛之 `env.X`、`glob()`、`hot` 等;對 import.meta 成員之寫入(賦值、遞增減、delete)一律錯誤;存活之裸用依 AST 分類:只判斷存在與解構只取 `url` 者照常,解構取出其他屬性、rest、別名或非常值計算屬性即錯誤。②format 為 umd 或 cjs 且產物用到 url 時,以 acorn 解析輸出、eslint-scope 7 分析作用域(`fallback:'iteration'`、`ignoreEval:true`),墊片範圍(以 `pathToFileURL(__filename)` 之呼叫為錨點,其外 `.href` 再外之條件運算式)內之 `__filename`(umd 另 `location`)解析到產物內任何宣告即 `this.error`(`WPT_IMPORT_META_SHIM`,訊息含宣告種類與輸出行號)——**依輸出之實際綁定判定,不依原始碼之宣告**:rollup 已改名避讓者(輸出為 `__filename$1` 等)不擋,仍在墊片作用域鏈上者擋;產物用到 url 卻找不到墊片即 `this.error`(`WPT_IMPORT_META_SHIM_UNKNOWN`,fail-closed,rollup 改版時不靜默略過);分析器拋錯轉為 `WPT_CHECK_PARSE`。③`workerInner` 時存活之 url(含經別名、解構取得者)即 `this.error`(`WPT_WORKER_IMPORT_META`);只判斷存在之守衛(如 `import.meta.hot ? 1 : 7`)照常。
- **理由**:rollup 對非 es 格式只模擬 `url`,其他屬性一律換成 `'undefined'`(rollup 3.30.0 之 rollup.js:13368-13375);umd 之墊片引用 `__filename` 與 `location`,同名宣告在墊片之作用域鏈上即綁到該宣告:載入 TDZ、TypeError 或**靜默錯值**(以 cwd 組成之路徑)。**避讓之範圍依 rollup 版本**(2026-11-11 pt395 兩版對照:32 種形態 × umd/cjs,不加檢查建置並載入產物判定是否劫持,與檢查之判定逐格比對,兩版各 64 格全一致):rollup 3.30.0 之 umd 不避讓(`accessedMetaUrlGlobals`,rollup.js:13350-13357),cjs 只在頂層保留 `__filename/__dirname`(rollup.js:18050-18051);**rollup 4.67.4 之 umd 亦把模組頂層之 `__filename` 宣告改名(`__filename$1`,含 let/const/var/function/class/export/逗號/解構/import 綁定與跨模組)而不再劫持,但 umd 頂層之 `location` 不改名(仍劫持)**;兩版皆不改名者:函數參數、函數內區域宣告、catch 參數、頂層區塊/if 區塊/for 迴圈內之宣告、箭頭函數與方法之參數(umd 之 `location` 參數亦然)——皆仍劫持。`require` 為墊片所用之全域,兩版皆改名避讓(頂層與函數參數)。被打包之 commonjs 相依之頂層 `var __filename`:rollup 3＋commonjs 24 於 umd 劫持;rollup 4＋commonjs 29(`strictRequires` 預設 `true`,模組包於函數內)不在墊片之作用域鏈上,不劫持。worker inner 以 eval(nodejs:`__filename` 為 `[worker eval]`)或 blob(browser:無 require)執行,無模組位置。以存活之取用與輸出端作用域為準:涵蓋各宣告形式、跨模組、函數內遮蔽,且不誤擋被 tree-shaking 移除者與受守衛者。對標:esbuild 對非 ESM 輸出之 import.meta 每處警告並換空物件;webpack 未知屬性換 undefined、`import.meta.filename` 亦會被使用者 `__filename` 靜默遮蔽(bench 2b)。
- **站點**:`src/buildCheck.mjs`(`genBuildCheck`、`getMetaUses`、`isTestContext`、`findShimRanges`、`analyzeScope`);`src/rollupFile.mjs`;`src/rollupWorkerCore.mjs`(皆已套)。相依:`acorn`、`eslint-scope`(直接相依;**頂層須為 7.x**:5.1.1 不認得 class static block 而誤判劫持)。
- **已知限制**:受守衛之判定以模組為單位(同模組有一處受守衛之 P,其他 P 之取用亦放行);同名宣告之值與墊片相同者(如 `const location = globalThis.location`)亦擋(保守);`import.meta.url` 於 umd/cjs 為產物檔之 URL、於 iife 依 `document.currentScript`(見四之二);墊片範圍以 `pathToFileURL(__filename)` 為錨點(rollup 3.30.0 與 4.67.4 相同;找不到即 `WPT_IMPORT_META_SHIM_UNKNOWN`),升級 rollup 須重做兩版對照(作法見 `sgud/exp/experience.md` 二十五)——rollup 改變避讓範圍時,下列「頂層 `__filename` 照常」「頂層 `location` reject」兩條測試即轉紅守門。
- **測試**:`test/unit-buildCheck.test.mjs` 之「import.meta 類」12 條(2026-11-11 pt395 起;原 9 條):umd 頂層 9 種 `__filename` 宣告形式 × bMinify 照常建置且產物取得**產物檔之完整路徑**(外審 F6 後由 dirname 改為完整路徑)、宣告保留其值、具名匯出 `__filename` 亦為產物檔路徑;umd 頂層 `location` 6 種(let × bMinify、const、function、class、import 綁定、跨模組)reject,同 6 種 × cjs 照常且得正確值;跨模組 3 種照常且兩模組各得其值;頂層區塊、for 迴圈、箭頭函數參數 × umd/cjs reject,函數參數 `location` umd reject、cjs 照常;**genBuildCheck 直接對照**(同一輸入僅以前置外掛改寫輸出之宣告名:頂層 `__filename$<n>` 改回 `__filename` 即 reject——並先斷言輸出確有改名之宣告、函數內宣告改名即照常——證判定依輸出之綁定);函數參數、區域、條件區塊內提升之 `var`、catch 參數 × umd/cjs reject;對照 8 格＋被打包之 commonjs 相依之頂層 `var __filename` × umd/cjs 照常;非 url 屬性、守衛、只判斷存在、worker inner 4 條不變。對修前(rollup 3.30.0 之副本)跑新測試:19 綠 4 紅(紅者皆為 rollup 3 確實劫持而檢查正確擋下之格:頂層、跨模組、genBuildCheck 之未改寫輸出、commonjs 相依 umd);對 rollup 4 跑修前測試:2 紅(頂層、跨模組由 reject 變 resolve)。

### R18 清空資料夾失敗即錯誤

(2026-10-16 run02 新增;主控裁示 Q5=K1、Q6;外審修正後定稿。)

- **規則**:①`cleanFolder` 改經 `cleanFolderStrict`:先拒絕非字串、空字串或含 NUL 者、根目錄、cwd 與其上層(由錯誤之路徑算出 `'/'` 時不得清空整個磁碟;**不論以何種寫法指向**:字串比較判為無關後,再以 `isCwdOrAbove` 取目標之 `dev`、`ino`〔64 位元整數〕與 cwd 及其實際位置之各層逐一比對,`\\?\`、`\\.\`、網路分享、8.3 短名、磁碟區 GUID、經連結之路徑皆相符即拒;任一方之識別取不到即拒〔目標不存在者除外〕;2026-12-23 pt1494b,修前此等寫法已刪去部分項目後才失敗)、目標本身為連結(符號連結、junction;**含 lstat 回報為資料夾之掛載點型目錄連結**,2026-11-30 pt737:判定由內附 wsemi 之 `fsGetEntryKind` 供給(2026-12-23 pt1494 起;原為就地之 `isRedirectDir`,31 種路徑新舊判定 0 差異),其以 `fs.realpathSync.native` 比對「目標實際位置之上層」與「上層之實際位置」〔去尾端分隔字元後逐字比較;實際路徑非 Windows 形式者不核對〕,不等即同連結拒絕;判準同 wsemi R-FS-REALDIR-01。**補判**(pt737b;名稱比對 pt737c 改定):上層相同而實際路徑之最末段名稱與目標者不同時,列舉上層,目標名稱之項目 `Dirent` 為連結即拒——指向同一上層內他項者由此擋下;名稱比對(兩處皆同)**只不分大小寫,尾端點與空白照字面**(Node 照字面處理,去除則「連結 `t` → 他項 `t.`」漏判);名稱相同之一般資料夾不多任何列舉;不單以 `Dirent` 判定(Dirent 對重解析點回報連結)。目標為資料夾而取不到實際路徑或列舉上層失敗者〔ENOENT 除外,視為並發移除而續行〕以 `code[...] syscall[realpath]`(列舉為 `syscall[scandir]`)之 `WPT_CLEAN_FOLDER` 拒絕);再以 `w.fsCleanFolder` 清空,回傳非 success 或直接拋出即依錯誤碼處置:EBUSY、EPERM(Windows 下被占用之資料夾)、ENOTEMPTY、ENOENT(並發清空同一資料夾時項目已被他方刪除)以 wsemi 之 `delay`(`useSync`)同步重試 10 次、間隔 300ms(共 11 次嘗試、最長約 3 秒;最後一次失敗後不再等待),其他錯誤不重試;最終拋 R19 ④ 格式之 `can not clean folder[<絕對路徑>]: code[<code>] syscall[<syscall>] attempts[<次數>]`(2026-10-17 起不再引用 Node 之 `last.message`;`code` 為 `WPT_CLEAN_FOLDER`,`cause` 為原錯誤);成功回傳 `{ success }`(同前)。②`rollupFiles` 只在給定 fdTar(非空字串)時以同一函數清空,失敗即 reject 且不建置;未給 fdTar(回傳程式碼模式)不清空。③內附 `src/wsemip.umd.js` 為 wsemi **1.9.123** 之 toolfp 版(2026-12-23 排程第 818、1210、1440 項 pt1494 自 1.9.80 換入,同批換 `wpf.umd.js`、`wpf_pmSeries.umd.js` 並增 `wpf_evEmit.umd.js`,四檔逐位元組同 wsemi 之 `toolfp/dist`、`toolparfor/dist`,見〈wsemip 站點全集與判準〉末段「1.9.80 → 1.9.123」。此前為 1.9.80:2026-11-26 排程第 667 項 m667a 自 1.9.18 換入,三檔逐位元組同 wsemi repo 之 `toolfp/dist`、`toolparfor/dist` 與 npm 發布之 wsemi@1.9.80;列舉函數第 2 參數改為 `opt`,本套件唯一站點 `src/getFiles.mjs:9` 同批改為 `{ levelLimit: 1 }`,其餘站點之可觀察差異只在訊息文字與誤用輸入,見〈wsemip 站點全集與判準〉末段「1.9.18 → 1.9.80」;其前 2026-10-17 任務20261017051850 run01 自 1.9.17 換入 1.9.18,對本套件無可觀察差異;其前 2026-10-16 任務20261016181137 run01 自 1.9.16 換入 1.9.17;fsCleanFolder 失敗一律回傳 `{ error }`——1.9.17 起清空前之檢查亦然,不再同步拋出,且 `error` 恆 truthy:真 Error 與非空字串原樣、其餘轉字串;以 lstatSync 判型別故懸空連結不中斷)。`cleanFolderStrict` 對「回傳 `{ error }`」與「直接拋出」兩種形狀同判,故 1.9.16 與 1.9.17 皆適用;該 catch 分支於 1.9.17 起實際不可達(真 fs 下),刻意保留(防禦,由 `unit-wsemipContract` 以假 `w` 守;`src/buildCheck.mjs:576` 註解已寫明兩版形狀)。內附 `src/wpf.umd.js`、`src/wpf_pmSeries.umd.js`(rollupParfor 產物內嵌之 parfor 執行期,**非 wsemip**,來源 wsemi `toolparfor/dist`)納入同一版本更新規則,2026-10-16 任務20261016181137 run02 同步為 1.9.17(原 1.8.42),2026-10-17 任務20261017051850 run01 同步為 1.9.18,見〈wpf 內嵌 bundle 站點全集與判準〉。
- **理由**:原 cleanFolder 原樣回傳、rollupFiles 丟棄結果,清空失敗(子資料夾被占用、目標為檔案)時建置照常、舊檔殘留而隨 dist 發布;全庫 116 支 `toolg/cleanFolder.mjs` 皆裸呼叫不看回傳,改為拋錯即全部自動生效(離開碼 1)。Node v24.19.0 之 `fs.rmSync` 之 `maxRetries` 於 Windows 對被占用資料夾(EPERM)不重試(實測 0ms 即拋),故自寫迴圈。對標 vite(emptyOutDir 拋錯、無重試)、webpack(output.clean 失敗即 fatal)、fs-extra(拋錯)。
- **站點**:`src/buildCheck.mjs`(`cleanFolderStrict`)、`src/cleanFolder.mjs`、`src/rollupFiles.mjs`、`src/wsemip.umd.js`(皆已套);內嵌 bundle 之版本更新規則另含 `src/wpf.umd.js`、`src/wpf_pmSeries.umd.js` 與其使用處 `src/rollupParfor.mjs` 之 `genParforCode`/`genParforCoreCode` 模板,及 `src/wpf_evEmit.umd.js` 與其使用處 `src/rollupWorkerCore.mjs` 之 outer 模板(已套 1.9.123)。
- **已知限制**:清空失敗時已刪之項目不還原(同 vite、webpack);rollupFiles 之清空錯誤非 RollupError,呼叫端自接 catch 印出者 exit 0 且無 `[RollupError]` 字樣(w-pksupdate 偵測缺口,主控另案);同步等待期間本行程之事件迴圈被阻塞(cleanFolder 為同步 API);同一輸出資料夾之並發建置(兩支建置同時清空並寫入)不支援(後清空者會刪掉先建置者之產物);EACCES 等權限錯誤不重試;指向**同一上層資料夾內他項**之掛載點型目錄連結,下列兩種判不出,清空即清掉該他項之內容:①以 8.3 短檔名指定該連結(上層列舉中無該名稱之項目;主控已定為殘留缺口);②連結與他項之名稱僅大小寫不同(區分大小寫之目錄,建立需系統管理員,未實測),名稱比對視為相同而不列舉;清空之資料夾內若有指向同夾他項(先被刪除)或已懸空之掛載點型連結子項,內附 wsemip 以 ENOENT 失敗(重試用盡拋 `WPT_CLEAN_FOLDER`,不誤刪夾外);掛載於資料夾之磁碟區(含無磁碟代號者)、網路磁碟與 `subst` 磁碟之實際路徑未於實機驗證(取不到實際路徑即拒絕);檔案系統不提供 `dev`、`ino`(兩者皆為 0)時,任何既存之目標皆會被判為 cwd 或其上層而拒絕(安全側,未見實例)。
- **掛載點型目錄連結之站點**(盤點:`git grep -n --untracked -E "lstatSync\(|isSymbolicLink\(\)" -- src bin ':!src/*.umd.js'`):`cleanFolderStrict` 之目標(已套;呼叫端 `cleanFolder`、`rollupFiles`、經 `cleanFolder` 之 `genDocsDist`、經 `rollupFiles` 之 `rollupVueToHtml`);`docsCommon` 之 `walk` 以 wsemi `fsTreeFolder` 之 `useLinkKind` 判連結(2026-12-23 pt1494 起;連結與種類不明者皆不跟進。`fsTreeFolder` 不收連結為起點,故 `walk` 先以 `fsRealPath` 取起點之實際位置再走訪,路徑仍以傳入者起算);資料夾內之子項由內附 wsemip 清空時只移除連結本身(`unit-cleanFolder` 守)。
- **測試**:`test/unit-cleanFolder.test.mjs` 74 條(工作目錄及其上層以 8 種寫法指向者於自建沙箱實跑,沙箱內於工作目錄之排序前後各放兄弟項以證明無任何一項被刪;識別取不到、目標不存在、64 位元比對以替身驗;名稱僅尾端點或空白不同之連結與他項 4 種實機配置與替身列、名稱帶尾端點或空白之實體資料夾不誤拒〔pt737c〕;被占用與掛載點型連結者只在 Windows 實跑;掛載點型連結夾具 `test/tools/mountLink.mjs`〔`mountvol` 取磁碟區 GUID,指向處一律為夾具內資料夾,以 `rmdirSync` 拆除〕;三入口〔`cleanFolder`、`rollupFiles`、`genDocsDist`〕各測指向他處與指向同層他項兩種配置;一般資料夾之「不列舉」以包裝 `fs.readdirSync` 計次;8.3 短名之實體資料夾以 `cmd` 之 `%~sI` 取短名〔磁碟區未產生短名者略過〕;掛載點型連結之判定(原 `isRedirectDir`,現經 `fsGetEntryKind`)各路徑形式、補判與取實際路徑／列舉失敗以替身 `fs.realpathSync.native`、`fs.readdirSync` 跨平台驗;2026-11-30 pt737c 變異 23 個〔連結判定 11、補判 9、名稱比對恢復去尾端字元 3〕全殺);runin 訊息見 `test/unit-buildCheck.test.mjs` 末 1 條;內附 wsemip 之契約見 `test/unit-wsemipContract.test.mjs` 22 條(2026-11-26 m667a 起:原 17 條〔此處以下所列〕＋同版守門 1 條＋getFiles 站點由 1 條擴為 5 條,見〈wsemip 站點全集與判準〉末段;假 `w` 驗 cleanFolderStrict 對兩種錯誤形狀之同判:暫時性重試/耗盡/不重試/字串錯誤 7 條;真 bundle 之 fsCleanFolder 4 條、fsCreateFolder 3 條、getFiles 1 條〔現為 5 條〕、pmSeries 與 isestr 2 條。其中「前置檢查(lstat)失敗不同步拋出」2 條於 1.9.16 之 bundle 紅、1.9.17 綠,為版本差異之判別證據;變異 4/4 被殺);內嵌 wpf 之契約見 `test/unit-wpfContract.test.mjs` 6 條(對新舊 wpf 皆綠之版本中立契約,變異 5/5 被殺)。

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

### R19 產製 API 之錯誤一律為 Error 物件並帶 `WPT_` 碼;清空失敗之訊息不引用 Node fs 之訊息

(2026-10-17 任務20261017051850 run01 新增;來源:w-pksupdate 主責 agent 建議書《建議w-package-tools修正》(2026-10-16);主控裁示 P1、P2。)

- **規則**:
  ①本套件於**建置期**自行拒絕或拋出之錯誤(產製 API:rollupFile、rollupCode、rollupWorkerCore、rollupWorker、rollupParfor、rollupFiles、rollupVueToHtml、extractHtml,含內部之 `rollupFileCore`;與 `cleanFolderStrict`),以及 rollupParfor 產物的**參數檢查**(`cb` 檢查,站點 27),一律為 `Error` 物件(有堆疊),`code` 為 `WPT_` 開頭之字串(下表),`message` 為固定訊息(下表;**2026-12-23 pt1494b 起站點 3、5～15、19～21、23 改寫為「`invalid <名稱>: must be <種類>`」且不回顯傳入之值**,V19、V20);不得以字串(或其他非 Error 值)reject 或 throw。**不含**worker 產物(outer/inner 模板)之執行期錯誤值(`worker is dead`、`worker has been terminated`、`worker exit, code[n]`、`worker messageerror`、`<描述> could not be cloned: …` 等,R3 契約且測試以字串文字斷言,見下〈刻意不套〉)。
  ②建立只經 `src/wptCommon.mjs` 之 `rejectWpt(code, msg)`(回傳 rejected promise)與 `wptError(code, msg)`(回傳 Error;堆疊自呼叫處起算);rollupParfor 模板內(產物自含,無法 import)就地建立同形狀之 Error。
  ③第三方錯誤(RollupError、fs 錯誤、`vm.Script` 之 SyntaxError、wsemip 回傳之錯誤)本即 Error 或由 wsemi 負責,原樣往外拋,不重包。
  ④**不引用 Node `fs` 錯誤之 `message` 與 `path`**:Windows 下 `fs.rmSync` 之錯誤訊息與 `err.path` 以系統 ANSI 碼頁編碼,路徑含非 ASCII(如「開源」)即為亂碼(實測 Node 24.19/Windows:`EPERM, Permission denied: \\?\<套件庫根>\¶}·½-JS-…`,`err.path` 含 U+FFFD),且 `fd` 常為相對路徑(`./dist`),使用者無從定位是哪個套件。`cleanFolderStrict` 之錯誤訊息改以已知之絕對路徑 `path.resolve(fd)`、`last.code`、`last.syscall` 與嘗試次數組成:`can not clean folder[<絕對路徑>]: code[<code>] syscall[<syscall>] attempts[<次數>]`(無 `syscall` 則省略該段;**無 `code` 之 Error**(非 fs 錯誤,如 wsemi 內部之 TypeError,其 message 不含 fs 路徑亂碼)為 `<name>: <message> attempts[<次數>]`);wsemip 以字串回報者(如目標為檔案之 `input path is not a folder`〔wsemip 1.9.80 起為 `invalid fd: must be a folder or not exist`〕,wsemi 自撰文字,無路徑)為 `can not clean folder[<絕對路徑>]: <字串>`;輸入檢查失敗(非字串、空字串、根目錄/cwd/上層、連結)沿用 `can not clean folder[<路徑>]: <原因>`,fd 為非空字串時括號內為絕對路徑,否則(非字串、空字串)為 `String(fd)`(無法轉字串者如無原型物件為 `[object Object]`);**前置 `lstat` 檢查遇非 ENOENT 之錯誤**(POSIX 下上層為檔案之 ENOTDIR、權限不足、路徑含 NUL)亦經同一函數包成 `code[<code>] syscall[lstat]`(不含嘗試次數,未曾呼叫 `w.fsCleanFolder`),不原樣拋出原始 fs 錯誤;`code` 恆為 `WPT_CLEAN_FOLDER`;`cause` 保留原錯誤。**根目錄/cwd/上層之比較於 win32 不分大小寫**(檔案系統不分大小寫:磁碟機代號 `c:` 與 `C:`、目錄名大小寫別名皆指同一目錄,字串相等不等於同一目錄;修前 `cleanFolder(process.cwd().toLowerCase())` 可通過保護而清空 cwd,2026-10-17 外審 sol1 實測)。
- **理由**:字串拒絕在下游普遍之 `.catch((err) => { console.log(err) })` 下只印單行,無堆疊亦無 `code`,離開碼 0;Error 物件印出時帶堆疊框,w-pksupdate 之 R15(`src/ectScripts.mjs` 之 `detectPrintedFailure`)可由結構特徵判為建置失敗,不必靠訊息字樣清單(該清單隨本套件新增訊息而過時,為其已知限制;堆疊 ≥ 2 框時成立,單框見下〈已知限制〉②)。(2026-10-17 時訊息文字不變,使 w-pksupdate 當時之固定字串清單在過渡期仍命中;2026-12-23 pt1494b 改寫部分訊息後,`opt.fpSrc is not file`、`opt.type need to set` 兩類字串不再出現,`invalid opt.` 起首者仍在,判定以堆疊框與 `WPT_` 碼為準。)對標:rollup、esbuild 之 build API 皆以 Error 物件 reject 並帶 `code`。
- **相容性**:呼叫端若以 `typeof err === 'string'`、`err.includes(...)`、`err === '…'` 判斷本套件之拒絕值會受影響;`console.log(err)` 仍含原訊息(多堆疊與 `code`);`String(err)` 多 `Error: ` 前綴;`err.message` 由 `undefined` 變為原訊息。全庫盤點(2026-10-17,自有套件庫各 repo 排除 node_modules/dist/docs/tmp,引用 `w-package-tools` 之 564 個檔案):`typeof err === 'string'`/`isestr(err)` 判斷 0 處、以訊息內容判斷 0 處(僅 w-component-vue 之測試以子程序輸出的子字串檢查 `opt.fpSrc is not file`、`has no default export`,不受影響),catch 處理器 53 個中 50 個只印出、3 個與本套件無關(w-syslog 測試夾具、w-vditor-vue 測試)。
- **已知限制**:①`console.log(err)` 於 Windows 路徑含非 ASCII 時,`cause`(可列舉)仍展開 Node 原錯誤,其 `message` 與 `path` 仍為亂碼(2026-11-26 m667a 起,內附 wsemip 1.9.80 之 `fsCleanFolder` 失敗所回之錯誤已為去除路徑之新建 Error〔`operation failed (code <code>)`,無 `path`/`syscall`〕,故 wsemip 清空失敗之 `cause` 不再亂碼;僅前置 `lstat` 失敗之 `cause` 仍為 Node 原錯誤,見 R18 末段);主訊息已無亂碼(依主控裁示 P2「`cause` 照舊保留」)。②`code` 為可列舉屬性,`util.inspect` 會在**最後一個堆疊框行尾加上 ` {`**,w-pksupdate R15 之 `RE_STACK_FRAME`(`$` 結尾)不匹配該行:堆疊 ≥ 2 框時前面各框仍匹配;**單框堆疊**(錯誤生於 API 函數 `await` 之後且呼叫端未 `await`,如 `rollupWorkerCore(…).catch(console.log)`,2026-10-17 外審 opus1/sol1 實測)堆疊判定落空,此時靠訊息不變之固定字串清單兜底——結構判定之完整需 w-pksupdate 側正規式容許行尾 ` {`(建議檔見該次報告)。③靜態守門只認字面值緊接 `Promise.reject(`/`throw`/`reject(` 之形狀,看不到以變數持字串之 `reject(msg)`/`throw s`(外審 opus1 變異 M19 存活);worker 模板之字串值屬〈刻意不套〉,新增產製 API 之錯誤一律走 `rejectWpt`/`wptError`。④`rollupFiles` 之 `fns` 無效(站點 29)為審計發現之間接站點:原由 wsemip 之 `pmSeries` 以字串 `rs is not an array or object`(wsemip 1.9.80 起為 `invalid rs: must be an array or an object`,仍不可達)拒絕且**已先清空 fdTar**,改於清空前以帶碼 Error 拒絕。
- **站點全集(字串 reject/throw)與判準**(2026-10-17 盤點 `src/*.mjs`、`gRollup*.mjs`、`bin/`、`toolg/`;`src/*.umd.js` 為 wsemi 產物不計;直接字串站點 27 處＋審計發現之間接站點 1 處(29),已全套):

| # | 站點 | 訊息 | code | 觸發與測試 |
|---|---|---|---|---|
| 1 | `rollupFileCore` fdTar 不可用 | `invalid opt.fdTar[<fdTar>]: not a folder and can not be created` | `WPT_INVALID_FDTAR` | fdTar 為檔案 |
| 2 | `rollupFileCore` fdSrc 非資料夾 | `invalid opt.fdSrc[<fdSrc>]: not a folder` | `WPT_INVALID_FDSRC` | 未給 fpSrc 而 fdSrc 為檔案 |
| 3 | `rollupFileCore` 之輸入檔 | 未給 `fn` 或非路徑字串:`invalid opt.fn: must be a non-empty string`;檔不存在:`invalid opt.fn: must be an existing file in opt.fdSrc` 或 `invalid opt.fpSrc: must be an existing file` | `WPT_INVALID_FPSRC` | 檔不存在者之絕對路徑另置於 `err.fpSrc`(結構欄位,V20⑥) |
| 4 | `rollupFileCore` 回傳模式多項輸出 | `return-code mode of rollupFile can not output multiple files: <檔名>` | `WPT_MULTI_OUTPUT` | 現行外掛組合不可達(R14 ③),以 src 副本注入使 `generate` 多回一項 |
| 5–8 | rollupCode、rollupWorker、rollupParfor、rollupWorkerCore 之 name | `invalid opt.name: must be a non-empty string` | `WPT_INVALID_NAME` | 未給 name |
| 9–11 | rollupWorker、rollupParfor、rollupWorkerCore 之 fpSrc | `invalid opt.fpSrc: must be an existing file` | `WPT_INVALID_FPSRC` | fpSrc 不存在 |
| 12–14 | 同上三者之 fpTar | `invalid opt.fpTar: must be a non-empty string` | `WPT_INVALID_FPTAR` | 未給 fpTar,或給了而無效(R33 嚴格鍵)(rollupWorkerCore 未給 bReturnCode) |
| 15 | rollupParfor 之 type | `invalid opt.type: must be 'function'` | `WPT_INVALID_TYPE` | type 為 `'object'` |
| 16–18 | rollupWorker、rollupParfor、rollupWorkerCore 之 iife × 非 browser(同 R9 ③) | `formatOut[iife] only supports runin[browser], but runin is [<runin>]` | `WPT_IIFE_RUNIN` | formatOut iife、runin nodejs |
| 19 | rollupWorkerCore funNames 非陣列 | `invalid opt.funNames: must be a non-empty array of non-empty strings` | `WPT_INVALID_FUNNAMES` | type object 未給 funNames |
| 20 | funNames 元素非字串 | `invalid opt.funNames[<索引>]: must be a non-empty string` | `WPT_INVALID_FUNNAMES` | funNames 含數字 |
| 21 | funNames 與回傳物件介面同名(R11) | `invalid opt.funNames[<索引>]: must not be a name reserved by the returned object(EventEmitter): …` | `WPT_FUNNAMES_RESERVED` | funNames 含 `emit` |
| 22 | evNames 用於不支援之模式(R12) | `opt.evNames only supports type[function] with execFunctionByInstance[false], but type is […] and execFunctionByInstance is […]` | `WPT_EVNAMES_UNSUPPORTED` | type object 給 evNames |
| 23 | evNames 元素非字串 | `invalid opt.evNames[<索引>]: must be a non-empty string` | `WPT_INVALID_EVNAMES` | 工廠模式 evNames 含數字 |
| 24 | type function 缺預設匯出(R12) | `module[<fn>] has no default export, type[function] requires a default export, exports[…]` | `WPT_NO_DEFAULT_EXPORT` | 只有具名匯出 |
| 25 | type object 無任何匯出(R12) | `module[<fn>] has no export, type[object] requires a default export or named exports` | `WPT_NO_EXPORT` | 無匯出之模組 |
| 26 | inner 建置期語法檢查(R12) | `inner of worker[<fn>] has syntax error: <原因>` | `WPT_INNER_SYNTAX` | 無自然輸入可觸發(rollup 已先驗語法),以注入 `vm.Script` 測 |
| 27 | rollupParfor 產物(`genParforCode` 模板)之 cb 檢查 | `cb is not a function, need to set opt.returnResult to true` | `WPT_PARFOR_NO_CB` | 以新產製之 parfor 產物呼叫(未給 cb 且 returnResult 非 true);**只影響新產製之產物**(同 R1) |
| 28 | `cleanFolderStrict`(原已為 Error,無碼) | 見 ④ | `WPT_CLEAN_FOLDER` | R18 之各清空失敗;前置 lstat 失敗(注入 ENOTDIR/EACCES/EPERM、路徑含 NUL);無原型物件;win32 大小寫別名 |
| 29 | `rollupFiles` 之 `fns` 無效(審計發現之間接站點;原由 wsemip 之 `pmSeries` 以字串 `rs is not an array or object` 拒絕,且已先清空 fdTar) | `invalid opt.fns: need a file name string or an array of file name strings` | `WPT_INVALID_FNS` | 未給 `fns`;須於清空前拒絕(fdTar 內既有檔不被動) |
| 30–32(2026-12-02 pt808,R27) | `rollupFileCore`、`rollupFiles`、`rollupCode` 之 `opt.replace` 無效(輸入參數之檢測機制 V19、V20) | `invalid opt.replace: must be an object of non-empty keys and string values`(固定,不含傳入之值) | `WPT_INVALID_REPLACE` | `test/unit-rollupReplace.test.mjs`(無效輸入 32 項 × 3 API,逐字相等訊息、`code`、`instanceof Error`、堆疊首框為各站所在檔、錯誤物件之檢視文字不含傳入之值);須於建立 fdTar、清空 fdTar、寫暫存檔之前拒絕(V17) |
| 33–39(2026-12-23 pt1494、pt1494b,R33) | 7 個公開入口之 `opt` 非一般物件或不可讀(`parfor`、`rollupVueToHtml` 視為未給);`fdTar`、`fpHtml` 給了而無效 | `invalid opt: must be a readable object`、`invalid opt.<鍵>: must be a non-empty string`(固定,不含傳入之值) | `WPT_INVALID_OPT`(`genDocs*` 為 `WPT_DOCS_INVALID_OPT`) | `test/unit-optCheck.test.mjs` |
| 40、41(2026-12-23 pt1494b) | `parfor` 之 `fpWorker`、`jobs`;`rollupCode` 之 `codeSrc` | `invalid fpWorker: must be a non-empty string or a URL object`、`invalid jobs: must be an array`、`invalid codeSrc: must be a string` | `WPT_INVALID_FPWORKER`、`WPT_INVALID_JOBS`、`WPT_INVALID_CODESRC`(新碼;原為原生 `TypeError` 或懸置) | 同上 |
| 42(同上) | `addVersion` 之版本非三段非負整數 | `invalid version: must be three non-negative integers separated by dots` | `WPT_INVALID_VERSION`(同步拋,不寫檔) | `test/unit-optCheck.test.mjs` |
| 43(同上) | `rollupWorkerCore` 之 inner 程式碼無法轉 base64 | `can not encode the worker code to base64: …` | `WPT_WORKER_ENCODE` | `test/unit-optCheck.test.mjs` |
| 45(2026-12-23 pt1494b) | `rollupVueToHtml` 之 `src`、`tar` | `invalid src: must be a non-empty string`、`invalid src: must be an existing file`(絕對路徑置於 `err.fpSrc`;先於清空輸出夾)、`invalid tar: must be a non-empty string`、`invalid tar: must be a path of an html file` | `WPT_INVALID_FPSRC`、`WPT_INVALID_FPTAR` | `test/unit-optCheck.test.mjs`;檔不存在者 `test/unit-buildError.test.mjs` |
| 46(同上) | `docsCommon.walk` 讀不到資料夾 | `can not read folder[<資料夾>] or its subfolders: code[<code>]` | 沿用 fs 碼,無碼者 `WPT_DOCS_READ` | `test/unit-genDocsDist.test.mjs` |
| 44(同上) | `docsCommon.copyFile` 複製失敗 | `can not copy file[<來源>] to [<目標>]: code[<code>]` | 沿用 fs 碼,無碼者 `WPT_DOCS_COPY` | `test/unit-genDocsDist.test.mjs` |

  **刻意不套**(已為 Error 物件,P1 範圍為字串拒絕,沿用): `src/rollupWorker.mjs` 之 `mergeCore` 內 `invalid runin[<runin>]`(runin 已於前正規化,不可達)、`genParforCode` 模板內 `pgs is not an effective array or object`(產物執行期)、inner 模板內 `function[<x>] is not a function in worker`(base64 內嵌於 worker)。無 `code`;日後若要統一另案處理。
  **刻意不套(待裁示)**:worker 產物(outer/inner 模板,亦內嵌於 parfor 產物)之**執行期錯誤值**——outer 之 `errDead` 初值 `worker is dead`、`invalid worker`、`worker has been terminated`(`rejectPendings`/`emitError`/死後呼叫)、`worker exit, code[n]`(`emitFatal`)、`worker messageerror`(兩端)、inner `sendMessage` 兜底之 `<描述> could not be cloned: <原因>`(經 `dataRecv.msg` 以字串 reject)等。它們是 R3 之執行期契約(訊息文字為契約的一部分,`test/rollupWorker.test.mjs` 以字串文字斷言),且以事件/`pm.reject(變數)` 形式傳出而非 `Promise.reject('…')` 字面值;改為 Error 即改變所有已產製、已發布 worker 產物之執行期行為(產物自含,僅新產製者生效),屬契約變更,未經裁示不動(外審 opus1 F1;其實測:parfor 產物中 core `process.exit(1)` → 呼叫端得字串 `worker exit, code[1]`,w-pksupdate 判定 null——該情境屬應用執行期,不在建置腳本的失敗偵測範圍)。若日後裁示統一,建議碼 `WPT_WORKER_DEAD`/`WPT_WORKER_TERMINATED`/`WPT_WORKER_EXIT`/`WPT_WORKER_CLONE`/`WPT_WORKER_MESSAGEERROR`,並同步改 R3 與其測試。
- **單一擁有者**:`src/wptCommon.mjs` 之 `wptError`、`rejectWpt`。新增錯誤一律經它並給 `WPT_` 碼,不得 `Promise.reject('…')`、`throw '…'`。
- **盤點指令**:見頂部表〈R19 字串拒絕〉與〈R19 單一擁有者〉。
- **測試**:`test/unit-rejectShape.test.mjs`(站點 1–27、29 逐站兩組斷言:鎖定組=仍 reject 且訊息逐字相同(站點 4、21 為完整比對,不以任意後綴放行)、形狀組=`instanceof Error`、`code`、堆疊首框為呼叫處、`util.inspect` 含堆疊框行與 code;站點 29 另斷言 fdTar 內既有檔不被清掉;站點 28 與 ④ 之訊息格式、亂碼路徑、前置 lstat 失敗、NUL 與無原型物件、win32 大小寫別名;靜態守門:`src` 無字串 reject/throw);`test/unit-wsemipContract.test.mjs`、`test/unit-cleanFolder.test.mjs` 之 `cleanFolderStrict` 訊息斷言隨 ④ 更新。

### R20 暫存檔清理失敗之留痕:一行警告,不印 Error 物件,不拋,不覆蓋建置之原始錯誤

(2026-10-17 任務20261017051850 run01 新增;主控裁示 P3;w-pksupdate 第 41 項 D8。)

- **規則**:
  ①產製 API 之暫存檔(`./temp-<id>-*`:rollupCode 之輸入檔;rollupWorker 之 `-nw`、`-ww`、`-mg`;rollupParfor 之 `-parforCore-src`、`-parforCore-tar.wk.umd`、`-parfor-src`)清理只經 `src/wptCommon.mjs` 之 `rmTempFile(fp)`(單一擁有者),置於各 API 之 `finally`(R9 ②;rollupCode 原用 `unlinkSync`,2026-10-17 起齊為 `rmSync force`)。
  ②`fs.rmSync(abs, { force: true })`(不存在不算失敗);**路徑於進入時即固定為 `path.resolve(fp)`**(各 API 傳入之暫存路徑為相對路徑,重試等待期間宿主若 `process.chdir()`,相對路徑會改指他處而刪錯檔或靜默略過,外審 sol1 實測);EBUSY、EPERM(Windows 下防毒掃描或索引服務暫時占用)重試 3 次(共 4 次嘗試)、間隔 100ms(非同步,不阻塞事件迴圈);其他錯誤碼(EIO、EACCES…)不重試。
  ③重試後仍失敗只 `console.log` **一行**警告:`warning: temp file[<絕對路徑>] was not removed: code[<code>] syscall[<syscall>]; the build result is not affected, please remove it manually`(`code` 缺則用 `name`;無 `syscall` 則省略該段;絕對路徑為 `path.resolve(fp)`,不引用 Node 的 `message`,見 R19 ④);**不得 `console.log(err)` 印出 Error 物件**——其堆疊框會被 w-pksupdate 之 R15(`detectPrintedFailure`)判為建置失敗,而此時建置實際已成功;**不拋錯**——不使成功之建置失敗,亦不覆蓋建置之原始錯誤(失敗時 reject 的仍是建置之真因)。
  ④警告行不含堆疊框行(`^\s+at .+:\d+:\d+`)、不含 R19 各訊息之字樣(`can not clean folder[`、`invalid opt.` 等)、不含 `RollupError`、不含 w-pksupdate `FATAL_WORDS` 之字樣(`rm指令失敗` 等中文固定字樣);核對作法:以 w-pksupdate 當版 `src/ectScripts.mjs` 之 `detectPrintedFailure(out, err)` 餵入警告行輸出須回傳 `null`、餵入修前 `console.log(err)` 之輸出須回傳堆疊判定(2026-10-17 實測見報告;唯讀參考,不入本 repo 測試以免耦合他 repo)。
- **已知限制**:警告行含**外來文字**——絕對路徑(cwd、檔名)與 rollupCode 之 `name`(暫存檔名含 name)由使用端決定;若其本身含 w-pksupdate 固定字串(如 `name: 'invalid opt.good'`、cwd 含 `rm指令失敗`),警告行會被該字串清單命中而誤判(外審 sol1 實測);「完整原樣路徑」與「整行絕無任意固定子字串」無法僅靠模板文字同時保證,須由下游偵測端處理(不處理:現實上屬病態命名)。
- **理由**:原 `console.log(err)` 於清理失敗(建置已成功)時印出整個 Error 物件(含堆疊框),被 w-pksupdate 之 R15 誤判為建置失敗而中止排程;但吞掉清理錯誤又使殘留檔無從察覺,故留一行含 `code` 與絕對路徑之警告。
- **站點全集與判準**:rollupCode(1 檔)、rollupWorker(3 檔)、rollupParfor(3 檔)之 `finally` 共 3 處呼叫點,已全套;rollupFile 恆不寫暫存檔(R14),rollupFiles/rollupVueToHtml/extractHtml 無暫存檔,不適用。
- **測試**:`test/unit-tempCleanup.test.mjs`(三個 API × 清理持續失敗/暫時失敗後成功/建置失敗兼清理失敗;注入 `fs.rmSync` 於暫存檔路徑拋 EPERM 並帶亂碼訊息,斷言:建置成功時仍 resolve 且產物存在、恰一行警告/檔、含絕對路徑與 code、不含亂碼訊息、無堆疊框、console 引數皆為字串;建置失敗時 reject 的是建置真因)；`rmTempFile` 之重試語意 7 條(第 4 次才成功、EPERM 亦重試、持續失敗恰 4 次、其他碼不重試、預設間隔 ≥90ms、等待期間事件迴圈可跑計時器、重試期間 `chdir` 不刪他處同名檔)。

### R21 範例頁自給自足:genDocsExams 產製 docs 之範例頁,不依賴 npm 之 CDN

(2026-11-01 任務20261101202155 wpt257 新增;使用者裁示:範例頁自給自足,README 改指 gh-pages。起因:自有套件 2026-10-28 起只發布至 Verdaccio,npmjs 停更,各套件 `toolg/gDocsExams.mjs`/`gDocExams.mjs` 所產之 `cdn.jsdelivr.net/npm/<名>@<現行版號>/dist/…` 於發布後 404。**2026-11-02 任務20261102100136 wpt268 改版**:使用者裁示「各自有套件的 dist,應該都放在自己 repo 內 docs/dist」「genDocsExams 改成:其他自有套件的引用一律改寫成對方的 gh-pages 網址」「撤掉 docs/libs/」〔規格 `自有套件之瀏覽器端取用與gh-pages` 規則 1、3〕:不再複製其他自有套件至 `docs/libs/`、移除複製 dist 之選項〔`fdLibs`、`fdNodeModules`、`bCopyDist`、`bDistMap`,原則 14 不留相容〕,dist 改由 R24 `genDocsDist` 負責。)

- **規則**:各套件 `toolg` 一律呼叫 `src/genDocsExams.mjs` 之 `genDocsExams(opt)`(同步,回傳 `{ name, examples, inplace, rewrites, keeps, warnings }` 並印主控台),不再自寫複製與取代:
  ①`opt.fdSrc`(預設 `./examples/`;給 `''`/`null` 表示無範例頁,只原地改寫 `fdTar` 既有頁面)遞迴複製到 `opt.fdTar`(預設 `./docs/examples/`);`opt.files` 可只複製指定檔(給了不遞迴 fdSrc,用於範例檔在專案根之 w-howler 類);只有副檔名在 `opt.extsText`(預設 `.html .htm .js .mjs .css`,不分大小寫)者讀成文字改寫,其餘與「無改寫之文字檔」皆**位元組原樣複製**(非 UTF-8 編碼之檔不被破壞);改寫者保留 BOM 與換行。
  ②**dist 不由本函數複製**(2026-11-02 wpt268 起;沿革:wpt257 預設複製→wpt257b 預設不複製並保留 `bCopyDist`/`bDistMap`→wpt268 一併移除):dist 由 R24 `genDocsDist`(`toolg/genDocsDist.mjs`,`script.txt` 於 `git add` 正上方、所有建置之後)複製到 `docs/dist/`,隨 `docs/` 提交與部署。`opt.fdDist`(預設 `./dist/`)僅用於判定範例檔之相對 dist 引用是否指向本套件之 dist、自身網址之 `/dist/…` 路徑是否有效、重疊檢查;`opt.fdTarDist`(預設 `./docs/dist/`)為 dist 在站台內之位置,用於計算改寫後之相對路徑與略過其內之檔,**不被寫入**。**本套件自身之 `../dist/…` 引用保持原字串**(站台上即 `docs/dist/`);僅當「原引用(相對於檔案目前位置)指向專案 `fdDist` 內之檔,而該位置在 fdTar 不再指向 fdTarDist 之同一檔」(如範例檔在專案根、引用 `dist/x.umd.js`,複製到 docs/examples 後失效;fdTar 內既有頁面之 `../../dist/x.umd.js`;或 fdTar 改在 docs 根)才改寫為指向 fdTarDist 之相對路徑,並計入 `rewrites`。引用之前一字元為 `[\w./:@~-]` 者(完整網址、`assets/dist/`、`vendor/…/dist/`)不是本套件 dist 之引用;解析後不在 fdDist 內者亦不動。**不驗證 dist 內有無被引用之檔**(與 dist 建置之先後無關;dist 不存在或為空由 R24 報錯)。
  ②之二**一併原地改寫 `fdTar` 內既有之文字檔**(`opt.bInplace`,預設 `true`):各套件在 `gDocsExams`/`gDocExams` 之前已有其他步驟把頁面寫進 `docs/examples/`(Vue 類之 `gDistApp` 產 `app.html`〔`app.umd.js` 為 bundle〕、`gExtractHtml` 產 `test-html/`),這些頁面內之自有套件網址規則同複製來之檔(③);副檔名限 `extsText`;本次由 fdSrc 複製覆蓋者已處理過不重複;`fdTarDist` 位於 fdTar 內時其內之檔略過;內容無變動不寫檔(保留 mtime);連結不跟進並警告;回傳 `inplace`(相對 fdTar,僅列有變動者)。因此本函數須在產製這些頁面之步驟之後執行(現行 Vue 類 `script.txt` 皆已如此,實測 w-leaflet-vue、w-aggrid-vue)。
  ③範例檔內指向其他自有套件(`wsemi`、`w-` 開頭小寫連字號名)之網址——`cdn.jsdelivr.net/npm`、`fastly.jsdelivr.net/npm`、`unpkg.com`,`https:`/`http:`/無協定,未釘版/`@latest`/`@x.y.z`/`@範圍`;**以及本套件擁有者(package.json 之 `repository`,小寫)之 gh-pages 網址 `https://<擁有者>.github.io/<名>/dist/…`**(gh-pages 網址之 `/dist/` 以外路徑〔`/examples/…`、`/global.html` 等導覽連結〕與 `/dist/` 資料夾本身不動、不警告;擁有者不明或他人之 github.io 不辨識)——**一律改寫為 `https://<擁有者>.github.io/<名>/dist/<檔>`**(主控 dspec〈自有套件之瀏覽器端取用與gh-pages〉規則 2、3:使用者 2026-11-02「引用其他自有套件一律改寫成對方的 gh-pages 網址」):擁有者取本套件 package.json 之 `repository`(自有套件皆同一擁有者);不釘版、一律 `https`;`?`、`#` 尾段與 `%` 編碼保留;**不複製其檔、不讀 `node_modules`,本機有無該套件皆然**(原 wpt257/wpt257b 之「就地化到 `docs/libs/`」撤除);已是此形態者原樣保留(不計 `rewrites`、不警告),`http:`/無協定形態之 gh-pages 網址正規化為 `https`。指向本套件自身(名稱取自 package.json 之 `name`,不寫死)者,路徑須以 `/dist/` 開頭,改指 fdTarDist 之同一檔(相對路徑)。`opt.keepCdn`(預設 `['w-demores']`,資源型、檔案大)內之套件保留原網址,計入 `keeps`,不警告;給 `[]` 則一般處理。
  ④第三方套件(`vue`、`lodash`、`@babel/polyfill`…)與外形相似者(`wsemi-extra`、`wsemi.js`、`w-x_y`、`wx-foo`、`@w-scope/w-x`、`Wsemi`、`gh/`、`raw.githubusercontent.com`、他主機)網址一律不動。
  ⑤**無法改寫不拋錯,保留原網址並列入 `warnings`**:⑤之一他自有套件之網址,擁有者不明(無 `repository`、非 GitHub)者,或路徑不是單純之 `/dist/<檔>`(`isSimpleDistPath`:以 `/dist/` 開頭、其後各段非空且非 `.`/`..`、解碼後無反斜線、原字串無 `%2F`;故 `/res/…`、`/dist/`、含 `..`/`.`/空段/反斜線/`%2F` 者皆是——gh-pages 站台只提供 `dist/`,`keepCdn` 內之套件優先不受此限);⑤之二網址含 `${…}`/`{{…}}`、網址無檔案路徑、`%` 無法解碼、自身網址路徑不在 `/dist/` 下或跳出 dist、連結(符號連結、junction)略過。(**不再有**「本機找不到」「dist 不存在/為空/引用之檔不在 dist」類警告。)
  ⑤之三主控台印出時,同類警告歸併:多頁各有一則(同網址、同原因)者印一列 `warning xN: <不含檔名之全文>`,單則印全文;回傳之 `warnings` 仍逐則完整(含檔名)。
  ⑥只增不刪:不清空任何目標資料夾(`docs` 由各專案之 `cleanFolder('docs')` 先清);不跟進連結;冪等(重跑內容與摘要皆同,來源不動)。
  ⑦錯誤一律為帶 `WPT_DOCS_` 碼之 Error 物件(R19),**且先於任何寫入**(`dspec/輸入參數之檢測機制.md` V17):`WPT_DOCS_INVALID_OPT`(opt 為非一般物件:字串、數字、布林、陣列、函數,2026-12-23 pt1494 起另含類別實例、`Map`、`Date`、不可讀者〔R33〕;訊息固定為 `invalid opt: must be an object`,不回顯值〔K9、V19〕;由與 R24 共用之 `readOpt` 拋出)、`WPT_DOCS_INVALID_PKG`(package.json 讀不到/非 JSON/無 name;訊息不引用 Node fs 之原訊息,見 R19 ④)、`WPT_DOCS_SRC_NOT_FOUND`(fdSrc 非空而不存在或非資料夾;`files` 內之檔不存在或跳出 fdSrc)、`WPT_DOCS_PATH_OVERLAP`(fdTar 等於或位於來源 fdDist/fdSrc 之內,不把產物寫進專案之 dist;`files` 給定時 fdSrc 不計;fdTarDist 不被寫入,不檢查)。
  ⑧**opt 之檢測依主控 dspec〈輸入參數之檢測機制〉(草案中已定之條款)**:opt 為 `undefined`/`null` 視為未給(V4);各鍵 `undefined`/`null` 取預設,給了而型別不符(字串鍵須非空字串、陣列鍵須為非空字串陣列、布林鍵須為布林、`fdSrc` 須為字串〔可空,`''` 表示無範例頁〕)者**視為未給、改用預設,不拋錯**(K3,使用者 2026-10-31);`opt.debug` 為 `true` 時於 `warnings` 說明 `invalid opt.<鍵>: must be <種類>, using default`(固定詞彙、不含傳入之值,K9)。已移除之鍵(`fdLibs`、`fdNodeModules`、`bCopyDist`、`bDistMap`)依 V7 視為未宣告之鍵而忽略(不警告;原則 14 不留相容、不提示改用)。`modifyReadme` 之 `fnRM`、`fnPks`(帶預設值之位置參數視同 opt 鍵,K2)亦同。(主控 process_review〈審查三要點〉(3)表內原載「opt 給錯值卻靜默回退(違 K3)」之相反舉例,主控已於 2026-11-01 更正,本套件之做法即 dspec 現行 K3);若日後裁定改為拋錯,僅需改 `src/docsCommon.mjs` 之 `readOpt`(R24 共用)與 `genDocsExams` 之 `fdSrc` 處理、`modifyReadme` 二處。
- **理由**:npm 停更後 `cdn.jsdelivr.net/npm/<名>@<版號>` 取不到新版(實測 w-fft@1.0.37 → 404);範例另以未釘版/`@latest` 取其他自有套件,得舊版。改為各套件自己的 gh-pages 提供 dist(R24),範例頁自身用同站相對路徑、引用他自有套件用其 gh-pages 網址,不再依賴任何自有套件之 npm 發布;不複製他套件之檔,使各套件 repo 內不再有他套件之副本(使用者 2026-11-02:各自有套件的 dist 應放在自己 repo 內 `docs/dist`)。
- **執行順序(給各套件 `script.txt`)**:與 dist 建置之先後無關,`script.txt` 不必調整;唯一次序要求是須在**把頁面寫進 `docs/examples/` 之步驟之後**(`gDistApp`、`gExtractHtml`;`cleanFolder` 之後),才能原地改寫這些頁面。
- **已知限制**:被引用之他套件 `dist` 檔是否存在於其 gh-pages **不驗證**(wpt268 起不再讀本機 `node_modules`;原 wpt257b 因「本機無檔」而警告之 `wsemi/dist/wsemi.umd.min.js` 〔wsemi 之 dist 只有 `wsemi.umd.js`〕現被靜默改寫為 `https://<擁有者>.github.io/wsemi/dist/wsemi.umd.min.js`,該檔在 gh-pages 不存在,執行期 404;出現於 w-leaflet-vue、w-maplibregl-vue、w-threejs-vue、w-flow-vue、w-trade-backtest 之 `toolg/gDistApp.mjs`、`gExtractHtml.mjs`,須由主控批次改原始檔為 `wsemi.umd.js`);他套件之網址不釘版,gh-pages 上恆為最新版(規格規則 5);jsDelivr 對 `.js` 自動產生之 `.min.js` 不模擬;`unpkg`/`jsDelivr` 之 `gh/`、`raw.githubusercontent.com` 形態不處理;原地改寫對非 UTF-8 且有網址命中之既有檔會以 UTF-8 寫回(其他位元組被取代),頁面皆為 UTF-8,不處理。
- **站點全集與判準**:自有套件網址之樣式只在 `src/ownPkg.mjs` 之 `newCdnUrlRegex()`(R21、R22 共用)、擁有者取得只在 `getRepoOwner(pks)`;genDocsExams 之網址處理只在 `rewriteText` 內 a(相對 dist 引用)、b(CDN 網址)兩段,文字檔來源有二(fdSrc 複製、fdTar 既有原地改寫),皆經同一 `rewriteText`;gh-pages 網址之組成只在 b 段「其他自有套件」分支一處(`ghPagesUrl`);走訪、複製、opt 讀取與 R24 共用 `src/docsCommon.mjs`(單一擁有者,見二)。
- **測試**:`test/unit-genDocsExams.test.mjs`(假套件於 `test/_tmp/genDocsExams/`,不碰真實專案;預設路徑以子行程於假套件資料夾呼叫、複製與位元組保真、dist 不複製〔含 dist 不存在〕、extsText、連結不跟進、冪等、9 種網址形式皆改寫為 gh-pages 網址且無 `docs/libs`、本機 `node_modules` 有無皆同、gh-pages 形態〔已是所要形態原樣、無協定/http 正規化、自身、導覽連結不動、他人 github.io/無 repository 不辨識、大小寫〕、多頁/尾段/CSS 與 mjs、版本與協定形式/查詢片段/編碼、非單純 `/dist/<檔>` 保留並警告、擁有者不明、keepCdn〔預設、指定、`[]`、優先〕、警告歸併、原地改寫〔7 案:規則同複製來之檔、覆蓋同名只處理一次、`bInplace:false`、相對 dist 引用以目前位置判定與 mtime、fdTarDist 略過、BOM/CRLF 與冪等、fdTar 不存在與連結〕、第三方與相似者、名稱取自 package.json、自身網址、路徑跳出、樣板變數與無路徑、%編碼、相對 dist 引用、無範例頁、摘要與主控台輸出〔無 dist/libs〕、opt 檢測〔含已移除之鍵被忽略〕、三種錯誤碼與檢測先於寫入)。真實專案實跑見任務報告。

### R23 部署工具 bin/gh-pages.mjs 只部署 -d 資料夾,不提供 dist

(2026-11-01 任務20261101202155 wpt257b 新增「部署時提供專案 `./dist/`」;**2026-11-02 任務20261102100136 wpt268 撤除**:使用者裁示「w-package-tools 內 gh-pages.mjs 職責僅發布,沒有要複製自己 dist 至 docs/dist/……請依循複製自己 examples 至 docs/examples 的方式去複製自己 dist 至 docs/dist/」〔規格 `自有套件之瀏覽器端取用與gh-pages` 規則 1:原載「由部署工具於 deploy 時提供 ./dist、不在建置時複製進 docs/dist/」不成立〕。dist 改由 R24 `genDocsDist` 於建置時複製進 `docs/dist/`,隨 `-d docs` 部署。)

- **解析**:各套件 `package.json` 之 `"deploy": "gh-pages -d docs"` 經 `node_modules/.bin/gh-pages` 解析到本套件 `package.json` 之 `bin["gh-pages"]` = `bin/gh-pages.mjs`(2026-11-01 盤點,`tmp/wpt257b/inventory.mjs`:127 個 package.json 中 121 個有 `deploy`〔120 為 `gh-pages -d docs`、本套件為 `node bin/gh-pages.mjs -d docs`〕,121 個之 `.bin/gh-pages` shim 皆指 `w-package-tools/bin/gh-pages.mjs`,0 個依賴或安裝第三方 `gh-pages`;無 `deploy` 者 6 個中 3 個為真套件〔w-pksbatch、w-pksupdate、w-demores,不部署 gh-pages〕、3 個為子資料夾之 package.json)。
- **規則**:`bin/gh-pages.mjs` 之職責僅部署 `-d <dir>`(預設 `docs`)資料夾之內容到 `gh-pages` 分支:`git clone --depth 1`→`git rm -rf .`→複製 `-d` 內容→寫 `.nojekyll`→commit→push。
  ①**不讀、不複製專案根 `./dist/`**;`--no-dist`、`--dist-map` 參數、`[gh-pages] 專案 dist: …` 說明行、連結警告、路徑衝突警告全部移除(原則 14 不留相容)。已移除之參數視為未知參數而忽略(未知參數本即忽略)。
  ②站台上之 `dist/` 即 `-d` 資料夾內之 `dist/`(R24 `genDocsDist` 之產物,含 `.map`),與 `-d` 內其他檔一併原樣部署。
  ③**不改既有參數與行為**:`-d <dir>`(預設 `docs`)、未知參數忽略、`-d` 不存在或為空即 `exit 1` 且不部署、`git clone --depth 1`→`git rm -rf .`→複製→push 之流程、`.nojekyll`、無變更不 commit、失敗清理暫存夾與 `exit 1`。
- **站點全集與判準**:`bin/gh-pages.mjs` 內無 `planProjDist`、`provideProjDist`、`--no-dist`、`--dist-map`(0 處,見頂部盤點表);部署內容＝`-d` 資料夾內容＋`.nojekyll`。
- **已知限制**:`-d .`(專案根)因暫存夾位於專案內而無窮遞迴,為修改前即有之限制,未處理;`copyRecursive` 以 `statSync` 複製 `-d` 內容,`-d` 內之連結會被跟進(修改前即有,本輪未動)。
- **測試**:`test/unit-ghPagesDeploy.test.mjs`(假專案為暫存夾內之本機 git 倉庫,origin 指向同夾內之本機 bare 倉庫,測試先斷言 origin 在暫存夾內;子行程實跑 bin,以 `git ls-tree`/`git show` 驗遠端 `gh-pages` 分支內容與位元;套件宣告、`docs/dist/`〔含子資料夾、二進位、`.map`〕原樣部署、專案根有 `./dist/` 而 `-d` 內無 `dist/` 時不提供、`-d` 內有 `dist/` 時不被專案根覆蓋且無衝突警告、已移除參數被忽略、`-d` 語意不變、`-d` 不存在或為空、`-d` 為 dist、再次部署與無變更、origin 失效)。對修前〔HEAD 之 bin〕跑同一測試檔:4 紅 6 綠(紅者為「不提供專案根 dist」之 4 案;綠者為行為本不變之案例)。

### R24 複製 dist 至 docs/dist:genDocsDist

(2026-11-02 任務20261102100136 wpt268 新增;使用者裁示:「依循複製自己 examples 至 docs/examples 的方式去複製自己 dist 至 docs/dist/」「w-package-tools 內新建 genDocsDist,遇到 dist 不存在就報錯,docs/dist/ 須含 .map 檔」「dist 為空亦報錯」〔使用者同意主控之建議〕。規格:`自有套件之瀏覽器端取用與gh-pages` 規則 1(各套件以自己的 gh-pages 提供 dist,網址 `https://<擁有者>.github.io/<套件名>/dist/<檔>`)、`自有套件之發布與建置腳本` 規則 3、4(`toolg/genDocsDist.mjs` 為一行呼叫,`script.txt` 插在 `git add .  -A` 正上方,所有建置列之後;D 型無 dist 者不設)。)

- **規則**:各有 dist 之自有套件的 `toolg/genDocsDist.mjs` 一行呼叫 `src/genDocsDist.mjs` 之 `genDocsDist(opt)`(同步,回傳 `{ files, nMap, warnings }`,並印一行摘要 `genDocsDist: dist N file(s) (.map M) -> <fdTar>; warnings K`,有警告者另逐行 `  warning: …`):
  ①預設把 `./dist/`(`opt.fdDist`,相對 cwd)全部檔案(含子資料夾、`.map`、二進位,位元組原樣)複製到 `./docs/dist/`(`opt.fdTar`);`files` 為相對 `fdTar` 之 posix 路徑,`nMap` 為其中 `.map`(副檔名不分大小寫)之個數;空資料夾不複製。
  ②複製前先清空目標(不存在則建立):經 `cleanFolder`(R18:失敗即拋 `WPT_CLEAN_FOLDER` 並重試、目標為連結或檔案即拒、清空時連結只移除連結本身)。
  ③**dist 不存在、不是資料夾,或其內無任何檔案(只有空資料夾、只有連結亦然)即拋錯**:`WPT_DOCS_DIST_NOT_FOUND`、`WPT_DOCS_DIST_EMPTY`,訊息 `dist folder[<絕對路徑>] not found, please build dist before this step` / `dist folder[<絕對路徑>] has no file, please build dist before this step`(不含使用端資料值);**先於清空與任何寫入**——發布流程因而中止,不會部署出空 dist 或過期之 dist。dist 內沒有 `.map` 不是錯(`nMap` 為 0)。
  ④目標與來源不得互相包含(含相同):目標在來源內〔會把產物寫進 dist〕、來源在目標內〔清空目標會刪掉來源〕皆拋 `WPT_DOCS_PATH_OVERLAP`(訊息 `opt.fdTar[…] must not be inside source folder[…]` / `source folder[…] must not be inside opt.fdTar[…]`);另以 wsemi 之 `fsRealPath` 解開連結後(路徑不存在時取最深已存在之上層再接回其餘段)再判定一次,任一方取不到實際位置即拋 `WPT_CLEAN_FOLDER`、不清空(2026-12-23 pt1494;原退回字面路徑續行),擋住「目標之上層或來源本身為指向對方內部之連結」。
  ⑤連結(符號連結、junction)不跟進:略過並列入 `warnings`(`symbolic link or junction[<路徑>] was skipped`),連結目標內容不被複製、不被更動。
  ⑥opt 檢測同 R21 ⑧(共用 `readOpt`):`undefined`/`null` 視為未給,非一般物件拋 `WPT_DOCS_INVALID_OPT`,各鍵型別不符視為未給改用預設(`fdDist`、`fdTar` 須非空字串,`bLog` 須布林),`opt.debug: true` 時說明於 `warnings`。
  ⑦重跑冪等(內容與摘要皆同);來源不動;`dist` 縮減後重跑,已移除之檔不殘留於目標(因先清空)。
- **理由**:dist 由各套件自己的 gh-pages 提供(規格規則 1),`docs/dist/` 隨 `docs/` 提交至 master 並經 `npm run deploy` 上 gh-pages;部署工具(R23)只負責部署。不存在或為空即報錯,使「上線一份空的/過期的 dist」成為發布中止而非靜默事故(w-package-tools 之 `cleanFolder` 於前段已清空 `dist/`,至 `genDocsDist` 才重建完成,故空 dist 代表建置失敗)。
- **站點全集與判準**:複製 dist 之邏輯只在 `src/genDocsDist.mjs`(`bin/gh-pages.mjs` 與 `genDocsExams` 皆不複製 dist);檔案走訪、複製、opt 讀取與 R21 共用 `src/docsCommon.mjs`(單一擁有者:`toPosix`、`isInside`、`walk`〔連結不跟進〕、`copyFile`、`readOpt`)。各套件 `toolg/genDocsDist.mjs` 之建議內容:`import genDocsDist from 'w-package-tools/src/genDocsDist.mjs'` ＋空行×2＋`genDocsDist()`(與 `toolg/gDocsExams.mjs` 同型)。
- **已知限制**:清空與複製不是原子操作:複製中途失敗(磁碟滿、檔案被占用)時 `docs/dist/` 只有部分檔案,錯誤為 `can not copy file[<來源>] to [<目標>]: code[<code>]`(2026-12-23 pt1494 起,與 `genDocsExams` 之複製同經 `docsCommon.copyFile`;`code` 沿用 fs 碼,無碼者為 `WPT_DOCS_COPY`),下次重跑會重新清空;`opt.fdDist` 本身為指向他處資料夾之連結時,內容照常複製(只有 dist **內**之連結不跟進);實際位置在 Windows 之大小寫/短檔名與 `path.resolve` 可能不同,兩者皆經 `path.relative` 比較(Windows 不分大小寫),短檔名(8.3)別名未另處理。
- **測試**:`test/unit-genDocsDist.test.mjs`(假套件於 `test/_tmp/genDocsDist/`,不碰真實專案;預設路徑以子行程於假套件資料夾呼叫、含子資料夾/二進位/`.map`〔含大寫副檔名〕全部複製且位元一致、只有 `.map` 的 dist、複製前先清空目標〔含舊子資料夾,目標之外不動〕、目標不存在則建立、冪等與 dist 縮減、`fdDist`/`fdTar` 可指定、連結不跟進、dist 不存在/為檔案/為空/只有空資料夾/只有連結皆拋錯且不動目標、重疊〔6 種字面路徑、目標上層為指向 dist 內之連結、來源為指向目標內之連結〕、目標本身為連結/檔案〔`WPT_CLEAN_FOLDER`〕、opt 檢測 11 鍵＋`undefined`/`null`＋非物件、摘要與主控台輸出)。

### R22 README 之瀏覽器用法改指 gh-pages:modifyReadme

(2026-11-01 任務20261101202155 wpt257 新增;同 R21 之起因與裁示。)

- **規則**:`src/modifyReadme.mjs` 之 `modifyReadme(fnRM, fnPks)`——**各套件現有之 `toolg/modifyReadme.mjs`(`import modifyReadme …; modifyReadme()`)不改即生效**:
  ①README 內指向自有套件(`wsemi`、`w-*`,含本套件與其他自有套件,同 R21 ③ 之主機與版號形式)且路徑為 `/dist/<檔>` 之 CDN 網址,改為 `https://<擁有者>.github.io/<套件名>/dist/<檔>`(`?`、`#` 尾段保留;擁有者於網址中以小寫表示);擁有者取自 package.json 之 `repository`(字串或 `{url}`;`https://github.com/o/r(.git)`、`git+https://…`、`git://…`、`ssh://git@github.com/o/r.git`、`git@github.com:o/r.git`、`github:o/r`、`o/r`),不寫死。
  ②徽章(`img.shields.io`、`www.jsdelivr.com/package/…`)、第三方套件、自有套件之非 `/dist/` 路徑(如 `w-demores` 之 `/res/…`)、`/dist/` 資料夾本身、外形相似者一律不動。
  ③原行為維持:其餘字樣 `<本套件名>@x.y.z` 換成 package.json 之現行版號(正規式未改)。
  ④取不到擁有者(無 `repository`、非 GitHub 主機):**不拋錯**,網址不改寫,`console.log` 一行 `warning: …` 並計入回傳之 `warnings`(僅當 README 確有對應網址時);版號替換照常。
  ⑤內容無變動時不寫檔(原為無條件寫檔);回傳 `{ changed, rewrites, warnings, api }`(原回傳 undefined,呼叫端皆忽略;`api` 為 2026-12-07 起之 API 標記區結果,見 R28)。
- **理由與依賴**:同 R21。README 之網址指向各套件 gh-pages 之 `dist/`,該 `dist/` 由 R24(`genDocsDist` 於建置時把 `./dist/` 複製到 `docs/dist/`,隨 `docs/` 部署)產生,故:有 dist 之套件須在 `script.txt` 於 `git add` 上方加入 `node toolg/genDocsDist.mjs`(wpt268 起;取代 wpt257b 之「R23 部署時提供」,亦取代 wpt257 所述之「13 套件新增只複製 dist 之 `toolg/gDocsExams.mjs`」);README 引用**其他**自有套件(例 w-serv-* 引用 w-conver-hapi 之 client)時,對方套件亦須已發布過含 `docs/dist/` 之版本。
- **站點全集與判準**:盤點 2026-11-01(主控任務 20261101202155 之 `scan/scanOwnCdn.json`):README 有 `/dist/` CDN 網址者 44 套件 50 處(48 自身釘版、2 他套件未釘版〔w-serv-broadcast、w-serv-webdata 引用 w-conver-hapi〕);其中 13 套件無 `toolg/gDocsExams.mjs`/`gDocExams.mjs`(w-comor-hapi、w-comor-mqtt、w-comor-socketio、w-websocket-client、w-comor-websocket、w-conver-hapi、w-conver-socketio、w-conver-ws、w-conver-ws-client-webworker、w-serv-broadcast、w-serv-webdata、w-runq-ws、w-serv-hapi),其 gh-pages `dist/` 由 R23 提供即可。README 內 `raw.githubusercontent.com` 形態(w-mousekey 等 11 處)非 CDN `/dist/`,本規則不處理。
- **測試**:`test/unit-modifyReadme.test.mjs`(11 種網址形式、Markdown/反引號/引號/同行多網址邊界、徽章與相似者不動、版號替換維持、無對應不寫檔〔mtime〕、CRLF 與 BOM 保留與冪等、8 種 repository 形式、4 種取不到擁有者、以未改之 `toolg/modifyReadme.mjs` 於假套件夾執行)。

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

### R26 路徑是否在基準夾內以分段判定,不以字串前綴判定

(2026-11-30 任務 pt737 新增;排程第 737 項。)

- **規則**:以 `path.relative(基準夾, 路徑)` 之結果判定時,跳出之判準為「恰為 `..`」或「以 `..` 加分隔字元起首」或「為絕對路徑」(他磁碟);不得以 `startsWith('..')` 判定(名稱以 `..` 起首之子項如 `..foo` 會被判為在外)。含基準夾本身之寬鬆語意另加相對路徑為空字串。由內附 wsemi 之 `isPathInside`(R-FS-INSIDE-01)供給,`docsCommon.isInside`(單一擁有者)以 `includeSelf: true` 轉接(2026-12-23 pt1494 起;原就地實作,2 萬組 0 差異,惟延伸長度路徑之子項由「不在內」變「在內」,較嚴)。
- **理由**:字面前綴判定下,目標或來源為 `..` 起首之子項時,重疊檢查放行:`genDocsDist` 清空目標會刪掉位於其內之來源。
- **站點全集與判準**:

| 站點 | 判準 |
|---|---|
| `src/docsCommon.mjs` `isInside` | 已套(wsemi `isPathInside`) |
| `src/genDocsDist.mjs` 目標在來源內、來源在目標內(各含字面與實際路徑兩呼叫) | 經 `isInside`,已套 |
| `src/genDocsExams.mjs` 目標在來源內、`opt.files` 在 `fdSrc` 內、dist 引用在 `fdDist` 內、原地改寫略過 `fdTarDist` 內之檔 | 經 `isInside`,已套 |
| `src/genDocsExams.mjs` `isOutside`、`relUrl`、`isSimpleDistPath` | 本即分段判定(posix 形式),不改 |
| `src/buildCheck.mjs` `cleanFolderStrict` 之 cwd 上層判定(`nCwd.startsWith(nAbs + path.sep)`) | 前綴含尾端分隔字元,等價於分段,不改;字串判不出之寫法(延伸長度路徑、網路分享等)由其後之 `isCwdOrAbove` 以 `dev`、`ino` 逐層比對(R18,2026-12-23 pt1494b) |
| `src/genDocsExams.mjs`、`src/modifyReadme.mjs` 之 `startsWith('/dist/')`、`startsWith(擁有者.github.io/)` | 網址路徑之前綴且含分隔字元,不改 |
| `src/readmeApi.mjs` `resolveImport`(追讀範圍:src 內之檔限 src、src 外之檔限套件根;補副檔名後限套件根)、`collectApi`(`files=` 所列檔限套件根;不存在之警告依是否在 src 分字句) | 經 `isInside`,已套(2026-12-07 wp981、wp981c,R28) |
| `src/readmeApi.mjs` `resolveImport` 之 `startsWith('./')`、`startsWith('../')` | 匯入指定字之前綴(分辨相對路徑與套件名),非路徑內外判定,不改 |

- **測試**:`test/unit-pathInside.test.mjs`(88:`isInside` 表列〔`..foo`、`..`、`../x`、基準夾本身、子項、絕對路徑在外、Windows 大小寫與另一磁碟〕,及上表 6 個呼叫點各一組表列,含「僅字面路徑在內」「僅實際路徑在內」之連結案;另一磁碟以本機不存在之磁碟代號驗)。2026-11-30 變異 21 個:20 殺、1 等價(拿掉 `r === ''` 子句,空字串本即滿足其後各條件)。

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

### R28 README 之 API 標記區:modifyReadme 依 src 之 JSDoc 產生公開 API 表

(2026-12-07 排程第 981 項 wp981 新增;主控之自有套件 README 格式規格〈API 標記區〉一節。同日 wp981b 依主控裁示加 `.vue` 元件,即 ③ 與 ⑨;同日 wp981c 依主控裁示把 `files=` 之範圍由 src 改為套件根,即 ③、④ 與 ⑨;同日 wp981d 依主控裁示加工廠函數之展開,即 ⑩。)

- **規則**:
  - ①README 無 `wpt:api:start`／`wpt:api:end` 標記行:不讀 src、README 之處理與 R22 逐位相同,回傳 `api: { files: [], count: 0 }`。
  - ②成對(兩行各自成一行、起始在前、各恰一個):兩行之間換為表格 `| 名稱 | 參數 | 說明 |`(前後各一空行;換行字元同起始標記行);表在 CDN 網址改寫與版號替換之前產生,表內之自有套件網址同受 R22 處理。
  - ③公開入口:未給 `files=` 時為 package.json 所在夾之 `src` 第一層、檔名不以 `_` 起首之 `.mjs` 與 `.vue`(字元碼排序;`.vue` 檔名為 `App` 後接非小寫字母者為示範頁,不算——`App.vue`、`AppZone*.vue` 等);起始標記帶 `files=`(逗號分隔、相對 src)時只讀所列檔、依所列順序(示範頁之排除不適用);所列路徑解析後(`..` 夾在中間、絕對路徑皆同)須在套件根(src 之上一層)內才讀,可在 src 之外(如 `../server/x.mjs`);`api.files` 與警告內之路徑相對 src。不存在、為資料夾、非 `.mjs`/`.js`/`.vue`、在套件根之外者略過該檔並警告(套件根之外者 `is outside the package`;不存在者 src 內稱 `not found in src`、src 外稱 `not found in the package`)。
  - ④`.mjs`/`.js` 入口之可列者為其匯出中帶 JSDoc 之函數與類別:預設匯出以函數名(匿名者以檔名)、具名匯出以匯出名;預設匯出為物件常值者列其函數成員為「檔名.鍵」(只一層,getter/setter 不列),具名匯出之物件為「匯出名.鍵」;經 import、`export … from`、`export * from` 之相對路徑(`.mjs`/`.js`)追讀,追讀範圍依**發出匯入之檔**:src 內之檔只追 src 內,src 外之檔(`files=` 指向之入口與由它追讀者)追套件根內(補副檔名後之檔亦須在套件根內);套件匯入、範圍外與其他類型之檔不追;`export * from` 依 ESM:本模組自行匯出之同名者遮蔽之、不轉出來源之 default;匯出值為呼叫結果等其他運算式者,JSDoc 帶 `@param`、`@returns`、`@function`、`@method` 等函數標籤才列一項(否則依 ⑩);常值、陣列不列;`@private`、`@ignore`、`@access private` 不列;`@file`、`@typedef`、`@callback` 區塊與 `/***` 橫幅不算函數之 JSDoc;同一定義只列最先出現者。
  - ⑤參數:`@param`(含 `@arg`、`@argument`)之名稱依序(含 `opt.xxx`,照原文,不去重),`[name]`、`[name=…]`、`{型別=}` 加中括號。說明:JSDoc 說明段第一個非空行(無則取 `@description`);去 `<br>` 與行尾反斜線,`{@link}` 轉為 Markdown;儲存格內之 `|` 前反斜線為偶數個者補一個跳脫、行內程式碼以外之 `<` 改 `&lt;`。
  - ⑥無可列項目:區內寫「無公開 API 說明」並警告。
  - ⑦標記不成對、重複、不自成一行、起始標記帶 `files=` 以外之屬性(含 `files=` 清單項帶空白、`=` 或引號者,如漏逗號):不改標記區、警告;圍欄程式碼區塊與行內程式碼內之標記字樣不算標記;圍欄之起始縮排不限(清單內之圍欄),結束圍欄之縮排至多比起始多 3 格。
  - ⑧只讀檔、靜態解析(`.mjs`/`.js` 以 acorn,`.vue` 以 vue-eslint-parser),不 import、不執行、不編譯被讀之檔;內容無變動不寫檔(R22 ⑤)。解析 `.vue` 不得用 `vue-template-compiler`:它載入時若所在專案之 `vue` 版本與自身不同即拋錯,會使 `modifyReadme` 於元件庫整支失敗。
  - ⑨`.vue` 入口(`files=` 所列或未給時取得者):
    - 每個元件一列;名稱=檔名去副檔名。
    - 參數=`@vue-prop` 之名稱,依出現順序、同名只列一次(含 `opt.xxx`,照原文);加中括號之判準為二者任一:`@vue-prop` 寫為可選(`[name]`、`[name=…]`、`{型別=}`),或元件 `props` 未把它宣告為必填(陣列寫法一律非必填;物件寫法僅字面 `required: true` 且無 `default` 者必填);`props` 內無此名或無法靜態判定(展開、匯入之變數)時只看寫法。
    - 說明=元件 JSDoc 第一行,有 `@vue-event` 時其後空一格附「事件:a、b」(同名只列一次,含 `*`)。元件 JSDoc=`export default`(或所匯出變數宣告)前之區塊;無者取選項物件之外第一個帶 `@vue-prop`/`@vue-event` 之區塊。其他位置帶該兩標籤之區塊(如方法上)只併名稱,不取說明。
    - 說明行、`@vue-prop`、`@vue-event` 皆無之元件:該列說明寫「無公開 API 說明」並警告;元件 JSDoc 帶 `@private`/`@ignore` 者不列。
    - 註冊檔(無 `<template>`,且預設匯出之 `install` 內以 `*.component(名, X)` 註冊匯入之綁定):不列本檔,改依註冊順序列所註冊之 `.vue` 元件(追讀範圍同 ④;註冊套件、範圍外或非 `.vue` 者不列;匯入之檔不存在時警告)。
  - ⑩工廠函數列其回傳物件之成員(2026-12-07 wp981d 主控裁示):
    - 甲、值為 `X()`(callee 為名稱,指向本模組宣告之函數或指向函數之變數;呼叫之引數不論)且其 JSDoc 不帶函數標籤:成員名「物件名.鍵」;預設匯出者(直接匯出呼叫或經變數)物件名為檔名,具名匯出為匯出名,為物件常值之成員者接在其鍵後(兩層,如 `WZip.mZip.zipFile`)。`X` 本身有無 JSDoc(含 `@private`)不論,呼叫處或所指變數上之 `@private` 照舊整個不列。
    - 乙、值為函數(宣告、函數運算式、箭頭)且**本身無 JSDoc**(宣告上與匯出語句上皆無):成員名「函數名().鍵」(匿名預設匯出以檔名),即使用端 `let x = 函數名(); x.鍵` 之寫法;有 JSDoc 者照 ④ 只列一項。
    - 「回傳物件」之判定:本體頂層恰一個 `return`(內層函數之 return 不計)或箭頭式主體;回傳值為物件常值,或本體頂層以物件常值宣告且未重新指派之變數(其後之屬性指派不計,只列常值成員)。多個 return、return 在區塊內、回傳呼叫或運算、回傳外層之變數、`async`、generator、callee 為匯入或成員運算式、IIFE、`new`、`await` 皆不展開。
    - 成員之解析依函數內之範圍:參數、解構、`var` 與本體頂層之宣告遮蔽外層同名者;內層工廠依其**宣告處**之範圍。成員照 ④ 之規則(取宣告處之 JSDoc、匯入者追讀、物件常值之成員不再展開);成員本身又是 甲、乙者接著展開(路徑即使用端寫得出者),展開中之函數再現(遞迴、互相遞迴)不再展開。
    - `export * from` 之遮蔽以名稱首段(去「()」)判定。
- **理由**:README 之 API 清單手寫易過時,由原始碼之 JSDoc 產生;只讀不執行,建置時不起被讀模組之副作用。src 第一層之 `.vue` 於元件庫幾乎全是示範頁(2026-12-07 盤點 19 個套件,元件本體在第一層者只有 2 個),故排除 `App` 起首者;元件庫之 `files=` 多指向只做註冊之外掛檔(14 個標記中 5 個),不追註冊即只得一列空話。
- **站點全集與判準**:`src/readmeApi.mjs` 之 `applyReadmeApi` 為單一入口,只被 `src/modifyReadme.mjs` 呼叫;警告一律併入 `modifyReadme` 回傳之 `warnings` 並印一行 `warning: …`。
- **盤點指令**:見頂部表 R28 列。
- **測試**:`test/unit-modifyReadmeApi.test.mjs`(見三);規格逐列於改前版皆紅。
- **已知限制**:見四之二。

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
  - ② bNodePolyfill(`src/rollupNodePolyfills.mjs`):原外掛以 baseDir '/' 算 `__dirname`、`__filename`,得建置機路徑(去磁碟代號、反斜線未跳脫而值毀損),其虛擬模組 id 為隨機字串並寫入 `.map` 之 sources。改為相對 cwd 之 posix 路徑(`JSON.stringify` 跳脫)、id 由相對路徑決定、不入 sources;`__filename` 沿用原外掛行為(值同 `__dirname`)。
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
- **測試**:`test/unit-buildPath.test.mjs`(16 案;以子程序於兩個不同名稱、層數之專案資料夾建置後比對,洩漏偵測器另有自檢)。
- **不在本規則內**:原始碼換行(CRLF、LF)不同之兩份 checkout 屬不同原始碼;原始碼與 `opt.replace` 之值自行寫入之路徑字面值照原樣進產物。

### R31 範例頁不帶動作檔(`actions`)

(2026-12-22 新增,使用者裁示。)

- **規則**:`parseVueCode` 只取 `tmp`、`data`、`mounted`、`computed`、`methods` 五段;`extractHtml` 只寫出 `opt.fpHtml` 一個檔。範例組件之 `data` 不放 `'actions'`,套件不設 `test-action/`。
- **理由**:`actions` 原為預先登載 e2e 動作供日後自動執行之用,從無程式讀取;e2e 現由各套件 `./test` 之 `e2e-*.test.mjs` 直接撰寫。
- **站點**:`src/parseVueCode.mjs`、`src/extractHtml.mjs`(已套);使用端為 14 個 vue2 套件之 `toolg/gExtractHtml.mjs`(同批移除)。
- **盤點指令**:見頂部表 R31。
- **測試**:`test/unit-parseVueCode.test.mjs`(4 案)。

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
- **測試**:`test/unit-externalInterop.test.mjs`(172 案):外部套件之形狀(純 ESM 之函數與類別、`module.exports = 函數`、`__esModule`＋`default`、`__esModule` 而無 `default`、函數另掛 `default`、帶 `__esModule` 之函數)× umd/cjs,於 Node `require` 產物後實際呼叫;各預設寫法、具名、命名空間、並列;同一外部並存預設匯入與被打包之 CommonJS `require`(字串、錨定與未錨定之正規式、帶 `g` 者;預設匯入未被使用者);相對與絕對路徑之外部(外部、引用處各在子夾);rollup＋commonjs 之使用端打包後靜態成員仍在;循環引用之延後取值;sourcemap 之列欄;未使用者移除;umd/iife 全域變數、amd;各產出 API;無預設匯入者逐位元組相同。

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

### R34 worker 產物之事件:監聽者拋錯不中斷其餘派發,亦不使宿主中止

(2026-12-23 排程第 1210 項 pt1494 新增。)

- **規則**:outer 模板發送事件一律經 `emitEv(name, msg)`,由內附 wsemi 之 `evEmit`(`src/wpf_evEmit.umd.js`,以文字內嵌於 outer,不經 `import`)逐一派發:某監聽者拋錯時其餘照收;其錯誤以 `{ fun: 'listener', name, msg, args }` 交 `error` 監聽者,無 `error` 監聽者時以 `console.error` 印一行安全摘要(不含拋出之訊息)。不直接寫 `ev.emit(…)`。監聽者回傳被拒之 promise 比照拋錯(自行處理該拒絕者 `error` 監聽者仍收到一次);`error` 監聽者自身拋錯只印一行,宿主不結束(要使行程失敗須於監聽者內自行結束行程);使用者覆寫 `emit` 者改為整次呼叫覆寫版,不逐一隔離(R11)。
- **以文字內嵌之理由**(2026-12-23 pt1494b):原以絕對路徑 `import` 內附檔,使用者之 `external` 為正規式(如 `/node_modules/`)時比中其安裝位置,產物即引用建置機之絕對路徑而不能載入。內嵌時以區域之 `module`、`exports` 與遮蔽 `define` 之函數包住,不讀寫宿主之全域。
- **理由**:eventemitter3 之 `emit` 於首個拋錯處中斷其餘監聽者,且本模板於 worker 之 message 回呼內發送,錯誤拋出即成宿主之未捕捉例外(nodejs 宿主因而結束)。
- **站點全集與判準**:`src/rollupWorkerCore.mjs` 之 `emitError`(`error` 事件)與 `recvMessage`(使用者事件)兩處,已套;inner 之事件經 `sendMessage` 送往 outer(不直接派發);使用者自行呼叫回傳物件之 `emit` 為 eventemitter3 之原行為(不套)。只影響新產製之產物(同 R1)。
- **代價**:每份 worker 產物內嵌一份 `wpf_evEmit.umd.js`(約 57 KB),`runin: 'both'` 為兩份(約 114 KB)。2026-12-23 全庫試建:獨立之 worker 產物增 57～117 KB(原大小之 8%～52%);把 worker 內嵌於主產物者依其數量增加。
- **盤點指令**:見頂部表 R34。
- **測試**:`test/unit-workerListener.test.mjs`(15 案:nodejs 三種 worker 模式與瀏覽器模擬;以安裝形態之副本驗 `external` 為 `/node_modules/`、`/evEmit/` 時產物不含本機路徑、可載入、可呼叫)。

## 二、已確立的單一擁有者

| 決定 | 擁有者 | 備註 |
|---|---|---|
| 自有套件網址之樣式與 GitHub 擁有者之取得(R21、R22) | `src/ownPkg.mjs` 之 `newCdnUrlRegex()`、`getRepoOwner(pks)` | genDocsExams 與 modifyReadme 共用;新增 CDN 主機/形態只改此處;內部用,不入 jsdoc |
| README API 標記區之辨識、公開函數之收集與表格產生(R28) | `src/readmeApi.mjs` 之 `applyReadmeApi` | 內部用(以 `//` 註解,不入 jsdoc);`modifyReadme` 只呼叫它 |
| 範例頁之產製(R21) | `src/genDocsExams.mjs` 之 `genDocsExams` | 各套件 `toolg` 只呼叫它,不自寫複製與取代;**不複製 dist、不複製他自有套件**(他自有套件一律改寫為其 gh-pages 網址) |
| 複製 `./dist/` 至 `./docs/dist/`(R24) | `src/genDocsDist.mjs` 之 `genDocsDist` | 各有 dist 之套件 `toolg/genDocsDist.mjs` 一行呼叫;dist 不存在或為空即拋錯;`bin/gh-pages.mjs` 與 `genDocsExams` 皆不複製 dist |
| 部署 `-d` 資料夾至 gh-pages(R23) | `bin/gh-pages.mjs` | 各套件 `package.json` 之 `"deploy": "gh-pages -d docs"` 解析至此 bin;**職責僅部署**,不提供 dist(`--no-dist`、`--dist-map` 已移除) |
| `genDocsExams`／`genDocsDist` 共用之走訪(連結不跟進)、複製、opt 讀取(R21、R24) | `src/docsCommon.mjs` 之 `toPosix`、`isInside`、`walk`、`copyFile`、`readOpt` | 內部用,不入 jsdoc;為內附 wsemi 函數之轉接(2026-12-23 pt1494 起,對照見 R18 末段);兩函數不各自再寫一份;`isInside` 為路徑在基準夾內之判定單一擁有者(R26) |
| lstat 為資料夾而實際位於他處(掛載點型目錄連結)之判定(R18) | 內附 wsemi 之 `fsGetEntryKind`(2026-12-23 pt1494 起;原就地之 `isRedirectDir` 已刪除) | 只供 `cleanFolderStrict`;判準之契約由 `unit-cleanFolder`、`unit-wsemipContract` 守 |
| `opt.replace` 之讀取與檢測(R27) | `src/wptCommon.mjs` 之 `readOptReplace`(常數 `KEY_NODE_ENV`、`MSG_INVALID_REPLACE`) | 內部用,不入 jsdoc;`rollupFile`、`rollupFiles`、`rollupCode` 三處呼叫,不各自再寫 |
| 公開入口 `opt` 之檢測與快照、寫入位置之判定與訊息(R33) | `src/wptCommon.mjs` 之 `snapOpt`、`isPathStr`、`msgOptPath`、`MSG_INVALID_OPT`(以 wsemi `getOptReader` 讀取) | 內部用,不入 jsdoc;9 個入口之第一步,不各自再寫;`genDocs*` 用 `docsCommon.readOpt` |
| 外部套件預設匯入之取值(R32) | `src/externalInterop.mjs` 之 `genExternalInterop` | 內部用,不入 jsdoc;由 `rollupFileCore` 取用其 `plugin` 與 `external` |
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
| 建置期檢查(引用、import.meta、worker inner、入口匯出形狀 R29) | `src/buildCheck.mjs` 之 `genBuildCheck`(onwarn 記錄、外掛於 renderChunk 依產物判定) | 新增可依產物判定之建置期錯誤一律在此,以 `this.error` 拋 RollupError 並給 pluginCode;依本套件之 rollup ^4.67.4 之外掛 API(2026-11-11 pt395 前為「只用 3.20 起即有之 API」) |
| vue 單檔元件之轉譯(R30) | `src/rollupVue.mjs` 之 `rollupVue` | 內部用;`rollupFile` 只呼叫它,不直接 `vue()` |
| Node 內建模組之 polyfill(R30) | `src/rollupNodePolyfills.mjs` 之 `rollupNodePolyfills` | 內部用;`rollupFile` 只呼叫它,不直接 `nodePolyfills()` |
| 清空資料夾 | `src/buildCheck.mjs` 之 `cleanFolderStrict` | cleanFolder 與 rollupFiles 皆經它;不得再直呼 `w.fsCleanFolder` |
| 瀏覽器 blob URL 之釋放 | outer `revokeUrlBlob`(nodejs 為空函數)＋inner 開頭自行 revoke | emitFatal、terminate 皆經它 |
| 產製 API 之暫存檔清理 | `src/wptCommon.mjs` 之 `rmTempFile`(R20),由各 API 之 finally 呼叫 | 不得 catch 主錯誤;失敗只留一行警告,不印 Error 物件、不拋 |
| 產製 API 之錯誤物件(`WPT_` 碼) | `src/wptCommon.mjs` 之 `wptError`、`rejectWpt`(R19) | 不得 `Promise.reject('字串')`、`throw '字串'`;新增錯誤一律給 `WPT_` 碼 |
| parfor 整批結束與 terminate | `src/parfor.mjs` 之 `finish` | 所有異常路徑皆經此 |
| outer/inner 模板 | `addOuterWebWorkerCode`/`addInnerWebWorkerCode` | 兩模板之同族註解須對稱處置 |
| runin both 合併 | `src/rollupWorker.mjs` 之 mergeBoth | |
| 宿主隔離之量測 | `test/tools/hostProbe.mjs` | 兩測試檔共用,勿另寫近似實作;子程序之啟動經 `test/tools/childRun.mjs` |
| 乾淨子程序(宿主能否自行退出、輸出通道、cwd 副作用、execArgv) | `test/tools/childRun.mjs`(opt.cwd、opt.execArgv) | CommonJS `-e`;逾時以 timedOut 回報 |
| 攔截 worker_threads.Worker(建立失敗、取得實體、等待結束) | `test/tools/workerCtor.mjs` 之 withCtorFail、withCtorSpy、waitExit | 勿於測試檔內另寫 |
| 瀏覽器端之模擬 | `test/tools/browserSim.mjs` | vm 頁面＋worker 兩 context;記錄 URL 建立/撤銷與 terminate |
| worker 作用域、匯出、選項之 fixture | `test/tools/workerFx.mjs` | unit 與 e2e 共用;格號 S## 對應 R7、R11–R13 |
| 真瀏覽器 | `test/e2e-workerBrowser.test.mjs`(Playwright,devDependency) | 見六 |

## 三、測試須有哪些(由規格產出)

| 項目 | 說明 | 流程/護欄 | 檔案 |
|---|---|---|---|
| 外部套件之預設匯入(R32;2026-12-23 pt1494) | 各形狀 × umd/cjs 實際呼叫;各匯入寫法;同一外部並存預設匯入與被打包之 CommonJS `require`;相對與絕對路徑之外部;使用端再打包後之靜態成員;循環引用;sourcemap;全域變數用法;各產出 API;無預設匯入者逐位元組不變 | 夾具套件建於 `test/_tmp/`,不連網;產物於乾淨子程序載入 | `test/unit-externalInterop.test.mjs` |
| 公開入口之 opt、null 取預設、版本字串(R33;2026-12-23 pt1494) | 11 入口 × 無效 opt;一般物件與無原型物件;每鍵只取一次、不讀繼承者、不改寫呼叫端;`extractHtml` 14 鍵、`rollupVueToHtml` 6 鍵給 `null`;`addVersion` 有效與無效版本 | 無效者斷言固定訊息、碼、輸出夾內既有檔不動;9 個嚴格鍵 × 12 種無效值於子行程之沙箱實跑(pt1494b);`rollupVueToHtml` 之建立、清空位置以替身記錄,不動磁碟根;`parfor`、`rollupCode`、`rollupFile` 之必須參數 | `test/unit-optCheck.test.mjs` |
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
| 結構化複製失敗(R3 ⑥⑦) | worker 送出之回傳值、reject 值、事件內容(路徑內/外)、初始化錯誤;宿主送出之呼叫引數、工廠初始化引數 | 須先紅:回傳/reject 值斷言新訊息前綴與下一呼叫可用(修前已以空訊息 Error reject);事件須於呼叫路徑外(計時器)emit 才測得到崩潰;引數案以 withCtorSpy＋waitExit 驗該 worker 被終止,持久實體以 terminate 後未處理 rejection 數為 0 驗不殘留 pending | `test/rollupWorker.test.mjs`、`test-code-in/gWorker9_FunClone.mjs`(工廠)、`test-code-in/gWorker8_FunCrash.mjs`(`retfn`) |
| 產製 API 錯誤回報(R9) | 七個產製 API 失敗皆 reject;iife × nodejs/both reject | 缺漏模組以**相對路徑**引用;暫存資料夾 `test/_tmp/buildError`、`test/_tmp/buildIife`;攔截 console 斷言無 ENOENT;斷言 cwd 無 temp-* 殘留 | `test/unit-buildError.test.mjs` |
| 引用類建置期檢查(R16) | 裸名/子路徑/動態/不存在之 `node:` × 入口(rollupFile、rollupFiles、rollupCode、rollupWorkerCore、rollupWorker);內建豁免;external 全名/RegExp;tree-shaking 移除與受守衛之選用相依不擋;iife、瀏覽器+bNodePolyfill 之內建;動態 require 樁(未受守衛 reject、try 內只警告、typeof 不計);瀏覽器 inner 之外部引用與 free require | 每案先刪目標後建置,失敗時斷言 `exists === false`;錯誤碼以 `e.pluginCode \|\| e.code` 斷言;resolve 者載入產物呼叫斷言值(端到端);fixture 與假套件(`node_modules/fakelib-se`,sideEffects:false)落 `test/_tmp/buildCheck/`;產物名須為合法識別子(iife 之全域名) | `test/unit-buildCheck.test.mjs` |
| import.meta 類建置期檢查(R17) | 頂層各宣告形式(rollup 4 改名者照常、`location` reject)、跨模組、頂層區塊/for/箭頭參數、函數參數(含 `location`)、區域、catch 參數 × umd/cjs;genBuildCheck 同輸入只改輸出綁定之對照;被打包 commonjs 相依之頂層 var;非 url 屬性未受守衛、別名、解構、計算屬性、寫入 × umd/cjs/iife;對照(cjs 頂層、只 `__dirname`、改名、document/URL、未使用之宣告、class static block、受守衛、死碼);worker inner(url reject、只判斷存在之守衛照常) | resolve 者載入產物斷言取得之位置為產物所在資料夾或 `pathToFileURL(產物)`;class static block 一格守 eslint-scope 版本(5.1.1 會誤判) | `test/unit-buildCheck.test.mjs` |
| 產物不含建置機路徑、可重現(R30;2026-12-17 pt1277) | 兩個名稱與層數皆異之專案資料夾各建 9 列(vue 之 umd 壓縮與否、es、`<style module>`、同名元件、外部樣式元件、bNodePolyfill):產物與 `.map` 不含建置機路徑之任何寫法(斜線、反斜線、跳脫、去磁碟代號、任何磁碟代號起頭);兩夾逐位元組相同;scoped 選擇器＝元件與子元件之 `_scopeId`(以假 `document` 載入 umd 並建立元件)、跨資料夾相同;同名異碼、sfc 同而外部樣式異者 id 相異且樣式皆注入;類名與 `$style` 一致;`__dirname` 為相對路徑、虛擬模組不入 sources;ssr 之 render 碼 id 一致;跨根之 sources 只留檔名(win32) | 子程序以專案夾為 cwd 建置(不在 mocha 行程內 chdir);偵測器以正例自檢後才採信空結果;夾具落 `test/_tmp/buildPath/` 由 `after` 刪除 | `test/unit-buildPath.test.mjs` |
| 匯出形狀類建置期檢查(R29) | 混用 6 形(`export const`、`as default`、`export *` 本地與外部、`export * as`、轉出 default)× umd/cjs/iife × 寫檔(不產出)與回傳模式;訊息之入口名、具名清單(不含 default)、format、改法;bMinify、amd、commonjs;`.vue` 混用;es/esm 照常且匯出可用;只有 default/只有具名/只有 `export *`/無匯出/CommonJS 照常且形狀如原;`.vue` 只有 default 與無 `<script>` 照常(轉譯器之 `export *` 虛擬模組不算具名);`rollupFiles`、`rollupCode`;worker inner 除外且產物可用 | 夾具寫於 `test/_tmp/mixedExports/`,`after` 清除;回傳程式碼以 `vm` 模擬 CommonJS 與 iife 載入比形狀;錯誤碼以 `e.pluginCode \|\| e.code` 斷言 | `test/unit-mixedExports.test.mjs` |
| 拒絕值形狀(R19) | 27 個字串拒絕站點(＋間接站點 29)逐站改為帶碼 Error(`instanceof Error`、`code`、訊息與 R19 站點表逐字相同、堆疊含呼叫處框);`cleanFolderStrict` 訊息格式(絕對路徑、code、syscall、attempts,不含 Node 之 `message`)與 Windows 非 ASCII 路徑下不含亂碼;靜態守門(`src` 無字串 reject/throw) | 站點 4(不可達)以 `src` 副本注入使 `generate` 多回一項;站點 26 以注入 `vm.Script`;站點 27 以新產製之 parfor 產物呼叫;訊息以逐字相等斷言;亂碼路徑以子程序 cwd 占用製造(Windows;POSIX 以假 `w` 斷言格式);fixture 落 `test/_tmp/rejectShape/` 由測試自刪 | `test/unit-rejectShape.test.mjs` |
| 暫存檔清理失敗之留痕(R20) | 三個 API × 清理持續失敗(一行警告/檔、含絕對路徑與 code、無亂碼訊息、無堆疊框、不印 Error 物件、建置結果不變)/暫時失敗重試後成功(無警告)/建置失敗兼清理失敗(reject 真因、警告照留) | 注入 `fs.rmSync` 於暫存檔路徑拋 EPERM(帶亂碼訊息)並還原於 finally;攔截 `console.log` 逐引數檢查型別;`mocha --no-parallel` 下不互相干擾 | `test/unit-tempCleanup.test.mjs` |
| 清空失敗即錯誤(R18) | 工作目錄及其上層之 8 種寫法(pt1494b;沙箱前後皆有兄弟項)、不存在可建立、目標為檔案、上層為檔案、未給、根目錄/cwd/上層、目標為連結、懸空 junction、被占用(持續→拋、中途釋放→成功)、並發清空、裸呼叫腳本離開碼、rollupFiles(為檔案、被占用) | 被占用以子程序之工作目錄製造(Windows;POSIX skip);中途釋放由子程序自行結束(同步重試期間本行程計時器不觸發);並發以 3 子程序清 2,500 檔 | `test/unit-cleanFolder.test.mjs` |
| 瀏覽器端(R3、R9、R10) | iife × browser 可用;無法複製不懸置;blob URL 於各路徑撤銷;執行期錯誤主動終止 | vm 模擬(`test/tools/browserSim.mjs`),撤銷記錄撤銷者(page/worker),載入前撤銷視為載入失敗 | `test/rollupWorker.test.mjs`、`test/rollupParfor.test.mjs` |
| 診斷輸出通道(R2) | monitor 走 stderr | 乾淨子程序,崩潰後稍候 500ms(worker stdio 非同步轉送) | `test/rollupWorker.test.mjs` |
| 產物須確實產出 | 建置失敗時不覆寫目標檔 | 產製前先刪目標檔,產後斷言存在且非空 | 各 before |
| worker 失敗 settle(R3) | 崩潰、exit(0)、exit(5)、死後呼叫 | settle 4 秒內須有結果 | `test/rollupWorker.test.mjs` |
| async cb(R4) | 見 R4 | | `test/rollupParfor.test.mjs` |
| 發布前閘門(模板變更時) | 下游全部 worker 產製(2026-10-13 為 10 處:w-pubsub 2、w-json-stream、w-cluster、w-gis、w-conver-hapi 3、w-component-vue 2 之 rollupWorkerCore 直呼)以新 src 重產,Node 與真 Chromium 之呼叫結果與修前逐項相同 | 他 repo 唯讀,參數照抄其 toolg,產物落 `./tmp/`;w-pubsub 須起 server(埠 8700–8749 內)、子程序 NODE_PATH 指其 node_modules;未壓縮產物含隨機暫存名,逐位元組比對前正規化 `temp[A-Za-z0-9]{20,}` | 臨時腳本(不入版控;作法見 `sgud/exp/experience.md` 十六) |
| babel 轉譯隔離(R25) | 使用端設定 10 種(含 browserslist 兩檔並存、`BROWSERSLIST` 無效)不影響產物;id 篩選表同 plugin-babel 6.1.0;保留 ES 模組語法;caller 逐鍵同 6.1.0;sourcemap 行對應;使用端根目錄有 Babel 7 時仍用本套件之 core、preset-env、transform-runtime(計數呼叫) | 乾淨子程序以假使用端資料夾為 cwd;以「函數本體是否被重印」判定是否經 babel(頂層 `let` 會被 rollup 補分號,不可作觀察點);假 Babel 7 被載入即拋錯;本套件之 Babel 8 以轉接模組巢狀安裝;修前紅燈須於 HEAD 副本(Babel 7 之 node_modules)跑,因本 repo 之 node_modules 已換 Babel 8 | `test/unit-rollupBabel.test.mjs` |
| README API 標記區(R28) | 無標記(逐位不變、不讀 src);圍欄與行內程式碼內之標記字樣(結束圍欄縮排、資訊字串含反引號);成對(預設/具名匯出、物件成員、轉出追讀、`export * from` 之遮蔽與不轉出 default、循環、參數與說明、跳脫、CRLF/BOM、與網址改寫併用);`files=`(所列順序、不存在、資料夾、套件根外〔含 `..` 夾在中間、同前綴之相鄰資料夾、絕對路徑〕、src 外而套件根內之入口及其追讀範圍、非 `.mjs`/`.js`/`.vue`、空;符號連結未測——範圍判定依字面路徑,不解析連結);公開入口(`_` 起首、子資料夾、示範頁、非 `.mjs`/`.vue`);無可用 JSDoc(含無 src、解析失敗);標記不合格 16 形;無變動不寫檔(mtime);`.vue` 元件(`props` 物件與陣列寫法、中括號判準、事件、有無 JSDoc、`@private`、各種匯出寫法、`<script setup>`、CRLF/BOM、解析失敗、註冊檔);工廠函數(⑩:甲/乙各匯出寫法、有 JSDoc 之負對照、回傳變數之各寫法、不展開之 23 形、函數內遮蔽、宣告處範圍、巢狀與遞迴、`export * from` 遮蔽) | `test/_tmp/modifyReadmeApi/` 內以假套件夾(README、package.json、src/)比對整份 README 與回傳值;「不執行」以載入即寫檔並拋錯之模組驗 | `test/unit-modifyReadmeApi.test.mjs` |
| 相依升版之下游等價(R25 類) | 改相依或建置設定時,下游套件之建置列產物與改前逐位元組相同 | 下游以 `git ls-files` 自工作樹逐位元組建副本(不用 `git archive`)、`npm ci --min-release-age=0`、先跑改前基準並快照、再 `npm i -D <tgz>`;同路徑之改前基準與改後比(含路徑相依之 `data-v-*` 雜湊與內嵌絕對路徑者,對正式 repo 只能正規化後比);跑全套、lint 對照 | 臨時腳本(作法見 `sgud/exp/experience.md` 二十四) |

**紅燈之跑法**:新測試須先證其能分辨修前與修後。src 已改者**不用 stash/checkout**:以 `git show HEAD:src/<檔>` 把 `git ls-files src` 全部取出至 `./tmp/<案名>/head/src`,把工作區之 `test`、`test-code-in`、`test-code-out-cp`、`package.json` 複製至該副本根目錄,以副本為 cwd 跑 mocha(測試以 `../src` 引用副本之 src;node_modules 由上層解析)——各測試檔以 `path.resolve('./src/…')` 取模組者亦因 cwd 而指向副本。改碼前之紅燈若會遺留存活 worker(懸置之持久實體、懸置之 parfor),以 `mocha --exit` 跑,否則 mocha 不結束;綠燈則不加 `--exit` 跑一次,能自行結束即證明無遺留。**測試行程執行中(含啟動載入之數十秒)不得改任何受測檔案**(2026-10-13 曾因此載入半改之模板而產出壞產物)。

## 四、已知缺陷與限制(未修)

### 四之一、缺陷(待討論)

原列六項(吞建置錯誤與 iife、inner 回傳值不可複製、呼叫引數不可複製、parfor worker 端反序列化失敗、blob URL 未 revoke、monitor 走 stdout)已於 2026-10-13 修畢,見 R2、R3 ⑥⑦、R8、R9、R10 與五;其後列之「rollupFile 回傳模式遺留 `temp-<id>.map`」與「inner 與使用者 bundle 共用 CJS 頂層作用域」已於 2026-10-13 run02 修畢,見 R14、R7(原敘述「terser 對 CJS 預設不改頂層名稱」有誤:terser 之 cjs 為 `toplevel:true`,但 keepFnames、直接 eval、mangleReserved 時保留頂層名稱,見 R7 理由)。

| 缺陷 | 位置 | 建議分類 |
|---|---|---|
| w-pksupdate 之 ectScripts 原忽略 exit code、只搜 `[RollupError]`,非 RollupError 類之產製失敗(字串 reject、fs 錯誤)偵測不到 | 他 repo:w-pksupdate `src/ectScripts.mjs`(當版 `detectPrintedFailure`,其 R15 以堆疊框與固定字串判定) | 本套件側已於 2026-10-17 改字串 reject 為帶碼 Error 並使清理失敗不印 Error 物件(R19、R20);其餘屬該 repo |
| (已修,2026-10-17 run01)rollupCode 之輸入暫存檔清理以 `unlinkSync` 並印出 Error 物件,與 R9 ② 之 `rmSync force` 寫法不一致 | 原 `src/rollupCode.mjs:138-148` | 已齊為 `rmTempFile`(R20) |
| rollupFile 未呼叫 `bundle.close()` | `src/rollupFile.mjs` 之 generate/write 後 | 已知不修(全 src 無 closeBundle 外掛,現無後果;依 Rollup 文件應呼叫) |
| (2026-11-11 pt395 外審 terra F1)**壓縮後墊片被改綁**:預設參數使用 `import.meta.url`、函數本體另以 `var` 宣告 `__filename`(umd 另 `location`)時,未壓縮產物正確且 R17② 正確放行(預設參數之作用域看不到本體之 `var`),terser 卻把預設參數內之全域參照改名為本體宣告之短名,產物載入呼叫即 `ReferenceError`;建置期檢查在 terser 之前,看不到 | terser(5.16.8、5.46.1、5.51.2 皆重現,`tmp` 實測;rollup 3.30.0 亦然,非本輪引入);`src/rollupFile.mjs:385`(檢查外掛)、`:393`(terser 在其後) | 待裁示:於 terser 之後加「墊片之全域參照未被改綁」之完整性檢查(與下一列之錨點收緊同輪),或接受為第三方限制。自有套件原始碼中預設參數使用 `import.meta.url` 者 0 處(2026-11-11 全庫 `src` 搜尋) |
| (2026-11-11 pt395 外審 terra F3)**墊片錨點過寬**:`findShimRanges` 把任何 `.pathToFileURL(__filename)` 呼叫當墊片(未確認為 rollup 之 `require('u' + 'rl')` 形),使用者自己之此類呼叫位於參數 `__filename` 之函數內即被誤擋;又只要找到 1 個錨點即不觸發 `WPT_IMPORT_META_SHIM_UNKNOWN`,真墊片改形而另有使用者呼叫時 fail-closed 失效 | `src/buildCheck.mjs:250-267`、`:500-503`;rollup 3.30.0 與 4.67.4 皆然 | 待裁示(與上一列同輪):錨點限 rollup 之墊片形並逐處核對。自有套件原始碼中 `pathToFileURL(__filename)` 只出現於註解(2026-11-11 全庫 `src` 搜尋) |

### 四之二、設計限制(文件化,不修)

| 限制 | 說明 |
|---|---|
| 宿主不得以 `--input-type=module` 啟動 | inner 以 `new Worker(code, { eval: true })` 執行,eval 字串預設以 CommonJS 解析,inner 依此設計使用 `require`(`src/rollupWorkerCore.mjs:73-79` 註解)。eval 字串之格式**與 package.json 之 type 無關,僅由 `--input-type` 決定**(2026-10-13 實測:cwd 在 `type:"module"` 目錄時 eval worker 內 `typeof require` 仍為 function;宿主帶 `--input-type=module` 時 worker 拋 `require is not defined in ES module scope`)。worker 預設繼承宿主 execArgv,故該啟動方式不支援(使用者 2026-10-13 裁示屬非設計之支援範圍) |
| messageerror 整批 reject(R3 ⑤) | 無法得知失敗訊息屬哪個呼叫,持久與工廠模式同時進行中之其他呼叫一併 reject(可能其實已成功,含副作用者會被誤報失敗),其後到之回傳略過;序號法可精確歸屬但不實作(理由見 R3 ⑤) |
| parfor 之 worker entry 未實作協定第 6 條 | job 於 worker 端反序列化失敗時整批懸置(主程序無從得知);實作者整批 fail-fast |
| 無法複製之事件內容改發 error 事件 | 原事件不送達;呼叫端未監聽 error 時(eventemitter3 不拋)該說明亦遺失 |
| worker 內使用者程式碼註冊 `process.on('uncaughtException')`,或瀏覽器 `error` 事件呼叫 `preventDefault`(S50) | 錯誤不會使 worker 結束,外層收不到 error/exit,呼叫懸置(nodejs、真 Chromium 實測)。inner 依 R2 刻意不註冊吞噬型監聽,outer 無逾時;JSDoc 載明 |
| 瀏覽器 worker 內以 `self.close()` 自行結束(S51) | 瀏覽器無 exit 事件,外層無從得知,呼叫懸置;nodejs 之 `process.exit` 則以 `worker exit, code[n]` reject(兩端不對稱);JSDoc 載明 |
| evNames 只支援工廠(R12) | type object 不轉送事件(建置期 reject,JSDoc 載明);function ByInstance 無可監聽之回傳物件 |
| rollupCode 之輸入暫存檔寫在 cwd(R14 殘餘) | `./temp-<id>-<name>.js`(`src/rollupCode.mjs:108-111`,供合併碼之相對路徑解析),finally 刪除;cwd 唯讀時 rollupCode、rollupWorker、rollupWorkerCore、rollupParfor 仍失敗;行程中止於其間則殘留 |
| rollupFile 恆讀 cwd 之 package.json | banner 用,回傳模式與 `bBanner:false` 亦讀;cwd 無 package.json 即 reject ENOENT(可選改為 bBanner 為真才讀,未做) |
| 未壓縮產物不可重現(逐位元組) | rollupCode 之輸入暫存檔名含隨機 id,commonjs 外掛以檔名衍生變數名(`temp<隨機>`),bMinify false 之產物每次建置不同(修前即如此;壓縮後被 mangle 而相同) |
| 以具名匯入取 CJS 模組不存在之匯出得 undefined(R16 外) | commonjs 互通無法靜態得知 CJS 之匯出;Node 原生 ESM 為 SyntaxError。建置不擋 |
| umd/cjs 之 `import.meta.url` 為產物檔之 URL(R17) | 非原始碼位置(打包後模組位置為 bundle 所在資料夾);iife 依 `document.currentScript`,於 Node 或瀏覽器 worker 載入即 `document is not defined`。umd 之墊片依宿主全域選分支(rollup 3.30.0 與 4.67.4 皆然,2026-11-11 外審 terra F2):classic worker 以 `importScripts` 載入 umd 時得 worker 本身之 `location.href`(非該 umd 檔),Node 宿主若有全域 `location` 亦得該值;cjs 不受 `location` 影響 |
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

## 五、破壞性變更紀錄

| 日期 | 變更 | 可觀察差異 | 生效條件 |
|---|---|---|---|
| 2026-12-23 排程第 1494 項 pt1494b(`package.json` 為 1.1.41 時;與下列同一版) | R32 改機制(被打包之 CommonJS 之 `require` 恆得整體、相對路徑之外部亦生效、帶 `__esModule` 之函數取 `default`);R33 寫入位置之選項為嚴格、`parfor`／`rollupVueToHtml` 之無效 `opt` 視為未給、`parfor`／`rollupCode` 之必須參數檢查;R18 工作目錄及其上層之任何寫法皆拒;R19 部分訊息改寫;R34 內嵌方式 | `fdTar: ''` 等由取預設或回傳程式碼改為拒絕;`parfor` 之 `jobs` 為物件、數字者由永不落定改為 `WPT_INVALID_JOBS`,為 TypedArray、類陣列者亦拒;`opt.fpSrc is not file`、`opt.type need to set` 等訊息文字改變(碼不變) | 升級本套件即生效;產物之改變於各套件重建時 |
| 2026-12-23 排程第 1494、818、1210、1441、1440 項 pt1494(`package.json` 為 1.1.41 時) | R32:外部套件之預設匯入取其 `default`;R33:公開入口之 `opt` 非一般物件即拒、鍵為 `null` 取預設、`addVersion` 無效版本拋錯;R34:worker 監聽者拋錯不中斷;R18:內附 wsemi 1.9.80 → 1.9.123 並刪除自寫版 | 見 README〈Breaking changes〉前三節。以預設匯入引用「只有 ESM 或帶 `__esModule`＋`default`」之外部套件者,重建後 X 由命名空間物件變為其 `default`(原以 `X.default` 繞過者須跟改);worker 與 parfor 產物變大;監聽者回傳被拒之 promise 由未處理之拒絕改為交 `error` 監聽者;`error` 監聽者自身拋錯由宿主結束改為只印一行;覆寫 `emit` 者內部事件改經覆寫版;清空前置讀取失敗與複製失敗之訊息改變 | 升級本套件即生效;產物之改變於各套件重建時 |
| 2026-12-22(未發布、未改版) | R31:`parseVueCode` 回傳去除 `action`;`extractHtml` 去除 `opt.action`、`opt.fpAction` | 不再產生 `test-action/*.action.json`;舊呼叫端仍給此二選項者不報錯、不寫檔;範例 `data` 內仍有 `'actions'` 者如一般資料留在頁面 | 使用端移除 `toolg/gExtractHtml.mjs` 之相關列、範例之 `'actions'`、`test-action/` |
| 2026-12-17 排程第 1277 項 pt1277(`package.json` 為 1.1.40 時,未提交) | R30:vue 樣式不附 source map;scopeId 改由元件檔名與內容決定;`<style module>` 類名改為「檔名-類名-雜湊」;bNodePolyfill 之 `__dirname`、`__filename` 改為相對 cwd 之路徑;跨磁碟機時 `.map` 之 sources 只留檔名 | vue 產物之 `data-v-*` 值全部改一次、樣式注入之 `<style>` 不再有 sourceURL 與 sourceMappingURL 註解(開發者工具不再把 CSS 對回 `.vue`);JS 之 `.map` 之 sources 不變(壓縮產物只有 mappings 改變);寫死舊 `data-v-*` 或舊類名者須跟改;非 vue、未開 bNodePolyfill 之產物不變(README〈Breaking changes〉) | 各套件升級本套件後重建時 |
| 2026-12-08 排程第 1018 項 wp1018(1.1.39 之後,未發布) | R29:非 `es`、`system` 格式之入口同時有 default 與具名匯出即建置失敗(`WPT_MIXED_EXPORTS`) | 原本只印 rollup 之 `MIXED_EXPORTS` 警告、產出 `module.exports` 為 `{ default, ...具名 }` 之產物,今 reject 且不產出(`rollupFiles` 之目標資料夾已於開頭清空,失敗時其內只有先前檔案之產物);只有 default、只有具名、es 格式、worker inner 之產物不變。依該物件形狀(`require(x).default`、`require(x).具名`)取用之使用端,於該套件依本規則改入口並重建後須跟改 | 各套件升級本套件後重建時 |
| 2026-12-02(pt808,未發布、未改版) | R27:`rollupFile`、`rollupFiles`、`rollupCode` 新增 `opt.replace`(新增選項,非破壞:未給時產物逐位元組相同);`@rollup/plugin-replace` 之替換表改以外掛之 `values` 選項傳入(未給時與原頂層寫法等價);`rollupParfor` 之末段 `rollupFile` 明給 `replace: null`(不轉傳) | 給了無效之 `opt.replace`(非一般物件、空鍵、`__proto__`、與內建同鍵、值非字串、讀取拋錯)reject `WPT_INVALID_REPLACE`,先於建立 `fdTar`、清空 `fdTar`、寫暫存檔;原本帶此鍵之呼叫(此鍵曾被忽略)若其值無效,今 reject | 呼叫端之 opt 帶 `replace` 鍵時;其餘不變 |
| 2026-11-30(pt737、pt737b) | R26:`isInside` 改分段判定;R18:清空目標為掛載點型目錄連結即拒(含指向同一上層內他項者,pt737b) | `..` 起首之子項判為在內:`genDocsDist` 對其重疊即拋、`genDocsExams` 之目標重疊即拋／`opt.files` 接受／dist 引用改寫／`fdTarDist` 內不改寫;清空掛載點型目錄連結,或實際路徑取不到、補判時上層列舉失敗之目標拋 `WPT_CLEAN_FOLDER`(README〈Breaking changes〉) | 升級本套件即生效 |
| 2026-11-26 排程第 667 項 m667a(`package.json` 為 1.1.31 時,未提交) | 內附 wsemi bundle 三檔(`wsemip`、`wpf`、`wpf_pmSeries`)1.9.18 → 1.9.80(R18;wsemi 破壞性變更紀錄第 83 項:列舉函數第 2 參數由 `levelLimit` 改 `opt`,未給即窮舉全部);`getFiles` 之 `w.fsGetFilesInFolder(fd)` 同批改為 `w.fsGetFilesInFolder(fd, { levelLimit: 1 })` | `getFiles(fd)` 之回傳不變(仍只第 1 層之檔名);`cleanFolder`/`rollupFiles` 清空失敗之錯誤訊息少 `syscall[…]` 一段(如 `code[EPERM] attempts[11]`),`cause` 為去除路徑之 Error(`operation failed (code EPERM)`,無 `path`/`syscall`);fd 非資料夾時 `getFiles` 拋之訊息由 `fd[<路徑>] is not a folder` 改 `invalid fd: must be an existing folder`(不帶路徑);opt 值為包裝物件(`new String` 等)者由視為原始值改為非原始值;其餘 0 差異(探測 wsemip 4208 格、wpf 581 格,見 R18 末段) | 直接生效;下游無須動作 |
| 2026-11-11 任務20261111182635 pt395(1.1.25 之後,未發布) | rollup 3.30.0 → 4.67.4、`@rollup/plugin-commonjs` 24 → 29.0.3、`-node-resolve` 15 → 16.0.3、`-replace` 5 → 6.0.3、`-terser` 0.4 → 1.0.2(terser 5.51.2)、`-json` 宣告 ^6.1.0;`@babel/eslint-parser` lock 7.28.6 → 7.29.9(宣告不變);R17②之判定程式不變 | 產物程式碼改變、行為不變:rollup 4 依呼叫端常數剪除分支、內聯常數別名(4 包下游:wsemi −0.69%、w-component-vue −0.41%、Node 端 umd −0.42%;含 worker 之包 +3.55%,因其 lock 之 terser 5.16.8 換成 5.51.2,同 terser 下 rollup 4 −206 bytes);commonjs 29 之 `strictRequires` 預設由 `"auto"` 改 `true`(CJS 相依包於函數、首次 require 時執行;依賴舊提升順序者結果可能不同,外審夾具實測 `not-ready` → `ready`);node-resolve 16 於 `exports` 條件加入 `production`(`NODE_ENV` 為其他值時 `development`),帶此條件之相依改取該入口(全庫已提交 dist 之 152 個 `.map` 內被打包者 0 個帶此條件);replace 6 只替換完整識別子(`$process.env.NODE_ENV` 不再誤替換);建置期檢查之錯誤訊息前加 `[plugin wpt-build-check] `(仍為 RollupError、pluginCode 不變);rollup 4 依平台載入 optional 之原生二進位(`--omit=optional` 或跨平台複製 node_modules 即無法載入);`.map` 不再有 `sourcesContent` 鍵(原為 null)、`sources`/`names`/`mappings`/`x_google_ignoreList` 改變;建置訊息(循環相依、瀏覽器包含 Node 內建模組)相同;umd 頂層宣告 `__filename` 由建置失敗(`WPT_IMPORT_META_SHIM`)改為照常(rollup 4 改名避讓),umd 頂層 `location` 與非模組作用域之同名宣告照舊失敗;逐字或長度比對產物之測試會轉紅 | 各套件升級 w-package-tools 後重建;使用端根目錄之 rollup 3 不影響(npm 巢狀安裝 4) |
| 2026-11-10 任務20261110095259 bb02(1.1.24 之後,未發布) | R25:Babel 7 → 8(`@babel/core` 8.1.0 等);建置不再讀使用端之 babel 設定與 browserslist 設定;`@rollup/plugin-babel` 換成自帶 `src/rollupBabel.mjs`;移除 `@babel/cli`、`@babel/node`、`@babel/register`、`@babel/plugin-transform-regenerator`、`@babel/polyfill`、`core-js`、`@rollup/plugin-babel`、`@babel/plugin-proposal-export-default-from` 相依 | 下游產物 JS 不變、`.map` 之 `names`/`mappings` 改變;使用端之 `.babelignore` 不再生效(所列之檔照常轉譯);使用端之 browserslist 設定與 `BROWSERSLIST` 不再被讀(原本兩檔並存或查詢無效會使建置失敗);自由全域 `regeneratorRuntime` 不再被改寫(執行期才失敗;現有產物 0 個依賴);舊 `assert { type }` 語法不再可解析;preset-env bugfix 外掛恆開;非標準 `export v from 'mod'` 不再可建置;原始碼之 `import 'core-js'` 不再展開;使用端標準版 `babel.config.js` 會使使用端之 eslint 解析失敗(`Cannot find module`),須依 README 改(無 vue-cli 者改空、有 vue-cli 者刪 export-default-from 一列);Node 須 `^22.18.0 \|\| >=24.11.0`;直接使用 `@babel/core`(且依賴本套件提供)之使用端腳本改得 Babel 8 API | 使用端升級本套件後 |
| 2026-11-02 任務20261102100136 wpt268(1.1.22 之後,未發布) | R21:`genDocsExams` 移除 `opt.fdLibs`、`opt.fdNodeModules`、`opt.bCopyDist`、`opt.bDistMap`,回傳與摘要列不再含 `dist`、`libs`;引用其他自有套件者**一律改寫為 `https://<擁有者>.github.io/<名>/dist/<檔>`**(不再複製至 `docs/libs/`,不再讀 `node_modules`,本機有無皆然);「本機找不到」警告消失,新增「擁有者不明」「路徑非單純 `/dist/<檔>`」兩種保留原網址之警告。R23:`bin/gh-pages.mjs` 移除提供專案 `./dist/`(`--no-dist`、`--dist-map`、`[gh-pages] 專案 dist:` 說明行、衝突與連結警告)。R24:新增 `src/genDocsDist.mjs`(`genDocsDist`)與內部 `src/docsCommon.mjs` | 各套件重跑 `gDocsExams` 後 `docs/libs/` 不再產生,他自有套件改為 gh-pages 網址;傳入已移除之鍵不報錯、不生效;`gh-pages -d docs` 部署內容＝`docs/`(專案根 `./dist/` 不再被帶入,站台 `dist/` 須由 `docs/dist/` 提供,即各套件須於 `script.txt` 加 `node toolg/genDocsDist.mjs`);已發布之 1.1.22 版 `bin/gh-pages` 仍會帶入專案根 `./dist/`(無 `.map`),各套件升級至本版並新增 `genDocsDist` 後,站台 `dist/` 改由 `docs/dist/`(含 `.map`)提供 | 下游以新版 w-package-tools 執行 `gDocsExams`／`npm run deploy` 時;`genDocsDist` 須各套件新增 `toolg/genDocsDist.mjs` 並由主控插入 `script.txt` |
| 2026-11-01 任務20261101202155 wpt257(1.1.21 之後,未發布) | R22:`modifyReadme` 新增「README 內自有套件 `/dist/` 之 CDN 網址改為 gh-pages 網址」;內容無變動時不寫檔;回傳值由 `undefined` 改為 `{ changed, rewrites, warnings }`;取不到 GitHub 擁有者時印一行 `warning:`(不拋錯) | 各套件執行未改之 `toolg/modifyReadme.mjs` 後,README 之 `https://cdn.jsdelivr.net/npm/<名>@<版號>/dist/<檔>` 變為 `https://<擁有者>.github.io/<名>/dist/<檔>`(w-fft、w-aggrid-vue 複本實跑各 1 行);徽章與非 `/dist/` 路徑不動;原「`<名>@x.y.z` 換現行版號」維持;呼叫端皆忽略回傳值(各套件 toolg 為 `modifyReadme()` 裸呼叫);**指向之 gh-pages `dist/` 須由 genDocsExams(R21)部署,否則 README 之網址 404** | 下游以新版 w-package-tools 執行各自之 `toolg/modifyReadme.mjs` 時 |
| 2026-11-01 同上 | R21:新增 `src/genDocsExams.mjs`、內部 `src/ownPkg.mjs`(新增檔,不改既有函數) | 無既有行為變更;各套件 `toolg/gDocsExams.mjs`、`gDocExams.mjs` 改呼叫它後,`docs/examples` 之 `../dist/…` 引用由 R23 部署時提供之站台 `dist/` 滿足、他自有套件改由 `docs/libs`(或本機無檔時 gh-pages 網址)提供,不再產 `cdn.jsdelivr.net/npm/<名>@<現行版號>` | 各套件改 `toolg`(主控批次) |
| 2026-11-01 任務20261101202155 wpt257b(同上未發布版之修正,對 wpt257 版 genDocsExams 的差異) | R21:`genDocsExams` 預設**不再複製 dist**(新增 `opt.bCopyDist`,預設 `false`;wpt257 版預設複製);與 dist 有關之警告預設不再發生;新增 `opt.bInplace`(預設 `true`)原地改寫 `fdTar` 內既有文字檔,回傳多 `inplace`;本機找不到之他自有套件 `/dist/<檔>` 由「保留原網址＋警告」改為「改寫為擁有者之 gh-pages 網址＋警告」;`PATH_OVERLAP` 對 `fdTarDist` 只在 `bCopyDist` 時檢查;主控台警告歸併為 `warning xN:`。R23:`bin/gh-pages.mjs` 部署時新增提供專案 `./dist/`(`--no-dist`、`--dist-map`) | wpt257 版尚未發布,對外無破壞;對 `bin/gh-pages` 之既有使用者:有 `./dist/` 且非空之專案,部署內容多出 `dist/`(此為規格規則 1 之目的),可用 `--no-dist` 停用 | 下游以新版 w-package-tools 執行 `npm run deploy` 時生效 |
| 2026-10-17 任務20261017051850 run01(1.1.20 之後) | R19 P1:27 個字串 reject 站點改為帶 `WPT_` 碼之 Error 物件(訊息文字不變);rollupParfor 產物(模板)之 `cb is not a function…` 同 | 拒絕值 `typeof` 由 `string` 變 `object`:`console.log(err)` 仍含原訊息,另多堆疊框與 `code: 'WPT_…'` 行(w-pksupdate 之 R15 因此可由結構判為建置失敗,不再只靠固定字串);`String(err)` 多 `Error: ` 前綴;`err.message` 由 `undefined` 變原訊息;`typeof err === 'string'`、`err.includes(…)`、`err === '…'` 類判斷失效——全庫(自有套件庫排除 node_modules/dist/docs/tmp,引用 `w-package-tools` 之 564 個檔案)此類判斷 0 處,catch 處理器 53 個中 50 個只印出、其餘 3 個與本套件拒絕值無關 | 產製端直接生效;parfor 產物之 `WPT_PARFOR_NO_CB` 於下游重新產製時生效 |
| 同上 | R19 P2:`cleanFolderStrict` 之錯誤訊息改以絕對路徑、`code`、`syscall`、嘗試次數組成,不再引用 Node 的 `message`;錯誤帶 `code: 'WPT_CLEAN_FOLDER'` | 原 `can not clean folder[./dist]: EPERM, Permission denied: \\?\<套件庫根>\¶}·½-JS-…`(相對路徑＋亂碼)改為 `can not clean folder[<套件庫根>\開源-JS-…\dist]: code[EPERM] syscall[rm] attempts[11]`;字串回報者(目標為檔案)為 `can not clean folder[<絕對路徑>]: input path is not a folder`;w-pksupdate 之固定字串 `can not clean folder[` 仍命中 | 產製端直接生效 |
| 同上 | R20 P3:暫存檔清理失敗(建置已成功)不再 `console.log(err)`,改為 EBUSY/EPERM 重試 3 次後仍失敗才印一行警告(含絕對路徑與 code);rollupCode 之輸入暫存檔清理由 `unlinkSync` 齊為 `rmSync force` | 清理失敗時輸出由整個 Error 物件(含堆疊框,被 w-pksupdate R15 誤判為建置失敗)變為單行 `warning: temp file[…] was not removed: code[…] syscall[…]; …`;暫時占用(防毒掃描等)由印出錯誤變為重試後靜默成功;外力先行刪除暫存檔時 rollupCode 不再印 ENOENT | 產製端直接生效 |
| 同上 | P4:內附 wsemip、wpf、wpf_pmSeries 1.9.17 → 1.9.18 | 對本套件無可觀察差異(差異探測：wsemip 純函數/fs/清空/注入共 3268 格 0 差異,pm 32 格僅 `fns` 為物件容器之誤用輸入 6 格有差,下游 0 處傳物件;wpf 184 格無穩定差異);全套 198 → 284 passing(新增 unit-rejectShape 68、unit-tempCleanup 17、unit-wsemipContract +1) | 產製端直接生效;parfor 產物於下游重新產製時 |
| 同上(外審 opus1、sol1 後補) | `cleanFolderStrict` 前置 lstat 非 ENOENT 錯誤改包成 `WPT_CLEAN_FOLDER`；win32 下根目錄/cwd/上層比較不分大小寫；無 code 之 Error 帶 `name: message`；`String(fd)` 對無原型物件安全。`rmTempFile` 進入時固定絕對路徑。`rollupFiles` 於清空前檢查 `fns`(`WPT_INVALID_FNS`,站點 29) | 修前:POSIX 上層為檔案之 ENOTDIR 與路徑含 NUL 者拋原始 fs 錯誤(無碼、無絕對路徑格式);`cleanFolder(process.cwd().toLowerCase())` 等大小寫別名可通過保護而清空 cwd(**既有缺陷**);`rollupFiles` 缺 `fns` 先清空 fdTar 再以 wsemip 字串拒絕(偵測 null)。修後皆為帶碼 Error 且不清空。下游 `fns` 121 檔全為字串/陣列(物件 0),不受影響 | 產製端直接生效 |
| 2026-10-16 任務20261016181137 run01(1.1.19 之後;審計後直接替換) | 內附 wsemip 1.9.16 → 1.9.17(`src/wsemip.umd.js` 由 wsemi `toolfp/dist` 複製;wsemi 第 39 項之 fs/pm/is 族行為變更) | 對本套件**無可觀察差異**:109 站點逐站評估(見 R18〈wsemip 站點全集與判準〉),差異探測新舊 3281 格,本套件所用函數僅 `isestr(new String(''))` 與「前置檢查拋出→回傳 `{ error }`」兩類有差,前者下游 0 處、後者由 cleanFolderStrict 兩形狀同判吸收(注入 20 格新舊相同);全套 175 → 192 passing(新增 unit-wsemipContract 17 條;同輪 run02 再加 unit-wpfContract 6 條 → 198) | 產製端直接生效;下游無須動作 |
| 2026-10-16 任務20261016181137 run02(1.1.19 之後;與上列 wsemip 同輪發布) | 內附 wpf 兩檔(`src/wpf.umd.js`、`src/wpf_pmSeries.umd.js`,rollupParfor 產物內嵌之 parfor 執行期)1.8.42 → 1.9.17;`src/buildCheck.mjs:576` 註解更新(程式不變) | 新產製之 parfor 產物所內嵌之 `pmMap` 改為不經 queue 以索引派發:模板用法(takeLimit 13 種值、中途 reject、物件/群組輸入)之並行度、順序、結果、reject 值逐格相同;僅空輸入(舊懸置、新 `[]`)、不給 fn 之 Promise 陣列含一般值(舊同步拋、新可用)、`isfun(generator 函數)`(舊 false、新 true)不同,三者於 parfor 皆不可達(模板以 `iseobj/isearr` 擋空輸入、恆給 fn、cb 為 async 函數)。探測 184 格 3 格不同(皆屬上列)。已發布之 parfor 產物自含,不變(同 R1) | 下游以新版重新產製 parfor 產物時;下游 `rollupParfor` 呼叫 0 處(R9 之盤點) |
| 2026-10-16 run02(1.1.18 之後) | R16:產物仍引用之無法解析裸引用、iife/瀏覽器+bNodePolyfill 之未明列內建模組、commonjs 動態 require 樁之未受守衛呼叫、瀏覽器 worker inner 之外部引用與 free require 改為建置錯誤 | 原 exit 0 而產物載入或呼叫即壞之建置改為 RollupError(浮動呼叫 exit 1;自接 catch 印出者 exit 0 但含 `[RollupError]`);受守衛之選用相依只警告。全庫沙箱(下游實裝之相依,116 套件 265 支腳本)新增失敗只有 w-orm-mdb 1 支(`WPT_DYNAMIC_REQUIRE`:其安裝之舊版 w-orm-reladb `src/requireModel.js` 之動態 require 樁,真缺陷;w-orm-reladb 本身已於 `c542052` 改 createRequire 而未失敗;主控另立修正),產物 1526 檔不同 0 | 產製端直接生效 |
| 同上 | R17:非 es 格式之 url 以外屬性未受守衛、寫入 import.meta、墊片被劫持、worker inner 使用 import.meta.url 改為建置錯誤 | 原載入 TDZ/TypeError/靜默錯值者改為建置期失敗;受守衛之取用與死碼不擋 | 產製端直接生效 |
| 同上 | R18:cleanFolder 失敗由回傳物件改為拋錯(重試後)、拒絕根目錄/cwd/上層/連結;rollupFiles 清空失敗即 reject、未給 fdTar 不清空;wsemip 1.8.42 → 1.9.16 | toolg/cleanFolder.mjs 裸呼叫於失敗時 exit 1;成功回傳不變;被占用時最長約 3 秒後拋錯;懸空連結不再中斷清空;`w.isfun` 對 generator 函數改為 true(本套件無此用法) | 直接生效 |
| 同上 | 未給 runin 時不再印 `invalid runin[null], set to 'browser'` | 只在給了非法值時印出(rollupFile、rollupCode、rollupWorkerCore) | 直接生效 |
| 2026-10-13 run02(1.1.17 之後) | R7 M1:worker 內使用者程式碼(含內嵌之全部相依)由非嚴格改為嚴格模式 | 未宣告變數之賦值拋 ReferenceError(相依之隱式全域亦然,S18)、未綁 this 之函數內 this 由全域物件改為 undefined、寫入唯讀屬性拋錯;與 rollup 一般輸出(主執行緒之 dist)同語意;下游 10 處重放結果不變 | 下游以新版重新產製產物(已發布之產物不受影響:inner 以 base64 內嵌、執行期不引用本套件) |
| 同上 | R7 M2:瀏覽器 worker 內 `module`、`exports` 由未定義改為物件 | `typeof module` 類環境偵測改走 CommonJS 分支;下游含 lodash 式偵測者(瀏覽器端 gis、wcl、ctt、flt)真 Chromium 重放結果不變 | 同上 |
| 同上 | R7 M3:nodejs worker 沿用 Node 之 module | 無差異(`module.require`、`module.id` 維持;方案 d 原型之退化未進定稿) | — |
| 同上 | R7 M6、M8、§3.7:作用域雙向隔離與模組包裝 | 撞名/遮蔽之既有壞格轉為正常(S01–S14、S28、S29、S41、S42:載入即 SyntaxError、靜默錯值、永久懸置者);使用者碼之自由參照不再看到 inner 名稱、對其自由賦值改拋 ReferenceError(S15、S16);頂層 var/function 不再成為 worker 全域(以 `self[name]` 動態取用自身頂層函數者會壞;下游 10 處無此情形);頂層 this 為 module.exports(推導;rollup 已把 ESM 頂層 this 改寫為 undefined,一般不可觀察);opt.name 不再須與預設匯出名對應;每份 inner 增約 1.3 KB(下游 10 處:+1284~+1908 B,工廠與 object 之 outer 因轉送函數不再逐一展開而 wps −2763 B、wpsc −4431 B) | 同上 |
| 同上 | R7 M5、R12 M4:匯出形狀 | 預設＋具名匯出由建置失敗(`can not clear export default of name[…]`)改為可產製(S24);只有具名匯出之 type object 由建置失敗改為可用(命名空間當物件,S25,新能力);type function 缺預設匯出維持建置期失敗,訊息改為 `module[x] has no default export, type[function] requires a default export, exports[…]`(S26、S27) | 同上 |
| 同上 | R13 M7:方法呼叫之 this | 物件預設匯出之方法、工廠回傳之實例方法以所屬物件為 this(原為全域物件或 TypeError,S19、S20);function ByInstance 之 this 由全域物件改為 undefined(S52);不存在之方法改以 `function[x] is not a function in worker` reject(S53) | 同上 |
| 同上 | R11 M10:funNames 結構性修法 | funNames 含 outer 內部名稱(init、recvMessage、genPm、rejectPendings 等)由宿主崩潰、worker 遺留、懸置改為正常(S43、S46);含對外介面名(eventemitter3 之方法與欄位、terminate、`__proto__`)或非字串者改為建置期 reject(S44、S45) | 產製端直接生效 |
| 同上 | R11、R12 M11:evNames 與建置期語法檢查 | evNames 用於 function ByInstance(原每次呼叫 reject `r.on is not a function`)或 type object(原靜默無效)改為建置期 reject(S47、S48;rollupParfor 之 opt 帶 evNames 亦同);evName 含引號、opt.name 含 `-` 或為 `self` 由執行期失敗改為正常(S49、S41、S42);inner 有語法錯誤即建置期 reject | 產製端直接生效 |
| 同上 | R7 M9:錯誤堆疊 | worker 內錯誤堆疊之行號位移數行(推導) | 下游重新產製 |
| 同上 | R14:rollupFile 回傳程式碼模式 | 不再寫 cwd(不遺留 `temp-<id>.map`、rollupFile 本身不需 cwd 寫權限);回傳碼末行不再帶指向已刪暫存檔之 sourceMappingURL(回傳模式一律不產 sourcemap;bSourcemap 之非布林值如 'inline' 本即視同 true);給了 fdTar 而為檔案或無法建立由靜默回傳程式碼改為 reject;fdSrc 給定而非資料夾由改用 `./` 改為 reject;rollupParfor 之 opt 帶 fdTar 由產物成字串 `finish` 改為正常;rollupFiles 未給 fdTar 同回傳模式。下游 rollupFile 11 處皆給可用之 fdTar、rollupCode 0 處、rollupParfor 0 處,無呼叫端受影響 | 產製端直接生效 |
| 同上 | R15:targets、rollupCode 之 opt | rollupCode、rollupWorkerCore、rollupWorker 之 `targets: 'new'/'old'` 由無效改為依值(未給時產物不變,下游無人傳);rollupCode 不再改寫呼叫端之 opt(原會被寫入 fpSrc、fdTar、format 等鍵) | 產製端直接生效 |
| 2026-10-13(1.1.16 之後) | R9:rollupWorker、rollupParfor、rollupFiles、rollupVueToHtml、extractHtml 之錯誤改為 reject | 原「印出後照常 resolve」改為 reject;未 await 或未接 catch 之下游產製腳本於失敗時由 exit 0 改為 exit 1(Node 印於 stderr),後續步驟不再執行;自接 catch 者不變;rollupVueToHtml 失敗時不再寫出 html;清理不再印 ENOENT | 直接生效(產製端) |
| 2026-10-13(1.1.16 之後) | R9:formatOut iife 只支援 runin browser | rollupWorker、rollupParfor、rollupWorkerCore 之 iife × nodejs/both 改為參數檢查即 reject(原為吞錯不產出或產出載入即壞之產物);iife × browser 由不可產製改為可用 | 直接生效(產製端) |
| 2026-10-13(1.1.16 之後) | R3 ⑥:worker 送出之內容無法複製之兜底 | 回傳值、reject 值無法複製:Node 由 worker 崩潰(呼叫得空訊息 Error、持久與工廠實體死亡)、瀏覽器由永久懸置,改為以 `... could not be cloned: ...` reject 且 worker 續可服務;呼叫路徑內 emit 無法複製之事件內容:該呼叫由 DataCloneError reject 改為照常 resolve 並改發 error 事件;路徑外者由崩潰改為發 error 事件;初始化失敗後之呼叫由 null TypeError 改為初始化之原始錯誤;非 async 之 funNames 函數由 TypeError 改為照常回傳 | 下游以新版重新產製產物 |
| 2026-10-13(1.1.16 之後) | R3 ⑦:宿主送出之引數無法複製 | 持久與工廠實體之呼叫由同步拋錯改為回傳 rejected promise,其後 terminate 不再成為宿主未處理 rejection(原 Node 預設 exit 1);每次呼叫新建模式之 worker 由遺留(宿主不退出)改為終止;工廠初始化引數無法複製仍同步拋錯,但已建之 worker 改為終止 | 同上 |
| 2026-10-13(1.1.16 之後) | R10:瀏覽器端 blob URL 撤銷與致命錯誤時終止 worker;outer 略過非協定訊息 | blob URL 不再隨呼叫累積;執行期未捕捉錯誤後底層 worker 由繼續執行改為終止;worker 內使用者自送 null 由宿主 TypeError 改為略過 | 同上 |
| 2026-10-13(1.1.16 之後) | R2:inner monitor 改 console.error;src/parfor.mjs 單 job 失敗改 console.error;parfor 協定新增第 6 條 | 診斷由宿主 stdout 移至 stderr;parfor 之 entry 依協定第 6 條綁 messageerror 者由懸置改為整批 fail-fast | monitor:下游重新產製;parfor:直接生效 |
| 2026-10-13(1.1.16 之後) | R3 ⑤:messageerror 兩方向之處置 | 原本懸置之呼叫改為 reject 並 emit error;browser 之 messageerror 由以 null reject 改為以 `worker messageerror` reject;inner 與 outer 之訊息協定新增 `messageerror` mode | 下游以新版重新產製產物 |
| 2026-10-13(1.1.16 之後) | R3 ①~④:主動 terminate 時 reject 呼叫中之 pending;terminate 後之呼叫立即 reject;建立失敗回傳 ev 而非 null | 原本懸置之 pending 改為 reject `worker has been terminated`;原本同步拋 TypeError 之呼叫改為回傳 rejected promise;持久實體建立失敗時匯出由 null 改為物件、呼叫以原始錯誤 reject | 同上 |
| 2026-10-13(1.1.16 之後) | R7(舊):clearExportCode 修正 | bMinify false 且 name 不同名時由「產出 inner 為 undefined 之壞產物」改為正常;無法辨識之形狀由靜默壞產物改為建置拋錯(2026-10-13 run02 以模組包裝取代,clearExportCode 已移除) | 同上 |
| 2026-10-13(1.1.16 之後) | R8:src/parfor.mjs fail-fast 補齊 | worker 中途 exit(0) 由懸置改為 reject;cb 拋錯由宿主未捕捉例外改為 reject;整批失敗後不再呼叫 cb | 直接生效(免編譯) |
| 2026-10-13(1.1.16 之後) | outer 層移除 `uncaughtExceptionMonitor` | 宿主不再出現 `outer:uncaughtExceptionMonitor` 輸出;宿主自掛吞噬處理器且不記錄者,原由函式庫代印於 stdout 之痕跡消失 | 下游以新版重新產製產物 |
| 2026-09-07(2e14fce) | outer 層移除吞噬型 uncaughtException/unhandledRejection;inner 同;外層加 pending 登記與致命失敗整批 reject | 宿主未捕捉例外恢復 Node 預設(印出並終止);worker 崩潰時呼叫端由永久懸置改為 reject;死後呼叫立即 reject | 同上 |
| 2026-08-21(3822f40) | rollupParfor 之 cb 改為 await | parfor 完成時間包含 cb 耗時;cb 錯誤改為傳染至 parfor | 同上 |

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
| C1 launch wrapper | `chromium.launch({ headless: true })`,全專案唯一出口在 `test/e2e-workerBrowser.test.mjs` 之 beforeEach | 無確定性渲染旗標組:無 pixel 比對,只讀畫面文字 |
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
