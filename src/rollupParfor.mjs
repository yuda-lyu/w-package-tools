import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import _ from 'lodash-es'
import w from './wsemip.umd.js'
import pathResolve from './pathResolve.mjs'
import rollupWorker from './rollupWorker.mjs'
import { rollupFileAt } from './rollupFile.mjs'
import { rejectWpt, rmTempFile, isPathStr, msgOptPath, snapOpt } from './wptCommon.mjs'


//fpWpfPmSeries、fpWpf, 內附之執行碼, 一律取自本模組自己之位置(帳本R41): 不看工作目錄, 使用端專案另有同名檔、或未安裝於其node_modules者皆取得同一份
let fpWpfPmSeries = fileURLToPath(new URL('./wpf_pmSeries.umd.js', import.meta.url)).replace(/\\/g, '/')
let fpWpf = fileURLToPath(new URL('./wpf.umd.js', import.meta.url)).replace(/\\/g, '/')


//genParforCoreCode, 產生parforCore程式碼; 路徑以JSON.stringify寫入, 可含引號、$等任何字元
function genParforCoreCode(fpCore) {
    let c = `
    import pmSeries from ${JSON.stringify(fpWpfPmSeries)}
    import core from ${JSON.stringify(pathResolve(fpCore))}

    async function parforCore(pgs) {
    
        //pmSeries
        let rs = await pmSeries(pgs, async (pg, kpg) => {
            let { v, k } = pg
            let r = await core(v)
            return {
                k,
                r,
            }
        })
        // console.log('parforCore rs', rs)
    
        return rs
    }
    
    export default parforCore
    `
    return c
}


//genParforCode, 產生parfor程式碼(產物自含, 模板內無法import wptCommon, 故其cb檢查就地建立與wptError同形狀之Error: 帶WPT_PARFOR_NO_CB碼, 帳本R19站點27)
function genParforCode(fpParforCore) {
    let c = `
    import get from 'lodash-es/get.js'
    import each from 'lodash-es/each.js'
    import size from 'lodash-es/size.js'
    import w from ${JSON.stringify(fpWpf)}
    import parforCore from ${JSON.stringify(pathResolve(fpParforCore))}
    
    async function parfor(pgs, opt = {}) {
    
        //cb
        let cb = get(opt, 'cb')
    
        //returnResult
        let returnResult = get(opt, 'returnResult')
        if (!w.isbol(returnResult)) {
            returnResult = false
        }
    
        //check
        if (!returnResult && !w.isfun(cb)) {
            let err = new Error('cb is not a function, need to set opt.returnResult to true')
            err.code = 'WPT_PARFOR_NO_CB'
            return Promise.reject(err)
        }
    
        //takeLimit
        let takeLimit = get(opt, 'takeLimit')
        if (!w.ispint(takeLimit)) {
            takeLimit = 4
        }
        takeLimit = w.cint(takeLimit)
    
        //takeNumOfPgs
        let takeNumOfPgs = get(opt, 'takeNumOfPgs')
        if (!w.ispint(takeNumOfPgs)) {
            takeNumOfPgs = 1
        }
        takeNumOfPgs = w.cint(takeNumOfPgs)
    
        //arr
        let isPgsObj = false
        let arr = []
        if (w.iseobj(pgs)) {
            isPgsObj = true
            each(pgs, (v, k) => {
                arr.push({ v, k })
            })
        }
        else if (w.isearr(pgs)) {
            each(pgs, (v, k) => {
                arr.push({ v, k })
            })
        }
        else {
            throw new Error('pgs is not an effective array or object')
        }
        // console.log('arr', size(arr), arr)
    
        //n
        let n = size(arr)
    
        //gpgs, takeNumOfPgs
        // let m = 0
        let gpgs = []
        for (let i = 0; i < n; i += takeNumOfPgs) {
            let pgs = []
            for (let j = 0; j < takeNumOfPgs; j++) {
                let k = i + j
                if (k < n) {
                    // m++
                    pgs.push(arr[k])
                }
            }
            gpgs.push(pgs)
        }
        // console.log('gpgs', size(gpgs), gpgs)
    
        //rs
        let rs = null
        if (returnResult) {
            if (isPgsObj) {
                rs = {}
            }
            else {
                rs = []
            }
        }
    
        //pmMap
        await w.pmMap(gpgs, async (pgs, kpgs) => {
            // console.log('pmMap', pgs, kpgs)
    
            //call fun
            let prs = await parforCore(pgs)
            // console.log('prs', prs)
    
            //save
            if (returnResult) {
                for (let i = 0; i < size(prs); i++) {
                    let pr = prs[i]
                    rs[pr.k] = pr.r //obj或arr都適用
                }
            }
    
            //call cb, 支援async cb: 逐項await, 使parfor會等待cb完成且cb錯誤可傳染至parfor reject;
            //sync cb經await包裝行為不變(向後相容, sync cb拋錯原本即會使parfor reject, 改後async cb reject走同一條路);
            //逐項序列執行使cb之非同步工作總並行度仍受takeLimit節流, 組內依k序呼叫與原each順序相同
            if (w.isfun(cb)) {
                for (let i = 0; i < size(prs); i++) {
                    let pr = prs[i]
                    await cb(pr.r, pr.k)
                }
            }
    
        }, takeLimit)
    
        return rs
    }
    
    export default parfor
    `
    return c
}


