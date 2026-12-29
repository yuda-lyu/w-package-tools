#!/usr/bin/env node
//gh-pages: w-package-tools 提供的 gh-pages CLI 無縫平替.
//解 gh-pages@6.3.0 在 Windows + 大量檔案撞 spawn ENAMETOOLONG 的問題.
//機制: clone target branch 到暫存 → git rm -rf . (不列舉檔案) → 複製 → push.
//支援 flags: -d <dir> (來源資料夾, 預設 'docs')
//職責僅部署 -d 資料夾; 各套件之 dist 由建置時之 genDocsDist 複製到 docs/dist/ (隨 docs 部署), 本檔不另提供.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, copyFileSync, statSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

//==== 最小 CLI parsing ====
let DIST = 'docs'
let argv = process.argv.slice(2)
for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '-d' && argv[i + 1]) {
        DIST = argv[i + 1]; i++
    }
}

const BRANCH = 'gh-pages'
const REMOTE = 'origin'
const TMP = './_gh-pages-deploy'

//以引數陣列直接執行git(不經命令直譯器): 路徑與網址可含空白、$、%、&、引號等任何字元, 原樣交給git
function run(args, opts = {}) {
    return execFileSync('git', args, { stdio: 'inherit', ...opts })
}
function runQuiet(args, opts = {}) {
    return execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe', ...opts }).trim()
}

const distAbs = resolve(DIST)
const tmpAbs = resolve(TMP)

console.log('[gh-pages] cwd  :', process.cwd())
console.log('[gh-pages] dist :', distAbs)
console.log('[gh-pages] tmp  :', tmpAbs)

if (!existsSync(distAbs)) {
    console.error(`[gh-pages] 來源資料夾不存在: ${distAbs}`)
    process.exit(1)
}

//拒絕用空來源部署: 空 docs 會讓後續 git rm -rf . 清光舊站卻只補一個 .nojekyll,
//等同安靜抹除線上網站. 常見於建置失敗產出空 docs 卻仍跑 deploy, 故在破壞性操作前 fail-fast.
if (readdirSync(distAbs).length === 0) {
    console.error(`[gh-pages] 來源資料夾為空, 拒絕部署 (避免清空線上網站): ${distAbs}`)
    process.exit(1)
}

let remoteUrl
try {
    remoteUrl = runQuiet(['config', '--get', `remote.${REMOTE}.url`])
}
catch {
    console.error(`[gh-pages] 取不到 remote.${REMOTE}.url`)
    process.exit(1)
}
console.log('[gh-pages] remote:', remoteUrl)

//Windows 上 git clone 的 .git/ 含 read-only 檔, rmSync 預設只擋 ENOENT, 不擋 EPERM/EBUSY,
//需 maxRetries + retryDelay 內建重試 (對 EBUSY/EMFILE/ENFILE/ENOTEMPTY/EPERM 都生效).
function safeRm(p) {
    rmSync(p, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
}

if (existsSync(tmpAbs)) safeRm(tmpAbs)
mkdirSync(tmpAbs, { recursive: true })

//Windows + Unicode cwd 下 cpSync recursive 模式對 directory 會撞 Node/OS bug 殺 process
//(實測 node v24 + cwd 含中文/空格, cpSync 對 docs/fonts 無 stack trace 直接 exit),
//改用 copyFileSync 自寫遞迴 copy 繞開.
function copyRecursive(src, dst) {
    let s = statSync(src)
    if (s.isDirectory()) {
        mkdirSync(dst, { recursive: true })
        for (let entry of readdirSync(src)) {
            copyRecursive(join(src, entry), join(dst, entry))
        }
    }
    else {
        copyFileSync(src, dst)
    }
}

//遠端是否有該分支: 依 git ls-remote --exit-code 之離開碼, 0 為有, 2 為連得上而沒有, 其餘(連不上、無權限、不是倉庫)拋錯.
//不以 clone 之成敗判定: 網路中斷亦使 clone 失敗, 當成沒有分支即另建無歷史之分支, 其後 push 被拒才失敗而訊息指向別處.
//分支給完整參照名: 只給 gh-pages 者依路徑尾段比對, 會比中 x/gh-pages.
function remoteHasBranch(url, branch) {
    try {
        run(['ls-remote', '--exit-code', '--heads', '--', url, `refs/heads/${branch}`], { stdio: ['inherit', 'ignore', 'inherit'] })
        return true
    }
    catch (e) {
        if (e.status === 2) return false
        throw new Error(`無法連到遠端,未部署 (git ls-remote 離開碼 ${e.status ?? e.code})`)
    }
}

//主流程整段包 try/finally: 任何一步(ls-remote/clone/copy/add/commit/push)失敗都不能跳過 finally 的清理,
//否則 tmpAbs 會變孤兒資料夾遺留在專案根目錄.
try {
    let branchExists = remoteHasBranch(remoteUrl, BRANCH)
    if (branchExists) {
        try {
            run(['clone', '--branch', BRANCH, '--single-branch', '--depth', '1', '--', remoteUrl, tmpAbs]) //--之後皆為引數, 以-起首之網址不被當成選項
        }
        catch (e) {
            throw new Error(`遠端已有 ${BRANCH} 分支而複製失敗,未部署 (git clone 離開碼 ${e.status ?? e.code})`)
        }
    }
    else {
        console.log(`[gh-pages] ${BRANCH} branch 不存在於 remote, 改為 init orphan`)
        safeRm(tmpAbs)
        mkdirSync(tmpAbs, { recursive: true })
        run(['init', tmpAbs])
        run(['remote', 'add', '--', REMOTE, remoteUrl], { cwd: tmpAbs })
        run(['checkout', '--orphan', BRANCH], { cwd: tmpAbs })
    }

    if (branchExists) {
        try {
            run(['rm', '-rf', '.'], { cwd: tmpAbs })
        }
        catch {
            console.log('[gh-pages] (無檔案可清空)')
        }
    }

    for (let entry of readdirSync(distAbs)) {
        copyRecursive(join(distAbs, entry), join(tmpAbs, entry))
    }
    writeFileSync(join(tmpAbs, '.nojekyll'), '')

    run(['add', '-A'], { cwd: tmpAbs })
    let hasChange = true
    try {
        run(['diff', '--cached', '--quiet'], { cwd: tmpAbs, stdio: 'ignore' }); hasChange = false
    }
    catch {}
    if (hasChange) {
        run(['commit', '-m', `deploy ${new Date().toISOString()}`], { cwd: tmpAbs })
        run(['push', REMOTE, BRANCH], { cwd: tmpAbs })
        console.log('[gh-pages] push 完成')
    }
    else {
        console.log('[gh-pages] 無變更, 跳過 commit/push')
    }
    console.log('[gh-pages] done')
}
catch (e) {
    console.error(`[gh-pages] 部署失敗: ${e.message}`)
    process.exitCode = 1
}
finally {
    try {
        safeRm(tmpAbs)
    }
    catch (e) {
        console.warn(`[gh-pages] 清理暫存失敗: ${e.message}`)
    }
}
