const U = require('../../utils/util.js');

Page({
  data: {
    cover: '',
    name: '',
    authorLine: '',
    statusText: '',
    statusKey: 'unread',
    category: '',
    location: '',
    locChips: [],
    showAddLoc: false,
    rows: [],
    wereadUrl: '',
    jdUrl: ''
  },

  onLoad(options) {
    this.bookId = (options && options.id) || null;
  },

  onShow() {
    this.renderDetail();
  },

  renderDetail() {
    const book = U.getBooks().find(b => b.id === this.bookId);
    if (!book) { wx.navigateBack(); return; }
    const st = U.STATUS_MAP[book.status] || U.STATUS_MAP.unread;
    const custom = U.getLocations().filter(l => U.allLocations().indexOf(l) < 0);
    const locChips = U.allLocations().map(l => ({ v: l, t: l }));
    const rows = [
      ['副标题', book.subtitle], ['作者', book.author], ['译者', book.translator],
      ['出版社', book.publisher], ['出版日期', book.pubDate], ['版次', book.edition],
      ['页数', book.pages === null || book.pages === undefined ? '' : String(book.pages)],
      ['定价', book.price], ['装帧', book.binding], ['ISBN', book.isbn],
      ['分类', book.category], ['存放位置', book.location],
      ['入库时间', book.createdAt ? U.formatDate(book.createdAt) : ''],
      ['开始阅读', book.startedAt ? U.formatDate(book.startedAt) : ''],
      ['读完时间', book.finishedAt ? U.formatDate(book.finishedAt) : ''],
      ['简介', book.summary], ['备注', book.notes]
    ].filter(r => r[1]).map(r => ({ k: r[0], v: r[1] }));
    this.setData({
      cover: book.coverData || U.proxiedCover(book.coverUrl) || '',
      name: book.title || '未命名',
      authorLine: [book.author, book.publisher].filter(Boolean).join(' · ') || '信息未补全',
      statusText: st.text,
      statusKey: book.status || 'unread',
      category: book.category || '',
      location: book.location || '',
      locChips,
      showAddLoc: custom.length === 0,
      rows,
      wereadUrl: book.wereadUrl || '',
      jdUrl: book.jdUrl || ''
    });
  },

  onCoverError() { this.setData({ cover: '' }); },

  setStatus(e) {
    const status = e.currentTarget.dataset.v;
    const books = U.getBooks();
    const book = books.find(b => b.id === this.bookId);
    if (!book || book.status === status) return;
    const now = new Date().toISOString();
    book.status = status;
    if (status === 'read') { book.startedAt = book.startedAt || now; book.finishedAt = book.finishedAt || now; }
    else if (status === 'reading') { book.startedAt = book.startedAt || now; book.finishedAt = null; }
    else { book.startedAt = null; book.finishedAt = null; }
    book.updatedAt = now;
    U.setBooks(books);
    wx.showToast({ title: '已更新为' + U.STATUS_MAP[status].text });
    this.renderDetail();
  },

  setLocation(e) {
    const loc = e.currentTarget.dataset.v;
    const books = U.getBooks();
    const book = books.find(b => b.id === this.bookId);
    if (!book) return;
    book.location = loc;
    book.updatedAt = new Date().toISOString();
    U.setBooks(books);
    wx.showToast({ title: '位置已更新' });
    this.renderDetail();
  },

  addLocChip() {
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
        this.setLocation({ currentTarget: { dataset: { v: name } } });
      }
    });
  },

  copyLink(e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;
    wx.setClipboardData({
      data: url,
      success: () => {
        // 剪贴板设置后系统自带提示，这里补一条业务提示
        wx.showToast({ title: '链接已复制' });
      }
    });
  },

  editTap() {
    wx.navigateTo({ url: '/pages/book-edit/book-edit?id=' + this.bookId });
  },

  deleteTap() {
    const book = U.getBooks().find(b => b.id === this.bookId);
    if (!book) return;
    wx.showModal({
      title: '删除书籍',
      content: '确定从书架删除《' + (book.title || '') + '》吗？删除后不可恢复。',
      confirmColor: '#d4380d',
      success: r => {
        if (!r.confirm) return;
        U.setBooks(U.getBooks().filter(b => b.id !== this.bookId));
        wx.showToast({ title: '已删除' });
        setTimeout(() => wx.navigateBack(), 400);
      }
    });
  },

  closeTap() {
    wx.navigateBack();
  }
});
