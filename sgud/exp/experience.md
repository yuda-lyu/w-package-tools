# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.

---

較早之章節於 2026-12-26 抽出至下列各檔(只搬移,標題與內容不變;檔名之日期為所含最後一則之日期),需要時以項次或代號 Grep:

| 檔 | 內容 |
|---|---|
| `experience_20261017.md` | 2026-07-23 至 2026-10-17:三、eventemitter3 之 emit;五、runin 'both' 與 protectShell;六、補全型解析插件須 fallback-first;七、換行;十、依賴盤點與 package.json;四、process.on;一、同類別漏格;二、量測 import 副作用的陷阱;八、多模型獨立審查;十一、工具與環境;十二、修四項必修缺陷;十三、messageerror 與執行環境前提;十四、待討論七項;十五、審計建議書事項一、二之經驗;十六、依主控裁決實作事項一、二之經驗;十七、建置期檢查;十八、內附 wsemip 升版;十九、R19/R20;二十、R19/R20 外審 |
| `experience_20261110.md` | 2026-11-01 至 2026-11-10:二十一、genDocsExams 與 README 改指 gh-pa;二十二、dist 改由部署工具提供、原地改寫既有頁面、找不到改指 g;二十三、genDocsDist、他自有套件改指 gh-pages、g;二十四、@babel 7 → 8 與 rollupFile 之 ba |

## 九、使用者裁示與偏好(本專案)

- 下游自有套件之 dist 為舊版產物(即使含上游已修缺陷)**不要提**——連動升版時自動重產(2026-10-13 裁示)。同類盤點只看上游原始碼與產碼模板。
- 修正案流程:先派多模型獨立審 → 我複審逐條核對 → 定案即直接實作(先紅後綠)→ 刪除建議文件 → 入帳本與本檔。Sol 額度用盡時不重派,只等 Opus。

## 二十五、rollup 3 → 4 與 R17 墊片之兩版對照(2026-11-11,主控任務 20261111182635 pt395)

