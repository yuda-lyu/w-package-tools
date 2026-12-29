import fs from 'fs'
import path from 'path'
import _ from 'lodash-es'
import getPks from './getPks.mjs'
import getReadme from './getReadme.mjs'
import { newCdnUrlRegex, getRepoOwner, ghPagesUrl, parseCdnUrl } from './ownPkg.mjs'
import { applyReadmeApi } from './readmeApi.mjs'


/**
 * 更新readme內cdn連結、版號與API標記區
 *
 * 1. 指向自有套件（wsemi與w-開頭，含本套件與其他自有套件）發布檔之jsDelivr或unpkg網址（含未釘版、@latest、@x.y.z，路徑須為/dist/…），
 *    改為gh-pages網址'https://擁有者.github.io/套件名/dist/…'（擁有者取自package.json之repository.url；?查詢與#片段保留）。
 *    因npm已不是自有套件之發布來源，CDN上無現行版；gh-pages之dist由genDocsExams複製。徽章（img.shields.io、www.jsdelivr.com/package）與第三方套件之網址不動，
 *    自有套件之非/dist/路徑（如w-demores之/res/…）亦不動。能否改寫之判定與genDocsExams相同：/dist/路徑含樣板變數、無法解碼或非單純檔案（含..、空段、結尾為/等）者保留原網址並警告。
 *    取不到擁有者（無repository.url或非GitHub）時不改寫網址，有可改寫之網址者於主控台印出一則警告。
 * 2. 其餘字樣'本套件名@x.y.z'（x、y、z為數字）換成package.json之現行版號；名稱之前緊接英文字母、數字、-、_、.者為他名稱（如raw-本套件名），不換。
 * 3. readme有成對之API標記行（自成一行之HTML註解，內容各為wpt:api:start與wpt:api:end）者，兩行之間換成公開API表`| 名稱 | 參數 | 說明 |`（不手改；無標記者本項不做任何事）。
 *    公開入口為src資料夾（package.json所在夾之src）第一層、檔名不以_起首之.mjs與.vue（依字元碼排序；示範頁App.vue、AppZoneWName.vue等App後接非小寫字母之.vue不算）；
 *    起始標記行帶files=a.mjs,components/b.vue（相對src）者只讀所列檔；所列路徑可離開src，惟解析後須在套件根（package.json所在夾）內，如files=../server/a.mjs。
 *    .mjs、.js入口：列出其匯出中有JSDoc之函數（預設匯出以其函數名、具名匯出逐一；匿名預設匯出以檔名；預設匯出為物件者列其函數成員為「物件名.鍵」；經import、export from轉出之相對路徑檔一併追讀（src內之檔只追src內，src外之檔追套件根內），其中匯入之.vue不追），
 *    依檔案與匯出出現之順序，同一函數只列最先出現者；參數為@param之名稱（含opt.xxx），可選者加中括號；說明為JSDoc第一行。
 *    工廠函數列其回傳物件之成員（成員之JSDoc取自其宣告處）：呼叫本模組之函數所得者（如export default make()）列為「物件名.鍵」，該呼叫之JSDoc帶函數標籤者仍只列一項；無JSDoc之函數（如export default () => ({ … })）列為「函數名().鍵」，有JSDoc者仍只列一項。
 *    上二者限函數本體頂層僅一個return且回傳物件常值（或本體內以物件常值宣告且未重新指派之變數），async與generator函數、匯入之函數之呼叫不展開。
 *    .vue入口：每個元件一列，名稱為檔名（不含副檔名）；參數為@vue-prop之名稱（依出現順序；@vue-prop寫為可選，或元件props未宣告為必填者加中括號，僅required: true且無default者為必填）；
 *    說明為元件JSDoc（export default前之區塊；無者取選項物件之外第一個帶@vue-prop或@vue-event之區塊）第一行，其後附'事件:a、b'（@vue-event之名稱，無則不附）；三者皆無之元件該列說明寫'無公開 API 說明'並警告。
 *    無template區塊且其install以*.component(名稱, X)註冊匯入元件之外掛檔，改列所註冊之各.vue元件（依註冊順序）。
 *    JSDoc帶@private、@ignore者不列。只讀檔做靜態解析，不執行、不編譯被讀之檔。
 *    無可列項目時標記區寫'無公開 API 說明'並警告；標記不成對、重複、不自成一行或起始標記帶files=以外之屬性者不改標記區並警告；所列檔不存在、在套件根之外或非.mjs、.js、.vue者略過該檔並警告。
 *    圍欄程式碼區塊與行內程式碼內之標記字樣不算標記。
 *
 * 內容無變動時不寫檔。擁有者於網址中以小寫表示（gh-pages主機名為小寫）。
 *
 * @param {String} [fnRM='./README.md'] 輸入readme檔案路徑字串，預設'./README.md'；給了而非非空字串者視為未給，改用預設
 * @param {String} [fnPks='./package.json'] 輸入package.json路徑字串，預設'./package.json'；給了而非非空字串者視為未給，改用預設
 * @returns {Object} 回傳摘要物件{ changed, rewrites, warnings, api }，changed為是否寫檔、rewrites為改寫為gh-pages之網址陣列[{ from, to }]、warnings為警告字串陣列、api為{ files, count }（files為實際讀到之公開入口檔相對src路徑、count為API表列數；無標記或標記不合格時為{ files: [], count: 0 }）
 * @example
 * //各專案之toolg/modifyReadme.mjs
 * import modifyReadme from 'w-package-tools/src/modifyReadme.mjs'
 *
 * modifyReadme()
 */