/**
 * 使用rollup轉譯外部指定的核心分析程式碼檔案，並封裝至前端web worker與後端worker內
 *
 * 原始碼之預設匯出須為計算函數，產物為parfor(pgs, opt)函數：pgs內各項分別交由worker執行該計算函數，結果經opt.cb逐項回呼，或於opt.returnResult為true時一併回傳。
 *
 * 建置期檢查同rollupWorker(原始碼不可使用import.meta.url；runin為browser時inner不得引用外部模組)。
 *
 * @param {Object} opt 輸入設定物件
 * @param {String} opt.name 輸入模組名稱字串，將來會掛於winodw下或於node引入使用
 * @param {String} [opt.type='function'] 輸入模組類型字串，只支援'function'，給予其他非空字串即reject(WPT_INVALID_TYPE)，預設'function'
 * @param {Array} [opt.evNames=[]] 輸入模組可監聽的事件名稱陣列，parfor不支援事件轉送(內部為function每次呼叫新建)，給予即建置時reject，預設[]
 * @param {String} opt.fpSrc 輸入原始碼檔案位置字串
 * @param {String} opt.fpTar 輸入轉譯完程式碼檔案儲存位置字串
 * @param {String} [opt.formatOut='es'] 輸入欲轉譯成js格式字串，可選'umd'、'iife'、'es'，其中'iife'僅支援runin為'browser'，預設'es'
 * @param {String} [opt.targets=null] 輸入轉譯等級字串，可選'new'、'old'，給予時各層皆依此值轉譯；未給時worker內之使用者程式碼以'new'、其餘各層以'old'轉譯，預設null
 * @param {String} [opt.runin='both'] 輸入執行環境字串，可選'both'、'nodejs'、'browser'，預設'both'
 * @param {Boolean} [opt.bNodePolyfill=false] 輸入轉譯是否自動加入Nodejs polyfill布林值，主要把Nodejs語法(例如fs)轉為瀏覽器端語法，限制(stream為舊版介面、自己之原始碼直接使用之process等全域須匯入)見rollupFile，預設false
 * @param {Boolean} [opt.bMinify=true] 輸入轉譯檔案是否進行壓縮布林值，預設true
 * @param {Boolean} [opt.keepFnames=false] 輸入當轉譯檔案需壓縮時，是否保留函數名稱布林值，預設false
 * @param {Array} [opt.mangleReserved=[]] 輸入當轉譯檔案需壓縮時，需保留函數名稱或變數名稱陣列，預設[]
 * @param {Array} [opt.mainFields=null] 輸入取用套件內環境入口時，可強制給予循序入口陣列，各入口可選'browser'、'module'、'main'，給予null則代表用rollup內建，預設null
 * @param {Object} [opt.globals={}] 輸入指定內外模組的關聯性物件，worker內外各層與合併層皆適用，預設{}
 * @param {Array} [opt.external=[]] 輸入指定內部模組需引用外部模組陣列(字串以全名比對，深層子路徑須另列全名或改給RegExp)，未列入且無法解析之裸引用(Node內建模組除外)建置即失敗，worker內外各層與合併層皆適用，預設[]
 * @param {Boolean} [opt.bLog=true] 輸入是否顯示預設log布林值，預設true
 */
