# 規則帳本:範例頁、部署與 README

本檔為 `rulebook.md` 之分冊(2026-12-26 起,只搬移),總說明與〈分冊索引〉見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依〈分冊索引〉找到所在之檔.

### R21 範例頁自給自足:genDocsExams 產製 docs 之範例頁,不依賴 npm 之 CDN

(2026-11-01 任務20261101202155 wpt257 新增;使用者裁示:範例頁自給自足,README 改指 gh-pages。起因:自有套件 2026-10-28 起只發布至 Verdaccio,npmjs 停更,各套件 `toolg/gDocsExams.mjs`/`gDocExams.mjs` 所產之 `cdn.jsdelivr.net/npm/<名>@<現行版號>/dist/…` 於發布後 404。**2026-11-02 任務20261102100136 wpt268 改版**:使用者裁示「各自有套件的 dist,應該都放在自己 repo 內 docs/dist」「genDocsExams 改成:其他自有套件的引用一律改寫成對方的 gh-pages 網址」「撤掉 docs/libs/」〔規格 `自有套件之瀏覽器端取用與gh-pages` 規則 1、3〕:不再複製其他自有套件至 `docs/libs/`、移除複製 dist 之選項〔`fdLibs`、`fdNodeModules`、`bCopyDist`、`bDistMap`,原則 14 不留相容〕,dist 改由 R24 `genDocsDist` 負責。)

