# 規則帳本:供各套件測試使用之工具

本檔為 `rulebook.md` 之分冊:R47、R48.兩者皆供使用端之測試以單一檔案匯入,與建置功能無關.

### R47 installNetGuard:測試期間攔截對外之連線、UDP 傳送與網域查詢

(2027-01-01 ng2155 新增.)

- **規則**:
  ①**單一檔案**:只匯入 Node 內建模組,不匯入本套件其餘檔案;錯誤就地建立(不經 `wptError`),選項之讀取就地檢查(不經 `snapOpt`、`getOptReader`)。
  ②**放行**:迴環位址(`127.*`、`::1`、`::ffff:127.*`)、`0.0.0.0`、`::`、本機網卡位址、`localhost` 與本機名稱(不分大小寫)、具名管道、未給主機者、DNS 伺服器全在本機之解析、`lookup` 給位址者(不查詢)。以主機之文字判定,位址以 `net.BlockList` 比對,不以字串前綴判定。原呼叫之 `this` 與引數原樣交給原函數。
  ③**攔下**:記入 `blocked` 之 `{ kind, host, port }`(`kind` 為 `tcp`、`udp`、`dns`;網域查詢之 `port` 為 `null`,`lookupService` 者為所給之埠),再非同步失敗,不同步拋錯:

    | 種類 | 失敗方式 |
    |---|---|
    | TCP(`net`、`tls`、`http`、`https`、`http2`、`fetch`、`WebSocket`) | `error` 事件,`ENETUNREACH`,附 `address`、`port`;其後 `close`,不發 `connect` |
    | 網域查詢 | 回呼或拒絕,`ENOTFOUND`,附 `hostname` |
    | UDP 之 `send`、`connect` | 有回呼者以回呼,沒有者以 `error` 事件,`ENETUNREACH`,附 `address`、`port` |

    訊息為固定文字 `<syscall> <code>: blocked by installNetGuard`,主機只在欄位。
  ④**TCP 之失敗交由 Node 自己走完**:仍呼叫原函數,但主機換為保留名稱 `blocked.invalid`,且給必以該錯誤結束之 `lookup`;因此引數錯誤、重複使用同一 socket 與事件順序同真正之連線失敗。原函數同步拋錯者不記入。不得改為自行設 `connecting` 再 `destroy`:`http2` 會因此先發 `connect`。
  ⑤**引數錯誤由原函數回報,不記入**:名稱非字串、回呼式未給回呼、`reverse` 與 `lookupService` 給非位址、`lookupService` 之埠無效(非數值、逾 0～65535、`Symbol`;判準同 Node,見 `isPort`)、UDP 之埠無效、連線之選項或埠無法讀取(存取器拋錯、`Symbol`)。
  ⑥**`opt.allow(host, port)` 只認 `true`**;拋錯、Promise(含解析為 `true` 者)與其他值皆不放行。`opt.onBlock(kind, host, port)` 於記入之後呼叫。兩者拋錯或回傳失敗之 Promise,不使原呼叫多拋錯,也不成為未處理之拒絕。已放行之連線與 UDP 傳送,其執行中同步查詢之名稱不另問。
  ⑦**選項給了而無效即同步拋錯且不安裝**(`WPT_INVALID_OPT`,固定訊息),不視為未給:誤給而靜默不生效,測試即失去所要之放行或通知。未給為 `undefined` 或 `null`,只讀自有鍵。
  ⑧**只換一次,以登錄表判定**:第一個守門安裝時才換上攔截用函數,其後之安裝只登錄;最後一個還原時放回原屬性描述。故任意次序還原皆回到原狀且為同一參照。由後裝者往先裝者問,全部放行才送出,記入最後安裝而不放行者。已被他人再換掉者不動;仍被持有之攔截用函數於沒有守門時等同原函數。安裝後呼叫 `dns.setServers` 者,Node 以 `Resolver` 之現行函數重新產生 `dns` 之各查詢函數,故照常受攔截,還原後之行為同原函數(但不是安裝前之參照)。
  ⑨攔截用函數帶上原函數之全部自有屬性(含 `util.promisify` 所用者)。換上與放回後皆以 `module.syncBuiltinESMExports()` 同步具名匯入。
- **單一擁有者**:`src/installNetGuard.mjs`。新增攔截之函數只改其 `patchAll`。
- **站點全集**:`net.Socket.prototype.connect`;`dgram.Socket.prototype` 之 `send`、`connect`;`dns`、`dns.Resolver.prototype`、`dns.promises`、`dns.promises.Resolver.prototype` 之 `lookup*`、`resolve*`、`reverse`(執行時列舉,Node 新增之同類函數自動納入)。
- **已知限制**:只及於呼叫之行程與執行緒,不及於子行程、`worker_threads`;安裝前已建立之連線(含 keep-alive)不受影響;安裝前已以解構取得之 `dns` 函數不受攔截;未綁定之 UDP socket 以網域名稱 `connect` 而獲放行者,其名稱查詢於其後才發生,會另以 `allow(host, null)` 詢問。
- **測試**:`test/unit-installNetGuard.test.mjs`(底層換成只記錄之替身;另以子行程 `test/tools/netGuardChild.mjs` 實連本機伺服器)。**不得寫會真的對外之案**。

### R48 scanLogArgs:掃描伺服器日誌呼叫之引數

(2027-01-01 ng2155 新增.)

- **規則**:
  ①只匯入 Node 內建模組與 `eslint`(解析器取自其 `SourceCode`,不引用間接帶入之解析器),不匯入本套件其餘檔案。
  ②站點以名稱認定:`srLog.<fatal|error|warn|info|debug|trace|log>(...)`、`srLog[...](...)`、`logError(...)`。引數內之違規:`getErrorMessage(...)`、`.message`、名為 `email`、`name`、`password`、`token`、`e`、`err`、`error` 之變數或屬性、名為 `err` 接大寫字母、數字、底線之變數。屬性以點號或方括號(字面值)取用者結果相同,名單為 `RAW_PROPS`;其他 `err` 起首之屬性(`errCode`、`errType` 等摘要欄位)不列,因其值為碼或類別而非錯誤原文(2027-01-02)。物件之鍵名、條件運算式之條件不算。
  ③處置函數分兩類:`SUMMARY_CALLS`(輸出不含引數內容)之引數不檢查;`SANITIZE_CALLS`(輸出仍含引數內容)之引數照常檢查。新增名稱前先確認其輸出屬哪一類。
  ④只認名稱,不追蹤變數來源;看不到之寫法由 `findEscapes`(別名、非呼叫式取用)與 `siteKeys`(鍵名)供使用端之測試另行核對。
  ⑤語法錯誤即拋錯(`WPT_PARSE_FAILED`),不以空結果代替。例外名單、各檔站點數、鍵名詞彙屬使用端之資料,不收入本函數。
- **介面**:預設匯出 `scanLogArgs(root, rel)`;具名匯出 `scanCode`、`siteKeys`、`findEscapes`、`parse`、`listMjs`、`SUMMARY_CALLS`、`SANITIZE_CALLS`。具名匯出皆有使用端之測試在用,不得移除;增加者須有實際使用處。
- **測試**:`test/unit-scanLogArgs.test.mjs`(各違規類別與不誤報之正負例、行號、資料夾走訪)。