async function rollupParfor(opt = {}) {
    //欲轉譯檔案需使用es6模組語法, 輸出格式為export default, 輸出需為物件, 該物件給予任意可執行之async函數, 打包後會於web worker內執行, 並再把全部async函數映射出來至指定物件當中, 故可採一樣(未封裝前)方式執行

    //cwd, 進入時即取定(帳本R38): 各階段皆以此為準, 建置途中宿主改變工作目錄不影響
    let cwd = process.cwd()

    //snapOpt, opt之檢測與快照(帳本R33), 其後只用快照
    let so = snapOpt(opt)
    if (!so.ok) {
        return rejectWpt('WPT_INVALID_OPT', so.msg)
    }
    opt = so.opt

    //name
    let name = _.get(opt, 'name', null)
    if (!w.isestr(name)) {
        return rejectWpt('WPT_INVALID_NAME', msgOptPath('name'))
    }

    //fpSrc
    let fpSrc = _.get(opt, 'fpSrc', null)
    if (!w.fsIsFile(fpSrc)) {
        return rejectWpt('WPT_INVALID_FPSRC', 'invalid opt.fpSrc: must be an existing file')
    }

    //fpTar
    let fpTar = _.get(opt, 'fpTar', null)
    if (!isPathStr(fpTar)) {
        return rejectWpt('WPT_INVALID_FPTAR', msgOptPath('fpTar'))
    }
    fpTar = path.resolve(cwd, fpTar)

    //type
    let type = _.get(opt, 'type', null)
    if (w.isestr(type) && type !== 'function') {
        return rejectWpt('WPT_INVALID_TYPE', `invalid opt.type: must be 'function'`)
    }

    //formatOut, umd為瀏覽器端直接使用, es為供vue-cli或webpack使用
    let formatOut = _.get(opt, 'formatOut', null)
    if (!formatOut) {
        formatOut = 'es'
    }

    //runin
    let runin = _.get(opt, 'runin', null)
    if (runin !== 'both' && runin !== 'nodejs' && runin !== 'browser') {
        runin = 'both'
    }

    //check, iife以全域識別子傳入external模組, nodejs版outer引用之worker_threads於任何環境皆非全域變數, 產物載入即拋ReferenceError, 故iife僅支援runin為browser
    if (formatOut === 'iife' && runin !== 'browser') {
        return rejectWpt('WPT_IIFE_RUNIN', `formatOut[iife] only supports runin[browser], but runin is [${runin}]`)
    }

    //bLog
    let bLog = _.get(opt, 'bLog', null)
    if (!w.isbol(bLog)) {
        bLog = true
    }

    //console
    if (bLog) {
        console.log('transpiling: ' + w.getFileName(fpSrc))
    }

    //globals
    let globals = _.get(opt, 'globals', null)
    if (!w.isobj(globals)) {
        globals = {}
    }

    //external
    let external = _.get(opt, 'external', null)
    if (!w.isarr(external)) {
        external = []
    }

    //id
    let id = w.genID()
    let fpTempParforCoreSrc = path.resolve(cwd, `./temp-${id}-parforCore-src.mjs`)
    let fpTempParforCoreTar = path.resolve(cwd, `./temp-${id}-parforCore-tar.wk.umd.js`)
    let fpTempParforSrc = path.resolve(cwd, `./temp-${id}-parfor-src.mjs`)

    //codeParforCore、codeParfor, 兩段程式碼皆於進入時產生: 檔案位置之解析依當下之工作目錄, 不得於await之後才進行
    let codeParforCore = genParforCoreCode(fpSrc)
    let codeParfor = genParforCode(fpTempParforCoreTar)

    async function core() {

        //儲存parforCore程式碼
        fs.writeFileSync(fpTempParforCoreSrc, codeParforCore, 'utf8')

        //轉譯parforCore
        await rollupWorker({
            ...opt, //沿用設定
            //rollupWorker須使用formatIn(可不給)與formatOut
            formatOut: formatOut === 'iife' ? 'es' : formatOut, //中介產物須可被parfor程式碼import, iife無export故改用es; 其餘格式沿用使其產物不變
            name: 'parforCore', //一定要為parforCore, worker內會使用同名函數做繫節, 故不能更換, 除非改genParforCoreCode內的函數parforCore名稱
            type: 'function', //原模組輸出為函數, 可傳入參數初始化
            execFunctionByInstance: true, //原模組為計算函數回傳結果
            fpSrc: fpTempParforCoreSrc,
            fpTar: fpTempParforCoreTar,
            bLog: false,
        })

        //儲存parfor程式碼
        fs.writeFileSync(fpTempParforSrc, codeParfor, 'utf8')

        ///轉譯parfor
        let codeRes = await rollupFileAt({
            ...opt, //沿用設定
            replace: null, //不支援opt.replace(rollupWorker不沿用此鍵, 僅此處替換會使worker內之碼不被替換而產物前後不一致), 不轉傳給rollupFile(帳本R27)
            fpSrc: fpTempParforSrc,
            fdTar: null, //須明給null(未給)為回傳程式碼模式: 上方展開之opt若帶fdTar, rollupFile會改為寫檔並回傳'finish', 產物即成字串finish
            hookNameDist: () => {
                return name //指定轉譯名稱
            },
            bBanner: false,
            bSourcemap: false, //rollupParfor不提供sourcemap
            globals: { //因有已包含Nodejs與瀏覽器的worker封裝, 故需指定剔除Nodejs的worker的引用
                'worker_threads': 'worker_threads',
                ...globals,
            },
            external: [ //parforCore產物所留之外部引用於本層須同樣視為外部(帳本R41)
                'worker_threads',
                ...external,
            ],
            format: formatOut, //rollupFile須使用format
            runin: runin === 'nodejs' ? 'nodejs' : 'browser', //parfor執行環境若為單獨指定沒問題, 若指定為both, 則強制視為運行於browser
            bLog: false,
        }, { cwd, bExternalBare: true }) //本層之檔案引用皆為內附執行碼與暫存檔, 不得被external之RegExp比中

        //writeFileSync
        fs.writeFileSync(fpTar, codeRes, 'utf8')

        //console
        if (bLog) {
            console.log('\x1b[32m%s\x1b[0m', 'output: ' + w.getFileName(fpTar))
        }

    }

    //core, 建置錯誤原樣往外拋(同rollupFile、rollupCode、rollupWorkerCore), 呼叫端才能中止後續產製; 不可catch後只印出, 否則呼叫端照常往下而發布舊產物或缺產物
    await core()
        .finally(async () => {

            //rmTempFile, 不論轉譯成功失敗都刪除暫存檔; 失敗時部分暫存檔尚未建立, 以force略過不存在者, 不印出ENOENT(會被誤認為真因); 刪除失敗只留一行警告, 不印Error物件、不拋錯(帳本R20)
            for (let fp of [fpTempParforCoreSrc, fpTempParforCoreTar, fpTempParforSrc]) {
                await rmTempFile(fp)
            }

        })

}


export default rollupParfor
