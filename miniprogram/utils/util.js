// 「唯读书与身体不可辜负」公共常量与工具：与单文件 HTML 版逐函数对齐，存储键与导出 JSON 格式跨端兼容
const UNITS = ['盒', '瓶', '板', '支', '袋', '罐', '粒'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;
const DEFAULT_LOCATIONS = ['卧室', '书架上层', '书架中层', '书架下层', '办公室'];
const CATEGORIES = ['文学小说', '人文社科', '历史传记', '经济管理', '科技科普', '艺术设计', '生活育儿', '教育学习', '童书绘本', '其他'];
const STATUS_MAP = { unread: { text: '未读', tone: 'gray' }, reading: { text: '在读', tone: 'orange' }, read: { text: '已读', tone: 'green' } };
const STATUS_ORDER = ['unread', 'reading', 'read'];
const STATUS_TEXTS = ['未读', '在读', '已读'];

const ISBN_PROXY = 'https://wbapp-8k14zmnokdf63gu9r2rfh7.app.workbuddy.host/lookup?isbn=';
const ISBN_PROXY_SHARECODE = '5K2RNV2W35';
const DRUGDB_HOST = 'https://v1.apizero.cn';

const KEYS = { books: 'dushu_books', locations: 'dushu_locations', meds: 'dushu_meds', drugCache: 'dushu_drugcache' };

function lsGet(key, fallback) {
    try {
        const v = wx.getStorageSync(key);
        return v === '' || v === null || v === undefined ? fallback : v;
    } catch (e) { return fallback; }
}
function lsSet(key, val) {
    try { wx.setStorageSync(key, val); return true; }
    catch (e) { wx.showToast({ title: '本机存储空间不足', icon: 'none' }); return false; }
}
function getBooks() { return lsGet(KEYS.books, []); }
function setBooks(list) { return lsSet(KEYS.books, list); }
function getMeds() { return lsGet(KEYS.meds, []); }
function setMeds(list) { return lsSet(KEYS.meds, list); }
function getLocations() { return lsGet(KEYS.locations, []); }
function setLocations(list) { return lsSet(KEYS.locations, list); }
function allLocations() { return DEFAULT_LOCATIONS.concat(getLocations().filter(l => DEFAULT_LOCATIONS.indexOf(l) < 0)); }

function pad(v) { return v < 10 ? '0' + String(v) : String(v); }
function todayString() { const n = new Date(); return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate()); }
function uid() { return Date.now() + '-' + Math.floor(Math.random() * 1000000); }
function isValidDate(s) { return typeof s === 'string' && DATE_RE.test(s) && !isNaN(new Date(s.replace(/-/g, '/')).getTime()); }
function diffDays(d) {
    if (!isValidDate(d)) return null;
    const p = d.split('-');
    const expiry = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    const now = new Date();
    return Math.round((expiry.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / DAY_MS);
}
function statusOf(d) {
    const diff = diffDays(d);
    if (diff === null) return { text: '有效期待补', tone: 'gray' };
    if (diff < 0) return { text: '已过期 ' + (-diff) + ' 天', tone: 'red' };
    if (diff === 0) return { text: '今天到期', tone: 'red' };
    if (diff <= 7) return { text: diff + ' 天后到期', tone: 'orange' };
    if (diff <= 30) return { text: '剩 ' + diff + ' 天', tone: 'yellow' };
    return { text: '剩 ' + diff + ' 天', tone: 'green' };
}
function expiryText(d) { return isValidDate(d) ? '有效期至 ' + d : '有效期待补'; }
function formatDate(v) {
    if (!v) return '';
    const d = new Date(v);
    if (isNaN(d.getTime())) return String(v).slice(0, 10);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function buildLinks(title, isbn) {
    const kw = encodeURIComponent(title || isbn || '');
    return {
        jdUrl: 'https://search.jd.com/Search?keyword=' + kw + '&enc=utf-8',
        wereadUrl: 'https://weread.qq.com/web/search/books?keyword=' + kw
    };
}

// 豆瓣系封面有防盗链，统一经代理中转；其他图床直连（手写主机名解析，不依赖 URL 类）
function proxiedCover(url) {
    if (!url || String(url).indexOf('data:') === 0 || String(url).indexOf('/cover?u=') !== -1) return url;
    const m = String(url).match(/^https?:\/\/([^\/?#]+)/i);
    if (!m) return url;
    const host = m[1].toLowerCase();
    const hot = ['ddimg.cn', 'doubanio.com', 'douban.com'];
    const needs = hot.some(h => host === h || host.slice(-(h.length + 1)) === '.' + h);
    return needs ? 'https://wbapp-8k14zmnokdf63gu9r2rfh7.app.workbuddy.host/cover?u=' + encodeURIComponent(url) + '&sharecode=' + ISBN_PROXY_SHARECODE : url;
}

module.exports = {
    UNITS, DATE_RE, DAY_MS, DEFAULT_LOCATIONS, CATEGORIES, STATUS_MAP, STATUS_ORDER, STATUS_TEXTS,
    ISBN_PROXY, ISBN_PROXY_SHARECODE, DRUGDB_HOST, KEYS,
    lsGet, lsSet, getBooks, setBooks, getMeds, setMeds, getLocations, setLocations, allLocations,
    pad, todayString, uid, isValidDate, diffDays, statusOf, expiryText, formatDate, buildLinks, proxiedCover
};
