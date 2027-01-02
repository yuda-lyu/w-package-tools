import net from 'node:net'
import dns from 'node:dns'
import dgram from 'node:dgram'
import os from 'node:os'
import module from 'node:module'
import { types } from 'node:util'


//只用Node內建模組, 不匯入本套件其餘檔案: 供測試單獨匯入(規則帳本R47)


//guards, 生效中之守門, 依安裝先後; 攔截用函數依此判定: 還原後仍被他處持有其參照者(如CommonJS之解構取用)等同原函數, 再次安裝後照常攔截
let guards = []

//patched, 已換上之各處{ owner, key, desc, wrap }, desc為原屬性描述
let patched = []

//isLocal, 主機是否為本機, 安裝第一個守門時依當時之網卡位址建立
let isLocal = null

//passing, 正在轉呼叫之主機: 原函數於執行中同步呼叫之網域查詢, 以及同一呼叫經過之其他攔截用函數, 不重複判定
let passing = null


//genIsLocal, 產生判斷主機是否為本機之函數: 未給主機(空字串)、迴環位址、0.0.0.0、::、本機網卡位址、localhost、本機名稱, 不分大小寫; 以BlockList比對, IPv4對映之IPv6位址(如::ffff:7f00:1)視同其IPv4, 區域識別碼(如fe80::1%12之%12)不計
function genIsLocal() {
    let names = new Set(['', 'localhost', os.hostname().toLowerCase()])
    let ips = new net.BlockList()
    let kindOf = (ip) => net.isIPv6(ip) ? 'ipv6' : 'ipv4'
    ips.addSubnet('127.0.0.0', 8)
    let own = Object.values(os.networkInterfaces()).flat().map((v) => v.address)
    for (let ip of ['0.0.0.0', '::', '::1', ...own]) {
        ips.addAddress(ip, kindOf(ip))
    }
    return (host) => {
        let s = host.toLowerCase().replace(/^\[(.+)\]$/, '$1')
        return net.isIP(s) === 0 ? names.has(s) : ips.check(s, kindOf(s))
    }
}


//tryGet, 取值, 拋錯者(如存取器拋錯、已撤銷之Proxy、Symbol轉為數值)為false
function tryGet(f) {
    try {
        return f()
    }
    catch (err) {
        return false
    }
}


//callUser, 呼叫使用端給的函數, 拋錯視為回傳false; 回傳Promise者不等待, 其後失敗不成為未處理之拒絕
//  刻意自寫(不用wsemi之pm2resolve): 本檔只用Node內建模組, 且allow須當場取得回傳值
function callUser(f, ...args) {
    let r = tryGet(() => f(...args))
    if (types.isPromise(r)) {
        Promise.prototype.then.call(r, undefined, () => {})
    }
    return r
}


//findRefuser, 不放行此次請求之守門: 由後裝者往先裝者問, 全部放行或沒有守門(已全部還原)為undefined
function findRefuser(host, port) {
    return guards.findLast((g) => !(g.allow && callUser(g.allow, host, port) === true))
}


//record, 記入該守門之紀錄並通知
function record(g, kind, host, port) {
    g.blocked.push({ kind, host, port })
    if (g.onBlock) {
        callUser(g.onBlock, kind, host, port)
    }
}


//isFree, 不須判定而直接交原函數者
function isFree(host) {
    return host === passing || isLocal(host)
}


//through, 轉呼叫原函數, 執行期間host不再判定
function through(host, f0, me, args) {
    let prev = passing
    passing = host
    try {
        return Reflect.apply(f0, me, args)
    }
    finally {
        passing = prev
    }
}


//genErr, 攔截時之錯誤: 訊息為固定文字, 主機與埠附於欄位
function genErr(code, syscall, fields) {
    return Object.assign(new Error(`${syscall} ${code}: blocked by installNetGuard`), { code, syscall, ...fields })
}


