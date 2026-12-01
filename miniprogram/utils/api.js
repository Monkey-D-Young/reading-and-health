// 书目 / 药品条码网络查询：与 HTML 版逻辑一致（豆瓣代理 → OpenLibrary 兜底；药品双接口 + 60 条缓存）
const U = require('./util.js');

function request(url, timeoutMs) {
    return new Promise((resolve, reject) => {
        wx.request({
            url,
            timeout: timeoutMs || 15000,
            success: res => resolve(res),
            fail: err => reject(err)
        });
    });
}

// ISBN 识别：代理（msg 透传限流提示）→ OpenLibrary 静默兜底
async function isbnLookup(isbn) {
    const trimmed = String(isbn || '').replace(/[^\dXx]/g, '').toUpperCase();
    if (!/^(97[89]\d{10}|\d{9}[\dX])$/.test(trimmed)) return { found: false, reason: 'invalid' };
    let proxyMsg = '';
    try {
        const res = await request(U.ISBN_PROXY + encodeURIComponent(trimmed) + '&sharecode=' + U.ISBN_PROXY_SHARECODE, 18000);
        if (res.statusCode === 200) {
            const body = res.data;
            if (body && body.found === true && body.book && body.book.title) {
                const b = body.book;
                let price = String(b.price || '').trim();
                if (price && price.indexOf('元') < 0 && isFinite(parseFloat(price))) price = price + '元';
                let coverUrl = String(b.coverUrl || '').trim();
                if (coverUrl.indexOf('//') === 0) coverUrl = 'https:' + coverUrl;
                coverUrl = U.proxiedCover(coverUrl);
                return {
                    found: true,
                    book: {
                        isbn: String(b.isbn || trimmed).trim(),
                        title: String(b.title || '').trim(),
                        subtitle: String(b.subtitle || '').trim(),
                        author: String(b.author || '').trim(),
                        translator: String(b.translator || '').trim(),
                        publisher: String(b.publisher || '').trim(),
                        pubDate: String(b.pubDate || '').trim(),
                        pages: parseInt(b.pages, 10) > 0 ? parseInt(b.pages, 10) : null,
                        price, binding: String(b.binding || '').trim(),
                        category: U.CATEGORIES.indexOf(b.category) >= 0 ? b.category : '',
                        summary: String(b.summary || '').slice(0, 80),
                        coverUrl
                    }
                };
            }
            if (body && typeof body.msg === 'string' && body.msg !== '') proxyMsg = body.msg;
        }
    } catch (e) { /* 落到 OpenLibrary */ }
    try {
        const res = await request('https://openlibrary.org/isbn/' + encodeURIComponent(trimmed) + '.json', 8000);
        if (res.statusCode !== 200) return { found: false, reason: 'not-found', message: proxyMsg };
        const data = res.data;
        if (!data || !data.title) return { found: false, reason: 'not-found', message: proxyMsg };
        let description = data.description || '';
        if (description && typeof description === 'object') description = description.value || '';
        const covers = Array.isArray(data.covers) ? data.covers.filter(c => typeof c === 'number' && c > 0) : [];
        return {
            found: true,
            book: {
                isbn: trimmed,
                title: String(data.title || '').trim(),
                subtitle: String(data.subtitle || '').trim(),
                author: '',
                translator: '',
                publisher: Array.isArray(data.publishers) ? data.publishers.join('、') : '',
                pubDate: String(data.publish_date || '').trim(),
                pages: parseInt(data.number_of_pages, 10) > 0 ? parseInt(data.number_of_pages, 10) : null,
                price: '', binding: '', category: '',
                summary: String(description).slice(0, 60),
                coverUrl: covers.length > 0 ? 'https://covers.openlibrary.org/b/id/' + covers[0] + '-L.jpg' : ''
            }
        };
    } catch (e) {
        return { found: false, reason: 'not-found', message: proxyMsg };
    }
}

// 药品条码库缓存（60 条，键与 HTML 版一致）
function drugCacheRead() {
    try {
        const v = wx.getStorageSync(U.KEYS.drugCache);
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) { return {}; }
}
function drugCacheWrite(code, info) {
    try {
        const cache = drugCacheRead();
        const keys = Object.keys(cache);
        if (keys.length >= 60) delete cache[keys[0]];
        cache[code] = info;
        wx.setStorageSync(U.KEYS.drugCache, cache);
    } catch (e) { /* 忽略 */ }
}

async function lookupDrugBarcode(code) {
    const trimmed = String(code || '').trim();
    if (!/^\d{8,14}$/.test(trimmed)) return { found: false, reason: 'invalid' };
    const cached = drugCacheRead()[trimmed];
    if (cached && typeof cached === 'object' && cached.name) return { found: true, drug: cached };
    const t = v => typeof v === 'string' ? v : '';
    let drug = null;
    try {
        const res = await request(U.DRUGDB_HOST + '/api/barcode-gs1?code=' + trimmed);
        if (res.statusCode === 200) {
            const raw = res.data;
            const data = raw && typeof raw.data === 'object' ? raw.data : null;
            if (data && data.found === true) {
                const images = Array.isArray(data.images) ? data.images : [];
                const imageUrl = images.filter(u => typeof u === 'string' && u !== '')[0] || '';
                drug = { name: t(data.name), brand: t(data.brand), manufacturer: t(data.manufacturer), spec: t(data.specification), imageUrl };
            }
        }
    } catch (e) { drug = null; }
    if (!drug) {
        try {
            const res = await request(U.DRUGDB_HOST + '/api/barcode-lookup?barcode=' + trimmed);
            if (res.statusCode === 200) {
                const raw = res.data;
                const data = raw && typeof raw.data === 'object' ? raw.data : null;
                if (data && data.found === true) drug = { name: t(data.name), brand: t(data.brand), manufacturer: t(data.manufacturer), spec: t(data.spec), imageUrl: '' };
            }
        } catch (e) { drug = null; }
    }
    if (drug && drug.name) { drugCacheWrite(trimmed, drug); return { found: true, drug }; }
    return { found: false, reason: drug === null ? 'error' : 'not-found' };
}

module.exports = { request, isbnLookup, lookupDrugBarcode };
