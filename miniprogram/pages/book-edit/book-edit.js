const U = require('../../utils/util.js');
const API = require('../../utils/api.js');
const IMG = require('../../utils/image.js');

const BINDING_OPTS = ['未设置', '平装', '精装'];

Page({
  data: {
    isEdit: false,
    looking: false,
    saving: false,
    lookupMsg: '',
    error: '',
    isbn: '', title: '', subtitle: '', author: '', translator: '',
    publisher: '', pubDate: '', pages: '', price: '',
    bindingOpts: BINDING_OPTS, bindingIndex: 0,
    cats: [], categoryIndex: 0,
    locs: [], locationIndex: 0,
    statusOpts: U.STATUS_TEXTS, statusIndex: 0,
    summary: '', notes: '',
    coverSrc: ''
  },

  onLoad(options) {
    const id = options && options.id;
    const prefilledIsbn = (options && options.isbn) || '';
    const autoLookup = !!(options && options.lookup);
    let existing = null;
    if (id) {
      existing = U.getBooks().find(b => b.id === id) || null;
    }
    this.editorState = {
      mode: existing ? 'edit' : 'create',
      editingId: existing ? existing.id : null,
      coverData: existing && existing.coverData ? existing.coverData : '',
      coverUrl: existing && existing.coverUrl ? U.proxiedCover(existing.coverUrl) : '',
      lookupDone: false,
      canvasNode: null
    };
    // 分类选项（识别回填的分类若不在预设里，附加一项）
    const curCategory = existing ? (existing.category || '') : '';
    const cats = U.CATEGORIES.slice();
    if (curCategory && cats.indexOf(curCategory) < 0) cats.push(curCategory);
    // 位置选项：未设置 + 全部位置 + 新增入口
    const locs = this.buildLocOptions(existing ? (existing.location || '') : '');
    const patch = {
      isEdit: !!existing,
      isbn: existing ? (existing.isbn || '') : prefilledIsbn,
      title: existing ? (existing.title || '') : '',
      subtitle: existing ? (existing.subtitle || '') : '',
      author: existing ? (existing.author || '') : '',
      translator: existing ? (existing.translator || '') : '',
      publisher: existing ? (existing.publisher || '') : '',
      pubDate: existing ? (existing.pubDate || '') : '',
      pages: existing && existing.pages ? String(existing.pages) : '',
      price: existing ? (existing.price || '') : '',
      bindingIndex: existing && (existing.binding === '平装' || existing.binding === '精装') ? BINDING_OPTS.indexOf(existing.binding) : 0,
      cats,
      categoryIndex: curCategory ? cats.indexOf(curCategory) : 0,
      locs,
      locationIndex: existing && existing.location ? locs.indexOf(existing.location) : 0,
      statusIndex: existing ? U.STATUS_ORDER.indexOf(existing.status || 'unread') : 0,
      summary: existing ? (existing.summary || '') : '',
      notes: existing ? (existing.notes || '') : '',
      coverSrc: this.editorState.coverData || this.editorState.coverUrl || ''
    };
    this.setData(patch);
    if (existing) wx.setNavigationBarTitle({ title: '编辑书籍' });
    // 扫码进入：自动识别
    if (autoLookup && prefilledIsbn) this.runIsbnLookup(prefilledIsbn);
  },

  onShow() {
    // 拍封面页返回：消费拍好的封面
    const app = getApp();
    if (app.globalData.pendingCoverData) {
      this.editorState.coverData = app.globalData.pendingCoverData;
      app.globalData.pendingCoverData = '';
      this.updateCoverPreview();
    }
  },

  getCanvas() {
    return new Promise((resolve, reject) => {
      if (this.editorState.canvasNode) { resolve(this.editorState.canvasNode); return; }
      wx.createSelectorQuery().in(this)
        .select('#compressCanvas').fields({ node: true })
        .exec(res => {
          if (res && res[0] && res[0].node) {
            this.editorState.canvasNode = res[0].node;
            resolve(res[0].node);
          } else reject(new Error('canvas 不可用'));
        });
    });
  },

  buildLocOptions(current) {
    const locs = ['未设置'].concat(U.allLocations());
    if (current && locs.indexOf(current) < 0) locs.push(current);
    locs.push('＋新增位置');
    return locs;
  },

  // ---------- 输入 ----------
  onFieldInput(e) {
    const f = e.currentTarget.dataset.field;
    this.setData({ [f]: e.detail.value });
  },
  onIsbnInput(e) { this.setData({ isbn: e.detail.value }); },
  onBindingChange(e) { this.setData({ bindingIndex: Number(e.detail.value) }); },
  onCategoryChange(e) { this.setData({ categoryIndex: Number(e.detail.value) }); },
  onStatusChange(e) { this.setData({ statusIndex: Number(e.detail.value) }); },
  onLocationChange(e) {
    const idx = Number(e.detail.value);
    const val = this.data.locs[idx];
    if (val === '＋新增位置') {
      wx.showModal({
        title: '新增位置',
        editable: true,
        placeholderText: '如：阳台书柜、玄关抽屉',
        success: r => {
          if (!r.confirm) return;
          const name = String(r.content || '').trim();
          if (!name) {
            this.setData({ error: '已取消新增位置，请重新选择位置', locationIndex: 0 });
            return;
          }
          const custom = U.getLocations();
          if (custom.indexOf(name) < 0) {
            if (!U.setLocations(custom.concat([name]))) return;
          }
          const locs = this.buildLocOptions(name);
          this.setData({ locs, locationIndex: locs.indexOf(name), error: '' });
        }
      });
      return;
    }
    this.setData({ locationIndex: idx });
  },

  // ---------- ISBN 识别 ----------
  lookupTap() {
    const isbn = String(this.data.isbn || '').trim();
    if (!isbn) { wx.showToast({ title: '请先填写或扫码 ISBN', icon: 'none' }); return; }
    this.runIsbnLookup(isbn);
  },

  async runIsbnLookup(isbn) {
    this.setData({ looking: true, lookupMsg: '正在识别书籍信息（书目库 → 开放书目库，约需数秒）…' });
    const res = await API.isbnLookup(isbn);
    this.setData({ looking: false });
    // 编辑器已切换编辑对象时不回填
    if (this.editorState.mode !== 'create') return;
    if (String(this.data.isbn || '').trim().toUpperCase() !== String(isbn).toUpperCase()) return;
    if (res.found) {
      this.applyLookupToForm(res.book);
      this.setData({ lookupMsg: '已自动识别，请核对无误后保存' });
      this.editorState.lookupDone = true;
    } else if (res.reason === 'invalid') {
      this.setData({ lookupMsg: 'ISBN 格式不正确（应为 10 或 13 位）' });
    } else {
      const m = res.message || '';
      const rateLimited = m.indexOf('限流') !== -1 || m.indexOf('403') !== -1 || m.indexOf('冷却') !== -1;
      this.setData({ lookupMsg: rateLimited ? '书目源限流冷却中，几分钟后重新扫码即可识别；也可以直接手动填写' : '未识别到该书，请手动填写下方信息' });
    }
  },

  applyLookupToForm(book) {
    const cats = this.data.cats.slice();
    if (book.category && cats.indexOf(book.category) < 0) cats.push(book.category);
    const patch = {
      cats,
      title: book.title,
      subtitle: book.subtitle,
      author: book.author,
      translator: book.translator,
      publisher: book.publisher,
      pubDate: book.pubDate,
      pages: book.pages ? String(book.pages) : '',
      price: book.price,
      summary: book.summary,
      categoryIndex: book.category ? cats.indexOf(book.category) : this.data.categoryIndex
    };
    if (book.binding === '平装' || book.binding === '精装') patch.bindingIndex = BINDING_OPTS.indexOf(book.binding);
    if (book.coverUrl) {
      this.editorState.coverUrl = U.proxiedCover(book.coverUrl) || this.editorState.coverUrl;
      patch.coverSrc = this.editorState.coverData || this.editorState.coverUrl || '';
    }
    this.setData(patch);
  },

  // ---------- 封面 ----------
  updateCoverPreview() {
    this.setData({ coverSrc: this.editorState.coverData || this.editorState.coverUrl || '' });
  },
  onCoverLoadError() {
    // 封面 URL 加载失败时隐藏预览
    this.setData({ coverSrc: '' });
  },
  cameraTap() {
    wx.navigateTo({ url: '/pages/cover-camera/cover-camera' });
  },
  albumTap() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album'],
      sizeType: ['compressed'],
      success: async res => {
        const tmp = res.tempFiles[0].tempFilePath;
        try {
          const canvas = await this.getCanvas();
          const data = await IMG.compressAlbum(canvas, tmp);
          this.editorState.coverData = data;
          this.updateCoverPreview();
          wx.showToast({ title: '已选封面，保存时生效', icon: 'none' });
        } catch (e) {
          wx.showToast({ title: '图片处理失败', icon: 'none' });
        }
      },
      fail: () => { /* 用户取消 */ }
    });
  },
  removeCover() {
    this.editorState.coverData = '';
    this.editorState.coverUrl = '';
    this.updateCoverPreview();
  },

  // ---------- 保存 ----------
  saveTap() {
    if (this.data.saving) return;
    const title = String(this.data.title || '').trim();
    if (!title) { this.setData({ error: '书名不能为空' }); return; }
    this.setData({ error: '', saving: true });
    const isbn = String(this.data.isbn || '').trim();
    const status = U.STATUS_ORDER[this.data.statusIndex] || 'unread';
    const location = this.data.locs[this.data.locationIndex] === '＋新增位置' ? '' : (this.data.locs[this.data.locationIndex] === '未设置' ? '' : this.data.locs[this.data.locationIndex]);
    const now = new Date().toISOString();
    const books = U.getBooks();
    const coverData = this.editorState.coverData;
    const coverUrl = this.editorState.coverUrl || '';
    const links = U.buildLinks(title, isbn);
    const common = {
      isbn, title,
      subtitle: String(this.data.subtitle || '').trim(),
      author: String(this.data.author || '').trim(),
      translator: String(this.data.translator || '').trim(),
      publisher: String(this.data.publisher || '').trim(),
      pubDate: String(this.data.pubDate || '').trim(),
      edition: '',
      pages: parseInt(this.data.pages, 10) > 0 ? parseInt(this.data.pages, 10) : null,
      price: String(this.data.price || '').trim(),
      binding: BINDING_OPTS[this.data.bindingIndex] === '未设置' ? '' : BINDING_OPTS[this.data.bindingIndex],
      category: this.data.cats[this.data.categoryIndex] === '未设置' ? '' : this.data.cats[this.data.categoryIndex],
      location, status,
      summary: String(this.data.summary || '').trim(),
      notes: String(this.data.notes || '').trim(),
      coverData, coverUrl, updatedAt: now,
      jdUrl: links.jdUrl, wereadUrl: links.wereadUrl
    };
    if (this.editorState.mode === 'edit') {
      const idx = books.findIndex(b => b.id === this.editorState.editingId);
      if (idx < 0) { this.setData({ error: '未找到这本书', saving: false }); return; }
      const orig = books[idx];
      const patch = Object.assign({}, common);
      if (status === 'read') { patch.startedAt = orig.startedAt || now; patch.finishedAt = orig.finishedAt || now; }
      else if (status === 'reading') { patch.startedAt = orig.startedAt || now; patch.finishedAt = null; }
      else { patch.startedAt = null; patch.finishedAt = null; }
      books[idx] = Object.assign({}, orig, patch);
    } else {
      const rec = Object.assign({}, common, {
        id: U.uid(),
        source: this.editorState.lookupDone ? 'scan' : 'manual',
        createdAt: now
      });
      if (status === 'read') { rec.startedAt = now; rec.finishedAt = now; }
      else if (status === 'reading') { rec.startedAt = now; rec.finishedAt = null; }
      else { rec.startedAt = null; rec.finishedAt = null; }
      books.unshift(rec);
    }
    if (!U.setBooks(books)) { this.setData({ saving: false }); return; }
    this.setData({ saving: false });
    wx.showToast({ title: '已保存' });
    setTimeout(() => wx.navigateBack(), 400);
  },

  cancelTap() {
    wx.navigateBack();
  }
});
