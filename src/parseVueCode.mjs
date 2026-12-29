import _ from 'lodash-es'
import vueParser from 'vue-eslint-parser'
import w from './wsemip.umd.js'
import { wptError } from './wptCommon.mjs'


function getBlock(ss, m1, m2) {
    let rs = []
    for (let i = 0; i < ss.length; i++) {
        let s = ss[i]
        if (w.strleft(s, _.size(m1)) === m1) {
            let t = s.substring(s.indexOf(m1) + m1.length, s.length)
            rs.push(t)
            continue
        }
        if (rs.length > 0) {
            if (w.strleft(s, _.size(m2)) === m2) {
                rs.push(m2)
                break
            }
            rs.push(s)
        }
    }
    return rs.join('\r\n')
}


function parseVueCode(h) {
    let m1
    let m2

    //強制正規化為CRLF, 因內部是用split('\r\n')切行, 若原檔為LF則整份被視為單行,
    //導致tmp與data,mounted,computed,methods全部解析為空, 且因正則有用[\s\S]跨行而不拋錯, 靜默產出空殼範例頁
    //先轉LF再轉CRLF, 避免直接轉換使原有CRLF變成'\r\r\n'
    h = h.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')

    //ss
    let ss = h.split('\r\n')

    //tmp, 最外層之<template>區塊(內層可另有<template>), 以解析器取其範圍: 以字樣比對者會取到其後<script>、註解內之</template>字樣; parser為false即不解析<script>, 其語法不影響
    let tb = vueParser.parse(h, { parser: false }).templateBody
    if (!tb || !tb.endTag || h.slice(...tb.startTag.range) !== '<template>') {
        throw wptError('WPT_NO_TEMPLATE', 'invalid h: need a <template> block whose start tag is exactly <template>')
    }
    let tmp = h.slice(...tb.range)
    let s = tmp.split('\r\n')
    s = _.drop(s, 2)
    s = _.dropRight(s, 2)
    tmp = s.join('\r\n')
    //console.log('tmp', tmp)

    //data
    m1 = '    data: function() {'
    m2 = '    }'
    let data = getBlock(ss, m1, m2)
    if (!data) {
        data = 'function() { return {} }'
    }
    else {
        data = 'function() {' + data
        if (w.strright(data, 1) === ',') {
            data = w.strdelright(data, 1)
        }
    }
    // console.log('data', data)

    //mounted
    m1 = '    mounted: function() {'
    m2 = '    }'
    let mounted = getBlock(ss, m1, m2)
    if (!mounted) {
        mounted = 'function() { return {} }'
    }
    else {
        mounted = 'function() {' + mounted
        if (w.strright(mounted, 1) === ',') {
            mounted = w.strdelright(mounted, 1)
        }
    }
    // console.log('mounted', mounted)

    //computed
    m1 = '    computed:'
    m2 = '    }'
    let computed = getBlock(ss, m1, m2)
    if (!computed) {
        computed = '{}'
    }
    else {
        if (w.strright(computed, 1) === ',') {
            computed = w.strdelright(computed, 1)
        }
    }
    // console.log('computed', computed)

    //methods
    m1 = '    methods:'
    m2 = '    }'
    let methods = getBlock(ss, m1, m2)
    if (!methods) {
        methods = '{}'
    }
    else {
        if (w.strright(methods, 1) === ',') {
            methods = w.strdelright(methods, 1)
        }
    }
    // console.log('methods', methods)

    return { tmp, data, mounted, computed, methods, }
}


export default parseVueCode
