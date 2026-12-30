import fs from 'fs'
import path from 'path'
import vm from 'vm'
import { fileURLToPath } from 'url'
import _ from 'lodash-es'
import EventEmitter from 'eventemitter3'
import w from './wsemip.umd.js'
import { rollupFileCore } from './rollupFile.mjs'
import { rollupCodeAt } from './rollupCode.mjs'
import { rejectWpt, wptError, isPathStr, msgOptPath, snapOpt } from './wptCommon.mjs'


let cmain = 'main' //'__system__main__'


//codeEvEmit, 內附之wsemi evEmit精簡檔, 以文字內嵌於outer: 不經import, 否則使用者之external(如/node_modules/)比中其安裝位置時, 產物改為引用建置機之絕對路徑而不能載入(帳本R34);
//  包於函數內並自備module、exports、define, 使其走CommonJS分支: 不寫入全域, 亦不受使用端之define.amd、module或同名全域影響
let codeEvEmit = `(function() {
    var module = { exports: {} };
    var exports = module.exports;
    var define;
${fs.readFileSync(fileURLToPath(new URL('./wpf_evEmit.umd.js', import.meta.url)), 'utf8')}
    return module.exports;
})()`


//funNamesReserved, 回傳物件(EventEmitter實體)之對外介面名稱: 原型方法、實例欄位、terminate與__proto__;
//funNames以字串鍵掛到回傳物件, 與此類名稱同名即覆寫對外介面(事件監聽、終止), 結構上無法共存, 故於建置時reject(帳本R11)
let funNamesReserved = _.uniq([
    ...Object.getOwnPropertyNames(EventEmitter.prototype),
    ...Object.keys(new EventEmitter()),
    'terminate',
    '__proto__',
])


//codeToB64, inner程式碼轉base64: wsemi之str2b64對無法以UTF-8表示之字串(含落單之代理字元)與空字串回傳''而不拋錯, 須拒絕, 否則產出之worker為空而建置照常成功
function codeToB64(code) {
    let b64 = w.str2b64(code)
    if (b64 === '') {
        throw wptError('WPT_WORKER_ENCODE', 'can not encode the worker code to base64: check whether the sources (including bundled dependencies) contain a lone surrogate, and write it as an escape sequence')
    }
    return b64
}


function genInnerWebWorkerCodeEv(evName) {

    //evName以JSON字串插入(不以引號拼接): 名稱含引號等字元時不得破壞inner(使用者可控之名稱不得成為膠水碼之語法, 帳本R11)
    let jsn = JSON.stringify(evName)
    let jsd = JSON.stringify(`payload of event[${evName}]`)

    let c = `

    r.on(${jsn},(msg) => {

        //sendMessage
        let res = {
            mode: 'emit',
            evName: ${jsn},
            msg,
        }
        sendMessage(res, ${jsd})

    })

`
    return c
}


function genInnerWebWorkerCodeEvs(evNames) {
    let c = ''
    for (let i = 0; i < evNames.length; i++) {
        let evName = evNames[i]
        c += genInnerWebWorkerCodeEv(evName)
    }
    return c
}


