import path from 'path'
import { fileURLToPath } from 'url'
import { isListedExternal, isNodeBuiltin } from './buildCheck.mjs'


//外部套件之預設匯入於umd、cjs、amd、iife產物之取值(帳本R32), 內部用(非公開API), 由rollupFileCore取用, 為全部產出路徑之單一定義處
//  rollup把require()(或全域變數)取得之整體當成預設匯入, 外部套件只有ESM或為帶__esModule之CommonJS時取得命名空間物件而不能用;
//  故把ES模組原始碼中「外部套件之預設匯入」改為引用虛擬模組, 於該處取整體之default; 具名、命名空間匯入與僅副作用匯入仍直接引用外部套件
//  不用rollup之output.interop: 其以外部模組為單位, 被打包之CommonJS模組以require('ext')引用同一套件時(commonjs外掛之代理模組亦寫成export { default } from 'ext')須得整體(同Node之require), 兩者不能分別指定;
//  且相對路徑之外部模組, rollup產生輔助函數時改以輸出路徑查詢, 與模組識別字對不上
//
//  虛擬模組以syntheticNamedExports交出{ default }之持有物件: 引用處寫成「持有物件.default」而於使用時才取值, 外部套件與本產物循環引用時不於載入時取值


let idHelper = '\0wpt-external-default' //\0起首: rollup不將其列入sourcemap之sources, 他外掛亦不處理
let idRaw = `${idHelper}-raw`
let preVirtual = `${idHelper}:`

//codeHelper, 虛擬模組不經babel轉譯, 故只用ES5語法; 函數須帶__esModule才取default: 一般函數另掛之default多指向自身或為無關之屬性, 帶者為打包工具把ESM之命名空間包成函數
let codeHelper = `export function getExternalDefault(e) {
    return ((typeof e === 'object' && e !== null) || (typeof e === 'function' && e.__esModule)) && 'default' in e ? e : { 'default': e };
}
`

let reLineBreak = /\r\n|[\n\r\u2028\u2029]/

//reNotName, 不可作為ES模組內之變數名者: 數字起首、空字串、保留字
let reNotName = /^(?:\d.*|arguments|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|eval|export|extends|false|finally|for|function|if|implements|import|in|instanceof|interface|let|new|null|package|private|protected|public|return|static|super|switch|this|throw|true|try|typeof|var|void|while|with|yield|)$/


//getSpecName, 匯入匯出指定項之名稱, 識別字或字串字面值(import { "default" as X })
function getSpecName(node) {
    return node.type === 'Literal' ? node.value : node.name
}


//isDfltSpec, 指定項是否為他模組之預設匯出: import X、import { default as X }、export { default } from、export { default as X } from
function isDfltSpec(sp) {
    if (sp.type === 'ImportSpecifier') {
        return getSpecName(sp.imported) === 'default'
    }
    if (sp.type === 'ExportSpecifier') {
        return getSpecName(sp.local) === 'default'
    }
    return sp.type === 'ImportDefaultSpecifier'
}


//getLegalName, 由外部模組之識別字取變數名, 同rollup對無匯入名稱者之命名(末段, 連字號轉駝峰, 其餘非法字元轉底線, 數字起首與保留字前加底線)
function getLegalName(id) {
    let s = id.split(/[/\\]/).pop().replace(/-(\w)/g, (_, c) => c.toUpperCase()).replace(/[^\w$]/g, '_')
    return reNotName.test(s) ? `_${s}` : s
}


