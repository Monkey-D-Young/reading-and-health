const U = require('../../utils/util.js');
const fsm = wx.getFileSystemManager();

Page({
  data: {
    tab: 'shelf',
    // 书架
    searchKey: '',
    statusChips: [],
    locationChips: [],
    bookList: [],
    shelfEmpty: false,
    shelfShow: false,
    emptyTitle: '',
    emptyDesc: '',
    // 统计
    stTotal: 0, stReading: 0, stYearRead: 0, stYearLabel: '今年读完',
    statusBars: [], categoryBars: [], locationBars: [], recent: [],
    // 我的
    locRows: [],
    usagePct: 0,
    usageText: ''
  },

  onLoad() {
    this.bookStatusFilter = '';
    this.bookLocationFilter = '';
  },

  onShow() {
    const t = this.data.tab;
    if (t === 'shelf') this.renderShelf();
    else if (t === 'stats') this.renderStats();
    else this.renderMine();
  },

  switchTab(e) {
    const t = e.currentTarget.dataset.tab;
    this.setData({ tab: t });
    if (t === 'shelf') this.renderShelf();
    else if (t === 'stats') this.renderStats();
    else this.renderMine();
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },

  // ---------- 书架 ----------
  renderShelf() {
    const books = U.getBooks();
    const chips = [{ v: '', t: '全部' }].concat(U.STATUS_ORDER.map(k => ({ v: k, t: U.STATUS_MAP[k].text })))
      .map(c => ({ v: c.v, t: c.t, active: this.bookStatusFilter === c.v }));
    const usedLocs = [];
    books.forEach(b => { if (b.location && usedLocs.indexOf(b.location) < 0) usedLocs.push(b.location); });
    const locChips = [{ v: '', t: '全部位置' }].concat(usedLocs.sort().map(l => ({ v: l, t: l })))
      .map(c => ({ v: c.v, t: c.t, active: this.bookLocationFilter === c.v }));
    const filtered = this.filteredBooks(books);
    const patch = { statusChips: chips, locationChips: locChips, searchKey: this.data.searchKey };
    if (books.length === 0) {
      patch.shelfEmpty = true; patch.shelfShow = false;
      patch.emptyTitle = '书架还是空的';
      patch.emptyDesc = '点下方「扫码添加」对准书背面 ISBN 条码，自动识别书名作者出版社。';
    } else if (filtered.length === 0) {
      patch.shelfEmpty = true; patch.shelfShow = false;
      patch.emptyTitle = '没有匹配的书籍';
      patch.emptyDesc = '换个关键词或筛选条件试试。';
    } else {
      patch.shelfEmpty = false; patch.shelfShow = true;
      patch.bookList = filtered.map(b => {
        const st = U.STATUS_MAP[b.status] || U.STATUS_MAP.unread;
        return {
          id: b.id,
          name: b.title || '未命名',
          statusText: st.text,
          cover: b.coverData || U.proxiedCover(b.coverUrl) || '',
          lines: [b.author || '作者未设置', b.publisher || '出版社未设置', '位置：' + (b.location || '未设置')]
        };
      });
    }
    this.setData(patch);
  },

  filteredBooks(books) {
    const key = String(this.data.searchKey || '').trim().toLowerCase();
    return books.filter(b => {
      if (this.bookStatusFilter && b.status !== this.bookStatusFilter) return false;
      if (this.bookLocationFilter && (b.location || '') !== this.bookLocationFilter) return false;
      if (!key) return true;
      const hay = [b.title, b.subtitle, b.author, b.publisher, b.isbn]
        .map(v => typeof v === 'string' ? v.toLowerCase() : '').join(' ');
      return hay.indexOf(key) !== -1;
    }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  },

  onSearchInput(e) {
    this.setData({ searchKey: e.detail.value });
    if (this.data.tab === 'shelf') this.renderShelf();
  },
  clearSearch() {
    this.setData({ searchKey: '' });
    this.renderShelf();
  },
  setStatusFilter(e) {
    this.bookStatusFilter = e.currentTarget.dataset.v;
    this.renderShelf();
  },
  setLocationFilter(e) {
    this.bookLocationFilter = e.currentTarget.dataset.v;
    this.renderShelf();
  },
  openDetail(e) {
    wx.navigateTo({ url: '/pages/book-detail/book-detail?id=' + e.currentTarget.dataset.id });
  },

  // ---------- 扫码添加 ----------
  scanTap() {
    wx.scanCode({
      onlyFromCamera: false,
      success: res => {
        const code = String(res.result || '').trim();
        if (/^[\dXx]{8,14}$/.test(code)) this.onIsbnScanned(code.toUpperCase());
        else wx.showToast({ title: '不是有效条码', icon: 'none' });
      },
      fail: () => { /* 用户取消 */ }
    });
  },

  onIsbnScanned(isbn) {
    const books = U.getBooks();
    const existing = books.find(b => String(b.isbn || '').toUpperCase() === isbn);
    if (existing) {
      wx.showModal({
        title: '书架上已有这本书',
        content: '《' + existing.title + '》（' + (U.STATUS_MAP[existing.status] || U.STATUS_MAP.unread).text + '）。「确定」再录一本，「取消」查看详情。',
        success: r => {
          if (r.confirm) wx.navigateTo({ url: '/pages/book-edit/book-edit?isbn=' + isbn + '&lookup=1' });
          else wx.navigateTo({ url: '/pages/book-detail/book-detail?id=' + existing.id });
        }
      });
      return;
    }
    // 先打开编辑页（ISBN 已填），识别在编辑页内自动进行
    wx.navigateTo({ url: '/pages/book-edit/book-edit?isbn=' + isbn + '&lookup=1' });
  },

  manualTap() {
    wx.navigateTo({ url: '/pages/book-edit/book-edit' });
  },

  // ---------- 统计 ----------
  renderStats() {
    const books = U.getBooks();
    const year = new Date().getFullYear();
    const readBooks = books.filter(b => b.status === 'read');
    const yearRead = readBooks.filter(b => b.finishedAt && String(b.finishedAt).slice(0, 4) === String(year));
    const groupCount = (key, fallback) => {
      const map = {};
      books.forEach(b => { const k = b[key] || fallback; map[k] = (map[k] || 0) + 1; });
      return Object.keys(map).map(n => ({ n, c: map[n] })).sort((a, b) => b.c - a.c);
    };
    const withP = items => {
      const total = items.reduce((s, i) => s + i.c, 0) || 1;
      return items.map(i => ({ n: i.n, c: i.c, p: Math.round(i.c * 100 / total), w: Math.max(4, Math.round(i.c * 100 / total)) }));
    };
    const recent = readBooks.filter(b => b.finishedAt)
      .sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt)))
      .slice(0, 5)
      .map(b => ({ id: b.id, name: b.title, date: U.formatDate(b.finishedAt) }));
    this.setData({
      stYearLabel: year + ' 年读完',
      stTotal: books.length,
      stReading: books.filter(b => b.status === 'reading').length,
      stYearRead: yearRead.length,
      statusBars: withP(U.STATUS_ORDER.map(k => ({ n: U.STATUS_MAP[k].text, c: books.filter(b => b.status === k).length })).filter(i => i.c > 0)),
      categoryBars: withP(groupCount('category', '未分类')),
      locationBars: withP(groupCount('location', '未设置')),
      recent
    });
  },

  // ---------- 我的 ----------
  renderMine() {
    const custom = U.getLocations();
    const all = U.allLocations();
    const locRows = all.map(name => ({ name, custom: custom.indexOf(name) >= 0 }));
    let info = { currentSize: 0, limitSize: 10240 };
    try { info = wx.getStorageInfoSync(); } catch (e) { /* 保持默认 */ }
    const pct = Math.min(100, Math.round(info.currentSize * 100 / (info.limitSize || 10240)));
    this.setData({
      locRows,
      usagePct: pct,
      usageText: '已用约 ' + info.currentSize + ' KB（配额约 ' + Math.round((info.limitSize || 10240) / 1024) + ' MB）。书籍数量 ' + U.getBooks().length + '，药品数量 ' + U.getMeds().length + '。'
    });
  },

  addLocation() {
    wx.showModal({
      title: '新增位置',
      editable: true,
      placeholderText: '如：阳台书柜、玄关抽屉',
      success: r => {
        if (!r.confirm) return;
        const name = String(r.content || '').trim();
        if (!name) return;
        const custom = U.getLocations();
        if (custom.indexOf(name) >= 0 || U.DEFAULT_LOCATIONS.indexOf(name) >= 0) {
          wx.showToast({ title: '该位置已存在', icon: 'none' });
          return;
        }
        U.setLocations(custom.concat([name]));
        wx.showToast({ title: '已添加位置' });
        this.renderMine();
      }
    });
  },

  removeLocation(e) {
    const name = e.currentTarget.dataset.name;
    wx.showModal({
      title: '删除位置',
      content: '删除自定义位置「' + name + '」？已有书籍的位置标注不会被删除，但选项中将不再出现。',
      success: r => {
        if (!r.confirm) return;
        U.setLocations(U.getLocations().filter(l => l !== name));
        wx.showToast({ title: '已删除' });
        this.renderMine();
      }
    });
  },

  // ---------- 书库导出 / 导入（JSON 格式与网页版 / APP 完全一致） ----------
  exportBooks() {
    const books = U.getBooks();
    if (books.length === 0) { wx.showToast({ title: '书架是空的，没有可导出的书', icon: 'none' }); return; }
    const payload = {
      app: 'reading-and-health', version: 1, exportedAt: new Date().toISOString(), includeStatus: true,
      books: books.map(b => ({
        isbn: b.isbn || '', title: b.title || '', subtitle: b.subtitle || '', author: b.author || '',
        translator: b.translator || '', publisher: b.publisher || '', pub_date: b.pubDate || '',
        edition: b.edition || '', pages: b.pages || null, price: b.price || '', binding: b.binding || '',
        category: b.category || '', location: b.location || '', cover_url: b.coverUrl || '',
        summary: b.summary || '', notes: b.notes || '', status: b.status || 'unread',
        started_at: b.startedAt || null, finished_at: b.finishedAt || null
      }))
    };
    const name = '书库导出-' + U.todayString() + '.json';
    const path = wx.env.USER_DATA_PATH + '/' + name;
    try { fsm.writeFileSync(path, JSON.stringify(payload, null, 2), 'utf8'); }
    catch (e) { wx.showToast({ title: '导出失败：存储写入异常', icon: 'none' }); return; }
    wx.shareFileMessage({
      filePath: path,
      fileName: name,
      success: () => wx.showToast({ title: '已生成导出文件', icon: 'none' }),
      fail: err => {
        if (String(err && err.errMsg || '').indexOf('cancel') >= 0) return;
        wx.showModal({ title: '文件已生成', content: '已保存到：' + path, showCancel: false });
      }
    });
  },

  importBooks() {
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['json'],
      success: res => {
        const file = res.tempFiles[0];
        fsm.readFile({
          filePath: file.path,
          encoding: 'utf8',
          success: r => this.applyBooksImport(String(r.data)),
          fail: () => wx.showToast({ title: '文件读取失败', icon: 'none' })
        });
      },
      fail: () => { /* 用户取消 */ }
    });
  },

  applyBooksImport(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) { wx.showToast({ title: '文件格式不正确', icon: 'none' }); return; }
    if (!parsed || !Array.isArray(parsed.books)) { wx.showToast({ title: '不是有效的书库导出文件', icon: 'none' }); return; }
    const doImport = applyStatus => {
      const books = U.getBooks();
      const existing = {};
      books.forEach(b => { if (b.isbn) existing[String(b.isbn).trim()] = true; });
      let imported = 0, skipped = 0;
      parsed.books.forEach(item => {
        if (!item || !String(item.title || '').trim()) { skipped += 1; return; }
        const isbn = String(item.isbn || '').trim();
        if (isbn && existing[isbn]) { skipped += 1; return; }
        if (isbn) existing[isbn] = true;
        const now = new Date().toISOString();
        const links = U.buildLinks(String(item.title).trim(), isbn);
        books.push({
          id: U.uid(), isbn, title: String(item.title).trim(),
          subtitle: String(item.subtitle || '').trim(), author: String(item.author || '').trim(),
          translator: String(item.translator || '').trim(), publisher: String(item.publisher || '').trim(),
          pubDate: String(item.pub_date || '').trim(), edition: String(item.edition || '').trim(),
          pages: parseInt(item.pages, 10) > 0 ? parseInt(item.pages, 10) : null,
          price: String(item.price || '').trim(), binding: String(item.binding || '').trim(),
          category: String(item.category || '').trim(), location: String(item.location || '').trim(),
          status: applyStatus && ['unread', 'reading', 'read'].indexOf(item.status) >= 0 ? item.status : 'unread',
          startedAt: applyStatus ? (item.started_at || null) : null,
          finishedAt: applyStatus ? (item.finished_at || null) : null,
          coverData: '', coverUrl: String(item.cover_url || '').trim(),
          summary: String(item.summary || '').trim(), notes: String(item.notes || '').trim(),
          source: 'import', createdAt: now, updatedAt: now, jdUrl: links.jdUrl, wereadUrl: links.wereadUrl
        });
        imported += 1;
      });
      if (!U.setBooks(books)) return;
      wx.showToast({ title: '导入完成：新增 ' + imported + ' 本，跳过 ' + skipped + ' 本', icon: 'none' });
      if (this.data.tab === 'mine') this.renderMine(); else this.renderShelf();
    };
    if (parsed.includeStatus) {
      wx.showModal({
        title: '导入阅读状态',
        content: '该文件包含阅读状态。是否连同已读/在读标记一起导入？点「确定」一起导入，点「取消」则全部按未读导入。',
        success: r => doImport(!!r.confirm)
      });
    } else {
      doImport(false);
    }
  }
});
