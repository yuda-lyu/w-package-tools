//ownPkg, 內部用(非公開API; 故用//註解而非JSDoc, 以免被jsdoc收進公開文件): 自有套件(wsemi與w-*)之判定、GitHub擁有者取得、CDN網址樣式(帳本R21、R22)


//newCdnUrlRegex, 回傳匹配「指向自有套件之jsDelivr/unpkg網址」之全域正規式(每次新建, 避免/g之lastIndex狀態被共用)
//  支援: https:、http:、無協定(//開頭); cdn.jsdelivr.net/npm、fastly.jsdelivr.net/npm、unpkg.com
//  給owner(GitHub擁有者, 小寫)時另匹配該擁有者之gh-pages主機(owner.github.io/<套件名>/…), 供範例頁產製將已改指gh-pages之他套件網址就地化(規格: 自有套件之瀏覽器端取用與gh-pages 規則3)
//  群組: 1套件名(wsemi或w-開頭小寫連字號), 2版本(含@, 可無), 3路徑(含開頭/與其後至空白、引號、括號、角括號前, 可無)
//  套件名後不得緊接[\w.~-]: 避免w-fft_x、w-fft.js被當成w-fft; 不匹配@scope/套件與第三方套件
function newCdnUrlRegex(owner = '') {
    let ghHost = owner ? `|${owner.replace(/[^a-z0-9-]/g, '\\$&')}\\.github\\.io` : ''
    let host = `(?:https?:)?\\/\\/(?:cdn\\.jsdelivr\\.net\\/npm|fastly\\.jsdelivr\\.net\\/npm|unpkg\\.com${ghHost})\\/`
    let name = '(wsemi|w-[a-z0-9]+(?:-[a-z0-9]+)*)(?![\\w.~-])'
    let ver = '(@[^/\'"`\\s)<>]*)?'
    let pth = '(\\/[^\'"`\\s)<>]*)?'
    return new RegExp(host + name + ver + pth, 'g')
}


//getRepoOwner, 由package.json取得GitHub擁有者字串, 取不到(無repository、非GitHub)回傳空字串
//  repository可為字串或{url}; url形式: https://github.com/o/r(.git)、git+https://…、git://…、ssh://git@github.com/o/r.git、git@github.com:o/r.git、github:o/r、o/r
function getRepoOwner(pks) {
    let r = pks && pks.repository
    let u = typeof r === 'string' ? r : (r && typeof r.url === 'string' ? r.url : '')
    let m = u.match(/github\.com[/:]([^/\s:]+)\//i) || u.match(/^github:([^/\s:]+)\//i) || u.match(/^([A-Za-z0-9][A-Za-z0-9-]*)\/[^/\s:]+$/)
    return m ? m[1] : ''
}


//ghPagesUrl, 組成自有套件之gh-pages網址: https://<擁有者>.github.io/<套件名><pth>; pth為含開頭/之路徑與其?#尾段(如/dist/x.umd.js?v=1); 擁有者大小寫不拘(主機名一律小寫)
//  modifyReadme(README改寫)與genDocsExams(本機找不到之他套件網址改指gh-pages)共用, 網址組成只此一處
function ghPagesUrl(owner, pkName, pth) {
    return `https://${owner.toLowerCase()}.github.io/${pkName}${pth}`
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


//isSimpleDistPath, 網址路徑是否為/dist/下之單純檔案路徑(可據以組成gh-pages網址): 以/dist/開頭且其後至少一段, 各段非空且不為.與..(以解碼後判定), 解碼後無反斜線(含%5C), 原字串無%2F
function isSimpleDistPath(pthRaw, pthFs) {
    if (!pthFs.startsWith('/dist/') || pthFs.includes('\\') || /%2f/i.test(pthRaw)) {
        return false
    }
    return pthFs.slice('/dist/'.length).split('/').every((s) => s !== '' && s !== '.' && s !== '..')
}


//parseCdnUrl, 判定newCdnUrlRegex所匹配之網址(url, 套件名pkName, 路徑pth)能否對應發布檔, modifyReadme與genDocsExams共用(帳本R22), 回傳{ why, whyPages, pthRaw, pthFs, tail }:
//  why為不能取得檔案路徑之原因(樣板變數、無路徑、無法解碼), 可取得者為空字串且pthRaw為路徑、pthFs為其解碼後、tail為?與#起之尾段;
//  whyPages為可取得路徑而不能改指gh-pages之原因(該站台只提供dist/), 可改者為空字串
function parseCdnUrl(url, pkName, pth) {
    let r = { why: '', whyPages: '', pthRaw: '', pthFs: '', tail: '' }

    //樣板變數(${…}、{{…}})無法於建置時解析
    if (/[${}]/.test(url)) {
        return { ...r, why: 'has template placeholder, kept' }
    }

    //無路徑(jsDelivr會依package.json決定入口檔, 無法對應本機檔案)
    if (!pth || pth === '/') {
        return { ...r, why: 'has no file path, kept' }
    }

    //切出?與#之後, 查找檔案用路徑與保留用尾段
    let iq = pth.search(/[?#]/)
    let pthRaw = iq < 0 ? pth : pth.slice(0, iq)
    let tail = iq < 0 ? '' : pth.slice(iq)
    let pthFs = decodePath(pthRaw)
    if (pthFs === null) {
        return { ...r, why: 'can not be decoded, kept' }
    }

    let whyPages = isSimpleDistPath(pthRaw, pthFs) ? '' : `path is not a plain file under /dist/ (the gh-pages site of ${pkName} only provides dist/), kept`
    return { ...r, whyPages, pthRaw, pthFs, tail }
}


export { newCdnUrlRegex, getRepoOwner, ghPagesUrl, decodePath, parseCdnUrl }