//splitStatement, 把敘述分成{ keep, take }: keep為去掉預設匯入後之原敘述(仍引用原來源, 使外部套件之載入順序不變), take為改自虛擬模組取得之敘述(toId由匯入名稱取虛擬模組之識別字, 轉出者無匯入名稱而給null)
function splitStatement(st, code, toId) {
    let raw = (node) => code.slice(node.start, node.end)
    let bExport = st.type === 'ExportNamedDeclaration'
    let src = raw(st.source)
    if (st.attributes.length > 0) {
        src += `with{${st.attributes.map((a) => `${raw(a.key)}:${raw(a.value)}`).join(',')}}`
    }

    let named = []
    let ns = ''
    let take = ''
    for (let sp of st.specifiers) {
        if (isDfltSpec(sp)) {
            take += bExport
                ? `;export{default as ${raw(sp.exported)}}from${JSON.stringify(toId(null))}`
                : `;import ${sp.local.name} from${JSON.stringify(toId(sp.local.name))}`
        }
        else if (sp.type === 'ImportNamespaceSpecifier') {
            ns = `* as ${sp.local.name} from`
        }
        else {
            named.push(bExport ? `${raw(sp.local)} as ${raw(sp.exported)}` : `${raw(sp.imported)} as ${sp.local.name}`)
        }
    }

    let keep = `import${ns}${src};`
    if (named.length > 0) {
        keep = `${bExport ? 'export' : 'import'}{${named.join(',')}}from${src};`
    }
    return { keep, take }
}


//isOwnRuntime, 是否為本套件內附之執行碼(同資料夾之wpf*.umd.js, 由rollupParfor以絕對路徑引用): 產物須自含, 不得被呼叫端external之RegExp(如/node_modules/)比中其安裝位置而改為引用建置機之路徑(帳本R41)
let fdOwn = path.dirname(fileURLToPath(import.meta.url))
function isOwnRuntime(id) {
    return path.isAbsolute(id) && /^wpf.*\.umd\.js$/.test(path.basename(id)) && path.relative(fdOwn, path.dirname(id)) === ''
}


//isPathRef, 是否為檔案位置(相對或絕對路徑)而非套件名稱
function isPathRef(id) {
    return /^\.{1,2}(?:[/\\]|$)/.test(id) || path.isAbsolute(id)
}


