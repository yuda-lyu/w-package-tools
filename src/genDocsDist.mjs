import fs from 'fs'
import path from 'path'
import w from './wsemip.umd.js'
import cleanFolder from './cleanFolder.mjs'
import { wptError } from './wptCommon.mjs'
import { isInside, walk, copyFile, readOpt } from './docsCommon.mjs'


/**
 * 複製發布檔（dist）至docs，給各專案之建置腳本使用（取代各專案自寫之複製dist）
 *
 * 各自有套件以自己的gh-pages提供dist（站台網址為https://擁有者.github.io/套件名/dist/檔案），故發布時須把./dist/全部檔案（含子資料夾與.map）複製到./docs/dist/，
 * 隨docs提交並經bin/gh-pages部署（bin/gh-pages只部署docs，不另提供dist）。依循genDocsExams複製examples至docs/examples之方式。
 * 於script.txt插在git add之前、所有建置dist之列之後（cleanFolder於前段清空dist，至此dist才重建完成）。
 *
 * 1. 先檢測，後寫入：dist資料夾不存在（或不是資料夾）、其內沒有任何檔案（含只有空資料夾或只有連結）皆拋錯；目標資料夾位於來源資料夾之內、來源資料夾位於目標資料夾之內（含相同）亦拋錯（連結解開後再判定一次），皆不更動任何檔案。
 * 2. 清空目標資料夾（不存在則建立；以cleanFolder清空，失敗即拋錯），再把fdDist內全部檔案複製過去（保留子資料夾，位元組原樣複製，含.map）。
 * 3. 不跟進連結（符號連結、junction），遇到則略過並列入warnings。空資料夾不複製。
 *
 * 路徑相對於cwd（發布列一律於套件根執行）。結果同時以console.log印出一行摘要。
 *
 * opt本身為undefined或null視為未給；其他非一般物件（字串、數字、布林、陣列、函數、類別實例、Map）拋錯。只讀opt之自有屬性，各鍵為undefined或null取預設；fdTar給了而無效（空字串、非字串、含NUL字元、讀取拋錯）拋錯，其餘之鍵給了而型別不符者視為未給、改用預設（不拋錯），
 * opt.debug為true時另於warnings說明（'invalid opt.鍵: must be 種類, using default'，不含傳入之值）。
 *
 * 失敗即拋錯（Error物件，帶code），且先於任何寫入：opt為非一般物件、opt.fdTar無效為'WPT_DOCS_INVALID_OPT'；dist不存在或不是資料夾為'WPT_DOCS_DIST_NOT_FOUND'；
 * dist內沒有任何檔案為'WPT_DOCS_DIST_EMPTY'；目標與來源重疊為'WPT_DOCS_PATH_OVERLAP'；目標或來源之實際位置取不到（如磁碟不存在）為'WPT_CLEAN_FOLDER'。清空目標失敗為cleanFolder之'WPT_CLEAN_FOLDER'（此時目標可能已部分清空）；複製失敗帶原fs錯誤碼（如'EBUSY'）。
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.fdDist='./dist/'] 輸入發布檔來源資料夾路徑字串，預設'./dist/'
 * @param {String} [opt.fdTar='./docs/dist/'] 輸入發布檔輸出資料夾路徑字串，預設'./docs/dist/'；會先被清空
 * @param {Boolean} [opt.bLog=true] 輸入是否於主控台印出摘要布林值，預設true
 * @param {Boolean} [opt.debug=false] 輸入是否於warnings說明因型別不符而改用預設之鍵布林值，預設false
 * @returns {Object} 回傳摘要物件{ files, nMap, warnings }，files為複製之檔案（相對fdTar之posix路徑，含.map）、nMap為其中.map檔（副檔名不分大小寫）之個數、warnings為警告字串陣列
 * @example
 * //各專案之toolg/genDocsDist.mjs（於script.txt之git add上方執行：node toolg/genDocsDist.mjs）
 * import genDocsDist from 'w-package-tools/src/genDocsDist.mjs'
 *
 * genDocsDist()
 *
 * //來源與目標不在預設位置時
 * genDocsDist({ fdDist: './dist-web/', fdTar: './docs/dist-web/' })
 */
function genDocsDist(opt = {}) {

    //check opt
    let { strOpt, bolOpt, pathOpt, msgs } = readOpt(opt)
    let fdDistRaw = strOpt('fdDist', './dist/')
    let fdTarRaw = pathOpt('fdTar', './docs/dist/')
    let bLog = bolOpt('bLog', true)

    //絕對路徑於進入時即固定, 避免之後cwd改變
    let fdDist = path.resolve(fdDistRaw)
    let fdTar = path.resolve(fdTarRaw)

    //result
    let res = { files: [], nMap: 0, warnings: [...msgs] }

    //dist須存在且其內有檔案(連結不跟進, 只有連結或空資料夾視為沒有檔案), 全部檢測先於任何寫入
    let stDist = null
    try {
        stDist = fs.statSync(fdDist)
    }
    catch (e) {
        stDist = null
    }
    if (!stDist || !stDist.isDirectory()) {
        throw wptError('WPT_DOCS_DIST_NOT_FOUND', `dist folder[${fdDist}] not found, please build dist before this step`)
    }
    let skipped = []
    let ltDist = walk(fdDist, skipped)
    if (ltDist.length === 0) {
        throw wptError('WPT_DOCS_DIST_EMPTY', `dist folder[${fdDist}] has no file, please build dist before this step`)
    }

    //目標與來源不得互相包含(含相同): 目標在來源內會把產物寫進dist, 來源在目標內則清空目標會刪掉來源; 另以連結解開後之位置再判定一次
    //fsRealPath, 取最深之既存上層之實際位置再接回其餘段(目標不存在時亦可用, 懸空連結解到其指向); 取不到(如磁碟不存在、無權限)回null, 無從證明不重疊即不清空
    let realDist = w.fsRealPath(fdDist)
    let realTar = w.fsRealPath(fdTar)
    if (realDist === null || realTar === null) {
        throw wptError('WPT_CLEAN_FOLDER', `can not clean folder[${fdTar}]: the real location of ${realTar === null ? 'it' : `source folder[${fdDist}]`} can not be resolved`)
    }
    if (isInside(fdTar, fdDist) || isInside(realTar, realDist)) {
        throw wptError('WPT_DOCS_PATH_OVERLAP', `opt.fdTar[${fdTar}] must not be inside source folder[${fdDist}]`)
    }
    if (isInside(fdDist, fdTar) || isInside(realDist, realTar)) {
        throw wptError('WPT_DOCS_PATH_OVERLAP', `source folder[${fdDist}] must not be inside opt.fdTar[${fdTar}]`)
    }
    for (let fp of skipped) {
        res.warnings.push(`symbolic link or junction[${fp}] was skipped`)
    }

    //清空目標(不存在則建立)後複製
    cleanFolder(fdTar)
    for (let rel of ltDist) {
        copyFile(path.join(fdDist, rel), path.join(fdTar, rel))
        res.files.push(rel)
        if (rel.toLowerCase().endsWith('.map')) {
            res.nMap++
        }
    }

    //log
    if (bLog) {
        console.log(`genDocsDist: dist ${res.files.length} file(s) (.map ${res.nMap}) -> ${fdTar}; warnings ${res.warnings.length}`)
        for (let s of res.warnings) {
            console.log(`  warning: ${s}`)
        }
    }

    return res
}


export default genDocsDist
