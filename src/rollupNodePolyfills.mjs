import path from 'path'
import nodePolyfills from 'rollup-plugin-node-polyfills'


//rollupNodePolyfills, rollup-plugin-node-polyfills之包裝: __dirname、__filename之值改為相對於cwd之posix路徑(規則帳本R30)
//why: 該外掛(0.2.1)以baseDir(預設'/')算其值, 即建置機之完整路徑(去磁碟代號, 反斜線未跳脫而值毀損), 且其虛擬模組id為隨機字串而寫入.map之sources;
//只注入node_modules/**/*.js(相對cwd), 故相對路徑一律落在node_modules/內; __filename沿用該外掛之行為(值同__dirname);
//該範圍由本包裝判定(帳本R38): 該外掛之預設include為相對樣式, 於建立外掛之當下以process.cwd()解析, 多檔建置途中工作目錄改變時其後各檔即不再注入


//外掛內部之虛擬模組名(其inject所引用者)
let ID_DIRNAME = '\0node-polyfills:dirname'
let ID_FILENAME = '\0node-polyfills:filename'

//本包裝之虛擬模組前綴, 其後為資料夾之相對路徑; 以\0起首者rollup不列入.map之sources
let PREFIX = '\0wpt-node-polyfills-dir:'


/**
 * 以rollup-plugin-node-polyfills提供node內建模組之瀏覽器端實作, 產物不含建置機之路徑
 *
 * @param {String} [cwd=process.cwd()] 輸入工作目錄之絕對路徑字串, 建置入口給其進入時所取者(帳本R38), 預設process.cwd()
 * @returns {Object} 回傳rollup外掛物件
 */
function rollupNodePolyfills(cwd = process.cwd()) {
    let norm = (p) => (process.platform === 'win32' ? p.toLowerCase() : p) //win32之檔案系統不分大小寫: 磁碟代號或資料夾之大小寫不同者仍為同一資料夾
    let fdMods = norm(path.join(cwd, 'node_modules') + path.sep)
    let plugin = nodePolyfills({ include: null }) //該外掛僅於include為undefined時套用預設樣式, 給null即不設限, 範圍由下方transform判定
    return {
        ...plugin,
        transform(code, id) {
            if (!norm(id).startsWith(fdMods) || !id.endsWith('.js')) { //以\0起首之虛擬模組亦不在此範圍
                return null
            }
            return plugin.transform.call(this, code, id)
        },
        resolveId(importee, importer) {
            if (importee === ID_DIRNAME || importee === ID_FILENAME) {
                let dir = path.relative(cwd, path.dirname(importer)).split(path.sep).join('/')
                return { id: PREFIX + dir, moduleSideEffects: false }
            }
            return plugin.resolveId.call(this, importee, importer)
        },
        load(id) {
            if (!id.startsWith(PREFIX)) {
                return null
            }
            return `export default ${JSON.stringify('/' + id.slice(PREFIX.length))}`
        },
    }
}


export default rollupNodePolyfills
