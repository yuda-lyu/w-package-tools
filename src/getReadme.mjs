import fs from 'fs'
import _ from 'lodash-es'


/**
 * 讀取readme資料物件
 *
 * @param {String} [fn='./README.md'] 輸入readme檔案路徑字串
 * @returns {Object} 回傳readme資料物件{ content, lines }，content為檔案全文字串，lines為各列文字陣列(CRLF與LF換行皆可，不含換行字元)
 */
function getReadme(fn = './README.md') {
    let c = fs.readFileSync(fn, 'utf8')
    return {
        content: c,
        lines: _.split(c, /\r?\n/)
    }
}


export default getReadme