- **「上游已修」要逐形態驗,不能以一格推全類**:評估時以頂層 `let __filename` 一格得出「rollup 4 已修墊片劫持」;逐形態實測後,rollup 4 只改名**模組頂層之 `__filename`**,umd 頂層之 `location` 仍劫持,函數、區塊、if、for、箭頭與方法參數、catch 參數之同名宣告兩版皆劫持。檢查本即依輸出之作用域綁定判定,故程式不必改,改的是測試之預期與帳本之理由。
- **兩版對照之作法**(升 rollup 時重做):對每個形態 × umd/cjs,①不加檢查外掛建置、載入產物呼叫,取得之值不含產物所在資料夾或拋錯即「實際劫持」;②加檢查外掛建置得判定;③兩者逐格比對。rollup 與 commonjs 取自執行環境之 node_modules,於升版前後各跑一次(本輪 3.30.0 與 4.67.4 各 64 格,0 格不一致)。腳本放 `./tmp/`,證據交任務資料夾。
- **證明「判定依輸出綁定」可不靠打包器版本**:以 rollup 直接建置,檢查外掛前置一個 `renderChunk` 外掛改寫輸出之宣告名(`__filename$1` 改回 `__filename`、或把函數內宣告改名),同一輸入之判定隨之翻轉(`test/unit-buildCheck.test.mjs`「genBuildCheck: 同一輸入只改變輸出之綁定」)。renderChunk 依外掛順序串接,前者之輸出即後者之輸入。
- **指紋測試換語意斷言,先在兩版都跑**:新斷言於 rollup 3.30.0 與 4.67.4(及 4.67.5)皆綠、舊斷言於 4 紅,才證明新斷言不是 4 之新指紋。舊版環境取法:下游副本 `npm ci` 後其 `node_modules/w-package-tools` 即修前版(lock 之 integrity 與修前 `npm pack` 相同),把新測試檔放進該處以其為 cwd 跑 mocha;或在 `./tmp/` 建空 `package.json` 後 `npm i <修前 tgz>`。`.vue` 產物以 `new Function('module','exports','document', code)` 載入(假 document 只需 `head.appendChild`、`createElement`、`createTextNode`),render 以假 vm(`_self._c`、`_v`、`_s`)呼叫得節點樹;es 產物以 `data:text/javascript;base64,` 動態 import。
- **產物大小之歸因要固定 terser**:含 worker 之下游包 r4 反而大 3.6%,先疑 commonjs 29 之 `strictRequires: true`(改 `"auto"` 實測大小幾乎不變而排除),再查 lock:該包鎖 terser 5.16.8,`@rollup/plugin-terser` 1.0.2 帶入 5.51.2;以同為 terser 5.51.2 之 rollup 3 環境重建,rollup 4 反小 206 bytes。下游 lock 之舊 terser、舊 rollup(3.20.2)會讓「rollup 4 之差異」混入其他升版。
- **下游解析之版本 ≠ 本 repo 之 lock**:本 repo lock 4.67.4,下游 `npm i <tgz>` 解析 `^4.67.4` 得 4.67.5(當日剛滿 7 天冷卻)。測試要在下游實際會拿到之版本也跑一次。
- **UMD 冒煙之相依解析看產物所在位置**:`createRequire(<副本>/package.json)` 之 require 只決定產物本身從哪找,產物內之 `require('dayjs')` 依產物檔所在位置解析;快照放在副本外即 `Cannot find module`,須複製回副本內再載入。
- **外審(terra)補出之軸:壓縮在檢查之後**:R17② 在 terser 之前檢查,預設參數用 `import.meta.url`＋本體 `var __filename` 之形態,未壓縮正確、壓縮後 terser 把預設參數之全域參照改綁到本體之短名而 `ReferenceError`(terser 5.16.8/5.46.1/5.51.2 皆然,非本輪引入;列四之一待裁示)。兩版對照只比「打包器版本」會漏「壓縮器」這一軸;判「實際劫持」要以**最終產物**(含壓縮)為準。
- **升外掛大版要逐一讀其 CHANGELOG 之預設值變更**:本輪自己列了 commonjs 之 `strictRequires`,漏了 node-resolve 16 之 `exports` 條件(加 `production`)、replace 6 之識別子界線、rollup 4 錯誤訊息加 `[plugin <名>]` 前綴、原生二進位改 optional 相依——皆外審補出,於 4 包下游無差異但屬可觀察變更。曝險以「已提交 dist 之 `.map` sources → 該 repo `node_modules/<名>/package.json`」全庫只讀掃描(126 repo、152 map、0 個)。
- **語意斷言也要做反例**:首版 gVue1 只斷言方法「存在」、gAsync2 只要「產物某處有 async」,外審以「方法改輸出」「預設匯出改同步、另放無關 async」兩反例皆過;改為呼叫方法比對輸出、斷言預設匯出本身為 AsyncFunction 後,於 `./tmp` 變體輸入實跑 2 案皆紅。
- **commonjs 包裝影響 R17 之軸**:被打包之 CJS 相依之頂層 `var __filename` 於 commonjs 24(`strictRequires: "auto"`)在模組頂層而劫持 umd 墊片;commonjs 29(`true`)包於函數內,不在墊片之作用域鏈上。外掛預設值之改變也會移動「何者劫持」之邊界。

## 二十六、內附 wsemi bundle 1.9.18 → 1.9.80 與列舉函數第 2 參數改 opt(2026-11-26,主控任務 20261126180310 m667a、排程第 667 項)

