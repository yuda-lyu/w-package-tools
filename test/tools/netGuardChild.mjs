import dgram from 'node:dgram'
import dns from 'node:dns'
import http from 'node:http'
import http2 from 'node:http2'
import module from 'node:module'
import net from 'node:net'
import path from 'node:path'
import { promisify } from 'node:util'


//netGuardChild, 供unit-installNetGuard以子行程執行: 底層不換成替身, 安裝守門後實際連本機自起之伺服器(只連本機, 不含任何對外之請求), 結果以JSON印出


//files, 載入之非內建模組
let files = [path.basename(process.argv[1])]
module.registerHooks({
    load(url, ctx, next) {
        if (url.startsWith('file:')) {
            files.push(path.basename(url))
        }
        return next(url, ctx)
    },
})

let getShape = async () => JSON.stringify(Object.keys(await promisify(dns.lookup)('localhost')))
let shape0 = await getShape()
let connect0 = net.Socket.prototype.connect
let { default: installNetGuard } = await import('../../src/installNetGuard.mjs')
let guard = installNetGuard()
let out = { http: {} }

//listen, 起伺服器並回傳埠
let listen = (server, ...args) => new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(...args, () => resolve(server.address().port))
})
let getText = (url) => new Promise((resolve, reject) => {
    http.get(url, { agent: false }, async (res) => {
        resolve((await res.toArray()).join(''))
    }).on('error', reject)
})

//http: 各起一個IPv4與IPv6之迴環伺服器, localhost連前者
let v4 = http.createServer((req, res) => res.end('v4'))
let v6 = http.createServer((req, res) => res.end('v6'))
let port4 = await listen(v4, 0, '127.0.0.1')
let port6 = await listen(v6, 0, '::1')
for (let [host, url] of [['127.0.0.1', `http://127.0.0.1:${port4}/`], ['::1', `http://[::1]:${port6}/`], ['localhost', `http://localhost:${port4}/`]]) {
    let res = await fetch(url, { headers: { connection: 'close' } })
    out.http[host] = `get:${await getText(url)},fetch:${await res.text()}`
}
v4.close()
v6.close()

//http2
let h2 = http2.createServer((req, res) => res.end('v4'))
let session = http2.connect(`http://127.0.0.1:${await listen(h2, 0, '127.0.0.1')}`)
out.http2 = (await session.request({ ':path': '/' }).setEncoding('utf8').toArray()).join('')
session.close()
h2.close()

//udp
let u1 = dgram.createSocket('udp4')
let u2 = dgram.createSocket('udp4')
await new Promise((resolve) => u1.bind(0, '127.0.0.1', resolve))
out.udp = await new Promise((resolve, reject) => {
    u1.once('message', (m) => resolve(String(m)))
    u2.send('ping', u1.address().port, 'localhost', (err) => err && reject(err))
})
u1.close()
u2.close()

//具名管道
let fpPipe = process.platform === 'win32' ? `\\\\.\\pipe\\wpt-net-guard-${process.pid}` : `/tmp/wpt-net-guard-${process.pid}.sock`
let pipe = net.createServer((s) => s.end('pipe'))
await new Promise((resolve) => pipe.listen(fpPipe, resolve))
out.pipe = (await net.connect(fpPipe).setEncoding('utf8').toArray()).join('')
pipe.close()

//util.promisify之結果形狀同安裝前
out.promisify = await getShape() === shape0

out.blocked = guard.take()
guard.assertNone()
guard.restore()
out.restored = net.Socket.prototype.connect === connect0
out.files = files.sort()
process.stdout.write(JSON.stringify(out))
