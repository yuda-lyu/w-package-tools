import getPks from './getPks.mjs'
import setPks from './setPks.mjs'
import { wptError } from './wptCommon.mjs'


/**
 * 自動添加package.json內版本補丁號
 *
 * version須為三段非負整數(如'1.0.0')，否則(段數不符、含預發布或建置標記如'1.0.0-beta.1'、非字串、加1後超出安全整數)拋錯(Error物件，code為'WPT_INVALID_VERSION'，訊息不含原值)且不寫檔
 *
 * @param {String} [fnPks='./package.json'] 輸入package.json位置路徑字串，預設'./package.json'
 */
function addVersion(fnPks = './package.json') {

    //pks
    let pks = getPks(fnPks)

    //v, 須為三段非負整數, 無效即拋錯且不寫檔(原把第3段直接轉數值加1, 非數字者寫出x.y.NaN)
    let v = pks.version
    let m = typeof v === 'string' ? /^(\d+\.\d+)\.(\d+)$/.exec(v) : null
    let patch = m === null ? NaN : Number(m[2]) + 1
    if (!Number.isSafeInteger(patch)) {
        throw wptError('WPT_INVALID_VERSION', 'invalid version: must be three non-negative integers separated by dots')
    }
    pks.version = `${m[1]}.${patch}`

    //save
    setPks(pks, fnPks)

    console.log('now version: ' + pks.version)

}


export default addVersion
