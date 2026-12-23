import os from 'os'
import { Worker } from 'worker_threads'
import { rejectWpt, isPathStr, snapOpt } from './wptCommon.mjs'


/**
 * 輕量持久 worker pool 平行執行器,用原生 worker_threads 把 CPU 密集計算分散到多核心,免任何編譯步驟
 *
 * 機制:
 *   · 免編譯 ESM worker:new Worker(URL)直接跑 .mjs 檔,worker 內可正常 import 專案模組與 node_modules。
 *   · 持久 pool:每個 worker 只建立一次(import core、模組級預計算、initData 注入都只付一次),跑完整批工作才 terminate;對比「每批新建 worker + eval bundle」省去重複啟動 / 解析 / 預計算成本。
 *   · 動態派工:閒置的 worker 自動領取下一個 job(內建負載均衡,不需 caller 預先平衡 job 順序)。
 *   · lifecycle 對稱:全部完成(或失敗)一律 terminate 所有 worker,直跑 node 不會 hang。
 *
 * worker 協定(worker entry 檔須遵守):
 *   1. 經 workerData 收 initData(一次)。
 *   2. 收 { k, job } → 計算 → 回 { k, r }。
 *   3. 單 job 失敗回 { k, err }(err 為字串)→ 不炸批,主程序印錯後續跑。
 *   4. worker 載入 / init 失敗(import 錯、workerData 處理 throw)→ 整批 fail-fast 拋錯(不默跑)。
 *   5. worker 不得自行退出:整批完成前之任何退出(含 process.exit(0))、worker 建立失敗、結果反序列化失敗、job 無法結構化複製、cb 拋錯 → 皆整批 fail-fast 拋錯並 terminate 全部 worker(不懸置、不遺留)。
 *   6. worker entry 須綁 parentPort.on('messageerror', (err) => { throw err }):job 於 worker 端反序列化失敗時該 job 不會送達、主程序無從得知,拋出即成 worker 未捕捉例外 → 經第 4、5 條之 error 路徑整批 fail-fast(帶原始錯誤);未綁者遇此情形整批懸置。
 *
 * 適用:CPU 密集的純計算(大量迴圈、數值運算、回測撮合),且工作可拆成多個彼此獨立的 job
 * 不適用:I/O 密集任務(讀檔、網路請求),這類用單執行緒 Promise 並行即可,開 worker 反而多付啟動與傳輸成本
 *
 * @param {String|URL} fpWorker 輸入 worker entry 之 file URL(建議 new URL('./xxx_worker.mjs', import.meta.url))或絕對路徑字串
 * @param {Array} jobs 輸入工作陣列(非陣列即 reject,WPT_INVALID_JOBS),每個 job 經 postMessage 結構化複製傳入 worker
 * @param {Object} [opt={}] 輸入設定物件,給了而非一般物件(陣列、函數、字串等)或不可讀者視為未給,預設 {}
 * @param {Integer} [opt.takeLimit=os.availableParallelism()-1] 輸入同時 worker 數正整數,至少 1,預設 os.availableParallelism()-1
 * @param {*} [opt.initData] 輸入經 workerData 一次性注入每個 worker 的共享唯讀資料,結構化複製,支援 TypedArray
 * @param {Function} [opt.cb=null] 輸入每個 job 完成即時回呼函數,簽名為 cb(r, k),r 為該 job 回傳值、k 為 job 索引,job 失敗時 r 為 undefined(錯誤已印出,不中斷整批);cb 自身拋錯則整批 fail-fast 拋錯,整批結束後不再呼叫,預設 null
 * @param {Boolean} [opt.returnResult=false] 輸入是否回傳 results 陣列布林值,true 時依 job 索引對位回傳,預設 false(省記憶體,結果由 cb 收)
 * @returns {Promise} 回傳 Promise,resolve 時:opt.returnResult 為 true 回傳 results 陣列(依 job 索引對位),否則回傳 undefined
 */