//getTcpTarget, 由net.Socket之connect之各種引數形式取得{ opt, cb, host, port }, 具名管道為null; 字串可轉為非負數值者為埠(同Node), 否則為管道名稱; 未給主機者host為空字串
function getTcpTarget(args) {
    let [opt, cb] = Array.isArray(args[0]) ? args[0] : [args[0], args.at(-1)] //net.connect與tls.connect傳入已正規化之[選項, 回呼]
    if (opt === null || typeof opt !== 'object') {
        let bPipe = typeof opt === 'string' && !(Number(opt) >= 0)
        opt = bPipe ? { path: opt } : { port: opt, host: typeof args[1] === 'string' ? args[1] : '' }
    }
    return opt.path ? null : { opt, cb, host: String(opt.host || ''), port: Number(opt.port) }
}


//wrapTcp, 不放行者仍呼叫原函數, 但主機換為不存在之保留名稱且其名稱查詢必以錯誤結束, 不會送出連線: 引數錯誤、重複使用同一socket與各事件之順序皆同真正之連線失敗
function wrapTcp(f0) {
    return function(...args) {
        let t = tryGet(() => getTcpTarget(args)) //無法讀取者, 由原函數回報
        if (!t || isFree(t.host)) {
            return Reflect.apply(f0, this, args)
        }
        let { host, port } = t
        let g = findRefuser(host, port)
        if (!g) {
            return through(host, f0, this, args)
        }
        let err = genErr('ENETUNREACH', 'connect', { address: host, port })
        let opt = Object.create(t.opt, {
            host: { value: 'blocked.invalid' },
            lookup: { value: (name, opt, cb) => process.nextTick(cb, err) },
        })
        let r = Reflect.apply(f0, this, [opt, t.cb])
        record(g, 'tcp', host, port)
        return r
    }
}


//isLocalQuery, 此次查詢是否不對外: resolve系列與reverse直接問DNS伺服器, 取決於伺服器; lookup與lookupService經作業系統, 取決於所查之名稱或位址(lookup給位址者不查詢)
function isLocalQuery(key, name, me) {
    if (/^(resolve|reverse)/.test(key)) {
        return isLocalServers(me)
    }
    return isLocal(name) || (key === 'lookup' && net.isIP(name) !== 0)
}


