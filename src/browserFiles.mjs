import fs from 'fs'
import path from 'path'


//browserFiles, 內部用(非公開API): 未給runin(預設browser)而實為Node端之產物, 其依賴以瀏覽器替代檔被打包時之警告(帳本R43)
//  產物引用Node內建模組而又含依賴之瀏覽器版者才警告: 只在瀏覽器執行者, 瀏覽器版即為所需


//reBuiltin, 視為Node端產物之內建模組: 只列瀏覽器沒有對應實作者, 不含util、events、buffer等另有同名套件供瀏覽器使用者
let reBuiltin = /^(?:node:.*|(?:fs|path|http|https|http2|os|crypto|child_process|net|tls|stream|url|zlib|module|worker_threads)(?:\/.*)?)$/

//depsSame, 兩版無差異而不須警告之依賴: json5(內容相同, 只差模組格式), viewerjs(只有瀏覽器可用, 無Node版), pizzip(只差檔案儲存與串流)
let depsSame = ['json5', 'viewerjs', 'pizzip']

//depsBoth, 執行時才擇一之依賴與其Node版檔案: 產物內兩版皆有者不須警告
let depsBoth = { debug: 'src/node.js' }


//getDepFile, 由rollup之模組識別字取得所屬依賴{ dep(套件名稱), fd(套件資料夾), rel(檔案相對位置) }, 非node_modules內之檔為null; commonjs外掛之代理模組(\0起首、?結尾)視同其原檔
function getDepFile(id) {
    let fp = id.replace(/^\0/, '').replace(/\?.*$/, '').replace(/\\/g, '/')
    let [, root, dep, rel] = fp.match(/^(.*\/node_modules\/)((?:@[^/]+\/)?[^/]+)\/(.+)$/) ?? []
    return dep ? { dep, fd: root + dep, rel } : null
}


//getBrowserField, 讀取依賴之package.json之browser欄位所指各檔(相對位置), 讀不到或無法解析者為空陣列
function getBrowserField(fd) {
    try {
        let b = JSON.parse(fs.readFileSync(`${fd}/package.json`, 'utf8')).browser
        return (typeof b === 'string' ? [b] : Object.values(b ?? {})).filter((v) => typeof v === 'string').map((v) => path.posix.normalize(v))
    }
    catch (err) {
        return []
    }
}


//genBrowserWarning, 由rollup之產物chunk判定, 回傳警告文字, 不須警告者為空字串; name為顯示用之名稱
function genBrowserWarning(chunk, name) {

    //mods, 產物所引用之Node內建模組
    let mods = [...new Set([...chunk.imports, ...chunk.dynamicImports])].filter((v) => reBuiltin.test(v))
    if (mods.length === 0) {
        return ''
    }

    //files, 有程式碼進入產物之依賴檔案
    let files = Object.entries(chunk.modules).filter(([, m]) => m.renderedLength > 0).map(([id]) => getDepFile(id)).filter((v) => v !== null)

    //deps, 以瀏覽器版被打包之依賴: 檔名或資料夾名含browser, 或為其package.json之browser欄位所指
    let fields = new Map()
    let isBrowserFile = ({ fd, rel }) => {
        if (/(?:^|[/.\-_])browser(?:[/.\-_]|$)/i.test(rel)) {
            return true
        }
        if (!fields.has(fd)) {
            fields.set(fd, getBrowserField(fd))
        }
        return fields.get(fd).includes(rel)
    }
    let hasNodeFile = (dep) => files.some((v) => v.dep === dep && v.rel === depsBoth[dep])
    let deps = [...new Set(files.filter((v) => !depsSame.includes(v.dep) && isBrowserFile(v)).map((v) => v.dep))].filter((dep) => !hasNodeFile(dep)).sort()
    if (deps.length === 0) {
        return ''
    }

    return `warning: [${name}] imports Node built-in module(s) ${mods.join(', ')}, but opt.runin is not given (default 'browser'), so it contains the browser version of: ${deps.join(', ')}; a package running on Node should give opt.runin 'nodejs', and a package only running in browsers can give 'browser' to stop this warning`
}


export { genBrowserWarning }