function addInnerWebWorkerCode(code, evNames, opt = {}) {

    //evs
    let evs = genInnerWebWorkerCodeEvs(evNames)

    //cppa、cppv, nodejs版之parentPort以inner函數之引數傳入: 引數由左至右求值, 於使用者程式碼之前取得(維持原取得順序), 且不成為腳本頂層名稱
    let cppa = ''
    let cppv = ''
    if (opt.runin === 'nodejs') {
        cppa = 'parentPort, '
        cppv = `
//import { parentPort } from 'worker_threads'
require('worker_threads').parentPort, //inner以new Worker(code, { eval: true })執行, eval字串預設以CommonJS解析(與package.json之type無關, 僅由--input-type決定), 故得使用require
//設計限制: 宿主以--input-type=module啟動時worker繼承該參數, inner被當ESM解析而require失效, 屬不支援之執行方式
//若要於nodejs worker內使用無法轉譯的原生套件例如fs, 避免使用頂層import加載使用, 因無法轉譯會直接保留
//並因eval字串為CommonJS而不接受import, 故出現錯誤無法轉譯
`
    }

    //crvk, 瀏覽器worker由blob URL載入, 載入後即自行revoke(同Vite之inline worker作法), 避免長時運行之頁面隨呼叫次數累積blob; 未載入即中止、載入失敗、建立失敗時由outer層revoke
    let crvk = ''
    if (opt.runin !== 'nodejs') {
        crvk = `
        try {
            (self.URL || self.webkitURL).revokeObjectURL(self.location.href)
        }
        catch (err) {}
        `
    }

    //csm, 送出原語, 輸入為欲送出之變數名稱
    let csm = (v) => {
        if (opt.runin === 'nodejs') {
            return `parentPort.postMessage(${v})`
        }
        return `self.postMessage(${v})`
    }

    //ciit, 使用者模組之預設匯出為mdDefault(取自CommonJS模組包裝之module.exports, 不以opt.name或文字比對取得)
    let ciit = ''
    if (opt.type === 'function' && opt.execFunctionByInstance) {
        ciit = `
        r = {
            ${cmain}: mdDefault
        }
        `
    }
    else {
        ciit = `
        r = mdDefault(...input)
        `
    }

    //cthis, 呼叫instance之方法時之this(帳本R13): 工廠回傳之物件、object之方法以所屬物件為this(同obj.method());
    //function每次呼叫新建時instance為合成之{ main }, 不得作為this(同直接呼叫使用者函數, this為undefined)
    let cthis = 'instance'
    if (opt.type === 'function' && opt.execFunctionByInstance) {
        cthis = 'undefined'
    }

    //cmd, 使用者程式碼之module: nodejs之eval worker提供CommonJS之module(含require、id等), 沿用以維持Node之模組語意(如lodash以module.require取util.types, 不改走已棄用之process.binding); 瀏覽器無module才新建
    let cmd = '{ exports: {} }'
    if (opt.runin === 'nodejs') {
        cmd = `(typeof module === 'object' && module !== null) ? module : { exports: {} }`
    }

    //crm, 另綁messageerror: 宿主送來之訊息於worker端反序列化失敗時worker永遠收不到該呼叫, 且無法得知屬於哪個呼叫, 故通知外層整批reject呼叫中之pending以免懸置
    let crm = ''
    if (opt.runin === 'nodejs') {
        crm = `
        parentPort.on('message', recvMessage)
        parentPort.on('messageerror', (err) => {
            sendMessage({ mode: 'messageerror', msg: err }, 'messageerror of worker')
        })
        `
    }
    else {
        crm = `
        self.onmessage = function (e) {
            recvMessage(e.data)
        }
        self.onmessageerror = function () {
            sendMessage({ mode: 'messageerror', msg: 'worker messageerror' }, 'messageerror of worker') //依規範messageerror之事件data為null, 故以固定訊息通知
        }
        `
    }

    //使用者程式碼與inner各在函數作用域(兄弟, 不巢狀), 皆不在腳本頂層(帳本R7): 使用者頂層宣告不與inner名稱或worker全域(self、postMessage等)共用作用域, inner之名稱亦不為使用者程式碼所見;
    //使用者程式碼以CommonJS模組包裝函數執行(同Node之模組包裝), 預設匯出取module.exports(rollup以__esModule標示預設與具名並存者);
    //腳本開頭之'use strict'與使用者程式碼開頭之'use strict'(cjs輸出)使inner與使用者程式碼皆為嚴格模式(同rollup一般輸出); 原本inner之敘述在使用者之'use strict'之前, 該指令失效而整份為非嚴格
    let c = `'use strict'

${crvk}

;(function (${cppa}mdDefault) {

let instance = null
let initFail = null //初始化失敗(工廠函數拋錯等)時之{ err }, 以物件包裝因錯誤值可為任意值; 後續呼叫以其原始錯誤回應
function init(input){

    //init
    let r
    ${ciit}

    //on
    ${evs}

    //save
    instance = r

}

function sendMessage(data, desc) {
    try {
        ${csm('data')}
    }
    catch (err) {
        //data含無法結構化複製之內容(函數、Symbol等)時postMessage同步拋DataCloneError: 不處理則拋於呼叫路徑外, 於nodejs成worker未捕捉錯誤而崩潰(持久與工廠實體從此死亡), 於瀏覽器成未處理rejection而呼叫永久懸置;
        //依訊息類型改送可複製之字串說明(desc為內容之描述), 使呼叫端得到具名原因且worker續可服務; 兜底再失敗即放棄, 不可遞迴
        let msg = ''
        try {
            msg = desc + ' could not be cloned: ' + String((err && err.message) || err)
        }
        catch (e) {}
        let dataSafe = null
        if (data.mode === 'return') {
            dataSafe = {
                mode: 'return',
                id: data.id,
                fun: data.fun,
                state: 'error',
                msg,
            }
        }
        else if (data.mode === 'emit') {
            dataSafe = {
                mode: 'emit',
                evName: 'error',
                msg,
            }
        }
        else {
            dataSafe = {
                mode: data.mode, //messageerror之通知不可略過, 否則外層呼叫中之pending懸置
                msg,
            }
        }
        try {
            ${csm('dataSafe')}
        }
        catch (e) {}
    }
}

async function run(data) {
    // console.log('inner worker run',data)

    //mode
    let mode = data.mode

    //check
    if(mode !== 'init' && mode !== 'call'){
        return
    }

    //init
    if(mode === 'init'){
        
        try{

            //type
            let type = data.type

            //input
            let input = data.input
    
            //instance
            if(type === 'function'){
                init(...input)
            }
            else if(type === 'object'){
                instance = mdDefault
            }

        }
        catch(err){

            //initFail
            initFail = { err }

            //sendMessage
            let res = {
                mode: 'emit',
                evName: 'error',
                msg: err,
            }
            sendMessage(res, 'init error')

        }

    }

    //check
    if(mode === 'call'){
        let state = ''
        let msg = null

        try{

            //check, 初始化失敗時instance為null, 以初始化之原始錯誤回應(同建立失敗之處置), 不得對null取值而得誤導之TypeError
            if (initFail) {
                throw initFail.err
            }

            //fun, 須為函數, 否則以具名訊息拒絕(不得為對undefined取值或呼叫之誤導TypeError)
            let fun = (instance !== null && instance !== undefined) ? instance[data.fun] : undefined
            if (typeof fun !== 'function') {
                throw new Error('function[' + data.fun + '] is not a function in worker')
            }

            //input
            let input = data.input

            //exec, 以await取值: 非async函數回傳非promise時亦可交付, 不得因呼叫.then而失敗; 以Reflect.apply指定this(見cthis)
            msg = await Reflect.apply(fun, ${cthis}, input)
            state = 'success'

        }
        catch(err){
            state = 'error'
            msg = err
        }

        //desc, 回應內容無法結構化複製時兜底說明之描述
        let desc = ''
        if (state === 'success') {
            desc = 'return value of function[' + data.fun + ']'
        }
        else if (initFail) {
            desc = 'init error'
        }
        else {
            desc = 'rejected value of function[' + data.fun + ']'
        }

        //sendMessage
        let res = {
            mode: 'return',
            id: data.id,
            fun: data.fun,
            state,
            msg,
        }
        sendMessage(res, desc)

    }

}

function recvMessage(data) {
    // console.log('inner worker recv:', data)

    //dataRecv
    let dataRecv = data

    //run
    run(dataRecv)

}

${crm}

try{

    //僅以uncaughtExceptionMonitor記錄worker內未捕捉錯誤, 不可註冊uncaughtException與unhandledRejection監聽:
    //於worker內註冊該二監聽會阻止worker依預設終止, 外層收不到error/exit而令pending永久懸置, 殭屍worker並令宿主無法退出;
    //錯誤雖已經error事件傳至外層reject pending, 但無pending且呼叫端未監聽error時(eventemitter3無監聽者時emit不拋錯)此輸出為唯一痕跡, 故保留;
    //本監聽於被包裝程式碼執行之後才安裝, 載入期之錯誤不經此記錄
    process.on('uncaughtExceptionMonitor', (err) => {
        console.error('inner:uncaughtExceptionMonitor', err) //診斷輸出至stderr(同Node未捕捉錯誤之慣例), worker之stdio轉送至宿主, 不得混入宿主stdout之資料流
    })

}
catch(err){}

})(${cppv}(function () {

    //使用者程式碼(cjs), 以CommonJS模組包裝函數執行; 與上方inner之函數為兄弟作用域, 互不可見
    let mdUser = ${cmd}
    ;(function (module, exports) {
${code}
    }).call(mdUser.exports, mdUser, mdUser.exports)

    //預設匯出: rollup以__esModule標示預設與具名並存者, 取其default; 否則module.exports即預設匯出(只有具名匯出者為命名空間物件)
    return (mdUser.exports && mdUser.exports.__esModule && 'default' in mdUser.exports) ? mdUser.exports.default : mdUser.exports

})())

`

    return c
}


