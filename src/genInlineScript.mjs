import vm from 'vm'
import { wptError } from './wptCommon.mjs'


//escapeTag, 改寫會改變script標籤結束判定之字樣(HTML標準〈Restrictions for contents of script elements〉): 「</script」與「<!--」之「<」寫為\x3C, 於字串、樣板字串與正規式內同義
//  前有奇數個反斜線者(\<!--)「<」本已被跳脫, 只補x3C, 否則多出一個反斜線而改變內容
//  「<script」只於「<!--」之後才有影響, 後者既已改寫即不處理; 若一併改寫, 「i<scripts.length」會成為語法錯誤
function escapeTag(code) {
    return code.replace(/(\\*)<(?=\/script|!--)/gi, (m, bs) => `${bs}${bs.length % 2 === 1 ? '' : '\\'}x3C`)
}


//canCompile, 只編譯不執行
function canCompile(code) {
    try {
        new vm.Script(code)
    }
    catch (err) {
        return false
    }
    return true
}


/**
 * 產生以明文內嵌程式碼之script標籤字串，供製作可離線開啟之單一html檔
 *
 * 程式碼內之「&lt;/script」與「&lt;!--」直接置於標籤內會改變標籤之結束位置，故將其「&lt;」改寫為\x3C；改寫後無法編譯者，正規式之否定後查「(?&lt;!--」改寫為「(?&lt;!\x2D-」(其「&lt;」為語法之一部分)。執行結果皆不變(只有String.raw與RegExp之source讀得出\x3C、\x2D之差異)；位於字串、樣板字串、正規式與註解以外而無法改寫者，由編譯檢查擋下而不產出
 *
 * 不以&lt;script src="data:..."&gt;內嵌：整包程式會成為該標籤之來源網址，瀏覽器每次呼叫其事件監聽皆須處理該網址，程式大而監聽多時每次事件皆停頓；亦不以base64內嵌後由程式解碼執行：與惡意html附件之特徵相同，可能被郵件防護攔下
 *
 * @param {String} code 輸入程式碼字串，限一般script(umd、iife等)，不收含import、export之模組
 * @returns {String} 回傳script標籤字串，標籤帶data-code="inline"供splitInlineScripts辨識
 * @throws {Error} code非字串拋WPT_INVALID_CODE；含html內無法保存之字元(NUL、不成對之代理字元)，或改寫後無法編譯者拋WPT_INLINE_SCRIPT；訊息皆不含傳入之程式碼
 */
function genInlineScript(code) {

    //check
    if (typeof code !== 'string') {
        throw wptError('WPT_INVALID_CODE', 'invalid code: must be a string')
    }

    //check, 瀏覽器解析html或寫檔時會被換成其他字元
    if (code.includes('\0') || !code.isWellFormed()) {
        throw wptError('WPT_INLINE_SCRIPT', 'can not inline code: must not contain a NUL character or an unpaired surrogate')
    }

    //c, 正規式之否定後查(?<!--...)之「<」為語法之一部分而不能改寫, 致編譯不過者改寫其後之「-」; 該寫法於字元集合內會改變範圍, 故只於必要時採用
    let c = escapeTag(code)
    if (!canCompile(c)) {
        c = escapeTag(code.replace(/\(\?<!--/g, '(?<!\\x2D-'))
        if (!canCompile(c)) {
            throw wptError('WPT_INLINE_SCRIPT', 'can not inline code: syntax error, or script tag text outside of strings and regular expressions')
        }
    }

    return `<script data-code="inline">${c}</script>`
}


export default genInlineScript
