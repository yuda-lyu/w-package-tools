import path from 'path'
import nodePolyfills from 'rollup-plugin-node-polyfills'


//rollupNodePolyfills, rollup-plugin-node-polyfills之包裝: __dirname、__filename之值改為相對於cwd之posix路徑(規則帳本R30)
//why: 該外掛(0.2.1)以baseDir(預設'/')算其值, 即建置機之完整路徑(去磁碟代號, 反斜線未跳脫而值毀損), 且其虛擬模組id為隨機字串而寫入.map之sources;
//只注入node_modules/**/*.js(相對cwd), 故相對路徑一律落在node_modules/內; __filename沿用該外掛之行為(值同__dirname)


//外掛內部之虛擬模組名(其inject所引用者)
let ID_DIRNAME = '\0node-polyfills:dirname'
let ID_FILENAME = '\0node-polyfills:filename'

//本包裝之虛擬模組前綴, 其後為資料夾之相對路徑; 以\0起首者rollup不列入.map之sources
let PREFIX = '\0wpt-node-polyfills-dir:'


/**
 * 以rollup-plugin-node-polyfills提供node內建模組之瀏覽器端實作, 產物不含建置機之路徑
 *
 * @returns {Object} 回傳rollup外掛物件
 */
function rollupNodePolyfills() {
    let plugin = nodePolyfills()
    return {
        ...plugin,
        resolveId(importee, importer) {
            if (importee === ID_DIRNAME || importee === ID_FILENAME) {
                let dir = path.relative(process.cwd(), path.dirname(importer)).split(path.sep).join('/')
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
