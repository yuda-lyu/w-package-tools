import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'


//掛載點型目錄連結(junction之指向以磁碟區GUID路徑表示)之測試輔助(帳本R18): Node之lstat回報為資料夾而非連結, 只有realpathSync.native解得出指向; 不需系統管理員權限
//指向處一律須為呼叫端夾具內之資料夾; 拆除一律用removeMountLink(rmdirSync只移除連結本身), 先拆連結才遞迴刪除夾具


//volumeGuidOf, 路徑所在磁碟區之GUID路徑('\\?\Volume{...}\'), 只Windows(mountvol列出不需系統管理員權限); 非Windows回null
function volumeGuidOf(fp) {
    if (process.platform !== 'win32') {
        return null
    }
    let drive = path.resolve(fp).slice(0, 2)
    let r = spawnSync('mountvol', [`${drive}\\`, '/L'], { windowsHide: true, encoding: 'utf8', timeout: 20000 })
    let m = /\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\/.exec(String(r.stdout || ''))
    return m ? m[0] : null
}


//makeMountLink, 建立指向資料夾to之掛載點型目錄連結fp; 非Windows回false; Windows建不出或建立後lstat不是資料夾即拋錯(測試須失敗, 不得靜默略過)
function makeMountLink(to, fp) {
    if (process.platform !== 'win32') {
        return false
    }
    let guid = volumeGuidOf(to)
    if (guid === null) {
        throw new Error('can not get volume guid path by mountvol')
    }
    let abs = path.resolve(to)
    fs.symlinkSync(guid + abs.slice(3), fp, 'junction')
    let s = fs.lstatSync(fp)
    if (s.isSymbolicLink() || !s.isDirectory()) {
        fs.rmdirSync(fp)
        throw new Error('the link is not a mount point style junction on this system')
    }
    return true
}


//removeMountLink, 只移除連結本身; 不存在者略過
function removeMountLink(fp) {
    try {
        fs.rmdirSync(fp)
    }
    catch (e) {
        if (e.code !== 'ENOENT') {
            throw e
        }
    }
}


export { volumeGuidOf, makeMountLink, removeMountLink }
