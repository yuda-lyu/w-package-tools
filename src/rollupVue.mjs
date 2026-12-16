import path from 'path'
import crypto from 'crypto'
import { AsyncLocalStorage } from 'async_hooks'
import vue from 'rollup-plugin-vue' //5.1.9為轉譯vue2, 6.0.0為轉譯vue3


//rollupVue, rollup-plugin-vue之包裝: 產物不含建置機之路徑, 且同一原始碼於不同資料夾建置之產物相同(規則帳本R30)
//why: rollup-plugin-vue 5.1.9之預設行為有三處取用檔案之完整路徑:
//  ①非production時scopeId為hash(完整路徑+原始碼), 換資料夾即不同;
//  ②樣式之source map以完整路徑為sources並含整份sfc原始碼, 非production時嵌入產物, 由樣式注入器寫成<style>內之sourceURL與sourceMappingURL;
//  ③<style module>之類名以相對於cwd之資料夾路徑組成(分屬不同磁碟時即完整路徑)
//作法只用外掛之正式選項(beforeAssemble、style.postcssModulesOptions), 不以字串取代改寫產出之整份程式碼


function hashShort(c) {
    return crypto.createHash('sha256').update(c).digest('hex').slice(0, 8)
}


//genModuleName, <style module>之類名, 由元件檔名、類名與樣式原始內容組成, 不含資料夾
function genModuleName(local, file, css) {
    let base = path.basename(file).replace(/\.vue$/i, '')
    return `${base}-${local}-${hashShort(`${base}\n${css}`)}`
        .replace(/[^a-zA-Z0-9\-_\u00A0-\uFFFF]/g, '-') //同generic-names之字元規整
        .replace(/^((-?[0-9])|--)/, '_$1')
}


//relocate, beforeAssemble掛鉤: 移除樣式map(②); scopeId改由內容決定(①), 已編譯之樣式與模板內之舊scopeId一併換掉
//scopeId取自檔名、原始碼與編譯後之模板、樣式(不含舊id): 僅檔名與原始碼(外掛production時之取法)不足, <style src>、<template src>之內容不在原始碼內,
//而樣式注入器依scopeId去重, 同id而樣式不同者其後者不會被注入
function relocate(input, filename, source) {
    let idOld = input.scopeId
    let cut = (c) => c.split(idOld).join('')
    let template = input.template
    let idNew = 'data-v-' + hashShort(JSON.stringify([
        path.basename(filename),
        source,
        template ? cut(template.code) : '',
        input.styles.map((s) => [cut(s.code), s.media]),
    ]))
    let swap = (c) => c.split(idOld).join(idNew)
    return {
        ...input,
        scopeId: idNew,
        styles: input.styles.map((s) => ({ ...s, code: swap(s.code), map: undefined })),
        template: template && { ...template, code: swap(template.code) }, //ssr(VUE_ENV=server)之render碼內含scopeId
    }
}


/**
 * 以rollup-plugin-vue轉譯vue2單檔元件之rollup外掛, 產物不含建置機之路徑且與建置資料夾無關
 *
 * @returns {Object} 回傳rollup外掛物件
 */
function rollupVue() {
    //beforeAssemble拿不到檔名與原始碼, 由transform經非同步脈絡帶入(多檔並行轉譯時各自獨立)
    let store = new AsyncLocalStorage()
    let plugin = vue({
        beforeAssemble: (input) => {
            let { filename, source } = store.getStore()
            return relocate(input, filename, source)
        },
        style: {
            postcssModulesOptions: {
                generateScopedName: genModuleName,
            },
        },
    })
    return {
        ...plugin,
        transform(source, filename) {
            return store.run({ source, filename }, () => plugin.transform.call(this, source, filename))
        },
    }
}


export default rollupVue