async function parfor(fpWorker, jobs, opt = {}) {

    //snapOpt, opt之檢測與快照(帳本R33), 其後只用快照; 無嚴格鍵, 給了而非一般物件或不可讀者視為未給(取其空物件, 不拒)
    opt = snapOpt(opt).opt

    //check fpWorker、jobs, 先於建立worker: jobs非陣列時length非工作數, 不派出任何工作而永不落定
    if (!isPathStr(fpWorker) && !(fpWorker instanceof URL)) {
        return rejectWpt('WPT_INVALID_FPWORKER', 'invalid fpWorker: must be a non-empty string or a URL object')
    }
    if (!Array.isArray(jobs)) {
        return rejectWpt('WPT_INVALID_JOBS', 'invalid jobs: must be an array')
    }

    let takeLimit = Number.isInteger(opt.takeLimit) && opt.takeLimit > 0 ? opt.takeLimit : Math.max(os.availableParallelism() - 1, 1)
    let initData = opt.initData
    let cb = typeof opt.cb === 'function' ? opt.cb : null
    let returnResult = opt.returnResult === true

    let n = jobs.length
    if (n === 0) {
        return returnResult ? [] : undefined
    }

    let nw = Math.min(takeLimit, n)
    let results = returnResult ? new Array(n) : null
    let workers = []

    await new Promise((resolve, reject) => {
        let next = 0 //下一個待派 job 索引
        let done = 0 //已完成 job 數
        let settled = false

        let finish = (err) => {
            if (settled) {
                return
            }
            settled = true
            for (let wk of workers) {
                wk.terminate()
            }
            if (err) {
                reject(err)
            }
            else {
                resolve()
            }
        }

        let assign = (wk) => {
            if (settled || next >= n) {
                return //無新工作 → 閒置(等全部完成由 finish 統一 terminate)
            }
            let k = next++
            try {
                wk.postMessage({ k, job: jobs[k] })
            }
            catch (err) {
                finish(err) //job 無法結構化複製時 postMessage 同步拋錯 → fail-fast(否則於 message 監聽內拋出即成宿主未捕捉例外且整批懸置)
            }
        }

        //建立 worker: 任一建立失敗(如資源不足)須 fail-fast 並 terminate 已建之 worker, 否則已建者遺留而撐住宿主
        try {
            for (let i = 0; i < nw; i++) {
                if (settled) {
                    break //建立或派工途中已失敗, 不再建立
                }
                let wk = new Worker(fpWorker, { workerData: initData })
                workers.push(wk)
                wk.on('message', (m) => {
                    if (settled) {
                        return //整批已結束(含失敗)後陸續到達之結果略過, 不再呼叫 cb
                    }
                    if (m && typeof m.err === 'string') {
                        console.error(`parfor: job ${m.k} 失敗(不炸批):`, m.err) //診斷輸出至stderr, 不混入宿主stdout之資料流
                    }
                    else if (results) {
                        results[m.k] = m.r
                    }
                    if (cb) {
                        try {
                            cb(m && typeof m.err === 'string' ? undefined : m.r, m.k)
                        }
                        catch (err) {
                            finish(err) //cb 拋錯 → fail-fast(與 rollupParfor 之 cb 錯誤傳染至 parfor 一致), 否則成宿主未捕捉例外且該 job 不計完成而整批懸置
                            return
                        }
                    }
                    done++
                    if (done >= n) {
                        finish()
                    }
                    else {
                        assign(wk)
                    }
                })
                wk.on('error', (err) => {
                    finish(err) //worker 載入/init 失敗 → fail-fast(不默跑)
                })
                wk.on('messageerror', (err) => {
                    finish(err) //結果反序列化失敗, 該 job 永不完成 → fail-fast(不懸置)
                })
                wk.on('exit', (code) => {
                    //finish 前之任何退出(含 code 0, 如 worker 內 process.exit(0))皆為異常: 該 worker 手上之 job 永不完成, 不 fail-fast 即整批懸置;
                    //finish 後之退出為 terminate 所致故略過
                    if (!settled) {
                        finish(new Error(`parfor: worker 非預期退出(code ${code})`))
                    }
                })
                assign(wk) //每 worker 先派 1 個(訊息會排隊至 worker init 完成掛上 listener 才消化)
            }
        }
        catch (err) {
            finish(err)
        }
    })

    //確保全部 terminate 完成(event loop 清空 → 直跑乾淨 exit)
    await Promise.all(workers.map((wk) => wk.terminate()))

    return returnResult ? results : undefined
}


export default parfor
