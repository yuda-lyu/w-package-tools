import fs from 'fs'
import path from 'path'
import w from './wsemip.umd.js'
import getPks from './getPks.mjs'
import { wptError } from './wptCommon.mjs'
import { newCdnUrlRegex, getRepoOwner, ghPagesUrl } from './ownPkg.mjs'
import { toPosix, isInside, walk, copyFile, readOpt } from './docsCommon.mjs'


//relUrl, 由fromDir(資料夾)到toPath之相對網址, 一律以./或../開頭
function relUrl(fromDir, toPath) {
    let r = toPosix(path.relative(fromDir, toPath))
    if (r === '') {
        return '.'
    }
    return /^\.\.?(\/|$)/.test(r) ? r : `./${r}`
}


//isOutside, 相對路徑(posix, 由path.relative得到)是否空、跳出或為絕對路徑(不是起點資料夾內之檔)
function isOutside(r) {
    return r === '' || r === '..' || r.startsWith('../') || path.isAbsolute(r)
}


//isSimpleDistPath, 網址路徑是否為/dist/下之單純檔案路徑(可據以組成gh-pages網址): 以/dist/開頭且其後至少一段, 各段非空且不為.與..(以解碼後判定), 解碼後無反斜線(含%5C), 原字串無%2F
function isSimpleDistPath(pthRaw, pthFs) {
    if (!pthFs.startsWith('/dist/') || pthFs.includes('\\') || /%2f/i.test(pthRaw)) {
        return false
    }
    return pthFs.slice('/dist/'.length).split('/').every((s) => s !== '' && s !== '.' && s !== '..')
}


//decodePath, 網址路徑轉檔案系統路徑用: 含%才解碼, 解碼失敗回傳null
function decodePath(s) {
    if (!s.includes('%')) {
        return s
    }
    try {
        return decodeURIComponent(s)
    }
    catch (e) {
        return null
    }
}


//hasLink, fd內之相對路徑rel其任一段(不含fd本身)是否為連結(符號連結、junction, 含掛載點型); 不存在之段不是連結
function hasLink(fd, rel) {
    let fp = fd
    return rel.split('/').some((s) => {
        fp = path.join(fp, s)
        return w.fsGetEntryKind(fp).success === 'link'
    })
}