- **「省略參數」型舊形不會被簽章攔下**:`fsGetFilesInFolder(fd)` 於新舊 bundle 皆不拋錯,只是語意由「第 1 層」變「窮舉全部」,換 bundle 後靜默改變(下游之檔案列舉範圍變大)。傳數字之舊形反而會拋 `invalid opt: must be an object`,易被發現。盤點指令之判準要把「省略第 2 參數」列為與「傳數字」同等之舊形;本套件唯一站點為前者。
- **舊 bundle 遇物件之第 2 參數仍取 1 層**:`{ levelLimit: 1 }` 於新舊 bundle 皆為 1 層,故「先改呼叫點、後換 bundle」與「同批」皆安全,順序不拘(實測:換回 1.9.18 而保留新寫法,只取第 1 層之 2 案仍綠)。反之換 bundle 而不改呼叫點即為修前紅(M1)。測試要同時有「行為保持」案(新舊 bundle 皆綠)與「版本判別」案(`{ levelLimit: 2 }` 至第 2 層、省略即窮舉、同版守門),前者證遷移正確、後者證 bundle 確已換。
- **夾具要使「多取一層」「不限層」「取錯層」得出不同結果**:各層檔名逐一相異、每層檔數不同(第 1 層 2、第 2 層 3、第 3 層 1),另加「第 1 層無檔而子層有檔」一案(M1 變異下回非空陣列);只放「第 1 層 1 檔、子層 1 檔」之夾具,數量相同時改取 `levelLimit: 2` 仍可能因檔名排序而巧合通過。
- **盤點指令會命中測試內刻意之舊形**:為證明新語意,測試必須呼叫 `fsGetFilesInFolder(fd)` 與 `(fd, 1)`(各 1 處),以 `git grep` 盤點(正式站點應只 1 處)時一併出現;以行內註解標明並在帳本之現值欄分列(標題、`{ levelLimit }`、`{}`、刻意舊形),不以包一層 helper 隱藏呼叫(隱藏即使盤點指令失去作用)。
- **差異探測之夾具須在沙箱 cwd 內解析相對路徑**:首版探測把 `'a'`、`'.hid'`、`'x,'`、`'123'` 等相對路徑值餵給 `fsCreateFolder`/`fsCleanFolder`,在專案根建出 4 個空資料夾(舊版 bundle 先跑,留下之資料夾又使新版跑時 `fsIsFolder('a')` 之回傳不同而出現假差異)。處置:輸入矩陣含相對路徑時先 `process.chdir` 至沙箱再跑、結束還原 cwd;新舊兩版共用同一夾具根(路徑相同,含路徑之訊息才可逐字比對);跑完 `git status --short` 與 `ls -a` 查有無孤兒資料夾。
- **wsemi 之 fs 結果錯誤現已去除路徑與 syscall**(`fsErrSan`:帶 `code` 之真 Error 改為 `operation failed (code <code>)`,不留 `path`、`syscall`、`errno`、`cause`):`cleanFolderStrict` 之重試只讀 `code`,不受影響;但訊息 `syscall[…]` 段消失,原斷言 `syscall\[\w+\]` 之測試須改。**斷言形狀不斷言 Node 實作細節**,並新增 `cause.message === 'operation failed (code EPERM)'` 與「無 `path`/`syscall`」兩項以釘住去路徑之行為。
- **Edit 工具對含 `\uXXXX` 跳脫字面之舊字串不穩**:欲改之行含 `\uFFFD` 字面時,含該跳脫之 `old_string` 比對失敗(工具把它當跳脫處理);改以不含跳脫之短錨點(只取磁碟機代號與資料夾名之片段)加 `replace_all` 改寫,改後以 `git diff --word-diff` 確認 `\uFFFD` 字面原樣保留。
- **WARN-LOCAL 之順手改寫**:本輪改動之 `sgud/exp`、`sgud/rule`、`sgud/state` 與 `test/unit-rejectShape.test.mjs` 內之本機路徑字樣共 17 行已改寫(改為「自有套件庫」「主控 dspec〈…〉」等泛稱或 `D:\\work` 佔位路徑);未動之 `test/unit-tempCleanup.test.mjs` 之 3 處留待該檔下次改動。以 `scanLocalPaths` 列出全部位置(CLI 只印前 5 處)。

