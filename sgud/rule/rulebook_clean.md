# 規則帳本:清空資料夾、暫存檔與路徑判定

本檔為 `rulebook.md` 之分冊(2026-12-26 起,只搬移),總說明與〈分冊索引〉見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依〈分冊索引〉找到所在之檔.

本檔於 2026-12-30 續拆為 `rulebook_clean.md`(本檔)、`rulebook_wsemip.md`(只搬移,標題與內容不變);各條所在之檔見 `rulebook.md` 之索引,或以條號 Grep 本資料夾.

### R18 清空資料夾失敗即錯誤

本節之 〈wsemip 站點全集與判準〉、〈wpf 內嵌 bundle 站點全集與判準〉 已分冊,所在之檔見 `rulebook.md` 之索引.

(2026-10-16 run02 新增;主控裁示 Q5=K1、Q6;外審修正後定稿。)

- **規則**:①`cleanFolder` 改經 `cleanFolderStrict`:先拒絕非字串、空字串或含 NUL 者、根目錄、cwd 與其上層(由錯誤之路徑算出 `'/'` 時不得清空整個磁碟;**不論以何種寫法指向**:字串比較判為無關後,再以 `isCwdOrAbove` 取目標之 `dev`、`ino`〔64 位元整數〕與 cwd 及其實際位置之各層逐一比對,`\\?\`、`\\.\`、網路分享、8.3 短名、磁碟區 GUID、經連結之路徑皆相符即拒;任一方之識別取不到即拒〔目標不存在者除外〕;2026-12-23 pt1494b,修前此等寫法已刪去部分項目後才失敗)、目標本身為連結(符號連結、junction;**含 lstat 回報為資料夾之掛載點型目錄連結**,2026-11-30 pt737:判定由內附 wsemi 之 `fsGetEntryKind` 供給(2026-12-23 pt1494 起;原為就地之 `isRedirectDir`,31 種路徑新舊判定 0 差異),其以 `fs.realpathSync.native` 比對「目標實際位置之上層」與「上層之實際位置」〔去尾端分隔字元後逐字比較;實際路徑非 Windows 形式者不核對〕,不等即同連結拒絕;判準同 wsemi R-FS-REALDIR-01。**補判**(pt737b;名稱比對 pt737c 改定):上層相同而實際路徑之最末段名稱與目標者不同時,列舉上層,目標名稱之項目 `Dirent` 為連結即拒——指向同一上層內他項者由此擋下;名稱比對(兩處皆同)**只不分大小寫,尾端點與空白照字面**(Node 照字面處理,去除則「連結 `t` → 他項 `t.`」漏判);名稱相同之一般資料夾不多任何列舉;不單以 `Dirent` 判定(Dirent 對重解析點回報連結)。目標為資料夾而取不到實際路徑或列舉上層失敗者〔目標已不存在者除外,視為並發移除而續行〕以 `code[...]` 之 `WPT_CLEAN_FOLDER` 拒絕;內附 wsemi 1.9.128 起,目標仍存在而該失敗之碼為 ENOENT、ENOTDIR、EISDIR 者一律為 `code[EINVAL]` 而拒絕,見〈wsemip 站點全集與判準〉之「1.9.123 → 1.9.128」);再以 `w.fsCleanFolder` 清空,回傳非 success 或直接拋出即依錯誤碼處置:EBUSY、EPERM(Windows 下被占用之資料夾)、ENOTEMPTY、ENOENT(並發清空同一資料夾時項目已被他方刪除)以 wsemi 之 `delay`(`useSync`)同步重試 10 次、間隔 300ms(共 11 次嘗試、最長約 3 秒;最後一次失敗後不再等待),其他錯誤不重試;最終拋 R19 ④ 格式之 `can not clean folder[<絕對路徑>]: code[<code>] syscall[<syscall>] attempts[<次數>]`(2026-10-17 起不再引用 Node 之 `last.message`;`code` 為 `WPT_CLEAN_FOLDER`,`cause` 為原錯誤);成功回傳 `{ success }`(同前)。②`rollupFiles` 只在給定 fdTar(非空字串)時以同一函數清空,失敗即 reject 且不建置;未給 fdTar(回傳程式碼模式)不清空。③內附 `src/wsemip.umd.js` 為 wsemi **1.9.123** 之 toolfp 版(2026-12-23 排程第 818、1210、1440 項 pt1494 自 1.9.80 換入,同批換 `wpf.umd.js`、`wpf_pmSeries.umd.js` 並增 `wpf_evEmit.umd.js`,四檔逐位元組同 wsemi 之 `toolfp/dist`、`toolparfor/dist`,見〈wsemip 站點全集與判準〉末段「1.9.80 → 1.9.123」。此前為 1.9.80:2026-11-26 排程第 667 項 m667a 自 1.9.18 換入,三檔逐位元組同 wsemi repo 之 `toolfp/dist`、`toolparfor/dist` 與 npm 發布之 wsemi@1.9.80;列舉函數第 2 參數改為 `opt`,本套件唯一站點 `src/getFiles.mjs:9` 同批改為 `{ levelLimit: 1 }`,其餘站點之可觀察差異只在訊息文字與誤用輸入,見〈wsemip 站點全集與判準〉末段「1.9.18 → 1.9.80」;其前 2026-10-17 任務20261017051850 run01 自 1.9.17 換入 1.9.18,對本套件無可觀察差異;其前 2026-10-16 任務20261016181137 run01 自 1.9.16 換入 1.9.17;fsCleanFolder 失敗一律回傳 `{ error }`——1.9.17 起清空前之檢查亦然,不再同步拋出,且 `error` 恆 truthy:真 Error 與非空字串原樣、其餘轉字串;以 lstatSync 判型別故懸空連結不中斷)。`cleanFolderStrict` 對「回傳 `{ error }`」與「直接拋出」兩種形狀同判,故 1.9.16 與 1.9.17 皆適用;該 catch 分支於 1.9.17 起實際不可達(真 fs 下),刻意保留(防禦,由 `unit-wsemipContract` 以假 `w` 守;`src/buildCheck.mjs:576` 註解已寫明兩版形狀)。內附 `src/wpf.umd.js`、`src/wpf_pmSeries.umd.js`(rollupParfor 產物內嵌之 parfor 執行期,**非 wsemip**,來源 wsemi `toolparfor/dist`)納入同一版本更新規則,2026-10-16 任務20261016181137 run02 同步為 1.9.17(原 1.8.42),2026-10-17 任務20261017051850 run01 同步為 1.9.18,見〈wpf 內嵌 bundle 站點全集與判準〉。
- **理由**:原 cleanFolder 原樣回傳、rollupFiles 丟棄結果,清空失敗(子資料夾被占用、目標為檔案)時建置照常、舊檔殘留而隨 dist 發布;全庫 116 支 `toolg/cleanFolder.mjs` 皆裸呼叫不看回傳,改為拋錯即全部自動生效(離開碼 1)。Node v24.19.0 之 `fs.rmSync` 之 `maxRetries` 於 Windows 對被占用資料夾(EPERM)不重試(實測 0ms 即拋),故自寫迴圈。對標 vite(emptyOutDir 拋錯、無重試)、webpack(output.clean 失敗即 fatal)、fs-extra(拋錯)。
- **站點**:`src/buildCheck.mjs`(`cleanFolderStrict`)、`src/cleanFolder.mjs`、`src/rollupFiles.mjs`、`src/wsemip.umd.js`(皆已套);內嵌 bundle 之版本更新規則另含 `src/wpf.umd.js`、`src/wpf_pmSeries.umd.js` 與其使用處 `src/rollupParfor.mjs` 之 `genParforCode`/`genParforCoreCode` 模板,及 `src/wpf_evEmit.umd.js` 與其使用處 `src/rollupWorkerCore.mjs` 之 outer 模板(已套 1.9.123)。建置類之呼叫端(`rollupFiles`,及經它之 `rollupVueToHtml`)另給 `fpsSrc`,來源位於目標之內即拒(R39)。
- **已知限制**:清空失敗時已刪之項目不還原(同 vite、webpack);rollupFiles 之清空錯誤非 RollupError,呼叫端自接 catch 印出者 exit 0 且無 `[RollupError]` 字樣(w-pksupdate 偵測缺口,主控另案);同步等待期間本行程之事件迴圈被阻塞(cleanFolder 為同步 API);同一輸出資料夾之並發建置(兩支建置同時清空並寫入)不支援(後清空者會刪掉先建置者之產物);EACCES 等權限錯誤不重試;指向**同一上層資料夾內他項**之掛載點型目錄連結,下列兩種判不出,清空即清掉該他項之內容:①以 8.3 短檔名指定該連結(上層列舉中無該名稱之項目;主控已定為殘留缺口);②連結與他項之名稱僅大小寫不同(區分大小寫之目錄,建立需系統管理員,未實測),名稱比對視為相同而不列舉;清空之資料夾內若有指向同夾他項(先被刪除)或已懸空之掛載點型連結子項,內附 wsemip 以 ENOENT 失敗(重試用盡拋 `WPT_CLEAN_FOLDER`,不誤刪夾外);掛載於資料夾之磁碟區(含無磁碟代號者)、網路磁碟與 `subst` 磁碟之實際路徑未於實機驗證(取不到實際路徑即拒絕);檔案系統不提供 `dev`、`ino`(兩者皆為 0)時,任何既存之目標皆會被判為 cwd 或其上層而拒絕(安全側,未見實例)。
- **掛載點型目錄連結之站點**(盤點:`git grep -n --untracked -E "lstatSync\(|isSymbolicLink\(\)" -- src bin ':!src/*.umd.js'`):`cleanFolderStrict` 之目標(已套;呼叫端 `cleanFolder`、`rollupFiles`、經 `cleanFolder` 之 `genDocsDist`、經 `rollupFiles` 之 `rollupVueToHtml`);`docsCommon` 之 `walk` 以 wsemi `fsTreeFolder` 之 `useLinkKind` 判連結(2026-12-23 pt1494 起;連結與種類不明者皆不跟進。`fsTreeFolder` 不收連結為起點,故 `walk` 先以 `fsRealPath` 取起點之實際位置再走訪,路徑仍以傳入者起算);資料夾內之子項由內附 wsemip 清空時只移除連結本身(`unit-cleanFolder` 守)。
- **測試**:`test/unit-cleanFolder.test.mjs` 74 條(工作目錄及其上層以 8 種寫法指向者於自建沙箱實跑,沙箱內於工作目錄之排序前後各放兄弟項以證明無任何一項被刪;識別取不到、目標不存在、64 位元比對以替身驗;名稱僅尾端點或空白不同之連結與他項 4 種實機配置與替身列、名稱帶尾端點或空白之實體資料夾不誤拒〔pt737c〕;被占用與掛載點型連結者只在 Windows 實跑;掛載點型連結夾具 `test/tools/mountLink.mjs`〔`mountvol` 取磁碟區 GUID,指向處一律為夾具內資料夾,以 `rmdirSync` 拆除〕;三入口〔`cleanFolder`、`rollupFiles`、`genDocsDist`〕各測指向他處與指向同層他項兩種配置;一般資料夾之「不列舉」以包裝 `fs.readdirSync` 計次;8.3 短名之實體資料夾以 `cmd` 之 `%~sI` 取短名〔磁碟區未產生短名者略過〕;掛載點型連結之判定(原 `isRedirectDir`,現經 `fsGetEntryKind`)各路徑形式、補判與取實際路徑／列舉失敗以替身 `fs.realpathSync.native`、`fs.readdirSync` 跨平台驗;2026-11-30 pt737c 變異 23 個〔連結判定 11、補判 9、名稱比對恢復去尾端字元 3〕全殺);runin 訊息見 `test/unit-buildCheck.test.mjs` 末 1 條;內附 wsemip 之契約見 `test/unit-wsemipContract.test.mjs` 22 條(2026-11-26 m667a 起:原 17 條〔此處以下所列〕＋同版守門 1 條＋getFiles 站點由 1 條擴為 5 條,見〈wsemip 站點全集與判準〉末段;假 `w` 驗 cleanFolderStrict 對兩種錯誤形狀之同判:暫時性重試/耗盡/不重試/字串錯誤 7 條;真 bundle 之 fsCleanFolder 4 條、fsCreateFolder 3 條、getFiles 1 條〔現為 5 條〕、pmSeries 與 isestr 2 條。其中「前置檢查(lstat)失敗不同步拋出」2 條於 1.9.16 之 bundle 紅、1.9.17 綠,為版本差異之判別證據;變異 4/4 被殺);內嵌 wpf 之契約見 `test/unit-wpfContract.test.mjs` 6 條(對新舊 wpf 皆綠之版本中立契約,變異 5/5 被殺)。

### R20 暫存檔清理失敗之留痕:一行警告,不印 Error 物件,不拋,不覆蓋建置之原始錯誤

(2026-10-17 任務20261017051850 run01 新增;主控裁示 P3;w-pksupdate 第 41 項 D8。)

- **規則**:
  ①產製 API 之暫存檔(`./temp-<id>-*`:rollupCode 之輸入檔;rollupWorker 之 `-nw`、`-ww`、`-mg`;rollupParfor 之 `-parforCore-src`、`-parforCore-tar.wk.umd`、`-parfor-src`)清理只經 `src/wptCommon.mjs` 之 `rmTempFile(fp)`(單一擁有者),置於各 API 之 `finally`(R9 ②;rollupCode 原用 `unlinkSync`,2026-10-17 起齊為 `rmSync force`)。
  ②`fs.rmSync(abs, { force: true })`(不存在不算失敗);**路徑於進入時即固定為 `path.resolve(fp)`**(各 API 自 1.1.45 之後於進入時即以當時之工作目錄組成絕對路徑〔R38〕;重試等待期間宿主若 `process.chdir()`,相對路徑會改指他處而刪錯檔或靜默略過,外審 sol1 實測);EBUSY、EPERM、EACCES(Windows 下防毒掃描或索引服務暫時占用;EACCES 於 2027-01-01 ng2155 加入)重試 3 次(共 4 次嘗試)、間隔 100ms(非同步,不阻塞事件迴圈);其他錯誤碼(EIO、ENOTDIR…)不重試。
  ③重試後仍失敗只 `console.log` **一行**警告:`warning: temp file[<絕對路徑>] was not removed: code[<code>] syscall[<syscall>]; the build result is not affected, please remove it manually`(`code` 缺則用 `name`;無 `syscall` 則省略該段;絕對路徑為 `path.resolve(fp)`,不引用 Node 的 `message`,見 R19 ④);**不得 `console.log(err)` 印出 Error 物件**——其堆疊框會被 w-pksupdate 之 R15(`detectPrintedFailure`)判為建置失敗,而此時建置實際已成功;**不拋錯**——不使成功之建置失敗,亦不覆蓋建置之原始錯誤(失敗時 reject 的仍是建置之真因)。
  ④警告行不含堆疊框行(`^\s+at .+:\d+:\d+`)、不含 R19 各訊息之字樣(`can not clean folder[`、`invalid opt.` 等)、不含 `RollupError`、不含 w-pksupdate `FATAL_WORDS` 之字樣(`rm指令失敗` 等中文固定字樣);核對作法:以 w-pksupdate 當版 `src/ectScripts.mjs` 之 `detectPrintedFailure(out, err)` 餵入警告行輸出須回傳 `null`、餵入修前 `console.log(err)` 之輸出須回傳堆疊判定(2026-10-17 實測見報告;唯讀參考,不入本 repo 測試以免耦合他 repo)。
- **已知限制**:警告行含**外來文字**——絕對路徑(cwd、檔名)與 rollupCode 之 `name`(暫存檔名含 name)由使用端決定;若其本身含 w-pksupdate 固定字串(如 `name: 'invalid opt.good'`、cwd 含 `rm指令失敗`),警告行會被該字串清單命中而誤判(外審 sol1 實測);「完整原樣路徑」與「整行絕無任意固定子字串」無法僅靠模板文字同時保證,須由下游偵測端處理(不處理:現實上屬病態命名)。
- **理由**:原 `console.log(err)` 於清理失敗(建置已成功)時印出整個 Error 物件(含堆疊框),被 w-pksupdate 之 R15 誤判為建置失敗而中止排程;但吞掉清理錯誤又使殘留檔無從察覺,故留一行含 `code` 與絕對路徑之警告。
- **站點全集與判準**:rollupCode(1 檔)、rollupWorker(3 檔)、rollupParfor(3 檔)之 `finally` 共 3 處呼叫點,已全套;rollupFile 恆不寫暫存檔(R14),rollupFiles/rollupVueToHtml/extractHtml 無暫存檔,不適用。
- **測試**:`test/unit-tempCleanup.test.mjs`(三個 API × 清理持續失敗/暫時失敗後成功/建置失敗兼清理失敗;注入 `fs.rmSync` 於暫存檔路徑拋 EPERM 並帶亂碼訊息,斷言:建置成功時仍 resolve 且產物存在、恰一行警告/檔、含絕對路徑與 code、不含亂碼訊息、無堆疊框、console 引數皆為字串;建置失敗時 reject 的是建置真因)；`rmTempFile` 之重試語意 8 條(第 4 次才成功、EPERM 與 EACCES 亦重試、持續失敗恰 4 次、其他碼不重試、預設間隔 ≥90ms、等待期間事件迴圈可跑計時器、重試期間 `chdir` 不刪他處同名檔)。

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

### R39 全部輸入檢測先於清空、建立資料夾;來源不得位於將清空、將改寫之資料夾內

(2026-12-28 排程第 1743 項新增,晚於 1.1.45;外審 A1、B1、B6.)

- **規則**:
  1. 會清空、建立或改寫資料夾之函數,先驗完全部輸入(型別、來源夾與**每一個**來源檔存在、重疊)才動磁碟.輸入無效時,既有之輸出檔不變,不存在之輸出夾不建立.
  2. 來源與目標之重疊,以路徑字串與連結解開後之實際位置(內附 wsemi 之 `fsRealPath`)各判一次,任一成立即拒;實際位置取不到者無從證明不重疊,亦拒(`genDocsExams` 於所在磁碟不存在時例外:其上沒有檔案可被覆寫,以路徑字串判定,其後於寫檔或讀檔時失敗).
  3. 清空者(`rollupFiles`、`rollupVueToHtml`、`genDocsDist`):來源在目標之內即拒.只逐檔覆寫者(`genDocsExams`)另含目標在來源之內.
- **理由**:原先清空再逐檔檢查,檔名打錯一個即失去整個 `dist`;來源在輸出夾之內者,來源被清掉或被原地改寫而不報錯.
- **站點全集與判準**(盤點指令見 `rulebook_inventory.md` 之 R39 列):

| 站點 | 判準 |
|---|---|
| `src/rollupFiles.mjs` | 已套:`fns`、`replace`、逐檔 `findFpSrc` 之後才 `cleanFolderStrict(…, { fpsSrc })` |
| `src/rollupVueToHtml.mjs` | 已套:`src`、`tar`、`fpVue` 先驗;清空經 `rollupFiles`,`src` 在 `tar` 之所在夾內即拒.`bInline` 為 `true` 者不清空,不檢查 |
| `src/rollupFile.mjs` | 已套:來源檔、`replace`、檔名回呼之後才建立 `fdTar`;不清空,只寫 `<名稱>.<格式>.js`,來源可在 `fdTar` 內 |
| `src/genDocsExams.mjs` | 已套(R21 ⑦) |
| `src/genDocsDist.mjs` | 本即如此(R24 ④) |
| `src/rollupWorker.mjs`、`src/rollupWorkerCore.mjs`、`src/rollupParfor.mjs` | 不清空、不建立資料夾,只寫 `fpTar` 一檔,參數檢測先於寫檔;`fpTar` 等於 `fpSrc` 者不查(使用端指定之單一檔) |
| `src/extractHtml.mjs` | 不清空,只寫 `fpHtml` 一檔 |
| `src/cleanFolder.mjs` | 沒有來源可查;保護依 R18 |

- **刻意之界限**:工作目錄本身為連結而未給 `fdSrc` 者,不檢查 `./` 是否為資料夾(內附 wsemi 之 `fsIsFolder` 對連結回 `false`),只查來源檔是否存在.
- **來源所匯入之檔不檢查**:`rollupFiles` 只查 `fns` 各檔本身是否在輸出夾內;入口直接或間接匯入之檔放在其中者,清空後即不存在而建置失敗.要查全部匯入須先打包一次,故不查,改於 README 與 JSDoc 寫明不得如此放置(2026-12-29 pt1875 裁定;外審 D1).
- **測試**:`test/unit-inputBeforeWrite.test.mjs`、`test/unit-genDocsExams.test.mjs`〈重疊〉各案、`test/unit-rejectShape.test.mjs` 站點 29、51、52、54.

### R40 rollupFiles:輸出檔相同即拒,先於清空

(2026-12-29 pt1875 新增,晚於 1.1.46;外審 D2、D7.)

- **規則**:
  1. 給定 `fdTar` 時,清空與建置之前先以 `getOutName`(`src/rollupFile.mjs`,`rollupFileCore` 同用)算出每個入口之輸出檔;有相同者(不分大小寫,各平台一致;以內附 wsemi 之 `foldFileName` 判定)即以 `WPT_DUPLICATE_OUTPUT` 拒絕,訊息列出相撞之入口名,`err.duplicates` 為其分組.同一檔名列兩次者亦同.
  2. 算得之名稱交給單檔建置沿用(內部參數 `internal.out`),故 `hookNameDist` 每個入口只呼叫一次,其拋錯先於清空.
  3. 交給單檔建置之 `opt` 不含 `fns`(每檔各複製一次即隨入口數平方成長).
- **不適用**:`rollupFile` 單檔(覆寫既有檔為正常用法);未給 `fdTar` 者(各自回傳程式碼);`rollupVueToHtml` 只有一個入口.
- **理由**:原由後寫者覆蓋先寫者而整批仍成功,少一個輸出檔而沒有訊息;不分大小寫,因兩檔名只差大小寫時在 Windows 為同一檔,而在他平台為兩檔.
- **為何不用 `toLowerCase`**(2027-01-02 改):JavaScript 把詞尾之 `Σ` 轉為 `ς`,`İ` 轉為兩個字元,與 Windows 之逐字元摺疊不同(實際建檔:`ΑΣ_x` 與 `ασ_x` 為同一檔,`ας_x` 為另一檔).以它作鍵,前一組會後寫覆蓋先寫而不報錯,`ΑΣ_x` 與 `ας_x` 則誤判為同名.路徑比對之鍵一律用 `foldFileName`,不自寫對照表.
- **測試**:`test/unit-outputNames.test.mjs`、`test/unit-rejectShape.test.mjs` 站點 54.