function addOuterWebWorkerCode(code, funNames, opt = {}) {

    // //codeShow
    // let codeShow = w.replace(code, '`', '\'')

    //codeB64
    let codeB64 = codeToB64(code)
    // let codeB64 = code

    //cipwt
    let cipwt = ''
    if (opt.runin === 'nodejs') {
        cipwt = `
        import { Worker } from 'worker_threads'
        `
    }
    else {
        cipwt = `
        import { Base64 } from 'js-base64'
        `
    }

    //cb642str
    let cb642str = ''
    if (opt.runin === 'nodejs') {
        cb642str = `
        //return b64
        return Buffer.from(b64, 'base64').toString('utf8') //Nodejs端使用Buffer解碼 
        `
    }
    else {
        cb642str = `
        //return b64
        return Base64.decode(b64) //瀏覽器端使用Base64解碼 
        // return window.atob(b64) //瀏覽器端執行使用 atob 或 decodeURIComponent(atob()) 或 unescape(decodeURIComponent(atob('ooxx'))) 無法解Buffer轉出的b64, 因這只能解由瀏覽器對應的函數產生b64
        `
    }

    //modify funNames for execFunctionByInstance
    if (opt.type === 'function' && opt.execFunctionByInstance) {
        funNames = [cmain]
    }

    //cfns, funNames以JSON陣列插入, 各名稱只作為字串鍵使用, 不宣告為具名函數、不拼接為識別子(使用者可控之名稱不得成為膠水碼之識別子, 帳本R11)
    let cfns = JSON.stringify(funNames)

    //cnw
    let cnw = ''
    if (opt.runin === 'nodejs') {
        cnw = `
        return new Worker(code, { eval: true })
        `
    }
    else {
        cnw = `
        let blob = new Blob([code]) //blob for Chrome 8+, Firefox 6+, Safari 6.0+, Opera 15+
        let URL = window.URL || window.webkitURL
        urlBlob = URL.createObjectURL(blob)
        return new Worker(urlBlob)
        `
    }

    //curl, worker程式碼之blob URL之釋放: 瀏覽器端由inner於載入後自行revoke, 未載入即中止、載入失敗、建立失敗時由此revoke(重複revoke為no-op), 不revoke則長時運行之頁面隨呼叫次數累積
    let curl = ''
    if (opt.runin === 'nodejs') {
        curl = `
        function revokeUrlBlob() {
            //nodejs以eval字串建立worker, 無blob URL須revoke
        }
        `
    }
    else {
        curl = `
        let urlBlob = null
        function revokeUrlBlob() {
            if (urlBlob) {
                try {
                    let URL = window.URL || window.webkitURL
                    URL.revokeObjectURL(urlBlob)
                }
                catch (err) {}
                urlBlob = null
            }
        }
        `
    }

    //bWaitEnd, 每次呼叫新建worker之nodejs產物, 失敗時等該worker結束才落定(帳本R42): 立即失敗之呼叫(如引數無法複製)快於worker結束, 不等則逐次await之呼叫端仍會累積未結束之worker; 瀏覽器之Worker.terminate無從得知何時結束, 不在此限
    let bWaitEnd = opt.runin === 'nodejs' && (opt.type === 'function' ? opt.execFunctionByInstance : opt.execObjectFunsByInstance)

    //cDefEnd、cRetEnd, terminate內回傳結束時機之程式碼, 供genCallOnce等worker結束(此類產物之nww不對外); 其餘產物之terminate無回傳值
    let cDefEnd = bWaitEnd ? 'let pmEnd = ' : ''
    let cRetEnd = bWaitEnd ? '\n                return pmEnd' : ''

    //genCallOnce, 產生「新建worker、執行其函數、中止worker」之程式碼, call為執行之運算式
    let genCallOnce = (call) => {
        if (bWaitEnd) {
            return `
                let input = [...arguments]
                let nww = wrapWorker()
                let r
                try {
                    r = await ${call}
                }
                catch (err) {
                    await nww.terminate() //失敗時等worker結束才落定
                    throw err
                }
                nww.terminate() //每次執行完不論成功失敗都要中止worker
                return r
            `
        }
        return `
                let input = [...arguments]
                let nww = wrapWorker()
                let r = await ${call}
                    .finally(() => {
                        nww.terminate() //每次執行完不論成功失敗都要中止worker
                    })
                return r
        `
    }

    //cwt
    let cwt = ''
    if (opt.type === 'function') {
        if (opt.execFunctionByInstance) {
            cwt = `
            ww = async function (){
                ${genCallOnce('nww.main(...input) //nww.main需跟cmain一致')}
            }
            `
        }
        else {
            cwt = `
            ww = wrapWorker
            `
        }
    }
    else {
        if (opt.execObjectFunsByInstance) {
            cwt = `
            ww = evem()
            for (let funName of ${cfns}) {
                ww[funName] = async function () {
                    ${genCallOnce('nww[funName](...input)')}
                }
            }
            `
        }
        else {
            cwt = `
            ww = wrapWorker()
            `
        }
    }

    //cee, worker之error屬致命錯誤, 用emitFatal標記死亡並整批reject pending
    let cee = ''
    if (opt.runin === 'nodejs') {
        cee = `
        wk.on('error', emitFatal)
        `
    }
    else {
        cee = `
        wk.onerror = function (e) {
            emitFatal(e)
            //瀏覽器worker內之未捕捉錯誤不會使worker結束(nodejs則自行結束), 已標記死亡須主動中止以釋放執行緒;
            //不清空wk, 使其後使用者之terminate照常(wk已清空時terminate會發error事件)
            if (wk) {
                wk.terminate()
            }
        }
        `
    }

    //cte
    let cte = ''
    if (opt.runin === 'nodejs') {
        cte = `
        wk.on('exit', (code) => {
            //worker停止(崩潰後exit code 1, 或worker內process.exit之任意code): 凡非由terminate()主動中止一律視為異常,
            //標記死亡並整批reject pending; 崩潰時error事件先行已標記死亡, 此處emitFatal因bDead為true而不重複發送
            if (!bTerminated) {
                emitFatal('worker exit, code['+code+']')
            }
        })
        wk.on('messageerror', (err) => {
            //worker回傳之訊息於宿主端反序列化失敗: 無法得知屬於哪個呼叫, 整批reject呼叫中之pending以免懸置(代價為同時進行中之其他呼叫一併reject, 其後到之回傳因監聽已移除而略過); worker仍可服務故不標死亡;
            //註: MessagePort依序遞送且messageerror就地觸發, 精確歸屬可依序號達成, 因罕見且成熟產品(piscina、workerpool)皆未處理messageerror而不實作
            emitError(err)
        })
        `
    }
    else {
        cte = `
        wk.onmessageerror  = function () {
            //同nodejs之messageerror處置; 依規範messageerror之事件data為null, 故以固定訊息reject
            emitError('worker messageerror')
        }
        `
    }

    //crm
    let crm = ''
    if (opt.runin === 'nodejs') {
        crm = `
        wk.on('message', recvMessage)
        `
    }
    else {
        crm = `
        wk.onmessage = function (e) {
            recvMessage(e.data)
        }
        `
    }

    let c = `
${cipwt}
import EventEmitter from 'eventemitter3'

let evEmit = ${codeEvEmit}

function isWindow() {
    return typeof window !== 'undefined' && typeof window.document !== 'undefined'
}

//ww
let ww

function protectShell() {

    //cEnv
    let cEnv = isWindow()?'browser':'nodejs'
    
    //check, 後續會有Nodejs或瀏覽器依賴的API例如window.atob或Buffer, 於import階段時就先行偵測跳出
    if(cEnv !== '${opt.runin}'){
        return null
    }

    function evem() {
        return new EventEmitter()
    }

    function genPm() {
        let resolve
        let reject
        let p = new Promise(function() {
            resolve = arguments[0]
            reject = arguments[1]
        })
        p.resolve = resolve
        p.reject = reject
        return p
    }

    function genID(len = 10) {
        let uuid = []
        let chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split('')
        let radix = chars.length
        for (let i = 0; i < len; i++) uuid[i] = chars[0 | Math.random() * radix]
        let r = uuid.join('')
        return r
    }

    function b642str(b64) {
        ${cb642str}
    }

    //codeShow

    //codeB64, 此處需提供worker執行程式碼, 因有特殊符號轉譯困難, 故需先轉base64再使用
    let codeB64 = \`${codeB64}\`

    //code
    let code = b642str(codeB64)

    function wrapWorker() {

        //evem, ev為回傳之對外物件(事件與呼叫函數); emitEv, 內部發送事件之唯一出口, 經wsemi之evEmit逐一派發:
        //某監聽者拋錯不中斷其餘監聽者, 亦不成為宿主之uncaughtException(原生emit於worker之message回呼內外拋); 其錯誤改交error監聽者({ fun: 'listener', name, msg, args }), 無error監聽者時以console.error只印安全摘要(帳本R34)
        let ev = evem()
        function emitEv(name, msg) {
            evEmit(ev, name, [msg], { tag: 'w-package-tools worker' })
        }

        //pendings, 呼叫中promise登記表(以呼叫id為鍵, 由recvMessage依回傳之id settle; 內部協定不經對外之ev); bDead, worker已死標記(死後呼叫立即reject); errDead, 死後呼叫之reject原因; bTerminated, 由terminate()主動中止標記(exit事件不視為異常)
        let pendings = {}
        let bDead = false
        let errDead = 'worker is dead'
        let bTerminated = false

        function rejectPendings(err) {
            //整批reject呼叫中之pending, 為pending異常清理之單一擁有者: pending promise之settle僅靠worker回傳return訊息, worker崩潰或被中止即永無回音
            for (let id in pendings) {
                let pm = pendings[id]
                delete pendings[id]
                pm.reject(err)
            }
        }

        function emitError(err) {
            //先整批reject pending, 錯誤發生時呼叫端不得永久懸置
            rejectPendings(err)
            emitEv('error', err)
        }

        ${curl}

        function emitFatal(err) {
            //致命錯誤: worker已無法再服務(崩潰,異常退出,建立失敗), 標記死亡使後續呼叫立即reject; 已標記則不重複發送
            if (bDead) {
                return
            }
            bDead = true
            emitError(err)
            revokeUrlBlob() //載入失敗或建立失敗時worker未及自行revoke
        }

        function genWorker(code) {

            //new Worker
            try {
                ${cnw}
            }
            catch (err) {
                errDead = err //保存建立失敗之原始錯誤(如瀏覽器CSP阻擋)供後續呼叫reject: 此時ev尚未回傳, emit之error無人能監聽而遺失
                emitFatal(err)
            }

        }

        //genWorker
        let wk = genWorker(code)

        //check, 於瀏覽器端可能會遭遇IE11安全性問題, 或被CSP的worker-src或script-src設定阻擋
        //建立失敗時不回傳null而照常回傳ev: 後續呼叫以原始錯誤reject, 而非由呼叫端對null取值得到誤導之TypeError
        if (!wk && !bDead) {
            errDead = 'invalid worker'
            emitFatal(errDead)
        }

        function terminate() {
            if (wk) {
                bTerminated = true //先標記再中止, 使exit事件不被視為異常
                if (!bDead) {
                    bDead = true //中止後之新呼叫立即reject, 不得因worker已釋放而同步拋錯
                    errDead = 'worker has been terminated'
                }
                ${cDefEnd}wk.terminate()
                wk = undefined
                revokeUrlBlob() //未載入即中止時worker未及自行revoke(如引數無法複製而立即中止)
                rejectPendings('worker has been terminated') //呼叫中之pending一併reject: 主動中止後worker不再回應, 不reject即永久懸置; 屬預期操作故不emit error${cRetEnd}
            }
            else {
                emitError('worker has been terminated')
            }
        }

        function init(){

            //dataSend
            let dataSend = {
                mode:'init',
                type:'${opt.type}',
                input: [...arguments], //若直接用arguments會無法轉譯
            }

            //postMessage, 初始化引數無法結構化複製時postMessage同步拋錯: 先中止已建之worker(否則遺留而撐住宿主)再原樣拋出, 維持工廠函數(同步回傳之API)以同步拋錯回報之既有契約
            try {
                wk.postMessage(dataSend)
            }
            catch (err) {
                terminate()
                throw err
            }

        }

        //genCaller, 產生呼叫worker內方法之函數: 以funName為字串鍵掛到ev, 不以funName宣告具名函數, 與outer之內部函數(init、terminate、recvMessage、genPm等)不共用名稱(帳本R11)
        function genCaller(funName) {
            return function () {

                //pm
                let pm = genPm()

                //check, worker已死(崩潰、異常退出、主動中止或建立失敗)後之呼叫立即reject(原因見errDead), 不得懸置或因worker已釋放而同步拋錯
                if (bDead) {
                    pm.reject(errDead)
                    return pm
                }

                //id
                let id = genID()

                //dataSend
                let dataSend = {
                    mode: 'call',
                    id,
                    fun: funName,
                    input: [...arguments], //若直接用arguments會無法轉譯
                }

                //postMessage, 引數無法結構化複製時postMessage同步拋DataCloneError: 改以reject回報(回傳promise之API不得同步拋錯, 否則每次呼叫新建模式之finally未接上而worker遺留);
                //須送出成功才登記pending, 否則殘留之pending日後於terminate或worker崩潰時被整批reject而無人處理(宿主未處理rejection, nodejs預設即exit 1); postMessage為非同步送達, 同tick內登記無競態
                try {
                    wk.postMessage(dataSend)
                }
                catch (err) {
                    pm.reject(err)
                    return pm
                }

                //pendings, 登記pending promise, 由recvMessage依id settle, worker崩潰或異常退出時由rejectPendings整批reject
                pendings[id] = pm

                return pm
            }
        }

        function recvMessage(data) {
            // console.log('outer worker recv:', data)

            //dataRecv
            let dataRecv = data

            //mode, worker內使用者程式碼自行送出之非協定訊息(含null)一律略過, 不得於宿主拋錯
            let mode = dataRecv && dataRecv.mode

            //check
            if(mode !== 'emit' && mode !== 'return' && mode !== 'messageerror'){
                return
            }

            //emit
            if(mode === 'emit'){

                //emit
                emitEv(dataRecv.evName, dataRecv.msg)

            }

            //return, 依id取出登記之pending並settle(正常settle之唯一處, 異常清理在rejectPendings); 已被整批reject者略過
            if(mode === 'return'){

                //pm
                let pm = pendings[dataRecv.id]
                if (pm) {
                    delete pendings[dataRecv.id]
                    if (dataRecv.state === 'success') {
                        pm.resolve(dataRecv.msg)
                    }
                    else {
                        pm.reject(dataRecv.msg)
                    }
                }

            }

            //messageerror, worker端收不到(反序列化失敗)宿主送去之訊息: 無法得知屬於哪個呼叫, 整批reject呼叫中之pending以免懸置; worker仍可服務故不標死亡
            if(mode === 'messageerror'){
                emitError(dataRecv.msg)
            }

        }
        
        //建立成功才綁定事件與初始化(建立失敗時wk為undefined, 已標記死亡)
        if (wk) {

            //bind recvMessage
            ${crm}

            //bind emitFatal
            ${cee}

            //bind emitFatal(nodejs exit)或emitError(browser messageerror) for special condition
            ${cte}

            //init
            init([...arguments]) //若直接用arguments會無法轉譯

        }

        //呼叫函數以字串鍵掛載(funNames之保留名已於建置時排除, 不覆寫ev之對外介面)
        for (let funName of ${cfns}) {
            ev[funName] = genCaller(funName)
        }
        ev.terminate = terminate
        return ev
    }

    //set ww
    ${cwt}

}
protectShell()

//outer層運行於引用產物之宿主程序, 刻意不註冊任何process監聽(含uncaughtExceptionMonitor):
//每支產物各註冊一次(runin為both者含兩個outer而註冊兩次), 只會把與本函式庫無關之宿主錯誤重印至stdout, 數量多時並觸發MaxListenersExceededWarning;
//宿主未捕捉錯誤之處置屬宿主(預設由Node印出並終止); worker之致命error與非主動exit已由wrapWorker之emitFatal整批reject pending;
//曾註冊吞噬型uncaughtException與unhandledRejection(只印不終止, 劫持宿主錯誤語意), 其後僅留uncaughtExceptionMonitor, 皆已移除, 勿再加回

export default ww

`

    return c
}


