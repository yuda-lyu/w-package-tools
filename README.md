# w-package-tools
A tool for build packages.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-package-tools.svg?style=flat)](https://npmjs.org/package/w-package-tools) 
[![license](https://img.shields.io/npm/l/w-package-tools.svg?style=flat)](https://npmjs.org/package/w-package-tools) 
[![npm download](https://img.shields.io/npm/dt/w-package-tools.svg)](https://npmjs.org/package/w-package-tools) 
[![npmdownload](https://img.shields.io/npm/dm/w-package-tools.svg)](https://npmjs.org/package/w-package-tools) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-package-tools.svg)](https://www.jsdelivr.com/package/npm/w-package-tools)

## 定位

自有套件之打包、文件產生與版號等建置輔助工具

## 何時用 / 不適用

- 適用:以 rollup 把函數庫打包為 `dist/`(`rollupFile`、`rollupFiles`)或轉譯程式碼字串(`rollupCode`),把函數打成 worker(`rollupWorker`、`rollupParfor`),`.vue` 打包為可瀏覽之 html 與 js(`rollupVueToHtml`),或打包為可離線開啟之單一 html(`opt.bInline`、`genInlineScript`)
- 適用:以 `modifyReadme` 依 JSDoc 自動產生 README 之 API 一覽(`.vue` 元件取 `@vue-prop`、`@vue-event`),並把自有套件之 CDN 網址改指 gh-pages、更新版號
- 適用:發布腳本之例行步驟:升版號(`addVersion`)、清空資料夾(`cleanFolder`)、把 `dist/` 與範例頁複製到 `docs/`(`genDocsDist`、`genDocsExams`)
- 適用:測試時攔截並記錄對外之網路連線(`installNetGuard`),或檢查伺服器日誌之呼叫有無直接寫入錯誤原文與個資(`scanLogArgs`)
- 不適用:e2e 測試與標準圖比對之工具,請用 w-package-tools-e2e
- 不適用:網頁應用之開發伺服器與熱更新
- 不適用:把套件發布到 npm 倉庫(發布方面只提供版號、檔案處理與 gh-pages 部署)

## API 一覽
<!-- wpt:api:start -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| addVersion | [fnPks] | 自動添加package.json內版本補丁號 |
| cleanFolder | fd | 清空資料夾(不存在則建立)，給各專案之建置腳本使用 |
| extractHtml | [opt], [opt.htmlLang], [opt.title], [opt.head], [opt.appTag], [opt.appClass], [opt.appStyle], [opt.appTmp], [opt.installVue], [opt.newVue], [opt.data], [opt.mounted], [opt.computed], [opt.methods], [opt.extra], [opt.globalNames], [opt.procHtml], [opt.fpHtml] | 產生瀏覽範例用的html檔 |
| genDocsDist | [opt], [opt.fdDist], [opt.fdTar], [opt.bLog], [opt.debug] | 複製發布檔（dist）至docs，給各專案之建置腳本使用（取代各專案自寫之複製dist） |
| genDocsExams | [opt], [opt.fdSrc], [opt.fdTar], [opt.files], [opt.fdDist], [opt.fdTarDist], [opt.fnPks], [opt.keepCdn], [opt.extsText], [opt.bInplace], [opt.bLog], [opt.debug] | 產製範例頁至docs，給各專案之建置腳本使用（取代各專案自寫之toolg/gDocsExams.mjs與gDocExams.mjs） |
| genInlineScript | code | 產生以明文內嵌程式碼之script標籤字串，供製作可離線開啟之單一html檔 |
| getPks | [fn] | 取得package.json資料物件 |
| getReadme | [fn] | 讀取readme資料物件 |
| installNetGuard | [opt], [opt.allow], [opt.onBlock] | 測試用：攔截本行程之對外連線、UDP傳送與網域查詢，記錄並使其以網路錯誤結束，本機之連線照常 |
| lodashPatch |  | 產生rollup外掛，使被打包之lodash-es與其原始碼形式(ES模組)同一行為(帳本R37)，內部共用不對外 |
| modifyReadme | [fnRM], [fnPks] | 更新readme內cdn連結、版號與API標記區 |
| parfor | fpWorker, jobs, [opt], [opt.takeLimit], [opt.initData], [opt.cb], [opt.returnResult] | 輕量持久 worker pool 平行執行器,用原生 worker_threads 把 CPU 密集計算分散到多核心,免任何編譯步驟 |
| rollupBabel | [babelOptions] | 以babel轉譯模組之rollup外掛 |
| rollupCode | codeSrc, opt, opt.name, [opt.formatIn], [opt.formatOut], [opt.targets], [opt.runin], [opt.bNodePolyfill], [opt.bMinify], [opt.keepFnames], [opt.mangleReserved], [opt.mainFields], [opt.globals], [opt.external], [opt.replace], [opt.bLog] | 使用rollup轉譯程式碼 |
| rollupFile | opt, opt.fn, [opt.fdSrc], [opt.fdTar], [opt.nameDistType], [opt.hookNameDist], [opt.format], [opt.targets], [opt.ext], [opt.bSourcemap], [opt.bBanner], [opt.runin], [opt.bResolveExtPath], [opt.bNodePolyfill], [opt.bMinify], [opt.keepFnames], [opt.mangleReserved], [opt.mainFields], [opt.globals], [opt.external], [opt.replace], [opt.bLog] | 使用rollup轉譯檔案 |
| rollupFiles | opt, opt.fns, [opt.fdSrc], [opt.fdTar], [opt.nameDistType], [opt.hookNameDist], [opt.format], [opt.targets], [opt.ext], [opt.bSourcemap], [opt.bBanner], [opt.runin], [opt.bNodePolyfill], [opt.bMinify], [opt.keepFnames], [opt.mangleReserved], [opt.mainFields], [opt.globals], [opt.external], [opt.replace], [opt.bLog] | 使用rollup轉譯檔案 |
| rollupNodePolyfills | [cwd] | 以rollup-plugin-node-polyfills提供node內建模組之瀏覽器端實作, 產物不含建置機之路徑 |
| rollupParfor | opt, opt.name, [opt.type], [opt.evNames], opt.fpSrc, opt.fpTar, [opt.formatOut], [opt.targets], [opt.runin], [opt.bNodePolyfill], [opt.bMinify], [opt.keepFnames], [opt.mangleReserved], [opt.mainFields], [opt.globals], [opt.external], [opt.bLog] | 使用rollup轉譯外部指定的核心分析程式碼檔案，並封裝至前端web worker與後端worker內 |
| rollupVue |  | 以rollup-plugin-vue轉譯vue2單檔元件之rollup外掛, 產物不含建置機之路徑且與建置資料夾無關 |
| rollupVueToHtml | [src], [tar], [opt], [opt.htmlLang], [opt.title], [opt.head], [opt.newVue], [opt.globals], [opt.external], [opt.bInline], [opt.fpVue] | 使用rollup轉譯Vue檔案並產生瀏覽用的html檔 |
| rollupWorker | opt, opt.name, [opt.type], opt.funNames, [opt.evNames], opt.fpSrc, opt.fpTar, [opt.nameDistType], [opt.hookNameDist], [opt.formatOut], [opt.targets], [opt.runin], [opt.bNodePolyfill], [opt.execFunctionByInstance], [opt.execObjectFunsByInstance], [opt.bMinify], [opt.keepFnames], [opt.mangleReserved], [opt.mainFields], [opt.globals], [opt.external], [opt.bLog] | 使用rollup轉譯檔案，並封裝至前端web worker與後端worker內 |
| rollupWorkerCore | opt, opt.name, [opt.type], [opt.execFunctionByInstance], [opt.execObjectFunsByInstance], [opt.funNames], [opt.evNames], opt.fpSrc, [opt.bReturnCode], opt.fpTar, [opt.nameDistType], [opt.hookNameDist], [opt.formatOut], [opt.targets], [opt.runin], [opt.bNodePolyfill], [opt.bMinify], [opt.keepFnames], [opt.mangleReserved], [opt.mainFields], [opt.globals], [opt.external], [opt.bLog] | 使用rollup轉譯檔案，並封裝至前端web worker內或後端nodejs worker內 |
| scanLogArgs | root, rel | 測試用：掃描資料夾內全部.mjs之伺服器日誌呼叫，找出直接寫入錯誤原文、個資或憑證原值之引數，供各專案之守門測試斷言 |
| setPks | pks, [fn] | 儲存資料至package.json |
| splitInlineScripts | html | 將單一html檔分為內嵌之各支程式碼與其餘之網頁骨架，供產製後分開檢查 |

<!-- wpt:api:end -->

## Installation

### Using npm(ES6 module):
```alias

npm i w-package-tools

import rollupCode from 'w-package-tools/src/rollupCode.mjs'
rollupCode(codeSrc, {...}) //codeSrc: source code string

import rollupWorker from 'w-package-tools/src/rollupWorker.mjs'
rollupWorker({...})

```

## 用法


以 `modifyReadme` 依 JSDoc 填入 README 之 API 表(示範專案由範例自行建立):

```js
import fs from 'fs'
import modifyReadme from 'w-package-tools/src/modifyReadme.mjs'

//示範專案: package.json、README.md(含兩行API標記)與src
fs.mkdirSync('./demo/src', { recursive: true })
fs.writeFileSync('./demo/package.json', JSON.stringify({ name: 'w-demo', version: '1.0.0' }))
fs.writeFileSync('./demo/README.md', '# w-demo\n\n<!-- wpt:api:start -->\n<!-- wpt:api:end -->\n')
fs.writeFileSync('./demo/src/add.mjs', [
    '/**',
    ' * 兩數相加',
    ' *',
    ' * @param {Number} a 第1個數',
    ' * @param {Number} [b=0] 第2個數',
    ' */',
    'function add(a, b = 0) {',
    '    return a + b',
    '}',
    'export default add',
].join('\n'))

//標記區換成依src之JSDoc產生之表
let r = modifyReadme('./demo/README.md', './demo/package.json')
console.log(r.api)
console.log(fs.readFileSync('./demo/README.md', 'utf8'))
```

## 單一 html 檔(`opt.bInline`、`genInlineScript`)

`rollupVueToHtml` 給 `bInline: true` 時,vue 與打包後之程式皆以明文內嵌,只寫出一個 html,不寫 js 檔與 map 檔、不自 CDN 載入,也不清空所在目錄,雙擊即可開啟:

```js
import rollupVueToHtml from 'w-package-tools/src/rollupVueToHtml.mjs'

//vue 預設取 ./node_modules/vue/dist/vue.min.js, 以 fpVue 指定他處
await rollupVueToHtml('./src/App.vue', './offline/app.html', { title: 'demo', bInline: true })
```

自行組版面者,以 `genInlineScript` 把 `rollupCode` 之結果(umd、iife)包成標籤;產製後以 `splitInlineScripts` 分開程式與網頁骨架,再檢查骨架有無引用外部資源(程式碼內本就含說明網址等文字,混在一起查會誤判):

```js
import rollupCode from 'w-package-tools/src/rollupCode.mjs'
import genInlineScript from 'w-package-tools/src/genInlineScript.mjs'
import splitInlineScripts from 'w-package-tools/src/splitInlineScripts.mjs'

let code = await rollupCode('export default (a) => a + 1', { name: 'add1' })
let html = `<!DOCTYPE html><meta charset="utf-8">${genInlineScript(code)}<script>console.log(add1(1))</script>`
let { codes, shell } = splitInlineScripts(html)
```

- 程式含「`</script`」「`<!--`」時,直接放進 `script` 標籤會改變標籤之結束位置,甚至整段程式不執行而沒有錯誤.`genInlineScript` 把其「`<`」寫為 `\x3C`;因此無法編譯時,正規式之否定後查「`(?<!--`」改寫為「`(?<!\x2D-`」.執行結果皆不變(只有 `String.raw` 與正規式之 `source` 讀得出 `\x3C`、`\x2D` 之差異);不能改寫者拋 `WPT_INLINE_SCRIPT` 而不產出.
- 不要以 `<script src="data:text/javascript;base64,...">` 內嵌:瀏覽器每次呼叫其事件監聽都須處理該網址,程式大而監聽多時,滑鼠一動即停頓(10 MB、200 個監聽:每次約 1 秒,明文約 0.02 秒).
- `head`、`globals`、`external` 所引用之其他檔案不會自動內嵌.

## Replacing expressions at build time (`opt.replace`)
`rollupFile`, `rollupFiles` and `rollupCode` take `opt.replace`: a plain object whose keys are expressions in the source code (including the dependencies that are bundled) and whose values are the code to put in their place. It goes through `@rollup/plugin-replace` (`preventAssignment: true`) together with the built-in replacement of `process.env.NODE_ENV`.
```alias

import rollupFile from 'w-package-tools/src/rollupFile.mjs'
await rollupFile({
    fn: 'src.mjs',
    fdSrc: './src',
    fdTar: './dist',
    runin: 'browser',
    replace: {
        'process.env.USE_CACHE': 'false', //values are code: use '"text"' for a string
        'process.env.BUILD_MODE': '"web"',
    },
})

```
- Not given (`undefined`, `null`): nothing is replaced and the output is byte for byte the same as without this option. `{}` replaces nothing either.
- A key matches whole identifiers only: it is not replaced when it directly follows or is directly followed by an identifier character, or when it is directly followed by `.` (so `process.env.X` does not replace the `process.env.X` of `process.env.X.length`). The left side of a plain assignment (`process.env.X = 1`, `=` only, not `+=`) is left as it is.
- Given and invalid means the call is rejected with `WPT_INVALID_REPLACE` and the message `invalid opt.replace: must be an object of non-empty keys and string values` (the message never contains the given value), before anything is written, created or emptied. Invalid: not a plain object (array, function, class instance, `Map`, ...), an empty key, the key `__proto__`, the key `process.env.NODE_ENV` (built in, it is never overridden), a value that is not a string (an empty string is a string: it deletes the expression), or a key or value that throws when it is read.
- `rollupWorker`, `rollupParfor` and `rollupVueToHtml` do not take `opt.replace`.

## Memory use of jsdoc (`jsdocInlineTags.cjs`)
A plugin for jsdoc (versions later than 1.1.42). jsdoc keeps a copy of the whole page for every `{@link}` it replaces, so a page with many links can need several gigabytes and stop with `JavaScript heap out of memory`. The plugin keeps only the text of the link. The generated files are the same.

Add one line to `plugins` in `.jsdoc`:
```json
"plugins": [
    "plugins/markdown",
    "node_modules/jsdoc-vuejs",
    "node_modules/w-package-tools/src/jsdocInlineTags.cjs"
]
```
Measured with 560 links on a page of 3.6 million characters: 4.2 GB without the plugin, 0.8 GB with it.

## Example pages from Vue components (`parseVueCode`, `extractHtml`)
`parseVueCode` takes the text of a `.vue` file (Vue 2) and returns the parts that a single html page needs. `extractHtml` writes the page. Give `extra` of the first function to the second one as it is:
```alias

import fs from 'fs'
import parseVueCode from 'w-package-tools/src/parseVueCode.mjs'
import extractHtml from 'w-package-tools/src/extractHtml.mjs'

let fn = 'AppDemo.vue'
let { tmp, data, mounted, computed, methods, extra } = parseVueCode(fs.readFileSync(`./src/${fn}`, 'utf8'), fn)
await extractHtml({
    title: 'demo',
    head: '<script src="https://cdn.jsdelivr.net/npm/lodash@4.17.21/lodash.min.js"></script>',
    appTmp: tmp,
    data,
    mounted,
    computed,
    methods,
    extra,
    fpHtml: './test-html/demo.html',
})

```
- `<template>` has no attributes, and the first two and the last two lines of the block (`<template>`, the root element) are left out: write each of them on its own line.
- Options of the component that are put into the page: `data`, `mounted`, `computed`, `methods`, and through `extra` also `watch`, `props`, `created` and `beforeDestroy`. `components`, `name` and `template` are left out, because the page registers its components with `opt.installVue`. Any other option, and a spread (`...x`) or a computed key, throws `WPT_VUE_OPTION` with the names, whether `extra` is used or not.
- Through `extra`, the declarations at the top level of `<script>` (`let`, `const`, `var`, `function`, `class`) are put into the page in the same order, inside one function in strict mode, as in the module. Other statements at the top level are only included when they use one of these declarations. `import` is not included: the page must load the same thing as a global, such as `lodash` as `_`. A statement that only uses an import, such as `dayjs.extend(x)`, or that only sets a property of `window`, is left out, so write it in `opt.installVue`. A name that the component gets only from such a `window.x = ...` is not reported.
- Before it writes the file, `extractHtml` looks for names that the page uses but does not have, and rejects with `WPT_PAGE_UNDEFINED`. The message has the file name and the names (also in `err.names`). The page has: what browsers have; the files loaded by `<script src="...">`, where the global is the file name without the version, `.umd` and `.min` (`vue` is `Vue`, `lodash` is `_`); and what the inline scripts of the page declare or assign to `window`. List other names in `opt.globalNames`, such as `$` when the page loads `jquery.min.js`. Names guarded by `typeof` or `try` are not checked.
- Without `extra`, `extractHtml` can not know which names are imports. It then compares with a list of browser names, and a very new browser API may have to be listed in `opt.globalNames`.
- `<script setup>` is not supported.

## Folders that are emptied (`rollupFiles`, `rollupVueToHtml`)
`rollupFiles` with `fdTar`, and `rollupVueToHtml` without `bInline: true`, delete everything in the output folder before they build. Keep your source files outside that folder:
- A source file that is given to the function and is inside the output folder is refused with `WPT_CLEAN_FOLDER`, and nothing is deleted.
- Files that a source file imports, directly or through other files, are not checked. When such a file is inside the output folder, it is deleted and the build fails.
- An output folder that does not exist is created. When it can not be created, the build is refused and nothing is written: with `WPT_CLEAN_FOLDER` by `rollupFiles`, and with `WPT_INVALID_FDTAR` by `rollupFile` and `rollupVueToHtml`. On Windows, this includes a folder that does not exist and whose name is reserved (such as `con`) or ends with a dot or a space.

## Building a package for Node.js (`opt.runin`)
`opt.runin` is `'browser'` when it is not given, and then a dependency that has a separate version for browsers is bundled in that version. A package that runs in Node.js should give `runin: 'nodejs'`. `rollupFile`, `rollupFiles` and `rollupCode` print one line starting with `warning:` after the build when `runin` is not given, the output imports built-in modules of Node.js, and it contains the browser version of a dependency; the line has the names of these dependencies. The output is not changed. Give `runin: 'browser'` when the package is only for browsers, and the line is not printed.

`rollupFiles` with `runin: 'nodejs'` keeps the built-in modules of Node.js outside the product by itself, for every built-in module that the code imports (`fs`, `node:fs`, `fs/promises` and so on). You do not have to list them in `external` and `globals`. The name in `globals` is the name of the module without `node:`. What you list in `external` or `globals` is used first. `rollupFile` and `rollupCode` do not do this.

## Keeping tests off the network (`installNetGuard`)
`installNetGuard` stops a test from reaching other machines, and keeps a list of what it tried to reach. Connections to this machine work as usual. It is one file that only uses built-in modules of Node.js, so import it by its path; nothing else of this package is loaded:
```alias

import installNetGuard from 'w-package-tools/src/installNetGuard.mjs'

let guard
before(() => {
    guard = installNetGuard()
})
afterEach(() => {
    let blocked = guard.take() //returns the list and empties it
    assert.deepStrictEqual(blocked, []) //or [{ kind: 'tcp', host: 'example.com', port: 443 }]
})
after(() => {
    guard.restore()
})

```
- Install it before you load the code under test. Connections that are already open are not affected.
- It works in one process and one thread only. Child processes and `worker_threads` are not covered: install it there as well, for example with `node --import` and a file of your own that calls `installNetGuard()` (loading the file of this package alone installs nothing).
- Blocked: `net`, `tls`, `http`, `https`, `http2`, `fetch`, `WebSocket`, `dgram`, and the `lookup`, `lookupService`, `resolve*` and `reverse` functions of `dns`, `dns.promises` and their `Resolver`.
- Let through: loopback addresses (`127.*`, `::1`, `::ffff:127.*`), `0.0.0.0`, `::`, the addresses and the name of this machine, `localhost`, named pipes, and name queries when every DNS server is on this machine. Only the text of the host is checked, not the address that the name has.
- A blocked call never throws at once. It fails later, like a real network error: connections and UDP with `ENETUNREACH`, name queries with `ENOTFOUND`. For `fetch`, the error is in `err.cause`.
- A call with arguments that Node.js itself refuses, such as `dns.lookupService` with a port that is not valid, gets the error of Node.js and is not listed.
- `guard.blocked` is the live list of `{ kind, host, port }`. `kind` is `'tcp'`, `'udp'` or `'dns'`; `port` is `null` for a name query. `guard.assertNone()` throws when the list is not empty. The message has every host and port, and the list is kept.
- `opt.allow(host, port)` lets a call through only when it returns `true` itself. Any other value, a promise or an error means no. `opt.onBlock(kind, host, port)` is called for every blocked call. An error in one of them does not reach the code under test.
- `opt.allow` or `opt.onBlock` that is given and is not a function throws `WPT_INVALID_OPT`, and nothing is installed.
- You can install it more than once. A call goes out only when every guard lets it through, and it is listed by the last guard that does not. After all of them are restored, in any order, the functions are the original ones again.

## Checking what a server writes to its log (`scanLogArgs`)
`scanLogArgs` reads the `.mjs` files of a folder and lists the calls of `srLog.info(...)` (and the other levels), `srLog[...](...)` and `logError(...)` that write the text of an error, or an email, a name, a password or a token as it is. Use it in a test. It is also one file, which only loads `eslint`:
```alias

import scanLogArgs, { scanCode, findEscapes } from 'w-package-tools/src/scanLogArgs.mjs'

console.log(scanCode(`srLog.error({ event: 'save', msg: err.message })`))
// => { sites: 1, findings: [ { line: 1, kind: '.message', text: 'err.message' } ] }

let { files } = scanLogArgs('./', 'server')
for (let [file, { sites, findings }] of files) {
    assert.deepStrictEqual(findings, [], file)
}

```
- It goes by names only and does not follow variables: in `let m = err.message; srLog.info({ m })` nothing is found. `findEscapes(code)` lists where `srLog` gets another name or is passed on as a function, and `siteKeys(code)` lists the keys that every call writes, so that a test can check them too.
- Reported properties: `message`, `e`, `err`, `error`, `email`, `name`, `password` and `token`, with a dot or with brackets (`o.err` and `o['err']`). Other properties that start with `err`, such as `o.errCode` and `o.errType`, are not reported. Reported variables: `e`, `err`, `error`, `err` followed by a capital letter, a digit or `_` (`errX`, `err_1`), and `email`, `name`, `password` and `token`.
- The arguments of the functions in `SUMMARY_CALLS` (such as `getDiagBriefErr` and `maskDiagToken`) are not checked, because their result does not contain the value. The arguments of those in `SANITIZE_CALLS` (such as `logText`) are checked.
- A file that can not be parsed throws `WPT_PARSE_FAILED`.
- Other exports of the file: `parse(code)` returns `{ ast, sourceCode, visitorKeys }` for a check of your own, and `listMjs(root, rel)` returns the paths of the files.

## Breaking changes

### Same names of output files, checks of `import.meta` and of example pages, and the tools for tests (versions later than 1.1.51)
- `rollupFiles`: two output files have the same name when Windows treats them as the same file. `ΑΣ_x` and `ασ_x` are now refused with `WPT_DUPLICATE_OUTPUT`. Before, the later file replaced the earlier one and the call was successful. `ΑΣ_x` and `ας_x` are two files and are now accepted. Before, they were refused. Only names with a few letters, such as the Greek sigma, are affected.
- `umd` and `cjs` products: code that uses only `import.meta` itself, such as `typeof import.meta` or `if (import.meta)`, is now checked like `import.meta.url`. The build fails with `WPT_IMPORT_META_SHIM` when a parameter or a variable around it has one of the names listed in the message, such as `__filename` or `encodeURI`. Before, the build was successful and calling the function threw an error. Rename the variable.
- `extractHtml`: in strict mode (`'use strict'`, or the body of a class), `x = 1` without a declaration does not give the page the name `x`, because browsers throw an error there. A page that needs such a name is now refused with `WPT_PAGE_UNDEFINED`. Before, the page was written and failed in the browser. Declare the name, or write `window.x = 1`.
- `rollupVueToHtml` rejects with `WPT_INVALID_FDTAR` when the folder of `tar` can not be created, with and without `bInline`. The path is in `err.fdTar`. Before, it was `ENOENT` of the system with `bInline: true`, and `WPT_CLEAN_FOLDER` without it.
- `installNetGuard`: `dns.lookupService` with a port that is not valid now gets the error of Node.js, such as `ERR_SOCKET_BAD_PORT`, and is not listed in `guard.blocked`. Before, it failed with `ENOTFOUND` and was listed.
- `scanLogArgs`: `o['err']`, `o['error']` and `o['e']` are now reported, the same as with a dot. Properties with other names that start with `err`, such as `o.errCode` and `o.errType`, are not reported any more. For `o.err`, `kind` is now `.err` and `text` is `o.err`. Before, they were `raw error variable` and `err`. Variables are reported as before.
- Products of `rollupWorker` and `rollupParfor` have newer copies of the code of `wsemi` (about 2 KB more in each one). The result is the same.

### Removing temporary files (versions later than 1.1.50)
- `rollupCode`, `rollupWorker` and `rollupParfor` also try again (3 times, 0.1 seconds apart) when a temporary file can not be removed because of `EACCES`, as they do for `EBUSY` and `EPERM`. Before, the file was left behind at once with a warning.

### Example pages, and built-in modules of Node.js (versions later than 1.1.49)
- `extractHtml` rejects with `WPT_PAGE_UNDEFINED` and writes no file when the page uses a name that it does not have. Before, the page was written and failed in the browser with `x is not defined`. Load the name in `opt.head`, bring the declarations of the component along with `opt.extra`, or list the name in `opt.globalNames` when the page does have it. It rejects with `WPT_PAGE_SYNTAX` when the script of the page can not be parsed.
- `parseVueCode` throws `WPT_VUE_SCRIPT` when `<script>` can not be parsed. Before, the parts could be empty without a message. It throws `WPT_VUE_OPTION` when the component has an option that can not be put into the page. Before, the option was left out without a message.
- `parseVueCode` has a second argument, the file name for the messages, and its result has a new key `extra`. Give `extra` to `extractHtml` to put the declarations of `<script>` and the options `watch`, `props`, `created` and `beforeDestroy` into the page.
- `parseVueCode` finds `data`, `mounted`, `computed` and `methods` in every way of writing them. Before, it only knew `data: function() { ... }`, `mounted: function() { ... }`, `computed: { ... }` and `methods: { ... }` with an indent of 4 spaces; for the others, such as `data() { ... }`, an arrow function or another indent, the page got an empty option without a message. For the known ways, a page without `extra` is the same as before.
- `rollupFiles` with `runin: 'nodejs'`: built-in modules of Node.js that are not listed in `external` are now handled like the listed ones. Before, rollup printed `No name was provided for external module` and guessed the names. The product changes when the package did not list all of them; when it did, the product is the same.
- No longer installed with this package: `eslint-friendly-formatter` and `rollup-plugin-vue-template-compiler`. A package that uses one of them must declare it in its own `package.json`.

### `import.meta.url` in Node.js, and Node.js globals in browser products (versions later than 1.1.48)
- `import.meta.url` in `umd` and `cjs` products: in Node.js the value now always comes from `__filename`, so it is the URL of the product file. Before, a `umd` product looked for a global `document` first. When Node.js had one (jsdom, server side rendering, a fake DOM), loading the product threw `ERR_INVALID_URL`, or `import.meta.url` was a wrong location such as `http://localhost/x.umd.js`. Rebuild a package to get this. A dependency that the product loads with `require` (listed in `external`) has its own copy of this code, so rebuild that dependency too. You do not have to change anything.
- Who sees a difference: only code that runs in Node.js with a global `document` or `location`, and that expected the location of the page from `import.meta.url`. We know of no package that does. In browsers the value is the same as before, for `<script>` and for `importScripts` in a classic worker. The output of `es`, `system` and `iife` does not change, and neither does the output of a package that does not use `import.meta.url`.
- `umd` and `cjs` products built with `runin: 'browser'` no longer have a `require` of the Node.js module `url` for `import.meta.url`. Before, webpack 5 stopped with `Can't resolve 'url'` when it bundled such a product again.
- The check of `import.meta.url` (`WPT_IMPORT_META_SHIM`) now runs again after minifying. A default parameter that uses `import.meta.url`, in a function that also has `var __filename`, now fails the build when `bMinify` is `true`. Before, the build succeeded and calling the function threw a `ReferenceError`. Rename the variable.
- With `runin: 'browser'`, a parameter or a variable named `globalThis`, `encodeURI` or `encodeURIComponent` around `import.meta.url` now fails the build with `WPT_IMPORT_META_SHIM`, like `__filename` and `location`. Rename it.
- A function with a parameter named `__filename` that calls `pathToFileURL(__filename)` itself no longer fails the build.
- With `runin: 'browser'` and `bNodePolyfill: true`, a warning is printed when the product uses a Node.js global (`process`, `global`, `Buffer`, `setImmediate`, `__dirname`, `__filename`) that is not imported and not guarded by `typeof` or `try`. The warning has the module files and the names. The product does not change. Import what you need, such as `import process from 'process'`, or add a guard.

### rollup 5, Babel 8.1 and the gh-pages command (versions later than 1.1.47)
- Building needs Node.js `^22.22.0 || >=24.11.0` (rollup 5 needs 22.22.0). The products do not need it.
- Building uses rollup 5 (`^5.2.1`), `@babel/core` 8.1.9, and the current versions of the `@rollup` plugins. The options and return values of the functions, the error codes, and the module formats and exports of the products do not change. A package whose own scripts have `import { rollup } from 'rollup'` without declaring it gets rollup 5.
- The text of the output changes a little when a package is rebuilt (about 10 bytes more in the checked packages): a variable that is assigned again before it is exported, such as `getTag` of lodash, gets one more name. The rest of the code was compared as syntax trees and is the same. Tests that compare built code byte by byte, or by its length, fail.
- Products of `rollupWorker` have `js-base64` 3.9.11 (about 230 bytes more). The result is the same.
- Source maps keep the same fields. rollup 5 can write `scopes` and `ranges` into them; this is turned off, because it makes the map larger and nothing reads it.
- `es` output: an external import with attributes is now written `with { type: 'json' }`. Before, it was written `assert { type: 'json' }`, which Node.js 22 does not accept.
- When one module is imported with attributes in one place and without them in another, such as a `.json` file, the output has two copies of it. Before, it had one copy and a warning was printed. Write the import in the same way in every place.
- `delete (0, o.a)` in the source is kept. Before, it was changed to `delete o.a`, which removed the property.
- `rollupWorker`: a RegExp in `external` no longer matches the temporary files of the last step. Before, a RegExp such as `/-nw\.js$/` matched one: the build succeeded, but the output required a file that was already deleted.
- `genDocsExams`: when it can not find out whether a path of `files` is a link, for example because of permissions, it throws an error with the code of the system, or `WPT_DOCS_READ`. Before, the path was treated as not a link. When `files` has `.` and `fdSrc` is a link, it now throws `WPT_DOCS_SRC_NOT_FOUND`, the same as when `fdSrc` is not a link. Before, the entry was skipped.
- The message of `WPT_NO_TEMPLATE` is now `invalid h: need a <template> block whose start tag is exactly <template>`.
- The `gh-pages` command asks the remote whether the branch exists before it clones. When the remote can not be reached, or the branch exists and can not be cloned, it stops with a non-zero exit code and deploys nothing. Before, it made a new branch without history, and failed later when it was pushed.

### Output files with the same name, indexes sent to parfor, and version numbers in the README (versions later than 1.1.46)
- `rollupFiles`: when two entries of `fns` give the same output file, it rejects with `WPT_DUPLICATE_OUTPUT` before `fdTar` is emptied. The message has the names of the entries, and `err.duplicates` has them as an array of groups. Names that differ only in upper and lower case count as the same on every platform, and so does an entry that is listed twice. Before, the later file replaced the earlier one and the call was successful. Rename one of the source files, or give different names by `hookNameDist`. `hookNameDist` is still called once for each entry, but for all entries before `fdTar` is emptied. `rollupFile` is not affected.
- `parfor`: the `k` that a worker sends must be the index of a job that was sent to a worker and has no result yet. A second result for the same index, or a result for a job that was not sent, makes it reject with `WPT_PARFOR_MESSAGE`. Before, it was counted as a finished job, and other results could be missing. The message now ends with `the index of a job in progress`. A worker must send exactly one result for each job.
- `rollupParfor`: `external` and `globals` now also apply to the last step, which puts the worker and the code around it in one file. Before, the packages of `external` were bundled in that step. If you give `external`, the packages must now be available where the output runs. The output is the same when neither is given.
- `rollupParfor`: the code that it adds to the output is always taken from the folder of this package. Before, a file with the same name in the working directory was used instead, and a build in a folder where this package was not installed failed. The path of the project can now have `$` and quotes.
- Products of `rollupWorker` and `rollupWorkerCore` with `runin: 'nodejs'` or `'both'` that start a new worker for each call (`execFunctionByInstance: true`, `execObjectFunsByInstance: true`): when a call fails in Node.js, its promise rejects with the same error as before, but after the worker has ended. Before, workers that had not ended piled up when many calls failed one after another. Rebuild the package to get it. Nothing changes for calls that succeed, for the other modes and for browsers.
- `rollupFile`, `rollupFiles` and `rollupCode`: a new line starting with `warning:` can be printed when `runin` is not given, see [Building a package for Node.js](#building-a-package-for-nodejs-optrunin).
- `modifyReadme`: only `<name>@x.y.z` with three numbers and the exact name of the package gets the new version number. Before, texts such as `<name>@2026-01-02`, and the names of other packages that end with the name of this package, were changed too.
- `modifyReadme`: a CDN url under `/dist/` that is not a plain file path (with `..`, an empty part, a backslash or `%2F`), has a template placeholder, or can not be decoded, is kept and gives a warning, the same as `genDocsExams`. Before, it was changed. When the owner of the repository is unknown, the warning is given only when there is a url that would be changed.
- `genDocsExams`: an absolute path in `files` that is inside `fdSrc` now gives the same result as its relative path. Before, it failed.
- Example pages made from a `.vue` file: only the outermost `<template>` is used, also when `<script>`, `<style>` or a comment contains `</template>`. A file without a `<template>`, or whose `<template>` has attributes or no end tag, gives an error with the code `WPT_NO_TEMPLATE` (before, a `TypeError`).
- `rollupVueToHtml`: the page also works when the name of `tar` has a `:`, `<` or `>`.
- `rollupCode`: the temporary file name is limited to 150 bytes, so a long `name` with non-English characters no longer fails. A `formatIn` longer than 16 characters is treated as not given.
- `bNodePolyfill`: on Windows, the path of the working directory is compared without regard to upper and lower case. Before, nothing was filled in when it was written differently, such as `c:\work` and `C:\work`.
- The `gh-pages` command runs git directly, without a shell. The path of the project and the url of the remote can have spaces, `$`, `%`, `&` and quotes.

### Inputs are checked before a folder is emptied, and failures of parfor (versions later than 1.1.45)
- `rollupFiles`: `fns` must be a non-empty string, or a non-empty array of non-empty strings, otherwise it rejects with `WPT_INVALID_FNS`. Every source file must exist (`WPT_INVALID_FDSRC`, `WPT_INVALID_FPSRC`), and none of them may be inside `fdTar` (`WPT_CLEAN_FOLDER`). All of this is checked before `fdTar` is emptied. Before, `fdTar` was emptied first, and an empty array emptied it and resolved to `[]`. If your list of files can be empty, check it before the call.
- `rollupVueToHtml`: `src` must not be inside the folder of `tar`, because that folder is emptied (`WPT_CLEAN_FOLDER`; not checked with `bInline: true`, which does not empty it).
- `rollupVueToHtml`: only the last extension of `tar` is removed. `my.app.html` now gives `my.app.html` and `my.app.umd.js` (before, `my.html` and `my.umd.js`), so change the links to these pages. Names that are not a JavaScript identifier, such as `my-app.html`, now give a page that works.
- `rollupFile`: `fdTar` is created only after the input file is found, so a wrong input leaves no empty folder.
- `genDocsExams`: it throws `WPT_DOCS_PATH_OVERLAP` also when `fdDist`, `fdSrc` or a file of `files` is inside `fdTar` (before, these source files were rewritten in place), when a folder inside `fdTar` is a link to a place outside it, and when the real location of a path can not be resolved. Links are resolved before the comparison. Put the sources outside `fdTar`. As before, `fdTar` can be inside `fdSrc` when `files` is given.
- `genDocsExams`: an entry of `files` that is a link, or is reached through a link inside `fdSrc`, is skipped with a warning, the same as without `files`. Before, it was copied. List the real path instead.
- `parfor`: `cb` can be an `async` function. A job is done when its `cb` is done, and the worker gets its next job after that. When `cb` returns a rejected promise, `parfor` rejects with that error. Before, the promise was ignored: `parfor` resolved, and the process was stopped by an unhandled rejection. If your `cb` returns a promise that must not be waited for, do not return it, and handle its errors.
- `parfor`: it settles after all workers have ended, also when it rejects. A worker that sends anything other than an object with `k`, the index of a job, makes it reject with `WPT_PARFOR_MESSAGE`. In `results`, a failed job is `undefined` instead of an empty slot, so `map` and `forEach` visit it.
- `rollupWorkerCore` and `rollupWorker`: `keepFnames` and `mangleReserved` now apply to the whole output. Before, the layer around the worker ignored them. The output is the same when neither is given.
- `rollupCode`: characters of `name` that can not be part of a file name no longer make the call fail, and a `formatIn` that is not made of letters and digits is treated as not given.
- Build functions fix the working directory, relative paths, arrays and objects of the options when they are called. A later `process.chdir()`, or a later change of an array that was passed in, does not affect the running build.
- `bNodePolyfill`: `process`, `Buffer`, `global`, `__dirname` and `__filename` of bundled dependencies are now also filled in when the path of the folder the build runs in has parentheses or braces, such as `/work (2)/app`. Before, they were left as they were.
- `getReadme`: `lines` is split at LF as well as CRLF. Before, a file with LF gave one single line.
- The documentation of `rollupParfor` listed options that it never used: `type: 'object'`, `funNames`, `nameDistType`, `hookNameDist`, `execFunctionByInstance` and `execObjectFunsByInstance`. They are removed from the documentation. The behaviour is the same: `type` other than `'function'` is refused with `WPT_INVALID_TYPE`.

### Bundled lodash and binary data (versions later than 1.1.43)
- This is about `lodash-es` inside the `umd` and `cjs` output of every build function, when the output is loaded by Node.js. `lodash-es` looks for `exports` to find out whether it is a CommonJS module. In the bundle it saw the `exports` of the output file and behaved differently from the same code run as source.
- Before, `cloneDeep` and `merge` gave a `Buffer` that shares its memory with the original: a change of the copy also changed the original. Now the copy has its own memory, as in the source. Other typed arrays were always copied.
- `isEqual` of a `Buffer` and a `Uint8Array` with the same content was `false` or `true` depending on the order of the arguments. Now it is `true` in both orders, as in the source.
- `isBuffer` of `lodash-es` is now always `false` in the output, as in the source. Use `Buffer.isBuffer`.
- Packages get this when they are built again with this version. The output for browsers behaves as before.

### Default import of external packages
- This is about the `umd`, `cjs`, `amd` and `iife` output of every build function, and about the default import of a package or file listed in `external`: `import X from 'pkg'`, `import { default as X } from 'pkg'`, `export { default } from 'pkg'` and `export { default as X } from 'pkg'`. Before, `X` was always the whole value that `require('pkg')` (or the global variable) returns. For a package that only has ES modules, or a CommonJS file with `__esModule`, that is an object with all exports, so the code failed with `TypeError: X is not a constructor` or `X is not a function`.
- Now `X` is the `default` of that value when the value is an object that has a `default`, or a function that has both `__esModule` and a `default`. In all other cases `X` is the whole value, as before. So `module.exports = fn` still gives the function, even when the function has a `default` property of its own, and a CommonJS file with `__esModule` but no `default` still gives the whole object.
- Not changed: named imports, `import * as ns` (`ns.default` is still the whole value for a package that only has ES modules), and `require('pkg')` inside bundled CommonJS modules, which gives the whole value even when your own code has a default import of the same package. The output of an entry that has no default import of an external package stays the same byte by byte.
- Change this code when you rebuild with this version, if the package has a `default`: `X.default` (write `X`), and `let { a } = X` where `a` is a named export (write `import { a } from 'pkg'`).
- The built file and the source run directly by Node.js can give different values. For a CommonJS package whose `module.exports` is an object with a `default`, Node.js gives the whole `module.exports` for `import X from 'pkg'`, and the built file gives its `default`. Tests that import only the source do not show this, so test the built file too.

### Checks of the options and arguments
- `rollupFile`, `rollupFiles`, `rollupCode`, `rollupWorker`, `rollupWorkerCore`, `rollupParfor` and `extractHtml` now reject with `WPT_INVALID_OPT` when `opt` is given and is not a plain object (array, function, class instance, `Map`, string, number and so on); `genDocsExams` and `genDocsDist` throw `WPT_DOCS_INVALID_OPT` for class instances, `Map` and `Date` too. The message is `invalid opt: must be a readable object` everywhere. Before, such values were read like an object or ignored. `undefined` and `null` still mean that no options are given. `parfor` and `rollupVueToHtml` have no option that must be checked this way: they treat such an `opt` as not given. Only own properties of `opt` are used, and each one is read once.
- Options that decide where files are written or which folder is emptied are now checked strictly: `fdTar` (`rollupFile`, `rollupFiles`, `genDocsDist`, `genDocsExams`), `fdTarDist` (`genDocsExams`), `fpHtml` (`extractHtml`) and `fpTar` (`rollupWorker`, `rollupWorkerCore`, `rollupParfor`). `undefined` and `null` still mean not given. Any other value that is not a non-empty string, a string with a NUL character, or a value that throws when it is read is refused before anything is read, written or emptied. The message is `invalid opt.<key>: must be a non-empty string`, with the code `WPT_INVALID_OPT` (`WPT_DOCS_INVALID_OPT` for `genDocs*`, and `WPT_INVALID_FPTAR` as before for `fpTar`). Before, `genDocsDist({ fdTar: '' })` emptied and wrote the default folder, and `rollupFile({ fdTar: '' })` wrote no file. To get the returned code from `rollupFile`, leave out `fdTar` or give `null`.
- Every other option that throws when it is read is still treated as not given and takes its default (`opt.replace` is refused, see above).
- `parfor` rejects with `WPT_INVALID_JOBS` when `jobs` is not an array (typed arrays included; before, a number or an object never finished), and with `WPT_INVALID_FPWORKER` when `fpWorker` is neither a non-empty string nor a `URL` object. `rollupCode` rejects with `WPT_INVALID_CODESRC` when `codeSrc` is not a string.
- `rollupVueToHtml`: `src` and `tar` can be given without a folder and with backslashes. A `tar` without a folder, such as `app.html`, means the current working directory. That folder would have to be emptied, so the call is refused with `WPT_CLEAN_FOLDER` and nothing is deleted. `src` or `tar` that is not a non-empty string is refused with `WPT_INVALID_FPSRC` or `WPT_INVALID_FPTAR`. A `src` that does not exist is now refused before the folder of `tar` is emptied (before, the folder was emptied first); its full path is in `err.fpSrc`.
- The messages for missing or invalid required arguments changed: they now say what the value must be and do not repeat the given value (`invalid opt.name: must be a non-empty string`). The codes are the same as before. When the input file of `rollupFile` does not exist, its full path is in `err.fpSrc`.
- `extractHtml` and `rollupVueToHtml`: an option given as `null` now takes its default (before, the page got the text `null`).
- `addVersion` throws `WPT_INVALID_VERSION` and does not write the file when `version` is not three non-negative integers (before, it wrote versions such as `1.0.NaN`).

### Listeners of a worker, and the bundled wsemi functions
- Products of `rollupWorker`, `rollupWorkerCore` and `rollupParfor`: when a listener of an event throws, the other listeners still run and the page or process is not stopped by an uncaught error. The error goes to the `error` listeners as `{ fun: 'listener', name, msg, args }`; without an `error` listener, one line without the thrown text is printed by `console.error`. Rebuild the package to get it.
  - A listener that returns a rejected promise (an `async` listener that throws) is handled the same way. The `error` listeners get it once even when your code also handles the rejection of that promise.
  - When an `error` listener itself throws, only one line is printed by `console.error`, and the process goes on. Before, throwing from an `error` listener stopped a Node.js process. If a failure has to stop the process, do it in the listener, for example with `process.exit(1)`.
  - When you replace `emit` on the returned object, the events from the worker go through your version (before, they did not), and so do the errors sent to the `error` listeners. The listeners are then called by your version and not one by one: a listener that throws stops the listeners after it, and a rejected promise that a listener returns is not caught.
  - Each worker product gets about 24 KB larger for each side it runs on: `runin: 'nodejs'` or `'browser'` has one copy of this code, `'both'` has two (about 48 KB). In version 1.1.42 it was about 57 KB for each side.
- `rollupWorkerCore` rejects with `WPT_WORKER_ENCODE` when the worker code can not be encoded (a lone surrogate in the source), instead of writing a worker with damaged text.
- `cleanFolder` and the functions that use it: the folder is refused as before, but when its state can not be read before it is emptied, the message no longer has `syscall[...]`. `genDocsDist` refuses with `WPT_CLEAN_FOLDER` when the real location of the source or the target can not be resolved.
- `genDocsExams` and `genDocsDist`: a failed copy now gives the message `can not copy file[...] to [...]: code[...]` with the same `code` as before (`WPT_DOCS_COPY` when there is none). A folder that can not be read while files are listed gives `can not read folder[...] or its subfolders: code[...]` with the `code` of the file system (`WPT_DOCS_READ` when there is none).
- `genDocsExams` and `genDocsDist`: when a folder is in the place of a file to be written, the `code` is `EISDIR` (before, `EPERM` on Windows). When a listed file is gone before it is copied, or the folder to be listed is gone, the `code` is `ENOENT` (before, `WPT_DOCS_COPY` or `WPT_DOCS_READ`), and the message ends with what the path must be, such as `invalid fpSrc: must be an existing file`.
- `cleanFolder` and the functions that use it refuse, with `WPT_CLEAN_FOLDER` and `code[EINVAL]` in the message, a target folder that exists while the system reports its real path as missing. Before, the folder was emptied when the system reported `ENOENT`.

### No actions in example pages
- `parseVueCode` no longer reads the `'actions'` array of an example component, and its result has no `action` key.
- `extractHtml` no longer has `opt.action` and `opt.fpAction`: it writes only the html file of `opt.fpHtml`. Both options are ignored when they are still given.
- Remove `'actions'` from the `data` of the examples (otherwise it stays in the page as ordinary data) and delete the `test-action` folder. End-to-end tests are written directly in `./test`.

### No paths of the build machine in the output
- The output of `rollupFile`, `rollupFiles` and `rollupVueToHtml` (with its `.map`) no longer contains absolute paths of the machine that built it, and the same source built in two different folders now gives the same files for `.vue` entries and with `bNodePolyfill`.
- `.vue`: component styles carry no source map any more, so the injected `<style>` elements have no `sourceURL` / `sourceMappingURL` comment (before, both held the full path of the `.vue` file, together with its whole content) and browser dev tools no longer map the CSS back to the `.vue` file. The `.map` of the JS output lists the same `sources` as before (only the position mappings of minified output differ).
- `.vue`: the value of every `data-v-xxxxxxxx` attribute changes once (it is now made from the file name and the content of the component instead of its full path), and the class names of `<style module>` change to `<file name>-<class name>-<hash>`. Code that hard-codes either one (CSS overrides, DOM queries, stored snapshots) has to be updated.
- `bNodePolyfill`: `__dirname` and `__filename` of bundled dependencies are now paths relative to the folder the build runs in, such as `/node_modules/xxx` (as before, `__filename` has the same value as `__dirname`). Before, they held the full path of the build machine without the drive letter, broken by unescaped backslashes on Windows.
- When the source and the output are on different drives, `sources` of a `.map` now holds only the file name instead of the full path.

### Entry with both a default export and named exports
- `rollupFile`, `rollupFiles`, `rollupCode` and `rollupVueToHtml` now fail with `WPT_MIXED_EXPORTS` (a `RollupError`; the product of that entry is not written) when `format` (`formatOut`) is not `es` or `system` and the entry has a default export together with named exports (`export * from` included). Before, the build only printed the `MIXED_EXPORTS` warning of rollup, and the `module.exports` of the product (the global for iife, the module value for amd) became `{ default, ...named }`, so `require()` and `<script>` usage got an object instead of the default export.
- Keep only the default export in the entry: move the named exports to another module, or attach them as properties of the default export. Entries with only a default export or only named exports build as before, and so does the source code passed to `rollupWorker`, `rollupWorkerCore` and `rollupParfor`.
- Code that used the old shape (`require(pkg).default`, `require(pkg).someName`) has to be changed when that package is fixed and rebuilt.

### Folder checks of genDocsDist, genDocsExams and cleanFolder
- `genDocsDist` and `genDocsExams` decide whether a path is inside a folder by path segments, so a file or folder whose name starts with `..` (such as `..foo`) counts as a child of the folder (before, it counted as outside it). `genDocsDist` now throws `WPT_DOCS_PATH_OVERLAP` when the target or the source is such a child of the other (before, it went on and could delete the source files). `genDocsExams` now throws `WPT_DOCS_PATH_OVERLAP` for such a `fdTar` inside `fdSrc` or `fdDist`, accepts such names in `opt.files`, rewrites references to such files of `dist`, and does not rewrite them in place inside `fdTarDist`.
- `cleanFolder`, and `rollupFiles` with `fdTar`, `genDocsDist` and `rollupVueToHtml` that empty a folder through it, now refuse with `WPT_CLEAN_FOLDER` a target that is a Windows junction written with a volume path (`\\?\Volume{GUID}\...`), which `lstat` reports as an ordinary folder: before, the content of the folder it points to was deleted. This also holds when it points to another entry of its own parent folder, except when such a junction is given by its 8.3 short name, or its name and the name of that entry differ only in letter case, as in a case-sensitive folder (then it is not recognised). They also refuse when the real path of an existing target folder can not be read, or when the parent folder has to be listed to decide and can not be (the message has `code[...]`).
- The current working directory and the folders above it are refused by the same functions however the path is written: with `\\?\` or `\\.\`, as a network share, as an 8.3 short name, or as a volume path. Before, such a path was not recognised, and part of the files in the folder were deleted before the call failed. When the folder can not be compared with the current working directory, it is refused too.

### rollup 4
(Versions later than 1.1.47 use rollup 5, see above. The changes below still hold.)
- Building uses rollup 4 (`^4.67.4`), `@rollup/plugin-commonjs` 29, `@rollup/plugin-node-resolve` 16, `@rollup/plugin-replace` 6, `@rollup/plugin-terser` 1 (with terser 5.51) and `@rollup/plugin-json` 6.1; `rollup-plugin-vue` 5, `rollup-plugin-postcss` 4 and `rollup-plugin-node-polyfills` 0.2.1 are unchanged. npm installs rollup 4 for this package even when the package being built has rollup 3 at the root of its `node_modules`. The options and return values of `rollupFile`, `rollupFiles`, `rollupCode`, `rollupWorker`, `rollupParfor` and the other functions do not change.
- The output code changes: rollup 4 drops branches by the constants passed at call sites (for example the SSR, shadow DOM and functional branches of `normalizeComponent` in `.vue` builds) and inlines constant aliases, so the files are usually a little smaller (−0.4% to −0.7% in the checked packages). The newer terser changes the size too, in either direction (+3.6% for a package whose lock had terser 5.16.8; with the same terser, rollup 4 made it 206 bytes smaller). The checked packages behave the same, but the changes below can be observed. Tests that compare built code byte by byte, or by length, will fail and should assert behaviour instead.
- `@rollup/plugin-commonjs` 29 wraps every bundled CommonJS module in a function that runs on its first `require` (`strictRequires` is now `true`, it was `"auto"` in 24), which follows the Node order of initialisation: code that relied on the old hoisted order (a module reading a global that another module sets before requiring it) can get a different result.
- `@rollup/plugin-node-resolve` 16 adds the `production` condition (or `development` when `NODE_ENV` is set to something else) to the `exports` conditions it matches, so a dependency whose `exports` has `development`/`production` entries is now bundled from that entry instead of `default`. `mainFields` does not change this. No dependency bundled in the current dist files of own packages has such entries (checked from their source maps).
- `@rollup/plugin-replace` 6 replaces only whole identifiers: `$process.env.NODE_ENV` is no longer replaced by mistake.
- Errors raised by the build check now start with the plugin name, `[plugin wpt-build-check] [w-package-tools] …` (the error is still a `RollupError` with the same `pluginCode`).
- rollup 4 runs a native binary installed as an optional dependency for the platform (`@rollup/rollup-win32-x64-msvc` and so on): installing with `--omit=optional`, or copying `node_modules` to another OS or CPU, makes rollup fail to load.
- Source maps no longer have the `sourcesContent` key (it was `null`, since `sourcemapExcludeSources` is set), and their `sources` (wsemi: 980 → 978 entries), `names`, `mappings` and `x_google_ignoreList` change.
- Build check of the `import.meta.url` shim (umd): a top-level `__filename` declaration no longer fails the build, since rollup 4 renames it (`__filename$1`) and the shim is not affected. A top-level `location` in umd, and `__filename` (or `location` in umd) declared in a function, block, loop, arrow function or method parameter, or catch clause that contains `import.meta.url`, still fail with `WPT_IMPORT_META_SHIM`.
- The build messages (circular dependency, browser bundle with Node built-in modules) of the checked packages are the same.

### Babel 8, babel config of the package is not read
- Building (`rollupFile`, and `rollupFiles`, `rollupCode`, `rollupWorker`, `rollupParfor`, `rollupVueToHtml` that build through it) uses Babel 8 (`@babel/core` 8) and **no longer reads the babel config of the package being built**: `babel.config.*`, `.babelrc*`, `.babelignore` and the `babel` key of `package.json` are ignored (files listed in `.babelignore` are now transpiled too). The settings used are fixed in `src/rollupFile.mjs`: `@babel/preset-env` (with `targets`) and `@babel/plugin-transform-runtime`, both taken from the dependencies of this package, so the build does not depend on which babel versions are installed at the root of the package. The browserslist config of the package (`browserslist` key, `.browserslistrc`) does not change the output either: the level is set by the `targets` option only.
- Files are transpiled by the same rule as before (`@rollup/plugin-babel` 6.1.0, now replaced by `src/rollupBabel.mjs`): `.js .jsx .es6 .es .mjs .cjs` after removing the query; `.vue` files and their blocks (`x.vue?...`) and virtual modules (`\0...`) are not.
- `@babel/plugin-proposal-export-default-from` is no longer applied: the non-standard `export v from 'mod'` does not build, write `export { default as v } from 'mod'`.
- `useBuiltIns` and `corejs` are gone (removed in Babel 8): an `import 'core-js'` in the source is not expanded any more.
- A free global `regeneratorRuntime` (code compiled by an old Babel that expects the global polyfill, in the source or in a bundled dependency) is no longer replaced by the bundled `@babel/runtime/regenerator` (Babel 8 removed the `regenerator` option of `@babel/plugin-transform-runtime`): the build succeeds but the output throws `regeneratorRuntime is not defined` where the global is missing. None of the current dist files of own packages relied on it.
- The old import assertion syntax `import x from './a.json' assert { type: 'json' }` does not parse any more (Babel 8), use `with { type: 'json' }`.
- `@babel/preset-env` 8 always applies its bugfix plugins (an option in Babel 7, off by default), so the output of some syntax may be less transformed than before; the JS output of the checked packages did not change.
- No longer installed with this package: `@babel/cli`, `@babel/node`, `@babel/register`, `@babel/plugin-transform-regenerator`, `@babel/polyfill`, `@babel/plugin-proposal-export-default-from`, `core-js`, `@rollup/plugin-babel`. A package whose own scripts use one of them, or use `@babel/core` directly (Babel 8 is ESM only, has no default export, and `transform` without a callback throws), must declare it in its own `package.json`.
- Node.js `^22.18.0 || >=24.11.0` (required by `@babel/core` 8).

`babel.config.js` of the package is now read only by eslint (`@babel/eslint-parser`, kept at 7; it uses the `@babel/core` at the root of `node_modules`, which is 8 from this package, or 7 when `@vue/cli-plugin-babel` provides it; npm may print `ERESOLVE overriding peer dependency` for it, which is expected). The babel plugins named in the old standard file are no longer installed at the root of `node_modules` by this package, so eslint fails with `Cannot find module` until the file is changed. The two ways below are for packages whose `babel.config.js` is read only by eslint and vue-cli; if something else in the package reads it (jest, babel-loader, `@babel/register`, own scripts using `@babel/core`), declare the babel packages it needs in the package itself first:
- package without `@vue/cli-plugin-babel`: replace the whole file with
```alias

module.exports = {}

```
- package with `@vue/cli-plugin-babel` (vue-cli also reads the file for `vue-cli-service build` and `serve`, and provides `@babel/preset-env` and `@babel/plugin-transform-runtime` of Babel 7 at the root; `npm ls @babel/preset-env` shows the 7 at the root): keep the file and only delete the line
```alias

'@babel/plugin-proposal-export-default-from',

```

## Examples and README for gh-pages
Own packages are no longer published to npmjs, so the CDN (`cdn.jsdelivr.net/npm`) has no current versions of them. Example pages and the browser usage in README therefore point to gh-pages.

### genDocsExams (toolg/gDocsExams.mjs)
Copies `./examples/` to `./docs/examples/` and rewrites the urls in the pages so they work on gh-pages. The package's own `../dist/xxx.umd.js` references are kept as they are: `./docs/dist/` is written by `genDocsDist` (see below), so this function does not copy dist and does not depend on whether dist is built yet. Urls of other own packages (`wsemi`, `w-*`; jsDelivr or unpkg, pinned or not; or their gh-pages `https://<owner>.github.io/<name>/dist/...`) are always changed to `https://<owner>.github.io/<name>/dist/<file>` (nothing is copied, whether the package is installed locally or not); an url whose path is not a plain `/dist/<file>`, or whose owner is unknown, is kept and reported in `warnings`. Text files already in `./docs/examples/` (for example `app.html` written by an earlier build step) are rewritten in place by the same rules (`bInplace: false` turns it off), so run it after the steps that write pages into `docs/examples/`. A value of the wrong type in `opt` is treated as not given (set `opt.debug: true` to see which keys fell back to the default). Third-party urls are not changed, and `w-demores` is kept on the CDN by default.
```alias

import genDocsExams from 'w-package-tools/src/genDocsExams.mjs'

genDocsExams()
//genDocsExams({ fdSrc: './test-html/' }) //examples in another folder
//genDocsExams({ fdSrc: '' }) //no examples to copy, only rewrite the pages already in ./docs/examples/

```

### genDocsDist (toolg/genDocsDist.mjs)
Each own package serves its dist from its own gh-pages (`https://<owner>.github.io/<name>/dist/<file>`). `genDocsDist` copies all files of `./dist/` (subfolders and `.map` files included) to `./docs/dist/` the same way `genDocsExams` copies `./examples/` to `./docs/examples/`: the target is emptied first (created if missing), links (symlink, junction) are not followed. It throws when `./dist/` does not exist or has no file (so the publish stops), or when the target is inside the source or the source is inside the target. Put `node toolg/genDocsDist.mjs` in `script.txt` right above `git add`, after every step that builds dist.
```alias

import genDocsDist from 'w-package-tools/src/genDocsDist.mjs'

genDocsDist()
//genDocsDist({ fdDist: './dist/', fdTar: './docs/dist/' }) //the defaults

```

### gh-pages (bin/gh-pages.mjs, `npm run deploy`)
`"deploy": "gh-pages -d docs"` in an own package resolves to the `gh-pages` bin of this package, not to the third-party `gh-pages`. It only deploys the content of the `-d` folder (default `docs`); it does not provide the project's `./dist/` (`genDocsDist` puts it into `docs/dist/` at build time, so it is deployed with the rest). Option: `-d <dir>`.
```alias

"deploy": "gh-pages -d docs"

```

### modifyReadme (toolg/modifyReadme.mjs)
Changes `https://cdn.jsdelivr.net/npm/<own package>[@version]/dist/<file>` in README to `https://<owner>.github.io/<own package>/dist/<file>` (owner from `repository.url` of package.json), and replaces `<package name>@x.y.z` with the current version. Badges are not changed.
```alias

import modifyReadme from 'w-package-tools/src/modifyReadme.mjs'

modifyReadme()

```
It also fills an optional API table. Put two HTML comment lines in the README, each on its own line, whose content is `wpt:api:start` and `wpt:api:end`; everything between them is replaced by a table `| 名稱 | 參數 | 說明 |` generated from the JSDoc of the exported functions and Vue components. A README without these lines is not affected.
- Files read: the `.mjs` and `.vue` files directly in `src/` whose names do not start with `_`, except demo pages (`.vue` files named `App` followed by anything but a lowercase letter, such as `App.vue` or `AppZoneWName.vue`). To read only some files, write them in the start line as `wpt:api:start files=WName.mjs,components/WName.vue` (relative to `src/`, comma separated). A path may leave `src/` as long as it stays inside the package (the folder of package.json), such as `files=../server/WName.mjs`; paths outside the package are skipped with a warning. A file outside `src/` also follows relative imports to other folders of the package, while files in `src/` follow imports within `src/` only. Only `.mjs`, `.js` and `.vue` files are parsed.
- Listed from `.mjs` and `.js`: exported functions and classes that have a JSDoc block (default export under its function name, named exports one by one, members of a default-exported object as `FileName.key`). Factories are listed by the members of the object they return: a call of a function of the same module (`export default make()`) as `FileName.key`, a function without a JSDoc block (`export default () => ({ … })`) as `name().key`; the function needs a single `return` of an object literal (or of a variable declared with one in its body and not reassigned) and must not be `async` or a generator. Columns: name, `@param` names (optional ones in brackets), first line of the description. `.vue` files imported by these modules are not followed.
- Listed from `.vue`: one row per component. Name: file name without extension. Parameters: `@vue-prop` names in the order they appear, in brackets when written as optional or when the `props` option does not make them required (only `required: true` without `default` is required). Description: first line of the JSDoc block before `export default` (if there is none, of the first block outside the options object that carries `@vue-prop` or `@vue-event`), followed by `事件:a、b` for the `@vue-event` names. A component with none of these gets `無公開 API 說明` in its row and a warning. A plugin file (no template, and `install` registers imported components with `*.component(name, X)`) is listed as the registered `.vue` components.
- `@private` and `@ignore` are skipped. Source files are only parsed, never executed or compiled. Warnings are returned in `warnings`; unpaired or repeated marker lines, or a start line with anything other than a `files=` list, leave the block unchanged.
- Return value: `{ changed, rewrites, warnings, api: { files, count } }`.

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-package-tools/global.html#addVersion).