//genExternalInterop, 回傳{ plugin, external, globals }: plugin須列於轉譯類外掛之後, external取代原陣列供rollup之inputOptions.external, globals供outputOptions.globals
//  cfg: { external(呼叫端明列之external陣列), globals(呼叫端明列之globals物件), format(產出格式), bBare(為true時只比對套件名稱, 檔案位置一律不視為外部, 帳本R41), bNodeBuiltin(為true時未明列之Node內建模組亦視同明列, 帳本R46) }
function genExternalInterop(cfg) {
    let bPassthru = ['es', 'esm', 'module', 'system', 'systemjs'].includes(cfg.format) //此類格式保留匯入敘述, 由使用端之模組系統取預設匯出
    let bByResolved = !cfg.bBare && cfg.external.some((e) => e instanceof RegExp || path.isAbsolute(String(e))) //只有正規式與絕對路徑可能比中解析後之位置
    let refs = new Map() //虛擬模組之識別字對其首個引用處{ source, importer, name, attributes }
    let resolved = new Map() //虛擬模組之識別字對外部模組之解析結果

    //isAutoBuiltin, 是否為自動列為外部之Node內建模組: 呼叫端已明列於external者一律照其設定
    let isAutoBuiltin = (id) => cfg.bNodeBuiltin === true && isNodeBuiltin(id) && !isListedExternal(id, cfg.external)

    //globals, 呼叫端明列者優先, 其餘自動者為去除node:之模組名稱(fs/promises為其本身, 同各套件手列之慣例; rollup以字串取鍵); 此名稱只用於umd產物以<script>載入時, Node端以require取得
    let globals = cfg.globals
    if (cfg.bNodeBuiltin === true) {
        globals = (id) => cfg.globals[id] ?? (isAutoBuiltin(id) ? id.replace(/^node:/, '') : undefined)
    }

    //external, 同原陣列之比對, 惟以函數給予時rollup不拿\0起首之虛擬識別字來比對: 未錨定之正規式(如/ext/)原會比中本檔與commonjs外掛之虛擬模組(如\0ext?commonjs-external), 產物即引用不存在之模組
    let external = (id) => !isOwnRuntime(id) && !(cfg.bBare && isPathRef(id)) && (isListedExternal(id, cfg.external) || isAutoBuiltin(id))

    //getExternalKey, 引用若為外部模組回傳其識別鍵, 否則回傳null
    async function getExternalKey(ctx, source, importer) {
        if (external(source)) {
            return /^\.{1,2}(?:[/\\]|$)/.test(source) ? path.resolve(importer, '..', source) : source
        }
        if (!bByResolved) {
            return null
        }
        //isRequire: commonjs外掛對一般解析會等待被引用模組載入完成, 於transform內呼叫遇循環引用即互等而不結束, 標為require者不等待
        let r = await ctx.resolve(source, importer, { custom: { 'node-resolve': { isRequire: true } } })
        return r && r.external ? r.id : null
    }

    let plugin = {
        name: 'wpt-external-interop',

        transform: {
            order: 'post',
            async handler(code, id) {
                if (bPassthru || (cfg.external.length === 0 && !cfg.bNodeBuiltin) || id.startsWith('\0') || !/\bfrom\b/.test(code)) {
                    return null
                }

                let ast
                try {
                    ast = this.parse(code)
                }
                catch (err) {
                    return null //語法錯誤由rollup於其後解析時回報
                }

                let head = '' //已處理之程式碼
                let tail = '' //須移至模組末尾之敘述
                let pos = 0
                for (let st of ast.body) {
                    if (!st.source || !st.specifiers || !st.specifiers.some(isDfltSpec)) {
                        continue
                    }
                    let source = st.source.value
                    let key = source.startsWith('\0') ? null : await getExternalKey(this, source, id) //\0起首者為他外掛之虛擬模組(如commonjs之代理模組), 其語意為取得整體
                    if (key === null) {
                        continue
                    }

                    let { keep, take } = splitStatement(st, code, (local) => {
                        let name = local ?? getLegalName(key)
                        let v = `${preVirtual}${name}:${key}`
                        if (!refs.has(v)) {
                            let attributes = Object.fromEntries(st.attributes.map((a) => [getSpecName(a.key), a.value.value]))
                            refs.set(v, { source, importer: id, name, attributes })
                        }
                        return v
                    })

                    //其後同列尚有程式碼時, 新增之敘述移至模組末尾, 使既有程式碼之列與欄皆不變(map為null即沿用既有sourcemap)
                    let rest = code.slice(st.end).split(reLineBreak, 1)[0].trim()
                    if (rest === '' || rest.startsWith('//')) {
                        keep += take
                    }
                    else {
                        tail += take
                    }

                    let lines = code.slice(st.start, st.end).split(reLineBreak)
                    let last = lines.pop()
                    let fill = lines.length > 0 ? '\n'.repeat(lines.length) + ' '.repeat(last.length) : ' '.repeat(Math.max(0, last.length - keep.length))
                    head += code.slice(pos, st.start) + keep + fill
                    pos = st.end
                }
                if (pos === 0) {
                    return null
                }
                return { code: `${head}${code.slice(pos)}\n${tail}`, map: null }
            },
        },

        resolveId: {
            order: 'pre',
            handler(source, importer) {
                if (source === idRaw) {
                    return resolved.get(importer)
                }
                return source === idHelper || refs.has(source) ? source : null
            },
        },

        async load(id) {
            if (id === idHelper) {
                return codeHelper
            }
            if (!refs.has(id)) {
                return null
            }

            //r, 以原引用處解析, 與原敘述所得相同; 絕對路徑之外部模組, external為true者(相對引用)須明給relative, 產物才寫成相對路徑
            let { source, importer, name, attributes } = refs.get(id)
            let r = await this.resolve(source, importer, { attributes })
            resolved.set(id, { ...r, external: r.external === true ? 'relative' : r.external })
            if (!r.external) {
                return `export { default } from ${JSON.stringify(idRaw)}` //require與import之解析結果不同而實非外部模組
            }

            //name沿用原匯入名稱: rollup於umd、iife未給globals時以引用名稱推得全域變數名
            return {
                code: `import ${name} from ${JSON.stringify(idRaw)}
import { getExternalDefault } from ${JSON.stringify(idHelper)}
export var externalDefault = /*#__PURE__*/getExternalDefault(${name});
`,
                syntheticNamedExports: 'externalDefault',
            }
        },
    }

    return { plugin, external, globals }
}


export { genExternalInterop }
