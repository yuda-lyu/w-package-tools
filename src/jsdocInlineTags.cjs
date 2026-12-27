//jsdoc 外掛: 降低產生說明文件時之記憶體用量, 產出內容不變. 於 .jsdoc 之 plugins 加 "node_modules/w-package-tools/src/jsdocInlineTags.cjs"
//jsdoc 之 replaceInlineTags 保留每個 {@link} 等標籤之比對結果; V8 取子字串時不複製, 而是引用原字串, 故每個標籤各留住一份比對當時之整頁內容.
//全部函數集中於一頁者(module 之頁、global.html), 用量約為[標籤數 × 整頁大小], 數百個標籤即可超過 node 之堆積上限而中止.
//作法: 只把比對到之片段換成獨立之複本, 尋找與替換仍由 jsdoc 原函數為之
//為 .cjs: jsdoc 以 require 載入外掛, 且只有經此載入者才解析得到 jsdoc 內部之模組
let inline = require('jsdoc/tag/inline')


let replaceInlineTags = inline.replaceInlineTags
if (typeof replaceInlineTags !== 'function') {
    throw new Error('can not find replaceInlineTags in jsdoc/tag/inline: the installed jsdoc is not supported by jsdocInlineTags')
}


//detach, 回傳內容相同而不引用原字串者; 以 utf16le 往返, 任何碼元(含孤立代理字元)皆不變
let detach = (s) => {
    return typeof s === 'string' ? Buffer.from(s, 'utf16le').toString('utf16le') : s
}


inline.replaceInlineTags = (string, replacers) => {
    let rs = {}
    Object.keys(replacers).forEach((k) => {
        rs[k] = (str, info) => {
            info.completeTag = detach(info.completeTag)
            info.text = detach(info.text)
            return replacers[k](str, info)
        }
    })
    return replaceInlineTags(string, rs)
}