/**
 * 使用rollup轉譯檔案，並封裝至前端web worker內或後端nodejs worker內
 *
 * 原始碼之預設匯出(type='function'時須有；type='object'時取預設匯出，無預設匯出則以具名匯出之命名空間為物件)以CommonJS模組包裝執行後取得，與worker之內部程式碼互不可見，worker內為嚴格模式；
 * 呼叫type='object'與工廠回傳物件之方法時以該物件為this，type='function'且execFunctionByInstance=true時this為undefined。
 * 設計限制：worker內之程式碼若自行註冊process之uncaughtException，或瀏覽器error事件呼叫preventDefault，錯誤不會使worker結束，呼叫將懸置；
 * 瀏覽器worker內以self.close()自行結束時外層無從得知，呼叫將懸置(nodejs之process.exit則以worker exit拒絕)。
 * 每次呼叫新建worker者(execFunctionByInstance、execObjectFunsByInstance為true)於nodejs執行失敗時，待該次之worker結束後才拒絕，拒絕值為原錯誤；成功時不等待。
 * 建置期檢查：原始碼(含相依)不可使用import.meta.url(inner以eval或blob執行而無模組位置；只判斷存在之守衛不在此限)；runin為browser時inner不得引用外部模組(含Node內建模組與列於external者，瀏覽器worker內無require)；其餘同rollupFile。皆於建置即reject且不產出。
 *
 * @param {Object} opt 輸入設定物件
 * @param {String} opt.name 輸入模組名稱字串，將來會掛於winodw下或於node引入使用
 * @param {String} [opt.type='object'] 輸入模組類型字串，可選'function'、'object'。若使用'function'，於初始化後可呼叫terminate銷毀；若使用'object'，預設execObjectFunsByInstance為true，執行完指定函數後亦自動銷毀，若改execObjectFunsByInstance為false，就一樣得於初始化後呼叫terminate銷毀。回傳函數或物件。轉譯後會掛載模組名稱至window下，若type使用'function'時則window['模組名稱']為函數，得自己初始化才能呼叫其內函數或監聽事件；若type使用'object'時則window['模組名稱']為物件，可直接呼叫其內函數預設'object'
 * @param {Boolean} [opt.execFunctionByInstance=true] 輸入若模組類型為物件type='function'時，是否將function視為使用獨立實體執行並自動銷毀實體布林值，例如原模組就是一個運算函數，不需要回傳eventemmitter監聽事件，預設true
 * @param {Boolean} [opt.execObjectFunsByInstance=true] 輸入若模組類型為物件type='object'時，各函式是否使用獨立實體執行布林值，例如使用到stream的各函式會因共用同一個實體導致降速，故各函數需自動有各自實體，預設true
 * @param {Array} [opt.funNames=[]] 輸入模組可被呼叫的函數名稱陣列，各名稱須為非空字串，且不得為回傳物件之介面名稱(EventEmitter之方法與欄位如emit、on、once、off、terminate、__proto__等)，否則建置時reject，預設[]
 * @param {Array} [opt.evNames=[]] 輸入模組可監聽的事件名稱陣列，只支援type='function'且execFunctionByInstance=false(工廠，由工廠回傳物件之on轉送事件)，其餘模式給予即建置時reject，預設[]
 * @param {String} opt.fpSrc 輸入原始碼檔案位置字串
 * @param {Boolean} [opt.bReturnCode=false] 輸入是否回傳轉譯後程式碼而不輸出布林值，設定為true時則fpTar失效，預設false
 * @param {String} opt.fpTar 輸入轉譯完程式碼檔案儲存位置字串
 * @param {String} [opt.nameDistType=''] 輸入轉譯檔案名稱格式字串，可選'kebabCase'，預設''
 * @param {Function} [opt.hookNameDist=null]  輸入強制指定轉譯檔案名稱函數，預設null，會複寫nameDistType之處理結果
 * @param {String} [opt.formatOut='es'] 輸入欲轉譯成js格式字串，可選'umd'、'iife'、'es'，其中'iife'僅支援runin為'browser'，預設'es'
 * @param {String} [opt.targets=null] 輸入轉譯等級字串，可選'new'、'old'，給予時worker內外層皆依此值轉譯；未給時worker內之使用者程式碼以'new'、外層以'old'轉譯，預設null
 * @param {String} [opt.runin='browser'] 輸入執行環境字串，可選'nodejs'、'browser'，預設'browser'
 * @param {Boolean} [opt.bNodePolyfill=false] 輸入轉譯是否自動加入Nodejs polyfill布林值，主要把Nodejs語法(例如fs)轉為瀏覽器端語法，限制(stream為舊版介面、自己之原始碼直接使用之process等全域須匯入)見rollupFile，預設false
 * @param {Boolean} [opt.bMinify=true] 輸入轉譯檔案是否進行壓縮布林值，預設true
 * @param {Boolean} [opt.keepFnames=false] 輸入當轉譯檔案需壓縮時，是否保留函數名稱布林值，預設false
 * @param {Array} [opt.mangleReserved=[]] 輸入當轉譯檔案需壓縮時，需保留函數名稱或變數名稱陣列，預設[]
 * @param {Array} [opt.mainFields=null] 輸入取用套件內環境入口時，可強制給予循序入口陣列，各入口可選'browser'、'module'、'main'，給予null則代表用rollup內建，預設null
 * @param {Object} [opt.globals={}] 輸入指定內外模組的關聯性物件，預設{}
 * @param {Array} [opt.external=[]] 輸入指定內部模組需引用外部模組陣列(字串以全名比對，深層子路徑須另列全名或改給RegExp)，未列入且無法解析之裸引用(Node內建模組除外)建置即失敗，預設[]
 * @param {Boolean} [opt.bLog=true] 輸入是否顯示預設log布林值，預設true
 */
