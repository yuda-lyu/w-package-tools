import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import tls from 'node:tls'
import http from 'node:http'
import https from 'node:https'
import http2 from 'node:http2'
import dns, { lookup as lookupNamed } from 'node:dns'
import dnsPromises, { resolve4 as resolve4Named } from 'node:dns/promises'
import dgram from 'node:dgram'
import module from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parse } from 'acorn'
import installNetGuard from '../src/installNetGuard.mjs'


//installNetGuard(帳本R47): 攔截對外之連線、UDP傳送與網域查詢
//底層之連線、傳送與查詢一律換成只記錄之替身, 任何一案皆不會真的對外; 被攔下之連線, 其失敗過程另以Node之真函數驗(此時主機已換為保留名稱且查詢必失敗)


let fpSrc = fileURLToPath(new URL('../src/installNetGuard.mjs', import.meta.url))
let fpChild = fileURLToPath(new URL('./tools/netGuardChild.mjs', import.meta.url))

let NAME = 'example.com'
let IP4 = '192.0.2.10' //文件用保留位址
let IP6 = '2001:db8::10'
let MARK = Symbol('mark') //替身之自有屬性, 如同Node於dns.lookup上供util.promisify所用者

//owners, 受攔截之各物件與函數名稱
let isQuery = (k) => /^(lookup|resolve|reverse)/.test(k)
let owners = [
    { nm: 'net.Socket', owner: net.Socket.prototype, keys: ['connect'] },
    { nm: 'dgram.Socket', owner: dgram.Socket.prototype, keys: ['send', 'connect'] },
    { nm: 'dns', owner: dns, keys: Object.keys(dns).filter(isQuery) },
    { nm: 'dns.Resolver', owner: dns.Resolver.prototype, keys: Object.getOwnPropertyNames(dns.Resolver.prototype).filter(isQuery) },
    { nm: 'dns.promises', owner: dns.promises, keys: Object.keys(dns.promises).filter(isQuery) },
    { nm: 'dns.promises.Resolver', owner: dns.promises.Resolver.prototype, keys: Object.getOwnPropertyNames(dns.promises.Resolver.prototype).filter(isQuery) },
]
let isPromiseOwner = (nm) => nm.startsWith('dns.promises')

//snap, 取得各函數現在之屬性描述
let snap = () => owners.flatMap(({ nm, owner, keys }) => keys.map((key) => ({ nm, owner, key, desc: Object.getOwnPropertyDescriptor(owner, key) })))

//assertSame, 各函數與屬性描述皆與先前相同(同一參照)
let assertSame = (a, b, msg) => {
    assert.ok(a.length > 60 && a.length === b.length)
    for (let i = 0; i < a.length; i++) {
        for (let k of ['value', 'writable', 'enumerable', 'configurable']) {
            assert.ok(a[i].desc[k] === b[i].desc[k], `${msg}: ${a[i].nm}.${a[i].key}之${k}不同`)
        }
    }
}

//assertPatched, 各函數皆已換掉
let assertPatched = (a, b) => {
    for (let i = 0; i < a.length; i++) {
        assert.ok(a[i].desc.value !== b[i].desc.value, `${a[i].nm}.${a[i].key}未換掉`)
        assert.strictEqual(b[i].desc.value.name, a[i].desc.value.name)
        assert.strictEqual(b[i].desc.value.length, a[i].desc.value.length)
        assert.strictEqual(b[i].desc.value[MARK], a[i].key, `${a[i].nm}.${a[i].key}未帶上原函數之自有屬性`)
        assert.deepStrictEqual({ ...b[i].desc, value: null }, { ...a[i].desc, value: null })
    }
}