## 二十七、路徑在基準夾內之分段判定與掛載點型目錄連結(R26、R18;2026-11-30,主控任務 pt737,排程第 737 項)

- **`startsWith('..')` 之後果是刪到來源**:`genDocsDist` 之來源為目標內名稱以 `..` 起首之子項時,重疊檢查放行,`cleanFolder` 清空目標即刪掉來源,其後複製以 `ENOENT` 失敗(修前紅之訊息為 `copyfile`,不是重疊錯誤)。路徑內外判定一律分段。
- **掛載點型目錄連結**(junction 之指向寫成 `\\?\Volume{GUID}\…`,不需系統管理員):Node 24 之 `lstat` 回報資料夾、`Dirent` 回報連結、只有 `realpathSync.native` 解得出指向;修前之 `cleanFolder` 清掉指向處全部內容。指向處與連結**同一上層**時,比對上層之判法判不出——寫測試夾具時兩者要放不同上層,否則修後仍紅(本輪首版即如此,由此發現限制)。懸空之掛載點型連結 `lstat` 為 `ENOENT`。
- **比對實際位置上層須去尾端分隔字元**:`path.win32.dirname('\\\\主機\\分享\\夾')` 帶尾端 `\`,`realpathSync.native` 回之分享根不帶;逐字比較使分享根下一層之實體資料夾被誤判為連結(本機以系統管理分享唯讀實測)。
- **行為對照之夾具根遮蔽要在序列化之前**:兩版各用一個夾具根時,先 `JSON.stringify` 再以字串取代夾具根,Windows 反斜線之二次跳脫使取代落空,22 個相同情境中出現假差異;改於字串值上取代後才序列化。
- **指令**:`npx mocha --no-parallel test/unit-pathInside.test.mjs test/unit-cleanFolder.test.mjs --timeout 180000`。掛載點型連結夾具見 `test/tools/mountLink.mjs`;拆除用 `rmdirSync`,先拆連結再遞迴刪除。

## 二十八、掛載點型目錄連結指向同層他項之補判(R18;2026-11-30,主控任務 pt737b)

- **補判只在名稱不同時列舉**:上層相同而實際路徑最末段與目標不同才 `readdirSync` 上層、看目標名稱之 `Dirent`;單以 `Dirent` 判定會把其他重解析點一併判為連結,故不單用。
- **Node 對尾端點、尾端空白照字面處理**:`fs.lstatSync('夾.')` 對實體資料夾「夾」得 `ENOENT`(Node 加 `\\?\` 前綴),`cleanFolder('夾.')` 因而建立並清空另一個名為「夾.」之資料夾,不動「夾」。故路徑名稱之比對不得仿 Windows 殼層去尾端點與空白:去除則「連結 夾 → 同層他項 夾.」判為同名而漏判(pt737b 曾依此規則實作,pt737c 改為只不分大小寫;防誤拒之理由不成立,因去尾端字元之寫法走不到判定)。
- **短檔名之取得**:`cmd /d /c for %I in ("路徑") do @echo %~sI`(`spawnSync` 帶 `windowsVerbatimArguments`、`windowsHide`),只取最末段;磁碟區未產生短名時回長名,測試須略過。以短名指定掛載點型連結時 `realpathSync.native` 解到指向處、上層列舉無該短名。
- **區分大小寫之目錄**:`fsutil file setCaseSensitiveInfo` 需系統管理員(失敗時離開碼仍為 0,看訊息),僅大小寫不同之案未實測。

## 二十九、`opt.replace`(R27;2026-12-02,主控任務 pt808,排程第 808 項之前置)

- **外掛之替換表須經 `values` 傳入**:`@rollup/plugin-replace` 6.0.3 於頂層形式下把 `include`、`exclude`、`delimiters`、`sourcemap`、`sourceMap`、`objectGuards`、`preventAssignment` 當外掛選項刪去,且 `options.values` 存在即另解;使用者之鍵若為此類名稱(或 `values`)會被吃掉或誤解。外掛以 `Object.assign({}, values)` 複製值表,`__proto__` 自有鍵被當原型設定而靜默遺失,故該鍵一律拒絕。`values` 形式與未給時之原頂層寫法產物逐位元組相同(下述對拍)。
- **外掛行為**(測試已釘住):識別字界線(前後不得緊接識別字字元,後方不得緊接 `.`);僅保護 `=` 賦值左側,`+=` 之左側仍被替換而使 rollup 解析失敗(建置 reject,不靜默);`transform` 與 `renderChunk` 皆套,故被打包之 CJS 相依與 ESM 相依同樣被替換;replace 在 commonjs 外掛之前,CJS 相依之運算式於轉換前即被替換。
- **檢測位置決定 V17 是否成立**:`rollupFile` 之 `fdTar` 於函數前段即建立、`rollupFiles` 先清空 `fdTar`、`rollupCode` 先寫暫存檔,故三處皆於各自之副作用之前檢測,並以快照轉傳;`rollupCode` 之「無效時不寫暫存檔」於行程內觀察不到(下游 `finally` 會刪),須以子程序包覆 `fs.writeFileSync` 計數。放行類變異(檢測置於暫存檔寫入之後)會於 cwd 留下 33 個 `temp-*-x.mjs`,使之後全套之 `unit-buildError` 3 案轉紅——**變異批次須於每個變異後比對 cwd 之項目並清除新增者**(測試規範 §10 第 6 點之同型;本輪首次全套因此 3 紅、清除後方可重跑)。修前原始碼跑新測試亦會因 `{ ...opt }` 展開拋錯之存取器而於 cwd 留下一個暫存檔,同樣須清除。
- **對拍之樣本須含被改之路徑**:`test-code-in/` 之樣本皆不含 `process.env.NODE_ENV`,內建替換路徑於其上不可觀察;另建含該運算式之 5 個樣本(含 `node_modules` 內之 CJS 套件之 `NODE_ENV` 分支)再對拍,並植入「NODE_ENV 值改變」之變異證其可觀察(320 格 288 格有差)。作法與格數見規則帳本 R27。
- **dspec V4 丙與〈不得改變〉之取捨**:V4 丙使讀 K3 例外之鍵之函數自動拒非一般物件之 opt;對既有函數新增此類鍵會改變非一般物件 opt 之既有呼叫,本輪保守沿用既有讀法(列待裁示)。
- **wsemi 之函數於本套件不可用**:內附 wsemip 為 wsemi 之 toolfp 版(檔案處理子集),`getOptReader`、`isPlainObj` 至 1.9.94 皆不在其匯出;本套件不依賴 wsemi 全套,故就地實作(`src/wptCommon.mjs`)並寫入回饋。

## 三十、README 之 API 標記區(R28;2026-12-07,排程第 981 項)

- **靜態讀 `.vue` 用 `vue-eslint-parser`,不用 `vue-template-compiler`**:後者之進入檔於載入時比對所在專案之 `vue` 版本,不同即拋錯(本套件被裝在各種 vue 版本之專案裡,即使只想用其 `parseComponent` 也過不了載入)。前者回傳之節點與註解位置以整個檔案為基準,節點帶 `parent` 回指(自寫走訪要跳過,否則無窮遞迴)。
- **「每個元件一列」之前先盤點標記實際指向什麼**:指向 `.vue` 之標記有一部分是只做 `Vue.component` 註冊之外掛檔(無 `<template>`),照單一元件讀只得一列空表;改列所註冊之元件。
- **JSDoc 內寫 HTML 註解字面,產出之文件頁看不到**(被瀏覽器當註解):要說明標記字樣,在 JSDoc 與給人看之段落以文字描述,不寫 `<!-- … -->`。
- **新舊版輸出對拍以全部自有套件之原始碼當語料**最省事也最有鑑別力:每套件以「預設標記」與「其 README 現有標記」各算一次,比標記區內容與警告;先以刻意植入之變異確認工具抓得到差異。他代理同時在改各套件 README 時案數會浮動,比的是同一刻之新舊兩版,不比前後次之案數。
- **接續輪之 mutcheck**:未追蹤之新檔整檔視為改動行,接續輪會把前一輪已驗之行再抽樣一次、本輪新行抽得稀;以 `--at <檔:行段>` 限定本輪行並放大 `--max` 全跑。
- **讀檔範圍之檢查要對「最後實際讀的那個路徑」**:匯入先解析為 `base` 再依序試 `base`、`base.mjs`、`base.js`;只檢查 `base` 在套件根內不夠——`base` 恰為套件根時,`套件根.mjs` 在根之外。另放寬 `files=` 之範圍時,追讀範圍不要跟著整體放寬(會改變 src 內入口之既有輸出),改依發出匯入之檔所在決定。
- **加了函數內之範圍後,以名稱為鍵之防循環集合會相撞**:函數內與模組層之同名者是兩個綁定,`seen` 之鍵要用宣告處(節點起點)而非區域名,否則經模組層別名繞回同名者被當成循環而漏列。
- **防遞迴只記「展開中」,不記「展開過」**:同一工廠可能先在被 `export *` 遮蔽處展開(結果丟棄)、後於別處轉出;記「展開過」即漏列,且只有這個情形測得出兩者之差。

## 三十一、建置產物不含建置機路徑(R30;2026-12-17,排程第 1277 項)

- **`rollup-plugin-vue` 5.1.9 有三處取用完整路徑**:非 production 之 scopeId、樣式 source map(`sources` 加整份 sfc 原始碼,由樣式注入器寫成 `<style>` 內之註解)、`<style module>` 類名(相對 cwd 之資料夾,跨磁碟機即完整路徑)。三者都能用正式選項處理(`beforeAssemble`、`style.postcssModulesOptions.generateScopedName`),不必改寫產出之字串。
- **`beforeAssemble` 拿不到檔名與原始碼**:包裝 `transform` 以 `AsyncLocalStorage` 帶入,多檔並行轉譯各自獨立。
- **scopeId 只取檔名＋原始碼不夠**(外掛 production 之取法):`<style src>`、`<template src>` 之內容不在原始碼內,兩個逐字相同之 sfc 會同 id,而樣式注入器依 id 去重,第二個元件之 CSS 永遠不注入。須把編譯後之模板與樣式(先去舊 id)一併入雜湊。
- **移除大量內容後,壓縮產物之區域名稱整批改變**(terser 依字元頻率配名):直接比文字會以為行為改了。比對法:另建未壓縮版比;或把兩版之綁定名依首次出現序正規化後比語法樹(逐一 `scope.rename` 於 1MB 之包超過 10 分鐘,改為一次由 references 改名)。
- **路徑偵測之誤命中**:`https://` 要以前綴判定排除;未壓縮產物含相依套件之 JSDoc 範例路徑,命中數須逐一看內容,不能只看數字。
- **`rollup-plugin-node-polyfills` 0.2.1 之 `__dirname`** 是去磁碟代號之完整路徑且反斜線未跳脫(值毀損),虛擬模組 id 是隨機字串而寫入 `.map`。
- **測試夾具放兩個名稱、層數皆異之資料夾,夾名帶標記字**,以子程序(cwd 為夾具根)建置後逐位元組比:`rollupFile` 之套件資訊與路徑解析皆依 cwd。

