import { wptError } from './wptCommon.mjs'


//RE_TAG, genInlineScript所產生之標籤, 其內不含</script故可取至第一個結尾
const RE_TAG = /(<script data-code="inline">)([\s\S]*?)(<\/script>)/g


/**
 * 將單一html檔分為內嵌之各支程式碼與其餘之網頁骨架，供產製後分開檢查
 *
 * 骨架不得載入外部資源，而套件之程式碼內本就含說明網址等文字，混在一起查會誤判
 *
 * @param {String} html 輸入html字串
 * @returns {Object} 回傳物件，codes為依序之各支程式碼陣列(genInlineScript所內嵌者，內容為改寫後者)，shell為去除程式碼而留下標籤之html字串
 * @throws {Error} html非字串拋WPT_INVALID_HTML
 */
function splitInlineScripts(html) {

    //check
    if (typeof html !== 'string') {
        throw wptError('WPT_INVALID_HTML', 'invalid html: must be a string')
    }

    let codes = []
    let shell = html.replace(RE_TAG, (m, head, code, tail) => {
        codes.push(code)
        return `${head}${tail}`
    })

    return { codes, shell }
}


export default splitInlineScripts