/**
 * 產製範例頁至docs，給各專案之建置腳本使用（取代各專案自寫之toolg/gDocsExams.mjs與gDocExams.mjs）
 *
 * 範例頁作為靜態網站（gh-pages）自給自足，不依賴npm之CDN：
 * 1. 把fdSrc內檔案複製到fdTar（保留子資料夾；只有副檔名在extsText內者才讀成文字改寫，其餘原樣複製）。
 * 2. 本套件自身之發布檔（dist）由genDocsDist（toolg/genDocsDist.mjs）複製到fdTarDist（站台上之dist/），本函數不複製dist，也不檢查dist是否已建置（與dist建置之先後次序無關）。
 *    範例檔內自身之dist相對路徑引用（如'../dist/xxx.umd.js'）保持原字串，不換成CDN；fdTarDist為dist在站台內之位置，預設'./docs/dist/'。
 *    若引用相對於範例檔所在位置，在複製後不再指向fdTarDist之同一檔（如範例檔在專案根、引用'dist/xxx.umd.js'，複製到docs/examples後失效），則改寫為指向fdTarDist之相對路徑。
 * 3. 範例檔內指向其他自有套件（wsemi與w-開頭）之jsDelivr或unpkg網址（含未釘版、@latest、@x.y.z，含無協定之//開頭），
 *    以及本套件GitHub擁有者（取自package.json之repository）之gh-pages網址'https://擁有者.github.io/套件名/dist/…'（/dist/以外之路徑視為導覽連結，不動），
 *    一律改寫為'https://擁有者.github.io/套件名/dist/檔案'（自有套件皆同一擁有者，取本套件之擁有者；不釘版、一律https），不複製其檔，本機node_modules有無該套件皆然；網址之?查詢與#片段、%編碼保留。
 *    路徑非單純之/dist/檔案者（gh-pages站台只提供dist/）、擁有者不明（無repository）保留原網址並列入warnings。
 *    指向本套件自身之此類網址（路徑須以/dist/開頭）改指fdTarDist之同一檔。keepCdn內之套件（預設w-demores，資源型、檔案大）保留原網址。
 * 4. 第三方套件（如vue、lodash、@babel/polyfill）之網址一律不動。
 * 5. 一併改寫fdTar內既有之文字檔（非本次由fdSrc複製者，如gDistApp產製之app.html、gExtractHtml產製之頁面；opt.bInplace預設true），規則同上（以檔案目前位置判定其相對引用）；
 *    因此本函數應在產製這些頁面之步驟之後執行。fdTarDist位於fdTar內時不改寫其內之檔。
 *
 * 套件名取自package.json之name。複製只增不刪，不清空任何目標資料夾（docs由各專案之建置腳本先清空）；相同路徑之檔會被覆蓋。
 * 不跟進連結（符號連結、junction），遇到則略過並列入warnings（含files內路徑任一段為連結者；fdSrc、fdTar本身可為連結）。結果同時以console.log印出。
 *
 * opt本身為undefined或null視為未給；其他非一般物件（字串、數字、布林、陣列、函數、類別實例、Map）拋錯。只讀opt之自有屬性，各鍵為undefined或null取預設；fdTar、fdTarDist給了而無效（空字串、非字串、含NUL字元、讀取拋錯）拋錯，其餘之鍵給了而型別不符者視為未給、改用預設（不拋錯），
 * opt.debug為true時另於warnings說明（'invalid opt.鍵: must be 種類, using default'，不含傳入之值）。
 *
 * 失敗即拋錯（Error物件，帶code），且先於任何寫入：opt為非一般物件、opt.fdTar或opt.fdTarDist無效為'WPT_DOCS_INVALID_OPT'；package.json讀不到或無name為'WPT_DOCS_INVALID_PKG'；
 * fdSrc（非空字串時）或files內之檔不存在為'WPT_DOCS_SRC_NOT_FOUND'；目標與來源重疊為'WPT_DOCS_PATH_OVERLAP'：
 * fdTar位於fdDist或fdSrc之內（給files者不限制位於fdSrc之內）、fdDist或fdSrc或files內之檔位於fdTar之內、fdTar內之子資料夾經連結指到fdTar之外、實際位置取不到（如無權限）；皆以路徑與連結解開後之實際位置各判定一次。
 * 無法改寫之網址（網址含樣板變數、無檔案路徑、無法解碼、路徑非單純之/dist/檔案、擁有者不明）不拋錯，保留原網址並列入warnings。
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.fdSrc='./examples/'] 輸入範例檔來源資料夾路徑字串，預設'./examples/'；給''表示不複製範例，只原地改寫fdTar內既有之文字檔
 * @param {String} [opt.fdTar='./docs/examples/'] 輸入範例檔輸出資料夾路徑字串，預設'./docs/examples/'
 * @param {Array} [opt.files=null] 輸入只複製fdSrc內指定檔案之陣列（相對fdSrc之路徑字串），預設null表示複製fdSrc內全部檔案
 * @param {String} [opt.fdDist='./dist/'] 輸入發布檔資料夾路徑字串，預設'./dist/'；用於判定範例檔之相對dist引用是否指向本套件之dist，以及目標不得位於其內
 * @param {String} [opt.fdTarDist='./docs/dist/'] 輸入發布檔在站台內之位置（資料夾路徑字串），預設'./docs/dist/'（genDocsDist之輸出位置）；範例檔內自身dist引用之改寫以此為準，本函數不寫入
 * @param {String} [opt.fnPks='./package.json'] 輸入package.json路徑字串，預設'./package.json'
 * @param {Array} [opt.keepCdn=['w-demores']] 輸入保留CDN網址不改寫之自有套件名稱陣列，預設['w-demores']；給[]表示無保留
 * @param {Array} [opt.extsText=['.html','.htm','.js','.mjs','.css']] 輸入讀成文字改寫網址之副檔名陣列（含.），預設['.html','.htm','.js','.mjs','.css']
 * @param {Boolean} [opt.bInplace=true] 輸入是否一併改寫fdTar內既有之文字檔布林值，預設true；false時只改寫本次由fdSrc複製之檔
 * @param {Boolean} [opt.bLog=true] 輸入是否於主控台印出摘要布林值，預設true
 * @param {Boolean} [opt.debug=false] 輸入是否於warnings說明因型別不符而改用預設之鍵布林值，預設false
 * @returns {Object} 回傳摘要物件{ name, examples, inplace, rewrites, keeps, warnings }，examples為複製之範例檔（相對fdTar）、inplace為原地改寫之fdTar既有檔（相對fdTar，僅列內容有變動者）、
 * rewrites為改寫之網址陣列[{ file, from, to }]、keeps為依keepCdn保留之網址陣列[{ file, url }]、warnings為警告字串陣列
 * @example
 * //各專案之toolg/gDocsExams.mjs（範例在./examples/）
 * import genDocsExams from 'w-package-tools/src/genDocsExams.mjs'
 *
 * genDocsExams()
 *
 * //範例在./test-html/
 * genDocsExams({ fdSrc: './test-html/' })
 *
 * //無範例檔可複製、只需原地改寫docs/examples內既有頁面（如gDistApp產製之app.html）時
 * genDocsExams({ fdSrc: '' })
 */
