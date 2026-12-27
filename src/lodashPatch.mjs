
//lodash-es之原始檔: node_modules內之lodash-es資料夾直下之.js(兩種分隔符號)
let RE_LODASH = /[\\/]node_modules[\\/]lodash-es[\\/]([^\\/]+\.js)$/

//_cloneTypedArray.js內建立複本之字樣, 與其替代: Buffer之建構子已棄用(DEP0005), 改用Buffer.from(同樣以該緩衝區建立, 不另複製); 其餘型別陣列照舊
let NEW_CTOR = 'new typedArray.constructor('
let NEW_LIKE = 'function wptNewLike(t, b, o, n) { var C = t.constructor; return typeof C.allocUnsafe === \'function\' ? C.from(b, o, n) : new C(b, o, n) } '


/**
 * 產生rollup外掛，使被打包之lodash-es與其原始碼形式(ES模組)同一行為(帳本R37)，內部共用不對外
 *
 * lodash-es之_cloneBuffer、isBuffer、_nodeUtil以typeof exports判斷自己是否為CommonJS模組。原始碼形式為否；打包成umd、cjs後看得到產物外層之exports而變為是，改走另一套行為:
 * cloneDeep、merge對Buffer以buffer.slice()「複製」，得到的是同一塊記憶體，改複本即改到原值；isEqual(Buffer, Uint8Array)之結果亦與原始碼形式不同
 *
 * 1. 於含該判斷之檔案最前方宣告同名之區域變數(值為undefined)，rollup合併時自動改名避開外層者。不改寫lodash之程式碼，故不因其寫法改變而失效
 * 2. Buffer因此改由_cloneTypedArray複製，其以new Buffer()建立，產物不在node_modules內者會印一次棄用警告，故改用Buffer.from。字樣對不上時不改(只多一次警告，結果仍正確)，由測試把關
 *
 * 兩者皆加於首列之前而不增列，不影響錯誤位置之列號
 *
 * @returns {Object} 回傳rollup外掛
 */
function lodashPatch() {
    return {
        name: 'wpt-lodash-patch',
        transform(code, id) {
            let m = id.startsWith('\0') ? null : RE_LODASH.exec(id)
            if (m === null) {
                return null
            }
            if (code.includes('typeof exports')) {
                return { code: `var exports, module; ${code}`, map: null } //map為null: 沿用既有之對應
            }
            if (m[1] === '_cloneTypedArray.js' && code.includes(NEW_CTOR)) {
                return { code: `${NEW_LIKE}${code.replace(NEW_CTOR, 'wptNewLike(typedArray, ')}`, map: null }
            }
            return null
        },
    }
}


export default lodashPatch