- **規則**:各套件 `toolg` 一律呼叫 `src/genDocsExams.mjs` 之 `genDocsExams(opt)`(同步,回傳 `{ name, examples, inplace, rewrites, keeps, warnings }` 並印主控台),不再自寫複製與取代:
  ①`opt.fdSrc`(預設 `./examples/`;給 `''`/`null` 表示無範例頁,只原地改寫 `fdTar` 既有頁面)遞迴複製到 `opt.fdTar`(預設 `./docs/examples/`);`opt.files` 可只複製指定檔(給了不遞迴 fdSrc,用於範例檔在專案根之 w-howler 類;各項為相對 `fdSrc` 之路徑或位於其內之絕對路徑,先轉為相對路徑才檢查連結與組成輸出位置〔晚於 1.1.46〕,位於其外者拒絕);只有副檔名在 `opt.extsText`(預設 `.html .htm .js .mjs .css`,不分大小寫)者讀成文字改寫,其餘與「無改寫之文字檔」皆**位元組原樣複製**(非 UTF-8 編碼之檔不被破壞);改寫者保留 BOM 與換行。
  ②**dist 不由本函數複製**(2026-11-02 wpt268 起;沿革:wpt257 預設複製→wpt257b 預設不複製並保留 `bCopyDist`/`bDistMap`→wpt268 一併移除):dist 由 R24 `genDocsDist`(`toolg/genDocsDist.mjs`,`script.txt` 於 `git add` 正上方、所有建置之後)複製到 `docs/dist/`,隨 `docs/` 提交與部署。`opt.fdDist`(預設 `./dist/`)僅用於判定範例檔之相對 dist 引用是否指向本套件之 dist、自身網址之 `/dist/…` 路徑是否有效、重疊檢查;`opt.fdTarDist`(預設 `./docs/dist/`)為 dist 在站台內之位置,用於計算改寫後之相對路徑與略過其內之檔,**不被寫入**。**本套件自身之 `../dist/…` 引用保持原字串**(站台上即 `docs/dist/`);僅當「原引用(相對於檔案目前位置)指向專案 `fdDist` 內之檔,而該位置在 fdTar 不再指向 fdTarDist 之同一檔」(如範例檔在專案根、引用 `dist/x.umd.js`,複製到 docs/examples 後失效;fdTar 內既有頁面之 `../../dist/x.umd.js`;或 fdTar 改在 docs 根)才改寫為指向 fdTarDist 之相對路徑,並計入 `rewrites`。引用之前一字元為 `[\w./:@~-]` 者(完整網址、`assets/dist/`、`vendor/…/dist/`)不是本套件 dist 之引用;解析後不在 fdDist 內者亦不動。**不驗證 dist 內有無被引用之檔**(與 dist 建置之先後無關;dist 不存在或為空由 R24 報錯)。
  ②之二**一併原地改寫 `fdTar` 內既有之文字檔**(`opt.bInplace`,預設 `true`):各套件在 `gDocsExams`/`gDocExams` 之前已有其他步驟把頁面寫進 `docs/examples/`(Vue 類之 `gDistApp` 產 `app.html`〔`app.umd.js` 為 bundle〕、`gExtractHtml` 產 `test-html/`),這些頁面內之自有套件網址規則同複製來之檔(③);副檔名限 `extsText`;本次由 fdSrc 複製覆蓋者已處理過不重複;`fdTarDist` 位於 fdTar 內時其內之檔略過;內容無變動不寫檔(保留 mtime);連結不跟進並警告;回傳 `inplace`(相對 fdTar,僅列有變動者)。因此本函數須在產製這些頁面之步驟之後執行(現行 Vue 類 `script.txt` 皆已如此,實測 w-leaflet-vue、w-aggrid-vue)。
  ③範例檔內指向其他自有套件(`wsemi`、`w-` 開頭小寫連字號名)之網址——`cdn.jsdelivr.net/npm`、`fastly.jsdelivr.net/npm`、`unpkg.com`,`https:`/`http:`/無協定,未釘版/`@latest`/`@x.y.z`/`@範圍`;**以及本套件擁有者(package.json 之 `repository`,小寫)之 gh-pages 網址 `https://<擁有者>.github.io/<名>/dist/…`**(gh-pages 網址之 `/dist/` 以外路徑〔`/examples/…`、`/global.html` 等導覽連結〕與 `/dist/` 資料夾本身不動、不警告;擁有者不明或他人之 github.io 不辨識)——**一律改寫為 `https://<擁有者>.github.io/<名>/dist/<檔>`**(主控 dspec〈自有套件之瀏覽器端取用與gh-pages〉規則 2、3:使用者 2026-11-02「引用其他自有套件一律改寫成對方的 gh-pages 網址」):擁有者取本套件 package.json 之 `repository`(自有套件皆同一擁有者);不釘版、一律 `https`;`?`、`#` 尾段與 `%` 編碼保留;**不複製其檔、不讀 `node_modules`,本機有無該套件皆然**(原 wpt257/wpt257b 之「就地化到 `docs/libs/`」撤除);已是此形態者原樣保留(不計 `rewrites`、不警告),`http:`/無協定形態之 gh-pages 網址正規化為 `https`。指向本套件自身(名稱取自 package.json 之 `name`,不寫死)者,路徑須以 `/dist/` 開頭,改指 fdTarDist 之同一檔(相對路徑)。`opt.keepCdn`(預設 `['w-demores']`,資源型、檔案大)內之套件保留原網址,計入 `keeps`,不警告;給 `[]` 則一般處理。
  ④第三方套件(`vue`、`lodash`、`@babel/polyfill`…)與外形相似者(`wsemi-extra`、`wsemi.js`、`w-x_y`、`wx-foo`、`@w-scope/w-x`、`Wsemi`、`gh/`、`raw.githubusercontent.com`、他主機)網址一律不動。
  ⑤**無法改寫不拋錯,保留原網址並列入 `warnings`**:⑤之一他自有套件之網址,擁有者不明(無 `repository`、非 GitHub)者,或路徑不是單純之 `/dist/<檔>`(`isSimpleDistPath`:以 `/dist/` 開頭、其後各段非空且非 `.`/`..`、解碼後無反斜線、原字串無 `%2F`;故 `/res/…`、`/dist/`、含 `..`/`.`/空段/反斜線/`%2F` 者皆是——gh-pages 站台只提供 `dist/`,`keepCdn` 內之套件優先不受此限);⑤之二網址含 `${…}`/`{{…}}`、網址無檔案路徑、`%` 無法解碼、自身網址路徑不在 `/dist/` 下或跳出 dist、連結(符號連結、junction)略過。(**不再有**「本機找不到」「dist 不存在/為空/引用之檔不在 dist」類警告。)
  ⑤之三主控台印出時,同類警告歸併:多頁各有一則(同網址、同原因)者印一列 `warning xN: <不含檔名之全文>`,單則印全文;回傳之 `warnings` 仍逐則完整(含檔名)。
  ⑥只增不刪:不清空任何目標資料夾(`docs` 由各專案之 `cleanFolder('docs')` 先清);不跟進連結;冪等(重跑內容與摘要皆同,來源不動)。**`files` 之項目其路徑任一段(`fdSrc` 以下)為連結者,同樣略過並列入 `warnings`**(晚於 1.1.45);`fdSrc`、`fdTar` 本身可為連結。
  ⑦錯誤一律為帶 `WPT_DOCS_` 碼之 Error 物件(R19),**且先於任何寫入**(`dspec/輸入參數之檢測機制.md` V17):`WPT_DOCS_INVALID_OPT`(opt 為非一般物件:字串、數字、布林、陣列、函數,2026-12-23 pt1494 起另含類別實例、`Map`、`Date`、不可讀者〔R33〕;訊息固定為 `invalid opt: must be an object`,不回顯值〔K9、V19〕;由與 R24 共用之 `readOpt` 拋出)、`WPT_DOCS_INVALID_PKG`(package.json 讀不到/非 JSON/無 name;訊息不引用 Node fs 之原訊息,見 R19 ④)、`WPT_DOCS_SRC_NOT_FOUND`(fdSrc 非空而不存在或非資料夾;`files` 內之檔不存在或跳出 fdSrc)、`WPT_DOCS_PATH_OVERLAP`(fdTar 等於或位於來源 fdDist/fdSrc 之內,不把產物寫進專案之 dist,`files` 給定時 fdSrc 不計;晚於 1.1.45 起另含:fdDist、fdSrc 或 `files` 之檔位於 fdTar 之內〔會被原地改寫〕、輸出檔經 fdTar 內之連結指到 fdTar 之外、實際位置取不到;皆以路徑字串與實際位置各判一次〔R39〕;fdTarDist 不被寫入,不檢查)。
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
  ④git 一律以 `execFileSync('git', [引數…])` 執行,不經命令直譯器(晚於 1.1.46):專案路徑與遠端網址可含空白、`$`、`%`、`&`、引號;網址之前置 `--`,以 `-` 起首者不被當成選項。
  ⑤遠端有無 `gh-pages` 分支以 `git ls-remote --exit-code --heads -- <網址> refs/heads/gh-pages` 之離開碼判定(晚於 1.1.47,函數 `remoteHasBranch`):0 為有,複製後部署;2 為連得上而沒有,才另建無歷史之分支;其餘為連不上、無權限或不是倉庫,印「無法連到遠端,未部署」並以 `exit 1` 結束.分支存在而複製失敗者亦 `exit 1`,不另建.不以 `git clone` 之成敗判定:網路中斷會被當成沒有分支.分支須給完整參照名:只給 `gh-pages` 者依路徑尾段比對,會比中 `x/gh-pages`.