function genDocsExams(opt = {}) {

    //check opt: opt為undefined或null視為未給; 其他非一般物件無效(規格輸入參數之檢測機制V4); fdTar、fdTarDist給了而無效即拋錯(決定寫入之位置與改寫之依據, 規格§11), 其餘各鍵給了而不屬該鍵種類者視為未給, 改用預設(K3); opt.debug為true時於warnings說明(固定詞彙, 不含傳入之值, K9)
    let { msgs: optMsgs, readKey, strOpt, arrOpt, bolOpt, pathOpt } = readOpt(opt)

    //fdSrc為字串類(可空): ''表示無範例頁; 型別不符退預設
    let fdSrcRaw = readKey('fdSrc', './examples/', (v) => typeof v === 'string', 'a string')
    let bExam = fdSrcRaw !== ''
    let files = arrOpt('files', null)
    let fdTarRaw = pathOpt('fdTar', './docs/examples/')
    let fdDistRaw = strOpt('fdDist', './dist/')
    let fdTarDistRaw = pathOpt('fdTarDist', './docs/dist/')
    let fnPksRaw = strOpt('fnPks', './package.json')
    let keepCdn = arrOpt('keepCdn', ['w-demores'])
    let extsText = arrOpt('extsText', ['.html', '.htm', '.js', '.mjs', '.css']).map((s) => s.toLowerCase())
    let bInplace = bolOpt('bInplace', true)
    let bLog = bolOpt('bLog', true)

    //絕對路徑於進入時即固定, 避免之後cwd改變
    let fdSrc = bExam ? path.resolve(fdSrcRaw) : ''
    let fdTar = path.resolve(fdTarRaw)
    let fdDist = path.resolve(fdDistRaw)
    let fdTarDist = path.resolve(fdTarDistRaw)

    //pks
    let pks
    try {
        pks = getPks(fnPksRaw)
    }
    catch (e) {
        throw wptError('WPT_DOCS_INVALID_PKG', `can not read package.json[${path.resolve(fnPksRaw)}]: code[${(e && e.code) || (e && e.name)}]`)
    }
    if (!pks || typeof pks.name !== 'string' || pks.name === '') {
        throw wptError('WPT_DOCS_INVALID_PKG', `package.json[${path.resolve(fnPksRaw)}] has no name`)
    }
    let name = pks.name
    let owner = getRepoOwner(pks).toLowerCase() //GitHub擁有者(gh-pages主機名為小寫); 取不到則不辨識gh-pages形態之網址

    //目標與來源不得互相包含(含相同), 皆以路徑字串與連結解開後之實際位置各判定一次(同genDocsDist): 目標在來源內會自我複製或把產物寫進專案之dist, 來源在目標內則來源檔會被原地改寫(bInplace)或覆寫
    //  範例以files指定檔案者不遞迴fdSrc, 目標可位於fdSrc內(如範例頁在專案根而fdSrc為'./'), 改於下方逐檔檢查; fdTarDist不被寫入(由genDocsDist複製dist), 不檢查
    //  fsRealPath, 取最深之既存上層之實際位置再接回其餘段; 取不到(如無權限)回null, 無從證明不重疊即拒絕; 所在磁碟不存在者其上無任何檔可被覆寫, 以路徑字串判定
    let realOf = (fp) => {
        let r = w.fsRealPath(fp) ?? (fs.existsSync(path.parse(fp).root) ? null : fp)
        if (r === null) {
            throw wptError('WPT_DOCS_PATH_OVERLAP', `can not check overlap of opt.fdTar[${fdTar}] and its sources: the real location of [${fp}] can not be resolved`)
        }
        return r
    }
    let realTar = realOf(fdTar)
    let checkSrcOutTar = (fp, desc) => {
        if (isInside(fp, fdTar) || isInside(realOf(fp), realTar)) {
            throw wptError('WPT_DOCS_PATH_OVERLAP', `${desc}[${fp}] must not be inside opt.fdTar[${fdTar}]`)
        }
    }
    for (let fd of bExam ? [fdDist, fdSrc] : [fdDist]) {
        let bRecur = fd === fdDist || files === null
        if (bRecur && (isInside(fdTar, fd) || isInside(realTar, realOf(fd)))) {
            throw wptError('WPT_DOCS_PATH_OVERLAP', `opt.fdTar[${fdTar}] must not be inside source folder[${fd}]`)
        }
        checkSrcOutTar(fd, 'source folder')
    }

    //result
    let res = { name, examples: [], inplace: [], rewrites: [], keeps: [], warnings: [] }
    let warnKeys = [] //與warnings同序; 主控台依key歸併同類警告(如多頁各有一則), 預設key即警告全文
    let warn = (s, key = s) => {
        res.warnings.push(s)
        warnKeys.push(key)
    }
    let skipLinks = (lt) => {
        for (let fp of lt) {
            warn(`symbolic link or junction[${fp}] was skipped`)
        }
    }
    for (let s of optMsgs) {
        warn(s)
    }

    //範例檔清單, 全部檢測先於任何寫入(失敗時不留副作用)
    let ltEx = []
    if (bExam) {
        if (!fs.existsSync(fdSrc) || !fs.statSync(fdSrc).isDirectory()) {
            throw wptError('WPT_DOCS_SRC_NOT_FOUND', `source folder[${fdSrc}] not found`)
        }
        if (files === null) {
            let skipped = []
            ltEx = walk(fdSrc, skipped)
            skipLinks(skipped)
        }
        else {
            for (let rel of files.map((s) => toPosix(path.normalize(s)))) {
                let fp = path.resolve(fdSrc, rel)
                let bIn = isInside(fp, fdSrc)
                if (bIn && hasLink(fdSrc, rel)) {
                    skipLinks([fp])
                    continue
                }
                if (!bIn || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) {
                    throw wptError('WPT_DOCS_SRC_NOT_FOUND', `file[${fp}] in opt.files not found in source folder[${fdSrc}]`)
                }
                checkSrcOutTar(fp, 'source file')
                ltEx.push(rel)
            }
        }
        for (let rel of ltEx) {
            let fp = path.join(fdTar, rel)
            if (!isInside(realOf(fp), realTar)) {
                throw wptError('WPT_DOCS_PATH_OVERLAP', `output file[${fp}] is redirected by a link to outside opt.fdTar[${fdTar}]`)
            }
        }
    }

    //dist由genDocsDist複製到fdTarDist, 本函數不複製也不檢查(與dist建置之先後無關)

    //rewriteText, 改寫單一文字檔之內容; fpSrc為檔案原本位置, fpTar為輸出位置(fdTar內既有之檔原地改寫, 兩者相同)
    let rewriteText = (c, fpSrc, fpTar, relName) => {
        let dirSrc = path.dirname(fpSrc)
        let dirTar = path.dirname(fpTar)

        //a. 相對於範例檔之dist引用(如'../dist/x.umd.js'), 前一字元不得為[\w./:@~-]以排除'libs/xx/dist/'、'https://xx/dist/'等
        c = c.replace(/(?<![\w./:@~-])((?:\.{1,2}\/)*)dist\/([^'"`\s)<>?#]+)/g, (m, up, rest) => {
            let restFs = decodePath(rest)
            if (restFs === null) {
                warn(`dist reference[${m}] in file[${relName}] can not be decoded, kept`)
                return m
            }
            let absRef = path.resolve(dirSrc, `${up}dist`, restFs)
            if (!isInside(absRef, fdDist)) {
                return m //指向他處之dist資料夾, 不是本套件之dist
            }
            let relInDist = toPosix(path.relative(fdDist, absRef))

            //複製後原引用仍指向fdTarDist之同一檔者, 保持原樣
            let expected = path.join(fdTarDist, relInDist)
            if (path.relative(path.resolve(dirTar, `${up}dist`, restFs), expected) === '') {
                return m
            }
            let to = `${relUrl(dirTar, fdTarDist)}/${rest}`
            res.rewrites.push({ file: relName, from: m, to })
            return to
        })

        //b. 指向自有套件之CDN網址, 以及本套件擁有者之gh-pages網址(他套件之dist, 規格規則2改寫後之形態; 原樣即為所要之形態)
        c = c.replace(newCdnUrlRegex(owner), (m, pkName, ver, pth) => {

            //gh-pages形態只處理/dist/…; 其他(如/examples/…、/global.html之導覽連結)不是資源引用, 不動、不警告
            if (owner !== '' && m.replace(/^(?:https?:)?\/\//, '').startsWith(`${owner}.github.io/`) && !(pth && pth.startsWith('/dist/') && pth !== '/dist/')) {
                return m
            }

            //keepCdn
            if (keepCdn.includes(pkName)) {
                res.keeps.push({ file: relName, url: m })
                return m
            }

            //樣板變數(${…}、{{…}})無法於建置時解析
            if (/[${}]/.test(m)) {
                warn(`url[${m}] in file[${relName}] has template placeholder, kept`)
                return m
            }

            //無路徑(jsDelivr會依package.json決定入口檔, 無法對應本機檔案)
            if (!pth || pth === '/') {
                warn(`url[${m}] in file[${relName}] has no file path, kept`)
                return m
            }

            //切出?與#之後, 查找檔案用路徑與保留用尾段
            let iq = pth.search(/[?#]/)
            let pthRaw = iq < 0 ? pth : pth.slice(0, iq)
            let tail = iq < 0 ? '' : pth.slice(iq)
            let pthFs = decodePath(pthRaw)
            if (pthFs === null) {
                warn(`url[${m}] in file[${relName}] can not be decoded, kept`)
                return m
            }

            //本套件自身: 須為/dist/…, 指向fdTarDist之同一檔
            if (pkName === name) {
                if (!pthRaw.startsWith('/dist/')) {
                    warn(`url[${m}] in file[${relName}] refers to own package but path is not under /dist/, kept`)
                    return m
                }
                let relInDist = toPosix(path.relative(fdDist, path.resolve(fdDist, pthFs.slice('/dist/'.length))))
                if (isOutside(relInDist)) {
                    warn(`url[${m}] in file[${relName}] refers to own package but path is not a file inside dist folder, kept`)
                    return m
                }
                let to = `${relUrl(dirTar, fdTarDist)}${pthRaw.slice('/dist'.length)}${tail}`
                res.rewrites.push({ file: relName, from: m, to })
                return to
            }

            //其他自有套件: 一律改指其gh-pages網址(自有套件皆同一擁有者, 取本套件擁有者; 規格規則2、3), 不複製其檔, 本機node_modules有無皆然;
            //gh-pages站台只提供dist/, 故路徑須為單純之/dist/<檔>; 擁有者不明或路徑不合者保留原網址並警告
            let why = ''
            if (owner === '') {
                why = 'owner of this package is unknown (no github repository in package.json), kept'
            }
            else if (!isSimpleDistPath(pthRaw, pthFs)) {
                why = `path is not a plain file under /dist/ (the gh-pages site of ${pkName} only provides dist/), kept (or keep it via opt.keepCdn)`
            }
            if (why !== '') {
                warn(`url[${m}] in file[${relName}]: ${why}`, `url[${m}]: ${why}`)
                return m
            }
            let to = ghPagesUrl(owner, pkName, `${pthRaw}${tail}`)
            if (to !== m) {
                res.rewrites.push({ file: relName, from: m, to })
            }
            return to
        })

        return c
    }

    //examples, 複製範例檔
    for (let rel of ltEx) {
        let fpSrc = path.join(fdSrc, rel)
        let fpTar = path.join(fdTar, rel)
        if (extsText.includes(path.extname(rel).toLowerCase())) {
            let c = fs.readFileSync(fpSrc, 'utf8')
            let cNew = rewriteText(c, fpSrc, fpTar, rel)
            if (cNew === c) {
                copyFile(fpSrc, fpTar) //無改寫則原樣複製, 不經文字轉換(非UTF-8編碼之檔不被破壞)
            }
            else {
                fs.mkdirSync(path.dirname(fpTar), { recursive: true })
                fs.writeFileSync(fpTar, cNew, 'utf8')
            }
        }
        else {
            copyFile(fpSrc, fpTar)
        }
        res.examples.push(rel)
    }

    //inplace, 原地改寫fdTar內既有之文字檔(如gDistApp、gExtractHtml先前產製之頁面); 本次複製來之檔已改寫過, fdTarDist位於fdTar內時其內之檔不是頁面, 略過
    if (bInplace && fs.existsSync(fdTar) && fs.statSync(fdTar).isDirectory()) {
        let skipped = []
        let lt = walk(fdTar, skipped)
        skipLinks(skipped)
        let copied = new Set(ltEx)
        for (let rel of lt) {
            let fpTar = path.join(fdTar, rel)
            if (copied.has(rel) || !extsText.includes(path.extname(rel).toLowerCase()) || isInside(fpTar, fdTarDist)) {
                continue
            }
            let c = fs.readFileSync(fpTar, 'utf8')
            let cNew = rewriteText(c, fpTar, fpTar, rel)
            if (cNew !== c) {
                fs.writeFileSync(fpTar, cNew, 'utf8')
                res.inplace.push(rel)
            }
        }
    }

    //log
    if (bLog) {
        console.log(`genDocsExams[${name}]: examples ${res.examples.length} file(s) -> ${fdTar}; in-place ${res.inplace.length} file(s); rewritten ${res.rewrites.length} url(s); kept ${res.keeps.length} url(s); warnings ${res.warnings.length}`)
        let cnt = {}
        for (let r of res.rewrites) {
            let k = `${r.from} -> ${r.to}`
            cnt[k] = (cnt[k] || 0) + 1
        }
        for (let [k, n] of Object.entries(cnt)) {
            console.log(`  rewrite x${n}: ${k}`)
        }
        let cntW = {}
        res.warnings.forEach((s, i) => {
            let k = warnKeys[i]
            cntW[k] = cntW[k] || { n: 0, s }
            cntW[k].n++
        })
        for (let [k, o] of Object.entries(cntW)) {
            console.log(o.n > 1 ? `  warning x${o.n}: ${k}` : `  warning: ${o.s}`)
        }
    }

    return res
}


export default genDocsExams
