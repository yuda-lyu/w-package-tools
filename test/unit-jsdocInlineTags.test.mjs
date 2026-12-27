import path from 'path'
import fs from 'fs'
import { spawnSync } from 'child_process'
import assert from 'assert/strict'


//規格: 規則帳本 R36(jsdoc 外掛 jsdocInlineTags)
//以真 jsdoc 於子行程產生說明文件: ①有無外掛之產出逐檔相同 ②堆積上限較低時, 無外掛者中止而有外掛者完成

let fdTmp = path.resolve('./test/_tmp/jsdocInlineTags')
let fpJsdoc = path.resolve('./node_modules/jsdoc/jsdoc.js')
let fpPlugin = path.resolve('./src/jsdocInlineTags.cjs')


//run, 以指定外掛產生 fdSrc 之說明文件, 回傳離開碼與錯誤輸出
let run = (name, fdSrc, plugins, nodeArgs = []) => {
    let fpConf = path.resolve(fdTmp, `${name}.json`)
    let fdOut = path.resolve(fdTmp, name)
    fs.writeFileSync(fpConf, JSON.stringify({
        tags: { allowUnknownTags: true },
        source: { include: [fdSrc], includePattern: '.+\\.mjs$' },
        plugins: ['plugins/markdown', ...plugins],
        opts: { template: 'node_modules/docdash', encoding: 'utf8', destination: fdOut, recurse: true },
    }))
    let r = spawnSync(process.execPath, [...nodeArgs, fpJsdoc, '-c', fpConf], { encoding: 'utf8', windowsHide: true, timeout: 120000 })
    return { status: r.status, err: r.stderr, fdOut }
}


//readAll, 讀取產出之全部檔案; 頁尾之產製時刻不計
let readAll = (fd) => {
    let r = {}
    for (let e of fs.readdirSync(fd, { recursive: true, withFileTypes: true })) {
        if (e.isFile()) {
            let fp = path.join(e.parentPath, e.name)
            r[path.relative(fd, fp)] = fs.readFileSync(fp, 'latin1').replace(/on \w{3} \w{3} \d\d \d{4} \d\d:\d\d:\d\d GMT[^<]*/g, 'on T')
        }
    }
    return r
}


describe('unit-jsdocInlineTags', function() {
    this.timeout(180000)

    before(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
        fs.mkdirSync(path.resolve(fdTmp, 'srcA'), { recursive: true })
        fs.mkdirSync(path.resolve(fdTmp, 'srcB'), { recursive: true })
    })

    after(function() {
        fs.rmSync(fdTmp, { recursive: true, force: true })
    })

    it('產出之全部檔案與未用外掛者相同: 各種標籤寫法、中文、表情符號、不成對之括號、同一標籤重複', function() {
        let descs = [
            '測試: {@link https://example.com/a.mjs Github}',
            '{@link https://example.com/b|說明文字} 與 {@link https://example.com/b|說明文字}',
            '[前置文字]{@link f2} 後接 {@linkcode f1} 與 {@linkplain f0}',
            '表情符號 {@link https://example.com/c 🗺️地圖} 結尾',
            '沒有結尾之標籤 {@link https://example.com/d',
            '空標籤 {@link } 與不認得之標籤 {@foo bar}',
            '{@link 不存在之名稱}',
            '沒有標籤',
        ]
        fs.writeFileSync(path.resolve(fdTmp, 'srcA', 'a.mjs'), descs.map((s, k) => `/**\n * ${s}\n * @param {String} a 輸入${s}\n * @returns {Number} 回傳值\n */\nfunction f${k}(a) {\n    return ${k}\n}\n`).join('\n'))
        let r0 = run('a0', path.resolve(fdTmp, 'srcA'), [])
        let r1 = run('a1', path.resolve(fdTmp, 'srcA'), [fpPlugin])
        assert.deepEqual([r0.status, r1.status], [0, 0], r0.err + r1.err)
        let o0 = readAll(r0.fdOut)
        let o1 = readAll(r1.fdOut)
        assert.deepEqual(Object.keys(o1).sort(), Object.keys(o0).sort())
        assert.deepEqual(Object.keys(o0).filter((k) => o0[k] !== o1[k]), [])
        //標籤確有被替換, 否則兩者相同不足為證
        assert.ok(o1['global.html'].includes('href="https://example.com/a.mjs"') && o1['global.html'].includes('href="global.html#f2"'), '標籤未被替換')
    })

    it('整頁內容不因標籤數而重複留住: 堆積上限 320 MB 時, 未用外掛者因堆積用盡而中止, 用外掛者完成', function() {
        //一頁約 1.3 百萬字(含中文, 每字 2 位元組), 200 個標籤; 未用外掛者約需 500 MB
        let filler = '說明'.repeat(1600)
        fs.writeFileSync(path.resolve(fdTmp, 'srcB', 'b.mjs'), Array.from({ length: 200 }, (v, k) => `/**\n * ${filler}\n *\n * Unit Test: {@link https://example.com/f${k}.test.mjs Github}\n */\nfunction f${k}() {\n    return ${k}\n}\n`).join('\n'))
        let fd = path.resolve(fdTmp, 'srcB')
        let r0 = run('b0', fd, [], ['--max-old-space-size=320'])
        let r1 = run('b1', fd, [fpPlugin], ['--max-old-space-size=320'])
        assert.equal(r1.status, 0, r1.err.slice(0, 2000))
        assert.ok(fs.readFileSync(path.resolve(r1.fdOut, 'global.html'), 'utf8').includes('href="https://example.com/f199.test.mjs"'))
        assert.notEqual(r0.status, 0, '未用外掛者未中止, 本案不足以證明外掛之作用')
        assert.match(r0.err, /heap/i)
    })
})