- **站點全集與判準**:`bin/gh-pages.mjs` 內無 `execSync`(`git grep -n "execSync" -- src bin toolg` 為 0 處)、`planProjDist`、`provideProjDist`、`--no-dist`、`--dist-map`(0 處,見頂部盤點表);部署內容＝`-d` 資料夾內容＋`.nojekyll`。
- **已知限制**:`-d .`(專案根)因暫存夾位於專案內而無窮遞迴,為修改前即有之限制,未處理;`copyRecursive` 以 `statSync` 複製 `-d` 內容,`-d` 內之連結會被跟進(修改前即有,本輪未動)。
- **測試**:`test/unit-ghPagesDeploy.test.mjs`(⑤之四案:分支存在、不存在、遠端不存在、分支存在而複製失敗,各斷言離開碼、遠端分支之提交數、暫存夾已清除;路徑與網址含空白、`$`、`%`、`&`、引號、反引號者照常部署,含雙引號或以 `-` 起首之網址原樣交給 git 2 案;假專案為暫存夾內之本機 git 倉庫,origin 指向同夾內之本機 bare 倉庫,測試先斷言 origin 在暫存夾內;子行程實跑 bin,以 `git ls-tree`/`git show` 驗遠端 `gh-pages` 分支內容與位元;套件宣告、`docs/dist/`〔含子資料夾、二進位、`.map`〕原樣部署、專案根有 `./dist/` 而 `-d` 內無 `dist/` 時不提供、`-d` 內有 `dist/` 時不被專案根覆蓋且無衝突警告、已移除參數被忽略、`-d` 語意不變、`-d` 不存在或為空、`-d` 為 dist、再次部署與無變更、origin 失效)。對修前〔HEAD 之 bin〕跑同一測試檔:4 紅 6 綠(紅者為「不提供專案根 dist」之 4 案;綠者為行為本不變之案例)。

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
  ③其餘字樣 `<本套件名>@x.y.z` 換成 package.json 之現行版號:名稱與兩個點皆為字面,`x`、`y`、`z` 為數字;名稱之前不得緊接英數字、`-`、`_`、`.`(`/` 可以,網址內之 `/npm/<名>@x.y.z` 照換);取代字串不經 `$` 展開(晚於 1.1.46;原正規式之點為任意字元且無前邊界,`<名>@2026-01-02` 與名稱以本套件名結尾之他套件皆會誤改)。
  ④取不到擁有者(無 `repository`、非 GitHub 主機):**不拋錯**,網址不改寫,`console.log` 一行 `warning: …` 並計入回傳之 `warnings`(僅當 README 確有可改寫之網址時;只有非 `/dist/` 網址者不警告,晚於 1.1.46);版號替換照常。
  ④之二(晚於 1.1.46)網址能否改寫由 `src/ownPkg.mjs` 之 `parseCdnUrl` 判定,與 R21 ③⑤共用:含 `${…}`/`{{…}}`、`%` 無法解碼者,以及以 `/dist/` 開頭而不是單純檔案路徑者(含 `..`、空段、反斜線、`%2F`),保留原網址並警告;無路徑者與 ② 所列不動者不警告。
  ⑤內容無變動時不寫檔(原為無條件寫檔);回傳 `{ changed, rewrites, warnings, api }`(原回傳 undefined,呼叫端皆忽略;`api` 為 2026-12-07 起之 API 標記區結果,見 R28)。