## 三十二、外部套件預設匯入之互通、內附 wsemi 換版並刪除自寫版(R32–R34、R18;2026-12-23,排程第 1494、818、1210、1440、1441 項)

- **`output.interop` 給常數會波及兩種不相干之引用**:commonjs 外掛為被打包之 CommonJS 之 `require('ext')` 產生代理模組,內容為 `export { default } from 'ext'`,常數 `'compat'` 使其取得 `ext.default`,具名成員全為 `undefined`(原本正常者壞掉);只有 `import * as ns` 之產物亦被改變。`interop` 可給函數 `(id) => 種類`,於產出時逐外部模組詢問(以此在 `moduleParsed` 記下「原始碼以預設匯入引用者」之作法**已於三十三節取代**:同一外部並存兩種引用時仍無解,相對路徑之外部模組查不到)。
- **掃描既有產物證明「常數可行」時,看不到被打包之 CommonJS 之 `require`**:掃描比的是 ES 預設匯入取得之值;代理模組要以「外部套件為帶 `__esModule`＋`default`＋具名、且被打包之 CommonJS 引用它」之夾具才現形。
- **`moduleParsed` 之 `importedIdResolutions` 依各 source 首次出現之順序排列**,與 `ast.body` 內含 `source` 之敘述去重後之順位一一對應,不必自行再解析一次。
- **換用共用函數後,「起點本身為連結」最易漏**:`fsTreeFolder` 不收連結為起點,自寫版收;`dist` 為目錄連結之套件會由可用變成拒絕。對拍之夾具除樹內之連結外,須含「起點本身為連結」。
- **共用函數以 `{ error }` 或 `null`、`''` 表示失敗,換用時逐站決定失敗怎麼辦**:`fsRealPath` 回 `null`(自寫版退回字面路徑)、`str2b64` 回 `''`(自寫版寫出毀損內容)、`fsCopyFile` 回 `{ error }`(自寫版拋錯);三處不接住都不會有測試轉紅,只會靜默產出錯的結果。
- **注入 fs 失敗之測試隨共用函數內部之呼叫次序而變**:`fsCleanFolder` 之前置讀取失敗新版改回說明字串(無 `code`),原「注入 EBUSY 即重試」之案改為斷言直接拒絕且內容不動——先確認仍為拒絕才改測試,不是為了轉綠。
- **原型污染類測試不要挑第三方函式庫也會讀的鍵**:把 `title` 掛到 `Object.prototype` 使 html 壓縮之函式庫壞掉而非被測物;改用只有被測物讀之鍵(`appClass`)。
- **全庫試建之作法**:把各套件之原始碼與 `toolg/` 複製到暫存夾,`node_modules` 以目錄連結引用(完成即拆),其中之 `w-package-tools` 連到指定版本之副本,照原建置腳本執行(腳本不改、輸出落在副本之 `dist/`);並以 Node 之 `--permission --allow-fs-write=<副本>` 限制只能寫入該副本,他套件即使腳本寫錯路徑亦不會被動到。138 套件一輪約 15 分。歸因另跑一輪「互通關閉」之變體:與舊版逐位元組相同者即只差互通。
- **eventemitter3 之 `emit` 於首個拋錯處中斷其餘監聽者**;於 worker 之 message 回呼內發送時,錯誤拋出即成宿主之未捕捉例外而結束行程。