async function rollupWorkerCore(opt = {}) {
    return rollupWorkerCoreAt(opt)
}


//rollupWorkerCoreAt, 內部用(非公開API): 同rollupWorkerCore, 另收internal: { cwd: 公開入口進入時之工作目錄, 未給為呼叫當下者 }(帳本R38), 供rollupWorker於await之後呼叫; 給cwd者之opt.fpSrc須為絕對路徑
async function rollupWorkerCoreAt(opt, internal = {}) {
    let cwd = internal.cwd ?? process.cwd()
    let rpOpt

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

    //type
    let type = _.get(opt, 'type', null)
    if (type !== 'function' && type !== 'object') {
        type = 'object'
    }

    //execFunctionByInstance
    let execFunctionByInstance = _.get(opt, 'execFunctionByInstance', null)
    if (!w.isbol(execFunctionByInstance)) {
        execFunctionByInstance = true
    }

    //execObjectFunsByInstance
    let execObjectFunsByInstance = _.get(opt, 'execObjectFunsByInstance', null)
    if (!w.isbol(execObjectFunsByInstance)) {
        execObjectFunsByInstance = true
    }

    //funNames
    let funNames = _.get(opt, 'funNames', null)
    if (!w.isearr(funNames)) {
        if (type === 'function' && execFunctionByInstance) {
            funNames = []
        }
        else {
            return rejectWpt('WPT_INVALID_FUNNAMES', 'invalid opt.funNames: must be a non-empty array of non-empty strings')
        }
    }

    //check funNames, function每次呼叫新建時outer只用內部之main, 其餘模式之funNames為回傳物件之呼叫函數: 須為非空字串, 且不得為回傳物件之介面名稱(結構上無法共存, 帳本R11、R12)
    if (!(type === 'function' && execFunctionByInstance)) {
        for (let i = 0; i < funNames.length; i++) {
            if (!w.isestr(funNames[i])) {
                return rejectWpt('WPT_INVALID_FUNNAMES', `invalid opt.funNames[${i}]: must be a non-empty string`)
            }
            if (funNamesReserved.includes(funNames[i])) {
                return rejectWpt('WPT_FUNNAMES_RESERVED', `invalid opt.funNames[${i}]: must not be a name reserved by the returned object(EventEmitter): ${_.join(funNamesReserved, ', ')}`)
            }
        }
    }

    //evNames, 可不給予監聽事件
    let evNames = _.get(opt, 'evNames', null)
    if (!w.isarr(evNames)) {
        evNames = []
    }

    //check evNames, 事件由工廠回傳物件之on轉送, 只支援type為function且execFunctionByInstance為false; 其餘模式之evNames無作用或使每次呼叫失敗, 於建置時reject(帳本R12)
    if (_.size(evNames) > 0) {
        if (!(type === 'function' && !execFunctionByInstance)) {
            return rejectWpt('WPT_EVNAMES_UNSUPPORTED', `opt.evNames only supports type[function] with execFunctionByInstance[false], but type is [${type}] and execFunctionByInstance is [${execFunctionByInstance}]`)
        }
        for (let i = 0; i < evNames.length; i++) {
            if (!w.isestr(evNames[i])) {
                return rejectWpt('WPT_INVALID_EVNAMES', `invalid opt.evNames[${i}]: must be a non-empty string`)
            }
        }
    }

    //fpSrc
    let fpSrc = _.get(opt, 'fpSrc', null)
    if (!w.fsIsFile(fpSrc)) {
        return rejectWpt('WPT_INVALID_FPSRC', 'invalid opt.fpSrc: must be an existing file')
    }
    fpSrc = path.resolve(cwd, fpSrc)

    //fn
    let fn = w.getFileName(fpSrc)

    //bReturnCode
    let bReturnCode = _.get(opt, 'bReturnCode', null)
    if (!w.isbol(bReturnCode)) {
        bReturnCode = false
    }

    //fpTar
    let fpTar = _.get(opt, 'fpTar', null)
    if (!bReturnCode && !isPathStr(fpTar)) {
        return rejectWpt('WPT_INVALID_FPTAR', msgOptPath('fpTar'))
    }
    if (!bReturnCode) {
        fpTar = path.resolve(cwd, fpTar)
    }

    //nameDistType
    let nameDistType = _.get(opt, 'nameDistType', null)

    //nameDist
    let nameDist = name
    if (nameDistType === 'kebabCase') {
        nameDist = _.kebabCase(name)
    }

    //hookNameDist
    let hookNameDist = _.get(opt, 'hookNameDist', null)
    if (_.isFunction(hookNameDist)) {
        nameDist = hookNameDist(nameDist, name, fn)
    }

    //formatOut, umd可支援nodejs或為瀏覽器端直接使用, es為供vue-cli或webpack使用
    let formatOut = _.get(opt, 'formatOut', null)
    if (!formatOut) {
        formatOut = 'es'
    }

    //targets, 給'new'或'old'即worker內外各層依值; 未給時inner(使用者程式碼)以'new'、outer以'old'轉譯, 與既有產物相同(原以isbol檢查字串而給值無效)
    //inner預設new: 於瀏覽器端，因程式碼用字串+blob方式作為web worker初始化之方式, 無法支援ie11(會需要改安全性)只好放棄, 且若被CSP檔那只能由伺服器改設定, 故直接改用最新語法new打包
    let targets = _.get(opt, 'targets', null)
    let targetsInner = 'new'
    let targetsOuter = 'old'
    if (targets === 'new' || targets === 'old') {
        targetsInner = targets
        targetsOuter = targets
    }

    //runin
    let runin = _.get(opt, 'runin', null)
    if (runin !== 'nodejs' && runin !== 'browser') {
        if (runin !== null) {
            console.log(`invalid runin[${runin}], set to 'browser'`) //未給即用預設browser, 給了非法值才提示
        }
        runin = 'browser'
    }

    //check, iife以全域識別子傳入external模組, nodejs版outer引用之worker_threads於任何環境皆非全域變數, 產物會建置成功而載入即拋ReferenceError, 故iife僅支援runin為browser
    if (formatOut === 'iife' && runin !== 'browser') {
        return rejectWpt('WPT_IIFE_RUNIN', `formatOut[iife] only supports runin[browser], but runin is [${runin}]`)
    }

    //bNodePolyfill
    let bNodePolyfill = _.get(opt, 'bNodePolyfill', null)
    if (!w.isbol(bNodePolyfill)) {
        bNodePolyfill = false
    }

    //bMinify
    let bMinify = _.get(opt, 'bMinify', null)
    if (!w.isbol(bMinify)) {
        bMinify = true
    }

    //keepFnames
    let keepFnames = _.get(opt, 'keepFnames', null)
    if (!w.isbol(keepFnames)) {
        keepFnames = false
    }

    //mangleReserved
    let mangleReserved = _.get(opt, 'mangleReserved', null)
    if (!w.isarr(mangleReserved)) {
        mangleReserved = []
    }

    //mainFields
    let mainFields = _.get(opt, 'mainFields', null)
    if (!w.isearr(mainFields)) {
        mainFields = null
    }

    //globals, 提供字串需解析成物件, 指定內外模組的關聯性，左邊key為內部使用之模組名稱，右邊value為外部提供之模組名稱
    let globals = _.get(opt, 'globals', null)
    if (!w.isobj(globals)) {
        globals = {}
    }

    //external, 提供字串需解析成陣列, 指定哪些內部模組需引用外部模組
    let external = _.get(opt, 'external', null)
    if (!w.isarr(external)) {
        external = []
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

    //rollupFile, 預處理, 把code內的關聯都打包出來, 故需用es, 程式碼之後還會轉譯故targets使用new, 此處要用rollupFile對原檔案打包, 才能正確引入相關模組與套件
    rpOpt = {
        //不沿用設定
        // name, //打包成cjs不需要name
        fpSrc,
        // fdTar: '', //沒給代表回傳程式碼
        format: 'cjs', //rollupFile須使用format
        targets: targetsInner,
        bSourcemap: false, //預設值為true得關閉
        bBanner: false,
        runin,
        bNodePolyfill,
        bMinify,
        keepFnames,
        mangleReserved, //inner以module.exports取預設匯出, 不再需保留name之名稱
        mainFields,
        globals: {},
        external: [],
        bLog: false,
    }
    if (runin === 'nodejs') {
        rpOpt.globals = { //需指定剔除Nodejs的inner的worker的引用
            'worker_threads': 'worker_threads',
        }
        rpOpt.external = [
            'worker_threads',
        ]
    }
    rpOpt.globals = {
        ...rpOpt.globals,
        ...globals,
    }
    rpOpt.external = [
        ...rpOpt.external,
        ...external,
    ]
    let rFile = await rollupFileCore(rpOpt, { workerInner: runin, cwd }) //inner之建置期檢查(import.meta.url、瀏覽器inner之外部引用與require)於rollupFileCore內以RollupError拋出(帳本R16③、R17③)
    let codeTransOri = rFile.code
    // fs.writeFileSync(`./z-1-node[${runin}]-1-codeTransOri.js`, codeTransOri, 'utf8')

    //check, 建置期檢查匯出(以rollup之chunk.exports判定, 非文字比對): type為function須有預設匯出, object須有預設或具名匯出; 不通過即reject, 不產出執行期才以誤導訊息失敗之產物(帳本R12)
    let exportsUser = _.isArray(rFile.exports) ? rFile.exports : []
    if (type === 'function' && !exportsUser.includes('default')) {
        return rejectWpt('WPT_NO_DEFAULT_EXPORT', `module[${fn}] has no default export, type[function] requires a default export, exports[${_.join(exportsUser, ', ')}]`)
    }
    if (type === 'object' && _.size(exportsUser) === 0) {
        return rejectWpt('WPT_NO_EXPORT', `module[${fn}] has no export, type[object] requires a default export or named exports`)
    }

    //addInnerWebWorkerCode, 使用者程式碼原樣嵌入(以CommonJS模組包裝函數執行, 不以文字比對清除匯出敘述)
    let codeTransAdd = addInnerWebWorkerCode(codeTransOri, evNames, { runin, type, execFunctionByInstance, execObjectFunsByInstance })
    // fs.writeFileSync(`./z-1-node[${runin}]-3-codeTransAdd.js`, codeTransAdd, 'utf8')

    //check, inner以base64內嵌於產物而不經rollup解析: 建置期以vm.Script只編譯不執行, 語法錯誤即reject, 不產出載入即壞之產物(帳本R12)
    try {
        new vm.Script(codeTransAdd, { filename: `inner of ${fn}` }) // eslint-disable-line no-new
    }
    catch (err) {
        return rejectWpt('WPT_INNER_SYNTAX', `inner of worker[${fn}] has syntax error: ${err.message}`)
    }

    //addOuterWebWorkerCode
    let codeMerge = addOuterWebWorkerCode(codeTransAdd, funNames, { runin, type, execFunctionByInstance, execObjectFunsByInstance })
    // fs.writeFileSync(`./z-1-node[${runin}]-4-codeMerge.js`, codeMerge, 'utf8')

    //rollupCode, 轉譯合併內外worker的程式碼
    rpOpt = {
        //不沿用設定
        name: nameDist,
        formatOut, //rollupCode使用formatIn(可不給)與formatOut
        targets: targetsOuter,
        bSourcemap: false, //rollupCode不提供sourcemap
        bBanner: false, //rollupCode不提供banner
        runin,
        bNodePolyfill: false, //outer不需使用node polyfill
        bMinify,
        keepFnames,
        mangleReserved,
        mainFields: null, //outer不需使用mainFields
        globals: {},
        external: [],
        bLog: false,
    }
    if (runin === 'nodejs') {
        rpOpt.globals = { //需指定剔除Nodejs的inner的worker的引用
            'worker_threads': 'worker_threads',
        }
        rpOpt.external = [
            'worker_threads',
        ]
    }
    rpOpt.globals = {
        ...rpOpt.globals,
        ...globals,
    }
    rpOpt.external = [
        ...rpOpt.external,
        ...external,
    ]
    let codeRes = await rollupCodeAt(codeMerge, rpOpt, { cwd })
    // fs.writeFileSync(`./z-1-node[${runin}]-5-codeRes.js`, codeRes, 'utf8')

    if (bReturnCode) {
        return codeRes
    }

    //writeFileSync
    fs.writeFileSync(fpTar, codeRes, 'utf8')

    //console
    if (bLog) {
        console.log('\x1b[32m%s\x1b[0m', 'output: ' + w.getFileName(fpTar))
    }

}


export { rollupWorkerCoreAt }
export default rollupWorkerCore