describe('installNetGuard: 攔截對外連線、UDP傳送與網域查詢', function() {

    let origin = snap()
    let getServers0 = dns.getServers
    let getServersP0 = dns.promises.getServers
    let connect0 = net.Socket.prototype.connect

    //sent, 交到底層之呼叫{ api, me, args }; bReal, 被攔下之連線是否交Node之真函數
    let sent = []
    let bReal = false
    let guards = []
    let rejections = []
    let onRejection = (err) => rejections.push(err)
    let install = (opt) => {
        let g = installNetGuard(opt)
        guards.push(g)
        return g
    }

    let connectStub = function connect(...args) {
        let a = Array.isArray(args[0]) ? args[0][0] : args[0]
        let t = a !== null && typeof a === 'object' ? a : { port: a, host: typeof args[1] === 'string' ? args[1] : undefined }
        if (t.host === 'blocked.invalid') {
            if (bReal) {
                return Reflect.apply(connect0, this, args)
            }
            if (Number(t.port) > 65535) {
                throw new RangeError('stub: bad port')
            }
            t.lookup(t.host, {}, (err) => this.destroy(err))
            return this
        }
        sent.push({ api: 'connect', me: this, args })
        if (!t.path && t.host && net.isIP(t.host) === 0 && Number(t.port) >= 0) {
            dns.lookup(t.host, () => {}) //同Node, 於執行中同步查名稱
        }
        process.nextTick(() => this.destroy(Object.assign(new Error('stub'), { code: 'ESTUB' })))
        return this
    }
    let genDnsStub = (nm, key) => function(...args) {
        sent.push({ api: `${nm}.${key}`, me: this, args })
        if (isPromiseOwner(nm)) {
            return Promise.resolve('stub')
        }
        let cb = args.at(-1)
        if (typeof cb === 'function') {
            process.nextTick(cb, null, 'stub')
        }
        return 'stub'
    }
    let genUdpStub = (key) => function(...args) {
        sent.push({ api: `udp.${key}`, me: this, args })
        let cb = args.at(-1)
        if (typeof cb === 'function') {
            process.nextTick(cb, null)
        }
    }

    let stubbed
    before(function() {
        for (let { nm, owner, key, desc } of origin) {
            let f = nm === 'net.Socket' ? connectStub : nm === 'dgram.Socket' ? genUdpStub(key) : genDnsStub(nm, key)
            Object.defineProperty(f, MARK, { value: key })
            Object.defineProperty(owner, key, { ...desc, value: f })
        }
        dns.getServers = () => ['192.0.2.53', '[2001:db8::53]:53']
        dns.promises.getServers = dns.getServers
        module.syncBuiltinESMExports()
        stubbed = snap()
        process.on('unhandledRejection', onRejection)
    })

    after(function() {
        process.off('unhandledRejection', onRejection)
        for (let { owner, key, desc } of origin) {
            Object.defineProperty(owner, key, desc)
        }
        dns.getServers = getServers0
        dns.promises.getServers = getServersP0
        module.syncBuiltinESMExports()
    })

    beforeEach(function() {
        sent = []
        rejections = []
        bReal = false
    })

    afterEach(function() {
        for (let g of guards.splice(0)) {
            g.restore()
        }
        assertSame(stubbed, snap(), '還原後')
    })

    //settle, 收集socket或session之事件至close
    let settle = (s) => new Promise((resolve) => {
        let evs = []
        s.on('connect', () => evs.push('connect'))
        s.on('error', (err) => evs.push(err))
        s.on('close', () => resolve(evs))
    })
    let httpSettle = (req) => new Promise((resolve) => {
        let evs = []
        req.on('response', () => evs.push('response'))
        req.on('error', (err) => evs.push(err))
        req.on('close', () => resolve(evs))
    })
    let fetchSettle = (url) => fetch(url).then(() => ['response'], (err) => [err.cause])

    //entries, 各種入口: run(host, port)以該入口連往host, 回傳至結束時之事件(錯誤為Error)
    let inUrl = (host) => net.isIPv6(host) ? `[${host}]` : host
    let entries = {
        'net.connect(數字埠)': (host, port) => settle(net.connect(port, host)),
        'net.connect(字串埠)': (host, port) => settle(net.connect(String(port), host)),
        'net.connect(選項)': (host, port) => settle(net.connect({ port, host })),
        'net.createConnection': (host, port) => settle(net.createConnection({ port: String(port), host })),
        'Socket.connect(數字埠)': (host, port) => settle(new net.Socket().connect(port, host)),
        'Socket.connect(字串埠)': (host, port) => settle(new net.Socket().connect(String(port), host)),
        'Socket.connect(十六進位字串埠)': (host, port) => settle(new net.Socket().connect(`0x${port.toString(16)}`, host)),
        'Socket.connect(選項)': (host, port) => settle(new net.Socket().connect({ port, host })),
        'Socket.connect(已正規化之引數)': (host, port) => settle(new net.Socket().connect([{ port, host }, null])),
        'tls.connect(選項)': (host, port) => settle(tls.connect({ port, host })),
        'tls.connect(埠, 主機)': (host, port) => settle(tls.connect(port, host)),
        'http.get(網址)': (host, port) => httpSettle(http.get(`http://${inUrl(host)}:${port}/`)),
        'http.request(選項)': (host, port) => httpSettle(http.request({ host, port, agent: new http.Agent({ keepAlive: true }) }).end()),
        'https.get(網址)': (host, port) => httpSettle(https.get(`https://${inUrl(host)}:${port}/`)),
        'http2.connect(http)': (host, port) => settle(http2.connect(`http://${inUrl(host)}:${port}`)),
        'http2.connect(https)': (host, port) => settle(http2.connect(`https://${inUrl(host)}:${port}`)),
        'fetch(http)': (host, port) => fetchSettle(`http://${inUrl(host)}:${port}/`),
        'fetch(https)': (host, port) => fetchSettle(`https://${inUrl(host)}:${port}/`),
    }
    let errsOf = (evs) => evs.filter((v) => v instanceof Error)

    describe('TCP: 其他主機 → 記入blocked, 以ENETUNREACH非同步失敗', function() {

        for (let [nm, run] of Object.entries(entries)) {

            for (let bUse of [false, true]) {
                it(`${nm}${bUse ? '(失敗過程以Node之真函數)' : ''}: 網域名稱、IPv4、IPv6皆攔下, 沒有送到底層`, async function() {
                    bReal = bUse
                    for (let host of [NAME, IP4, IP6]) {
                        let g = install()
                        let evs = await run(host, 8443)
                        let errs = errsOf(evs)
                        assert.deepStrictEqual(g.blocked, [{ kind: 'tcp', host, port: 8443 }])
                        assert.deepStrictEqual(errs.map((e) => e.code), ['ENETUNREACH'])
                        assert.ok(!evs.includes('response'))
                        if (!bUse) {
                            assert.strictEqual(errs[0].message, 'connect ENETUNREACH: blocked by installNetGuard')
                            assert.deepStrictEqual([errs[0].syscall, errs[0].address, errs[0].port], ['connect', host, 8443])
                        }
                        assert.strictEqual(sent.length, 0)
                    }
                })
            }

        }

        it('WebSocket → 攔下並以error事件結束', async function() {
            let g = install()
            let ws = new WebSocket(`ws://${NAME}:8443/`)
            await new Promise((resolve) => ws.addEventListener('error', resolve, { once: true }))
            assert.deepStrictEqual(g.blocked, [{ kind: 'tcp', host: NAME, port: 8443 }])
            assert.strictEqual(sent.length, 0)
        })

        it('與本機位址相像者(128.0.0.1、127.0.0.1.example.com、::2、::ffff:192.0.2.10、localhost.example.com)不視為本機', async function() {
            let g = install()
            let hosts = ['128.0.0.1', '126.255.255.255', '127.0.0.1.example.com', '::2', '::ffff:192.0.2.10', 'localhost.example.com', '0.0.0.1']
            for (let host of hosts) {
                await entries['net.connect(選項)'](host, 80)
            }
            assert.deepStrictEqual(g.blocked.map((v) => v.host), hosts)
            assert.strictEqual(sent.length, 0)
        })

        it('同步回傳該socket而不拋錯; 不發connect、不呼叫連線回呼, 錯誤只發一次, 之後為已銷毀', async function() {
            bReal = true
            install()
            let n = 0
            let s = new net.Socket()
            let r = s.connect(443, NAME, () => n++)
            assert.ok(r === s)
            assert.strictEqual(s.destroyed, false, '非同步才失敗')
            let evs = await settle(s)
            assert.deepStrictEqual(evs.map((e) => e.code ?? e), ['ENETUNREACH'])
            assert.strictEqual(n, 0)
            assert.strictEqual(s.destroyed, true)
        })

        it('原選項物件不被改動, 其餘選項照樣交給底層', async function() {
            let seen = []
            let f = net.Socket.prototype.connect
            net.Socket.prototype.connect = function(...args) {
                seen.push(args)
                return Reflect.apply(f, this, args)
            }
            try {
                let g = install()
                let opt = Object.freeze({ port: 443, host: NAME, localAddress: '127.0.0.1', lookup: () => assert.fail('不得呼叫使用端之lookup') })
                let cb = () => {}
                await settle(new net.Socket().connect(opt, cb))
                assert.deepStrictEqual(g.take(), [{ kind: 'tcp', host: NAME, port: 443 }])
                assert.strictEqual(opt.host, NAME)
                assert.deepStrictEqual([seen[0][0].localAddress, seen[0][0].port], ['127.0.0.1', 443])
                assert.ok(seen[0][1] === cb)
                guards.pop().restore()
            }
            finally {
                net.Socket.prototype.connect = f
            }
        })

        it('原函數同步拋錯(如埠無效)者照樣拋出, 不記入', function() {
            let g = install()
            assert.throws(() => new net.Socket().connect(99999, NAME), /stub: bad port/)
            assert.deepStrictEqual(g.blocked, [])
        })

        it('埠為字串0、空字串者亦為埠(同Node), 照樣攔下', async function() {
            let g = install()
            for (let port of ['0', '', 0]) {
                await settle(new net.Socket().connect(port, NAME))
            }
            assert.deepStrictEqual(g.blocked.map((v) => v.port), [0, 0, 0])
            assert.strictEqual(sent.length, 0)
        })

        it('選項無法讀取(埠為Symbol、存取器拋錯) → 原樣交給底層回報, 不記入', async function() {
            let g = install()
            let bad = {
                host: IP4,
                get port() {
                    throw new Error('getter fail')
                },
            }
            for (let opt of [{ port: Symbol('p'), host: IP4 }, bad]) {
                sent = []
                await settle(new net.Socket().connect(opt))
                assert.ok(sent.length === 1 && sent[0].args[0] === opt)
            }
            assert.deepStrictEqual(g.blocked, [])
        })

    })

    describe('TCP: 本機 → 原樣交給底層, 不記入', function() {

        let own = Object.values(os.networkInterfaces()).flat().map((v) => v.address)
        let hosts = ['127.0.0.1', '127.0.0.2', '127.255.255.254', '::1', '0:0:0:0:0:0:0:1', '::ffff:127.0.0.1', '::ffff:127.9.9.9', '::ffff:7f00:1', 'localhost', 'LOCALHOST', 'LocalHost', '0.0.0.0', '::', '[::1]', '::1%1', os.hostname(), os.hostname().toUpperCase(), ...own]

        it('各種寫法之迴環位址、0.0.0.0、::、本機名稱與全部網卡位址', async function() {
            let g = install()
            assert.ok(own.length > 0)
            for (let host of hosts) {
                sent = []
                let s = new net.Socket()
                let opt = { port: 80, host }
                let r = s.connect(opt)
                assert.ok(r === s)
                assert.strictEqual(sent[0]?.api, 'connect', `${host}未交給底層`)
                assert.ok(sent[0].me === s && sent[0].args[0] === opt, '引數與this須原樣')
                await settle(s)
            }
            assert.deepStrictEqual(g.blocked, [])
        })

        for (let [nm, run] of Object.entries(entries)) {
            it(`${nm}: 127.0.0.1、::1、localhost皆放行`, async function() {
                let g = install()
                for (let host of ['127.0.0.1', '::1', 'localhost']) {
                    sent = []
                    let evs = await run(host, 8443)
                    assert.ok(sent.some((v) => v.api === 'connect'), `${host}未交給底層`)
                    assert.ok(errsOf(evs).every((e) => e.code === 'ESTUB'))
                }
                assert.deepStrictEqual(g.blocked, [])
            })
        }

        it('未給主機、具名管道(選項、字串)放行', async function() {
            let g = install()
            let pipe = '\\\\.\\pipe\\wpt-net-guard'
            let cases = [[80], ['80'], [{ port: 80 }], [{ port: 80, host: '' }], [{ path: pipe }], [{ path: pipe, host: NAME }], [pipe], ['/tmp/wpt.sock'], ['-1', NAME], [pipe, () => {}]]
            for (let args of cases) {
                sent = []
                let s = new net.Socket()
                s.connect(...args)
                assert.strictEqual(sent.length, 1, JSON.stringify(args))
                assert.deepStrictEqual(sent[0].args, args)
                await settle(s)
            }
            assert.deepStrictEqual(g.blocked, [])
        })

    })

    describe('網域查詢: 其他名稱 → 記入blocked, 以ENOTFOUND非同步失敗', function() {

        it('受攔截之函數含lookup、lookupService、reverse與全部resolve系列', function() {
            let want = ['resolve', 'resolve4', 'resolve6', 'resolveAny', 'resolveCaa', 'resolveCname', 'resolveMx', 'resolveNaptr', 'resolveNs', 'resolvePtr', 'resolveSoa', 'resolveSrv', 'resolveTxt', 'reverse']
            for (let { nm, keys } of owners.filter((v) => v.nm.startsWith('dns'))) {
                let lack = [...want, ...(nm.endsWith('Resolver') ? [] : ['lookup', 'lookupService'])].filter((k) => !keys.includes(k))
                assert.deepStrictEqual(lack, [], nm)
            }
            install()
            assertPatched(stubbed, snap())
        })

        for (let { nm, owner, keys } of owners.filter((v) => v.nm.startsWith('dns'))) {
            it(`${nm}之各函數(${keys.length}個)`, async function() {
                let g = install()
                let me = owner
                if (nm.endsWith('Resolver')) {
                    me = nm === 'dns.Resolver' ? new dns.Resolver() : new dns.promises.Resolver()
                    me.setServers(['192.0.2.53'])
                }
                for (let key of keys) {
                    let bIp = key === 'reverse' || key === 'lookupService'
                    let host = bIp ? IP4 : NAME
                    let args = key === 'lookupService' ? [host, 443] : key === 'resolve' ? [host, 'TXT'] : [host]
                    let err
                    if (isPromiseOwner(nm)) {
                        err = await me[key](...args).then(() => null, (e) => e)
                    }
                    else {
                        let bSync = true
                        err = await new Promise((resolve) => {
                            me[key](...args, (...rs) => {
                                assert.strictEqual(bSync, false, `${key}須非同步回呼`)
                                assert.strictEqual(rs.length, 1)
                                resolve(rs[0])
                            })
                            bSync = false
                        })
                    }
                    let syscall = key === 'lookup' ? 'getaddrinfo' : key
                    assert.ok(err instanceof Error)
                    assert.deepStrictEqual([err.code, err.syscall, err.hostname], ['ENOTFOUND', syscall, host])
                    assert.strictEqual(err.message, `${syscall} ENOTFOUND: blocked by installNetGuard`)
                    assert.deepStrictEqual(g.take(), [{ kind: 'dns', host, port: key === 'lookupService' ? 443 : null }], key)
                }
                assert.strictEqual(sent.length, 0)
            })
        }

        it('lookup給選項者, 與只查IPv6者, 同樣攔下', async function() {
            let g = install()
            let err = await new Promise((resolve) => dns.lookup(NAME, { all: true, family: 6 }, resolve))
            assert.strictEqual(err.code, 'ENOTFOUND')
            await assert.rejects(dnsPromises.lookup(NAME, 6), { code: 'ENOTFOUND' })
            assert.strictEqual(g.blocked.length, 2)
            assert.strictEqual(sent.length, 0)
        })

        it('本機名稱、給位址之lookup(不查詢)、空字串、本機位址之lookupService → 放行', async function() {
            let g = install()
            for (let host of ['localhost', 'LOCALHOST', '127.0.0.1', '::1', IP4, IP6, '']) {
                sent = []
                assert.strictEqual(await dns.promises.lookup(host), 'stub')
                assert.strictEqual(await new Promise((resolve) => dns.lookup(host, (err, r) => resolve(err ?? r))), 'stub')
                assert.deepStrictEqual(sent.map((v) => v.api), ['dns.promises.lookup', 'dns.lookup'])
            }
            assert.strictEqual(await dns.promises.lookupService('127.0.0.1', 80), 'stub')
            assert.deepStrictEqual(g.blocked, [])
        })

        it('引數錯誤(名稱非字串、回呼式未給回呼、reverse給非位址) → 交原函數回報, 不記入', function() {
            let g = install()
            let calls = [
                () => dns.lookup(NAME),
                () => dns.lookup(5, () => {}),
                () => dns.resolve4(undefined, () => {}),
                () => dns.reverse(NAME, () => {}),
                () => dns.lookupService(NAME, 80, () => {}),
                () => dns.promises.resolve4(null),
                () => dns.promises.reverse('x'),
            ]
            for (let call of calls) {
                sent = []
                call()
                assert.strictEqual(sent.length, 1, String(call))
            }
            assert.deepStrictEqual(g.blocked, [])
        })

        it('lookupService之埠無效(非數值、逾範圍、Symbol等) → 交原函數回報, 不記入; 回呼式與Promise式同', async function() {
            let real = (nm) => origin.find((v) => v.nm === nm && v.key === 'lookupService').desc.value
            let g = install()
            for (let port of [undefined, null, '', ' ', 'x', '1x', NaN, -1, 1.5, 65536, '65536', Infinity, true, {}, [], [80], () => {}, Symbol('p'), 80n]) {
                let msg = typeof port === 'bigint' ? '80n' : String(typeof port === 'object' ? JSON.stringify(port) : typeof port === 'symbol' ? 'Symbol' : port)
                //前提: Node之真函數以引數錯誤同步拒絕(不送出查詢)
                assert.throws(() => real('dns')(IP4, port, () => {}), { code: 'ERR_SOCKET_BAD_PORT' }, msg)
                assert.throws(() => real('dns.promises')(IP4, port), { code: 'ERR_SOCKET_BAD_PORT' }, msg)
                sent = []
                dns.lookupService(IP4, port, () => {})
                assert.strictEqual(await dns.promises.lookupService(IP4, port), 'stub')
                assert.deepStrictEqual(sent.map((v) => [v.api, v.args[1] === port || Number.isNaN(port)]), [['dns.lookupService', true], ['dns.promises.lookupService', true]], msg)
                assert.strictEqual(g.blocked.length, 0, msg)
            }
        })

        it('lookupService之埠有效(0至65535, 數字字串亦可) → 照常攔下, 記入之埠為數字', async function() {
            let g = install()
            for (let [port, want] of [[0, 0], [443, 443], [65535, 65535], ['443', 443], [' 80 ', 80], ['0x50', 80]]) {
                let err = await new Promise((resolve) => dns.lookupService(IP4, port, resolve))
                assert.strictEqual(err.code, 'ENOTFOUND')
                await assert.rejects(dns.promises.lookupService(IP4, port), { code: 'ENOTFOUND' })
                assert.deepStrictEqual(g.take(), [{ kind: 'dns', host: IP4, port: want }, { kind: 'dns', host: IP4, port: want }])
            }
            assert.strictEqual(sent.length, 0)
        })

        it('DNS伺服器全在本機者(測試自起之DNS)放行; 有一個不在本機即攔下', async function() {
            let g = install()
            for (let C of [dns.Resolver, dns.promises.Resolver]) {
                let bPromise = C === dns.promises.Resolver
                let ask = (r) => bPromise ? r.resolve4(NAME).then(() => 'ok', (e) => e.code) : new Promise((resolve) => r.resolve4(NAME, (err) => resolve(err ? err.code : 'ok')))
                let r = new C()
                for (let servers of [['127.0.0.1'], ['127.0.0.1:5353'], ['[::1]:5353'], ['::1', '127.0.0.2:53']]) {
                    r.setServers(servers)
                    assert.strictEqual(await ask(r), 'ok', String(servers))
                }
                for (let servers of [['192.0.2.53'], ['127.0.0.1', '192.0.2.53:5353'], ['[2001:db8::53]:5353']]) {
                    r.setServers(servers)
                    assert.strictEqual(await ask(r), 'ENOTFOUND', String(servers))
                }
                assert.strictEqual(g.take().length, 3)
            }
        })

        it('沒有設定任何DNS伺服器者不視為本機', async function() {
            let g = install()
            let f = dns.getServers
            dns.getServers = () => []
            try {
                await assert.rejects(dns.promises.resolve4.call(undefined, NAME), { code: 'ENOTFOUND' })
            }
            finally {
                dns.getServers = f
            }
            assert.strictEqual(g.blocked.length, 1)
        })

        it('安裝後呼叫dns.setServers(Node重新產生dns之各查詢函數) → 照常攔截; 還原後等同原函數', async function() {
            let servers = getServers0()
            let { getServers } = dns
            let ask = async () => [
                await new Promise((resolve) => dns.resolve4(NAME, (err) => resolve(err ? err.code : 'ok'))),
                await dns.promises.resolve4(NAME).then(() => 'ok', (err) => err.code),
            ]
            let g = install()
            let f = dns.resolve4
            try {
                dns.setServers(['192.0.2.53'])
                assert.ok(dns.resolve4 !== f, '前提: 函數已重新產生')
                assert.deepStrictEqual(await ask(), ['ENOTFOUND', 'ENOTFOUND'])
                assert.strictEqual(g.blocked.length, 2)
                assert.strictEqual(sent.length, 0)
                guards.pop().restore()
                assert.deepStrictEqual(await ask(), ['ok', 'ok'])
                assert.deepStrictEqual(sent.map((v) => v.api), ['dns.Resolver.resolve4', 'dns.promises.Resolver.resolve4'])
            }
            finally {
                dns.setServers(servers)
                dns.getServers = getServers
                dns.promises.getServers = getServers
                for (let { owner, key, desc } of stubbed) {
                    Object.defineProperty(owner, key, desc)
                }
                module.syncBuiltinESMExports()
            }
        })

        it('ESM具名匯入與dns/promises亦受攔截, 還原後為原函數', async function() {
            let g = install()
            assert.ok(lookupNamed === dns.lookup && resolve4Named === dns.promises.resolve4)
            let err = await new Promise((resolve) => lookupNamed(NAME, resolve))
            assert.strictEqual(err.code, 'ENOTFOUND')
            await assert.rejects(resolve4Named(NAME), { code: 'ENOTFOUND' })
            assert.strictEqual(g.blocked.length, 2)
            guards.pop().restore()
            assert.ok(lookupNamed === stubbed.find((v) => v.nm === 'dns' && v.key === 'lookup').desc.value)
            assert.ok(resolve4Named === stubbed.find((v) => v.nm === 'dns.promises' && v.key === 'resolve4').desc.value)
        })

    })

    describe('UDP: 其他主機 → 記入blocked, 以錯誤回呼', function() {

        let msg = Buffer.from('abcd')
        let sockets = []
        let mk = () => {
            let s = dgram.createSocket('udp4')
            sockets.push(s)
            return s
        }
        afterEach(function() {
            for (let s of sockets.splice(0)) {
                s.close()
            }
        })

        let forms = {
            'send(msg, port, host': (s, host, ...cb) => s.send(msg, 5353, host, ...cb),
            'send(msg, 字串port, host': (s, host, ...cb) => s.send(msg, '5353', host, ...cb),
            'send(msg, offset, length, port, host': (s, host, ...cb) => s.send(msg, 0, 2, 5353, host, ...cb),
            'connect(port, host': (s, host, ...cb) => s.connect(5353, host, ...cb),
        }
        for (let [nm, run] of Object.entries(forms)) {
            it(`${nm}[, cb]): 有回呼者以回呼, 沒有者以error事件; 非同步且只一次`, async function() {
                let g = install()
                let syscall = nm.split('(')[0]
                for (let host of [NAME, IP4]) {
                    for (let bCb of [true, false]) {
                        let s = mk()
                        let got = []
                        s.on('error', (err) => got.push(['event', err]))
                        assert.strictEqual(run(s, host, ...(bCb ? [(err) => got.push(['cb', err])] : [])), undefined)
                        assert.strictEqual(got.length, 0, '須非同步')
                        await new Promise((resolve) => setImmediate(resolve))
                        assert.deepStrictEqual(got.map((v) => v[0]), [bCb ? 'cb' : 'event'])
                        let err = got[0][1]
                        assert.deepStrictEqual([err.code, err.syscall, err.address, err.port], ['ENETUNREACH', syscall, host, 5353])
                        assert.strictEqual(err.message, `${syscall} ENETUNREACH: blocked by installNetGuard`)
                        assert.deepStrictEqual(g.take(), [{ kind: 'udp', host, port: 5353 }])
                    }
                }
                assert.strictEqual(sent.length, 0)
            })
        }

        it('本機、未給主機、埠無效 → 原樣交給底層, 不記入', function() {
            let g = install()
            let cb = () => {}
            let calls = [
                ['send', msg, 5353, '127.0.0.1', cb],
                ['send', msg, 5353, 'localhost'],
                ['send', msg, 0, 2, 5353, '127.0.0.1', cb],
                ['send', msg, 5353],
                ['send', msg, 5353, cb],
                ['send', msg, 0, 2, 5353],
                ['send', msg, 0, 2],
                ['send', msg],
                ['send', msg, cb],
                ['connect', 5353],
                ['connect', 5353, cb],
                ['connect', 5353, '127.0.0.1', cb],
                ['send', msg, 0, NAME],
                ['send', msg, 65536, NAME],
                ['send', msg, 1.5, NAME],
                ['send', msg, 'x', NAME],
                ['send', msg, Symbol('p'), NAME],
                ['send', msg, 5353, NAME, cb, 'x'], //末尾多一個引數者, Node視為有offset、length之形式, 埠即無效
                ['send', msg, 1, '2', 5353], //同上, 未給位址者為本機
                ['connect', undefined, NAME],
            ]
            for (let [key, ...args] of calls) {
                sent = []
                let s = mk()
                s[key](...args)
                assert.strictEqual(sent.length, 1, `${key} ${args.map(String)}`)
                assert.strictEqual(sent[0].api, `udp.${key}`)
                assert.ok(sent[0].me === s && sent[0].args.length === args.length && sent[0].args.every((v, i) => Object.is(v, args[i])))
            }
            assert.deepStrictEqual(g.blocked, [])
        })

        it('埠之上下界(1、65535)照常判定', async function() {
            let g = install()
            for (let port of [1, 65535]) {
                mk().send(msg, port, IP4, () => {})
            }
            assert.deepStrictEqual(g.blocked.map((v) => v.port), [1, 65535])
        })

    })

    describe('opt.allow', function() {

        it('回傳true → 放行; 收到(host, port)且port為數字; 該次連線之名稱查詢不另問', async function() {
            let asked = []
            let g = install({ allow: (...args) => asked.push(args) > 0 })
            await entries['Socket.connect(字串埠)'](NAME, 8443)
            assert.deepStrictEqual(asked, [[NAME, 8443]])
            assert.deepStrictEqual(sent.map((v) => v.api), ['connect', 'dns.lookup'])
            assert.deepStrictEqual(sent[0].args, ['8443', NAME])
            asked = []
            assert.strictEqual(await dns.promises.lookup(NAME), 'stub', '連線結束後之查詢另行判定')
            assert.strictEqual(await dns.promises.lookupService(IP4, 443), 'stub')
            let s = dgram.createSocket('udp4')
            s.send('a', '5353', IP4)
            s.close()
            assert.deepStrictEqual(asked, [[NAME, null], [IP4, 443], [IP4, 5353]])
            assert.deepStrictEqual(g.blocked, [])
        })

        it('放行之UDP傳送, 其名稱查詢不另問', function() {
            let asked = []
            let f = dgram.Socket.prototype.send
            dgram.Socket.prototype.send = function(msg, port, host) { //同Node, 已綁定者於執行中同步查名稱
                sent.push({ api: 'udp.send', me: this, args: [msg, port, host] })
                dns.lookup(host, () => {})
            }
            try {
                let g = install({ allow: (...args) => asked.push(args) > 0 })
                let s = dgram.createSocket('udp4')
                s.send('a', 5353, NAME)
                s.close()
                assert.deepStrictEqual(asked, [[NAME, 5353]])
                assert.deepStrictEqual(sent.map((v) => v.api), ['udp.send', 'dns.lookup'])
                assert.ok(sent[0].me === s, 'this須原樣')
                assert.deepStrictEqual(sent[0].args, ['a', 5353, NAME])
                assert.deepStrictEqual(g.blocked, [])
                guards.pop().restore()
            }
            finally {
                dgram.Socket.prototype.send = f
            }
        })

        it('放行之解析器查詢, this與引數原樣交給底層', async function() {
            install({ allow: () => true })
            for (let C of [dns.Resolver, dns.promises.Resolver]) {
                let r = new C()
                let cb = () => {}
                r.setServers(['192.0.2.53'])
                sent = []
                await r.resolve4(NAME, { ttl: true }, cb)
                assert.ok(sent[0].me === r && sent[0].args[2] === cb)
                assert.deepStrictEqual(sent[0].args.slice(0, 2), [NAME, { ttl: true }])
            }
        })

        it('只放行所允許之主機與埠, 其餘照攔; 本機不詢問', async function() {
            let asked = []
            let allow = (host, port) => {
                asked.push(host)
                return host === NAME && port === 443
            }
            let g = install({ allow })
            for (let [host, port] of [[NAME, 443], [NAME, 80], [IP4, 443], ['localhost', 80]]) {
                await entries['net.connect(選項)'](host, port)
            }
            assert.deepStrictEqual(g.blocked, [{ kind: 'tcp', host: NAME, port: 80 }, { kind: 'tcp', host: IP4, port: 443 }])
            assert.deepStrictEqual(asked, [NAME, NAME, IP4])
        })

        it('回傳true以外之值(1、字串、物件、解析為true之Promise、未回傳)皆不放行', async function() {
            for (let v of [1, 'true', {}, [], Promise.resolve(true), undefined, null, false]) {
                let g = install({ allow: () => v })
                let evs = await entries['net.connect(選項)'](NAME, 443)
                assert.deepStrictEqual(evs.map((e) => e.code), ['ENETUNREACH'])
                assert.strictEqual(g.blocked.length, 1)
                guards.pop().restore()
            }
            assert.strictEqual(sent.length, 0)
        })

        it('拋錯或回傳失敗之Promise → 不放行, 原呼叫不多拋錯, 也沒有未處理之拒絕', async function() {
            let bads = [
                () => {
                    throw new Error('allow fail')
                },
                () => Promise.reject(new Error('allow reject')),
            ]
            for (let allow of bads) {
                let g = install({ allow })
                let evs = await entries['net.connect(選項)'](NAME, 443)
                assert.deepStrictEqual(evs.map((e) => e.code), ['ENETUNREACH'])
                await assert.rejects(dns.promises.lookup(NAME), { code: 'ENOTFOUND' })
                assert.strictEqual(g.blocked.length, 2)
                guards.pop().restore()
            }
            await new Promise((resolve) => setTimeout(resolve, 20))
            assert.deepStrictEqual(rejections, [])
        })

    })

    describe('opt.onBlock', function() {

        it('每攔下一次即以(kind, host, port)呼叫一次, 此時已記入; 放行者不呼叫', async function() {
            let got = []
            let g = install({ onBlock: (...args) => got.push([...args, g.blocked.length]) })
            await entries['net.connect(選項)']('localhost', 80)
            await entries['net.connect(選項)'](NAME, 443)
            await dns.promises.resolve4(NAME).catch(() => {})
            let s = dgram.createSocket('udp4')
            s.send('a', 53, IP4, () => {})
            s.close()
            assert.deepStrictEqual(got, [['tcp', NAME, 443, 1], ['dns', NAME, null, 2], ['udp', IP4, 53, 3]])
        })

        it('拋錯或回傳失敗之Promise → 照樣記入並以原定之錯誤結束, 不多拋錯, 也沒有未處理之拒絕', async function() {
            let bads = [
                () => {
                    throw new Error('onBlock fail')
                },
                () => Promise.reject(new Error('onBlock reject')),
            ]
            for (let onBlock of bads) {
                let g = install({ onBlock })
                let evs = await entries['net.connect(選項)'](NAME, 443)
                assert.deepStrictEqual(evs.map((e) => e.code), ['ENETUNREACH'])
                let err = await new Promise((resolve) => dns.lookup(NAME, resolve))
                assert.strictEqual(err.code, 'ENOTFOUND')
                let s = dgram.createSocket('udp4')
                err = await new Promise((resolve) => s.send('a', 53, IP4, resolve))
                s.close()
                assert.strictEqual(err.code, 'ENETUNREACH')
                assert.deepStrictEqual(g.blocked.map((v) => v.kind), ['tcp', 'dns', 'udp'])
                guards.pop().restore()
            }
            await new Promise((resolve) => setTimeout(resolve, 20))
            assert.deepStrictEqual(rejections, [])
        })

    })

    describe('選項無效 → 安裝當下同步拋錯且不安裝', function() {

        let thrower = (key) => Object.defineProperty({}, key, {
            enumerable: true,
            get() {
                throw new Error('getter fail')
            },
        })
        let revoked = () => {
            let p = Proxy.revocable({}, {})
            p.revoke()
            return p.proxy
        }

        for (let key of ['allow', 'onBlock']) {
            it(`opt.${key}給了而非函數(含false、0、空字串、讀取即拋錯)`, function() {
                let bads = [...[true, false, 0, 1, '', 'x', {}, [], Symbol('a'), 5n].map((v) => ({ [key]: v })), thrower(key)]
                for (let opt of bads) {
                    assert.throws(() => installNetGuard(opt), { message: `invalid opt.${key}: must be a function`, code: 'WPT_INVALID_OPT' })
                    assertSame(stubbed, snap(), '拋錯後')
                }
            })
        }

        it('opt本身非一般物件', function() {
            for (let opt of [5, 'a', '', true, false, [], () => {}, new Map(), new Date(), Symbol('a'), revoked()]) {
                assert.throws(() => installNetGuard(opt), { message: 'invalid opt: must be a readable object', code: 'WPT_INVALID_OPT' })
                assertSame(stubbed, snap(), '拋錯後')
            }
        })

        it('未給(無引數、undefined、null、兩鍵為undefined或null、只在原型上)與沒有原型之物件 → 照預設安裝', async function() {
            let calls = [[], [undefined], [null], [{}], [{ allow: undefined, onBlock: null }], [Object.assign(Object.create(null), { allow: null })]]
            for (let args of calls) {
                let g = installNetGuard(...args)
                guards.push(g)
                await entries['net.connect(選項)'](NAME, 443)
                assert.strictEqual(g.blocked.length, 1)
                guards.pop().restore()
            }
            let f = () => true
            let g = install(Object.assign(Object.create(null), { allow: f }))
            await entries['net.connect(選項)'](NAME, 443)
            assert.deepStrictEqual(g.blocked, [])
            guards.pop().restore()
            let proto = Object.getPrototypeOf({})
            proto.allow = f
            try {
                g = install({})
            }
            finally {
                delete proto.allow
            }
            await entries['net.connect(選項)'](NAME, 443)
            assert.strictEqual(g.blocked.length, 1, '只在原型上者視為未給')
        })

    })

    describe('take、assertNone、blocked', function() {

        it('take回傳並清空; blocked為同一個即時陣列; assertNone列出主機與埠且不清空', async function() {
            let g = install()
            assert.strictEqual(g.assertNone(), undefined)
            assert.deepStrictEqual(g.take(), [])
            let blocked = g.blocked
            await entries['net.connect(選項)'](NAME, 443)
            await entries['net.connect(選項)'](NAME, 443)
            await entries['net.connect(選項)'](IP6, 80)
            await dns.promises.lookup('a.example.com').catch(() => {})
            let want = [
                { kind: 'tcp', host: NAME, port: 443 },
                { kind: 'tcp', host: NAME, port: 443 },
                { kind: 'tcp', host: IP6, port: 80 },
                { kind: 'dns', host: 'a.example.com', port: null },
            ]
            for (let i = 0; i < 2; i++) {
                assert.throws(() => g.assertNone(), (err) => {
                    assert.strictEqual(err.message, `installNetGuard blocked 4 outbound request(s): tcp ${NAME}:443, tcp [${IP6}]:80, dns a.example.com`)
                    assert.strictEqual(err.code, 'WPT_NET_BLOCKED')
                    assert.deepStrictEqual(err.blocked, want)
                    assert.ok(err.blocked !== blocked)
                    return true
                })
            }
            assert.ok(blocked === g.blocked)
            let r = g.take()
            assert.deepStrictEqual(r, want)
            assert.ok(r !== blocked)
            assert.deepStrictEqual(blocked, [])
            g.assertNone()
        })

        it('還原後紀錄仍可取用與斷言', async function() {
            let g = install()
            await entries['net.connect(選項)'](NAME, 443)
            g.restore()
            assert.throws(() => g.assertNone(), { code: 'WPT_NET_BLOCKED' })
            assert.strictEqual(g.take().length, 1)
        })

    })

    describe('restore與巢狀安裝', function() {

        it('還原後全部函數與安裝前為同一參照, 屬性描述亦同; 重複呼叫無作用', function() {
            let g = installNetGuard()
            assertPatched(stubbed, snap())
            assert.strictEqual(g.restore(), undefined)
            assertSame(stubbed, snap(), '還原後')
            g.restore()
            assertSame(stubbed, snap(), '重複還原後')
            let g2 = install()
            g.restore()
            assertPatched(stubbed, snap())
            g2.restore()
            assertSame(stubbed, snap(), '再次安裝並還原後')
        })

        it('三層以全部6種次序還原: 尚有一層即照攔, 全部還原後回到原狀', async function() {
            for (let order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
                let gs = [installNetGuard(), installNetGuard(), installNetGuard()]
                let alive = [0, 1, 2]
                for (let i of order) {
                    await entries['net.connect(選項)'](NAME, 443)
                    let top = alive.at(-1)
                    assert.deepStrictEqual(gs.map((g) => g.take().length), [0, 1, 2].map((k) => k === top ? 1 : 0), `次序${order}`)
                    gs[i].restore()
                    gs[i].restore()
                    alive = alive.filter((k) => k !== i)
                }
                assertSame(stubbed, snap(), `次序${order}`)
            }
            assert.strictEqual(sent.length, 0)
        })

        it('各層之allow皆放行才送出; 記入最後安裝而不放行者', async function() {
            let a = install({ allow: (host) => host === NAME })
            let b = install({ allow: (host) => host === NAME || host === IP4 })
            await entries['net.connect(選項)'](NAME, 443)
            assert.strictEqual(sent.filter((v) => v.api === 'connect').length, 1)
            await entries['net.connect(選項)'](IP4, 443)
            await entries['net.connect(選項)'](IP6, 443)
            assert.deepStrictEqual(a.take().map((v) => v.host), [IP4])
            assert.deepStrictEqual(b.take().map((v) => v.host), [IP6])
            assert.strictEqual(sent.filter((v) => v.api === 'connect').length, 1)
        })

        it('還原後仍持有之攔截用函數等同原函數; 再次安裝後照常攔截', async function() {
            let g = installNetGuard()
            let { lookup } = dns
            let { send } = dgram.Socket.prototype
            let { connect } = net.Socket.prototype
            g.restore()
            let use = async () => {
                sent = []
                lookup(NAME, () => {})
                let s = dgram.createSocket('udp4')
                send.call(s, 'a', 53, IP4, () => {})
                s.close()
                await settle(connect.call(new net.Socket(), 443, IP4))
                return sent.map((v) => v.api)
            }
            assert.deepStrictEqual(await use(), ['dns.lookup', 'udp.send', 'connect'])
            assert.deepStrictEqual(g.blocked, [])
            let g2 = install()
            assert.deepStrictEqual(await use(), [])
            assert.deepStrictEqual(g2.blocked.map((v) => v.kind), ['dns', 'udp', 'tcp'])
        })

        it('安裝後又被他人換掉之函數, 還原時不動它', function() {
            let g = installNetGuard()
            let other = () => 'other'
            dns.lookup = other
            g.restore()
            assert.ok(dns.lookup === other)
            let bPass = snap().every((v, i) => v.key === 'lookup' || v.desc.value === stubbed[i].desc.value)
            Object.defineProperty(dns, 'lookup', stubbed.find((v) => v.nm === 'dns' && v.key === 'lookup').desc)
            module.syncBuiltinESMExports()
            assert.ok(bPass, '其餘函數須還原')
        })

    })

    it('只匯入Node內建模組, 以動態匯入單獨載入時不載入本套件其餘檔案', function() {
        let ast = parse(fs.readFileSync(fpSrc, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' })
        let sources = ast.body.filter((n) => n.type === 'ImportDeclaration').map((n) => n.source.value)
        assert.ok(sources.length > 0 && sources.every((s) => s.startsWith('node:')), String(sources))
    })

    it('子行程: 安裝後本機之http伺服器(127.0.0.1、::1、localhost)、UDP與具名管道照常連得上', function() {
        let r = spawnSync(process.execPath, [fpChild], { encoding: 'utf8', timeout: 30000, windowsHide: true, cwd: path.dirname(fpChild) })
        assert.strictEqual(r.status, 0, r.stderr)
        assert.deepStrictEqual(JSON.parse(r.stdout), {
            http: { '127.0.0.1': 'get:v4,fetch:v4', '::1': 'get:v6,fetch:v6', 'localhost': 'get:v4,fetch:v4' },
            http2: 'v4',
            udp: 'ping',
            pipe: 'pipe',
            promisify: true,
            blocked: [],
            restored: true,
            files: ['installNetGuard.mjs', 'netGuardChild.mjs'],
        })
    })

})