- **理由與依賴**:同 R21。README 之網址指向各套件 gh-pages 之 `dist/`,該 `dist/` 由 R24(`genDocsDist` 於建置時把 `./dist/` 複製到 `docs/dist/`,隨 `docs/` 部署)產生,故:有 dist 之套件須在 `script.txt` 於 `git add` 上方加入 `node toolg/genDocsDist.mjs`(wpt268 起;取代 wpt257b 之「R23 部署時提供」,亦取代 wpt257 所述之「13 套件新增只複製 dist 之 `toolg/gDocsExams.mjs`」);README 引用**其他**自有套件(例 w-serv-* 引用 w-conver-hapi 之 client)時,對方套件亦須已發布過含 `docs/dist/` 之版本。
- **站點全集與判準**:盤點 2026-11-01(主控任務 20261101202155 之 `scan/scanOwnCdn.json`):README 有 `/dist/` CDN 網址者 44 套件 50 處(48 自身釘版、2 他套件未釘版〔w-serv-broadcast、w-serv-webdata 引用 w-conver-hapi〕);其中 13 套件無 `toolg/gDocsExams.mjs`/`gDocExams.mjs`(w-comor-hapi、w-comor-mqtt、w-comor-socketio、w-websocket-client、w-comor-websocket、w-conver-hapi、w-conver-socketio、w-conver-ws、w-conver-ws-client-webworker、w-serv-broadcast、w-serv-webdata、w-runq-ws、w-serv-hapi),其 gh-pages `dist/` 由 R23 提供即可。README 內 `raw.githubusercontent.com` 形態(w-mousekey 等 11 處)非 CDN `/dist/`,本規則不處理。
- **測試**:`test/unit-modifyReadme.test.mjs`(11 種網址形式、Markdown/反引號/引號/同行多網址邊界、徽章與相似者不動、版號替換維持、無對應不寫檔〔mtime〕、CRLF 與 BOM 保留與冪等、8 種 repository 形式、4 種取不到擁有者、以未改之 `toolg/modifyReadme.mjs` 於假套件夾執行)、`test/unit-ownPkgText.test.mjs`(③ 之邊界與字面、④之二 兩處同一判定、R21 ① 之 `files` 絕對路徑)。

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

### R31 範例頁不帶動作檔(`actions`)

(2026-12-22 新增,使用者裁示。)

- **規則**:`parseVueCode` 取 `tmp`、`data`、`mounted`、`computed`、`methods` 五段與 `extra`(最外層宣告與其餘選項,R45;晚於 1.1.49),不取動作檔;`extractHtml` 只寫出 `opt.fpHtml` 一個檔。範例組件之 `data` 不放 `'actions'`,套件不設 `test-action/`。`tmp` 取最外層 `<template>` 區塊(內層可另有 `<template>`),以 `vue-eslint-parser` 取其範圍(`parser: false`,不解析 `<script>`,其語法不影響本條之判定;`<script>` 之解析另見 R45),不以字樣比對:`<script>`、`<style>`、註解內之 `</template>` 字樣不影響;起始標籤須恰為 `<template>`(帶屬性、`<template >` 皆不收),沒有該區塊或沒有結尾標籤者拋 `WPT_NO_TEMPLATE`(晚於 1.1.46)。
- **理由**:`actions` 原為預先登載 e2e 動作供日後自動執行之用,從無程式讀取;e2e 現由各套件 `./test` 之 `e2e-*.test.mjs` 直接撰寫。
- **站點**:`src/parseVueCode.mjs`、`src/extractHtml.mjs`(已套);使用端為 14 個 vue2 套件之 `toolg/gExtractHtml.mjs`(同批移除)。
- **盤點指令**:見頂部表 R31。
- **測試**:`test/unit-parseVueCode.test.mjs`(4 案)、`test/unit-vuePage.test.mjs`(`<template>` 之範圍 5 案)。