function modifyReadme(fnRM = './README.md', fnPks = './package.json') {

    //帶預設值之位置參數視同opt鍵: 給了而非非空字串者視為未給, 改用預設(規格輸入參數之檢測機制K2、K3)
    if (typeof fnRM !== 'string' || fnRM === '') {
        fnRM = './README.md'
    }
    if (typeof fnPks !== 'string' || fnPks === '') {
        fnPks = './package.json'
    }

    //pks
    let pks = getPks(fnPks)

    //rdme
    let rdme = getReadme(fnRM)

    let res = { changed: false, rewrites: [], warnings: [] }
    let warn = (msg) => {
        res.warnings.push(msg)
        console.log(`warning: ${msg}`)
    }
    let c = rdme.content

    //api, 標記區之公開函數表(先於網址改寫與版號替換, 使表內之自有套件網址一併改指gh-pages)
    let ra = applyReadmeApi(c, path.join(path.dirname(path.resolve(fnPks)), 'src'), fnRM)
    c = ra.content
    res.api = ra.api
    for (let msg of ra.warnings) {
        warn(msg)
    }

    //cdn to gh-pages
    let owner = getRepoOwner(pks)
    let bNoOwner = false
    c = c.replace(newCdnUrlRegex(), (m, pkName, ver, pth) => {

        //只改發布檔(/dist/…); 其他路徑(如w-demores之/res/…)不是gh-pages上之dist, 不動、不警告
        if (!pth || !pth.startsWith('/dist/') || pth === '/dist/') {
            return m
        }

        //parseCdnUrl, 與genDocsExams同一判定(帳本R22), 不能改寫者保留原網址並警告
        let { why, whyPages } = parseCdnUrl(m, pkName, pth)
        if (why !== '' || whyPages !== '') {
            warn(`url[${m}] in readme[${fnRM}] ${why || whyPages}`)
            return m
        }

        if (owner === '') {
            bNoOwner = true
            return m
        }
        let to = ghPagesUrl(owner, pkName, pth)
        res.rewrites.push({ from: m, to })
        return to
    })
    if (bNoOwner) {
        warn(`can not get GitHub owner from repository of package.json[${fnPks}], cdn urls in readme[${fnRM}] were not changed to gh-pages`)
    }

    //replace, 本套件名@x.y.z換成現行版號: 名稱之前緊接英文字母、數字、-、_、.者為他名稱(如raw-<本套件名>)而不換, 緊接/者(如網址之/npm/<本套件名>@x.y.z)照換; 名稱與版號皆作字面, 以函數取代而不展開$
    let reg = new RegExp(`(?<![A-Za-z0-9_.-])(?:${_.escapeRegExp(`${pks.name}@`)})+\\d+\\.\\d+\\.\\d+`, 'g')
    c = c.replace(reg, () => `${pks.name}@${pks.version}`)

    //write
    //console.log(c)
    if (c !== rdme.content) {
        fs.writeFileSync(fnRM, c, 'utf8')
        res.changed = true
    }

    return res
}


export default modifyReadme