//isPort, 是否為lookupService所收之埠(同Node之判準): 數值或數字字串, 0至65535之整數
function isPort(v) {
    return (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number(v) >>> 0 === Number(v) && Number(v) <= 65535
}


//wrapDns, dns與dns.promises之查詢函數(key為名稱), 回呼式與Promise式(bPromise)共用
function wrapDns(f0, key, bPromise) {
    let bNeedIp = key === 'reverse' || key === 'lookupService'
    return function(...args) {
        let name = args[0]
        let cb = args.findLast((v) => typeof v === 'function')
        let bPort = key === 'lookupService'
        let bErr = typeof name !== 'string' || (bNeedIp && net.isIP(name) === 0) || (bPort && !isPort(args[1])) || (!bPromise && !cb) //引數錯誤, 由原函數回報
        let port = bPort && !bErr ? Number(args[1]) : null
        let bFree = bErr || name === passing || isLocalQuery(key, name, this)
        let g = bFree ? undefined : findRefuser(name, port)
        if (!g) {
            return Reflect.apply(f0, this, args)
        }
        let err = genErr('ENOTFOUND', key === 'lookup' ? 'getaddrinfo' : key, { hostname: name })
        record(g, 'dns', name, port)
        if (bPromise) {
            return Promise.reject(err)
        }
        process.nextTick(cb, err)
    }
}


//isLocalServers, 解析器之DNS伺服器是否全在本機(如測試自起之DNS伺服器); dns與dns.promises之函數以解構取用者沒有this, 取預設解析器
function isLocalServers(me) {
    let servers = (typeof me?.getServers === 'function' ? me : dns).getServers()
    return servers.length > 0 && servers.every((s) => isLocal(s.replace(/^(\[.+\]|[\d.]+):\d+$/, '$1')))
}


//getUdpTarget, 由dgram.Socket之connect(port, host, cb)、send(msg[, offset, length], port, host, cb)取得[port, host, cb], 分辨send兩種形式之方式同Node
function getUdpTarget(key, args) {
    if (key === 'connect') {
        return args
    }
    let bLong = args[4] || (args[3] && typeof args[3] !== 'function')
    return args.slice(bLong ? 3 : 1)
}


//wrapUdp, dgram.Socket之send與connect
function wrapUdp(f0, key) {
    return function(...args) {
        let [port, host, cb] = getUdpTarget(key, args)
        port = tryGet(() => Number(port))
        let bErr = !Number.isInteger(port) || port < 1 || port > 65535 //埠無效, 由原函數回報
        if (typeof host !== 'string' || bErr || isFree(host)) { //未給位址者為本機
            return Reflect.apply(f0, this, args)
        }
        let g = findRefuser(host, port)
        if (!g) {
            return through(host, f0, this, args)
        }
        let err = genErr('ENETUNREACH', key, { address: host, port })
        record(g, 'udp', host, port)
        process.nextTick(() => typeof cb === 'function' ? cb(err) : this.emit('error', err))
    }
}


//patch, 換上攔截用函數; 一併帶上原函數之屬性(含名稱, 與util.promisify所用之內部標記)
function patch(owner, key, genWrap) {
    let desc = Object.getOwnPropertyDescriptor(owner, key)
    let wrap = genWrap(desc.value, key)
    Object.defineProperties(wrap, Object.getOwnPropertyDescriptors(desc.value))
    Object.defineProperty(owner, key, { ...desc, value: wrap })
    patched.push({ owner, key, desc, wrap })
}


//patchAll, 換上全部攔截用函數; fetch、http、https、http2、tls、WebSocket皆經net.Socket之connect
function patchAll() {
    isLocal = genIsLocal()
    patch(net.Socket.prototype, 'connect', wrapTcp)
    for (let key of ['send', 'connect']) {
        patch(dgram.Socket.prototype, key, wrapUdp)
    }
    for (let owner of [dns, dns.Resolver.prototype, dns.promises, dns.promises.Resolver.prototype]) {
        let bPromise = owner === dns.promises || owner === dns.promises.Resolver.prototype
        for (let key of Object.getOwnPropertyNames(owner).filter((k) => /^(lookup|resolve|reverse)/.test(k))) {
            patch(owner, key, (f0) => wrapDns(f0, key, bPromise))
        }
    }
    module.syncBuiltinESMExports()
}


//unpatchAll, 放回原函數; 其間已被他人再換掉者不動(如dns.setServers會重新產生dns之各查詢函數), 沒有守門時攔截用函數等同原函數
function unpatchAll() {
    for (let { owner, key, desc, wrap } of patched) {
        if (owner[key] === wrap) {
            Object.defineProperty(owner, key, desc)
        }
    }
    patched = []
    module.syncBuiltinESMExports()
}


//readOpt, 讀取{ allow, onBlock }, 未給(undefined、null)為null; 給了而無效(含無法讀取, 其值為false)即拋錯, 不視為未給: 誤給而靜默不生效者, 測試即失去所要之放行或通知
function readOpt(opt) {
    let bad = (msg) => Object.assign(new Error(msg), { code: 'WPT_INVALID_OPT' })
    let bPlain = tryGet(() => {
        let proto = Object.getPrototypeOf(opt)
        return typeof opt === 'object' && (proto === null || Object.getPrototypeOf(proto) === null)
    })
    if (!bPlain) {
        throw bad('invalid opt: must be a readable object')
    }
    let r = {}
    for (let key of ['allow', 'onBlock']) {
        let v = tryGet(() => Object.hasOwn(opt, key) ? opt[key] : null)
        if (v !== undefined && v !== null && typeof v !== 'function') {
            throw bad(`invalid opt.${key}: must be a function`)
        }
        r[key] = v
    }
    return r
}


/**
 * 測試用：攔截本行程之對外連線、UDP傳送與網域查詢，記錄並使其以網路錯誤結束，本機之連線照常
 *
 * 涵蓋net、tls、http、https、http2、fetch、WebSocket、dgram、dns與dns.promises(含Resolver)。只在呼叫之行程(與執行緒)生效，不及於子行程與worker_threads；安裝前已建立之連線不受影響，故應於載入受測程式之前安裝
 *
 * 放行：迴環位址(127.*、::1、::ffff:127.*)、0.0.0.0、::、本機網卡位址、localhost與本機名稱(不分大小寫)、具名管道、DNS伺服器全在本機之解析。以主機之文字判定，不看名稱查得之位址
 *
 * 攔下者非同步失敗，不同步拋錯：連線與UDP為ENETUNREACH，網域查詢為ENOTFOUND(fetch為TypeError，其cause為該錯誤)；錯誤訊息為固定文字，主機與埠附於錯誤之address、port或hostname
 *
 * 可重複安裝：全部守門皆放行才送出，記入最後安裝而不放行者；以任一次序還原，全部還原後即回到安裝前之函數
 *
 * @param {Object} [opt={}] 輸入設定物件，給了而非一般物件即拋錯，預設{}
 * @param {Function} [opt.allow=null] 輸入放行函數allow(host, port)，只有回傳true才放行，拋錯或回傳其他值(含Promise)皆不放行；port為數字，網域查詢時為null(已放行之連線，其名稱查詢不另問)；給了而非函數即拋錯且不安裝，預設null
 * @param {Function} [opt.onBlock=null] 輸入每攔下一次即呼叫之函數onBlock(kind, host, port)，拋錯不影響原呼叫；給了而非函數即拋錯且不安裝，預設null
 * @returns {Object} 回傳守門物件{ blocked, take, assertNone, restore }：blocked為紀錄陣列，每筆為{ kind, host, port }，kind為'tcp'、'udp'、'dns'；take()回傳並清空目前紀錄；assertNone()於有紀錄時拋錯並列出主機與埠(code為'WPT_NET_BLOCKED')，不清空紀錄；restore()還原，重複呼叫無作用
 * @example
 *
 * import installNetGuard from 'w-package-tools/src/installNetGuard.mjs'
 *
 * let guard = installNetGuard()
 *
 * await fetch('https://example.com/').catch((err) => console.log(err.cause.code))
 * // => ENETUNREACH
 *
 * console.log(guard.take())
 * // => [ { kind: 'tcp', host: 'example.com', port: 443 } ]
 *
 * guard.assertNone()
 * guard.restore()
 *
 */
function installNetGuard(opt = {}) {
    let g = { ...readOpt(opt ?? {}), blocked: [] }

    if (guards.length === 0) {
        patchAll()
    }
    guards.push(g)

    //take
    let take = () => {
        return g.blocked.splice(0)
    }

    //assertNone
    let assertNone = () => {
        if (g.blocked.length === 0) {
            return
        }
        let items = g.blocked.map(({ kind, host, port }) => `${kind} ${net.isIPv6(host) ? `[${host}]` : host}${port === null ? '' : `:${port}`}`)
        let err = new Error(`installNetGuard blocked ${items.length} outbound request(s): ${[...new Set(items)].join(', ')}`)
        throw Object.assign(err, { code: 'WPT_NET_BLOCKED', blocked: [...g.blocked] })
    }

    //restore
    let restore = () => {
        let i = guards.indexOf(g)
        if (i < 0) {
            return
        }
        guards.splice(i, 1)
        if (guards.length === 0) {
            unpatchAll()
        }
    }

    return { blocked: g.blocked, take, assertNone, restore }
}


export default installNetGuard