## 三十三、互通改由外掛導向虛擬模組、寫入位置嚴格、工作目錄上層之識別比對(R32、R33、R34、R18;2026-12-23 pt1494b,排程第 1494 項)

- **rollup 之 `output.interop` 以外部模組為單位,不能區分「誰引用它」**:原始碼之預設匯入與 commonjs 代理模組之 `export { default } from 'ext'` 指向同一外部模組,只能同取一種。要分開,須在模組解析之前就把原始碼之預設匯入導向另一個識別字(虛擬模組)。
- **`interop` 給函數時,相對路徑之外部模組收到的識別字與記錄者不同**:產生輔助函數時傳入的是相對於輸出檔之路徑。以裸名稱測全綠,看不到;夾具須含「外部在子夾、引用處也在子夾」。
- **`syntheticNamedExports` 可保留延後取值**:虛擬模組交出「持有 `default` 之物件」,引用處即寫成 `持有物件.default`;若直接 `export default 取值(...)`,外部與本產物循環引用時於載入時就取到 `undefined`。
- **外掛於 `transform` 內呼叫 `this.resolve` 會與 commonjs 外掛互等**:其 `resolveId` 對一般匯入等待被引用模組載入完成,遇循環引用即不結束;解析時標為 require(`custom: { 'node-resolve': { isRequire: true } }`)者不等待。只在可能比中解析後位置時(正規式、絕對路徑)才解析。
- **未錨定之 `external` 正規式會比中 `\0` 起首之虛擬識別字**:`external` 給陣列時 rollup 連虛擬模組也拿來比,自建之虛擬模組因此被當成外部而產物引用不存在之模組;改以函數給予時 rollup 不拿 `\0` 起首者來問。另 `RegExp.test` 對帶 `g` 者隨 `lastIndex` 而每次不同,判定用 `search`。
- **產物內嵌自己之檔案不要經 `import`**:以絕對路徑 `import` 內附檔,使用者之 `external`(`/node_modules/`)比中安裝位置後,產物引用建置機之絕對路徑。開發時本套件不在 `node_modules` 內,測不出來;夾具須為安裝形態(`<暫存>/node_modules/<套件>/` 之實體複本)。
- **路徑之「是否為工作目錄或其上層」不能只比字串**:`\\?\`、`\\.\`、網路分享、8.3 短名、磁碟區 GUID 皆可指到同一資料夾;以 `fs.statSync(p, { bigint: true })` 之 `dev`、`ino` 逐層比對,六種寫法實測皆相同。驗「拒絕」時,沙箱內於工作目錄之排序前後各放一個兄弟項:只放一側看不出已刪掉一部分才失敗。
- **「給了而無效」取預設,對決定寫入位置之選項是破壞性的**:`fdTar: ''` 會清空並寫入預設資料夾。內部以空字串表示「未給」之呼叫(`rollupCode`、`rollupParfor`)須同輪改為 `null`。
- **`jobs` 為有 `length` 之非陣列或沒有 `length` 者,派工迴圈一次都不執行而 promise 永不落定**:以計數收尾之函數,先檢查輸入種類。
- **保護案不得對真實之根目錄、工作目錄呼叫真的清空函數**:`unit-cleanFolder` 原以真的 `cleanFolder` 測「拒絕 `/`、`.`、`..`」,平時全綠而無害,一旦拒絕條件被改壞(變異驗證即是刻意改壞)就會清空磁碟或 repo。改以只記錄之替身斷言「未呼叫清空」;跑變異前先盤查測試內對真實位置之破壞性呼叫,並另加執行期守門(擋允許範圍外之刪除、寫入與外連,記檔並使該案轉紅)。
- **逐支呼叫探測腳本之驅動,須把子行程之失敗傳到自己之離開碼**:本輪瀏覽器、external、體積三種探測首跑因安裝形態之副本缺 `package.json` 而全數 ENOENT,驅動仍回 0,讀輸出才發現沒有一項真的跑到。
- **全庫試建之順序於起跑前定好,以「舊、新成對」且「上次有差異者優先」進行**:先跑完全部舊版再跑新版時,機器被他工作占滿而變慢(每個由約 10 秒增為 1～3 分鐘),到時限仍沒有一個可比對之結果。中途停下改順序須重新排測試鎖,整機負載高時會多等數分鐘。差異不必靠另一次「關閉互通」之全量建置歸因:逐檔檢視內容(取值判定之出現次數、內嵌派發函數之體積)即可分類,另以少數套件關閉互通重建驗分類正確。
- **改錯誤訊息前,以「哪些測試會走到這個站點」盤點,不以訊息字樣盤點**:`rollupFileCore` 之訊息改為不回顯檔名後,`unit-buildError` 以「訊息含檔名」斷言而轉紅;該案經 `rollupVueToHtml` 間接走到,斷言內沒有任何舊訊息字樣,搜字樣搜不到,到全套才發現而須整套重跑。改動共用核心後,全部經由它之測試檔都要在全套之前單跑。
