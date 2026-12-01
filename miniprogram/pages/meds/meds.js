const U = require('../../utils/util.js');
const API = require('../../utils/api.js');
const fsm = wx.getFileSystemManager();

Page({
  data: {
    tab: 'med',
    medTotal: 0, medExpiring: 0, medExpired: 0,
    searchKey: '',
    medList: [],
    medEmpty: false,
    medShow: false,
    emptyTitle: '',
    emptyDesc: '',
    groups: [],
    allGood: false,
    expEmpty: false
  },

  onShow() {
    if (this.data.tab === 'med') this.renderMeds();
    else this.renderExpiring();
  },

  switchTab(e) {
    const t = e.currentTarget.dataset.tab;
    this.setData({ tab: t });
    if (t === 'med') this.renderMeds();
    else this.renderExpiring();
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },

  // ---------- 药箱 ----------
  renderMeds() {
    const meds = U.getMeds();
    let expiring = 0, expired = 0;
    meds.forEach(m => {
      const d = U.diffDays(m.expiryDate);
      if (d !== null) { if (d < 0) expired += 1; else if (d <= 30) expiring += 1; }
    });
    const filtered = this.filteredMeds(meds);
    const patch = { medTotal: meds.length, medExpiring: expiring, medExpired: expired, searchKey: this.data.searchKey };
    if (meds.length === 0) {
      patch.medEmpty = true; patch.medShow = false;
      patch.emptyTitle = '药箱还是空的';
      patch.emptyDesc = '点下方「扫码录入」对着药盒条码扫一下，自动带出药品名称与图片；没有条码的药可以手动录入。';
    } else if (filtered.length === 0) {
      patch.medEmpty = true; patch.medShow = false;
      patch.emptyTitle = '没有匹配的药品';
      patch.emptyDesc = '换个关键词试试，或清空搜索查看全部。';
    } else {
      patch.medEmpty = false; patch.medShow = true;
      patch.medList = filtered.map(m => {
        const st = U.statusOf(m.expiryDate);
        const qty = typeof m.quantity === 'number' && isFinite(m.quantity) ? m.quantity : 1;
        const unit = typeof m.unit === 'string' && m.unit !== '' ? m.unit : '盒';
        const lines = [U.expiryText(m.expiryDate) + ' · 剩 ' + qty + ' ' + unit];
        if (m.brand) lines.push('品牌：' + m.brand);
        if (m.location) lines.push('存放在 ' + m.location);
        if (m.note) lines.push('备注：' + m.note);
        return {
          id: m.id,
          name: m.name || '未命名药品',
          statusText: st.text,
          tone: st.tone,
          imageUrl: m.imageUrl || '',
          lines
        };
      });
    }
    this.setData(patch);
  },

  filteredMeds(meds) {
    const key = String(this.data.searchKey || '').trim().toLowerCase();
    return meds.filter(m => {
      if (!key) return true;
      const hay = [m.name, m.location, m.note, m.barcode].map(v => typeof v === 'string' ? v.toLowerCase() : '').join(' ');
      return hay.indexOf(key) !== -1;
    }).sort((a, b) => String(a.expiryDate || '9999').localeCompare(String(b.expiryDate || '9999')));
  },

  onSearchInput(e) {
    this.setData({ searchKey: e.detail.value });
    if (this.data.tab === 'med') this.renderMeds();
  },
  clearSearch() {
    this.setData({ searchKey: '' });
    this.renderMeds();
  },

  openEdit(e) {
    wx.navigateTo({ url: '/pages/med-edit/med-edit?id=' + e.currentTarget.dataset.id });
  },

  removeMed(e) {
    const id = e.currentTarget.dataset.id;
    const med = U.getMeds().find(m => String(m.id) === String(id));
    if (!med) return;
    wx.showModal({
      title: '删除药品',
      content: '删除「' + (med.name || '这条药品') + '」？删除后不可恢复。',
      confirmColor: '#d4380d',
      success: r => {
        if (!r.confirm) return;
        U.setMeds(U.getMeds().filter(m => String(m.id) !== String(id)));
        wx.showToast({ title: '已删除' });
        this.renderMeds();
      }
    });
  },

  // ---------- 扫码录入 ----------
  scanTap() {
    wx.scanCode({
      onlyFromCamera: false,
      success: res => {
        const code = String(res.result || '').trim();
        if (/^\d{8,14}$/.test(code)) this.onDrugScanned(code);
        else wx.showToast({ title: '不是有效条码', icon: 'none' });
      },
      fail: () => { /* 用户取消 */ }
    });
  },

  async onDrugScanned(code) {
    wx.showLoading({ title: '检查药箱…', mask: true });
    const meds = U.getMeds();
    const existing = meds.find(m => String(m.barcode || '') === code);
    wx.hideLoading();
    if (existing) {
      wx.showModal({
        title: '已在药箱里',
        content: '「' + existing.name + '」已在药箱里。「确定」去更新它，「取消」再录一条。',
        success: r => {
          if (r.confirm) wx.navigateTo({ url: '/pages/med-edit/med-edit?id=' + existing.id });
          else this.lookupAndEdit(code);
        }
      });
      return;
    }
    this.lookupAndEdit(code);
  },

  async lookupAndEdit(code) {
    wx.showLoading({ title: '查询药品库…', mask: true });
    const res = await API.lookupDrugBarcode(code);
    wx.hideLoading();
    if (!res.found) {
      wx.showToast({ title: res.reason === 'not-found' ? '条码库未收录，请手动填写' : '条码库暂不可用，请手动填写', icon: 'none' });
    }
    getApp().globalData.drugDraft = res.found ? res.drug : null;
    wx.navigateTo({ url: '/pages/med-edit/med-edit?barcode=' + code });
  },

  manualTap() {
    getApp().globalData.drugDraft = null;
    wx.navigateTo({ url: '/pages/med-edit/med-edit' });
  },

  // ---------- 提醒 ----------
  renderExpiring() {
    const meds = U.getMeds();
    const expired = [], danger = [], soon = [];
    meds.forEach(m => {
      const diff = U.diffDays(m.expiryDate);
      if (diff === null) return;
      const st = U.statusOf(m.expiryDate);
      const qty = typeof m.quantity === 'number' ? m.quantity : 1;
      const unit = typeof m.unit === 'string' && m.unit !== '' ? m.unit : '盒';
      const detail = [U.expiryText(m.expiryDate), '剩 ' + qty + ' ' + unit,
        m.location ? '存放在 ' + m.location : '', m.note || ''].filter(p => p !== '').join('；');
      const view = { name: m.name || '未命名药品', text: st.text, tone: st.tone, detail };
      if (diff < 0) expired.push(view);
      else if (diff <= 7) danger.push(view);
      else if (diff <= 30) soon.push(view);
    });
    const groups = [];
    if (expired.length) groups.push({ title: '已过期，不要再服用', tone: 'red', items: expired });
    if (danger.length) groups.push({ title: '7 天内到期，优先处理', tone: 'orange', items: danger });
    if (soon.length) groups.push({ title: '30 天内到期，留意采购', tone: 'yellow', items: soon });
    this.setData({
      groups,
      allGood: meds.length > 0 && groups.length === 0,
      expEmpty: meds.length === 0
    });
  },

  // ---------- 药品数据备份（格式与网页版 / APP 完全一致） ----------
  exportMeds() {
    const meds = U.getMeds();
    if (meds.length === 0) { wx.showToast({ title: '药箱是空的，没有可导出的数据', icon: 'none' }); return; }
    const payload = {
      app: 'reading-and-health', version: 1, exportedAt: new Date().toISOString(),
      meds: meds.map(m => ({
        barcode: m.barcode || '', name: m.name || '', brand: m.brand || '', manufacturer: m.manufacturer || '',
        image_url: m.imageUrl || '', location: m.location || '', quantity: typeof m.quantity === 'number' ? m.quantity : 1,
        unit: m.unit || '盒', expiry_date: m.expiryDate || '', note: m.note || ''
      }))
    };
    const name = '药品数据导出-' + U.todayString() + '.json';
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

  importMeds() {
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['json'],
      success: res => {
        fsm.readFile({
          filePath: res.tempFiles[0].path,
          encoding: 'utf8',
          success: r => this.applyMedsImport(String(r.data)),
          fail: () => wx.showToast({ title: '文件读取失败', icon: 'none' })
        });
      },
      fail: () => { /* 用户取消 */ }
    });
  },

  applyMedsImport(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) { wx.showToast({ title: '文件格式不正确', icon: 'none' }); return; }
    if (!parsed || !Array.isArray(parsed.meds)) { wx.showToast({ title: '不是有效的药品导出文件', icon: 'none' }); return; }
    const meds = U.getMeds();
    const existing = {};
    meds.forEach(m => { existing[m.barcode ? 'B' + m.barcode : 'N' + (m.name || '') + '|' + (m.expiryDate || '')] = true; });
    let imported = 0, skipped = 0;
    parsed.meds.forEach(item => {
      if (!item || !String(item.name || '').trim()) { skipped += 1; return; }
      const barcode = String(item.barcode || '').trim();
      const key = barcode ? 'B' + barcode : 'N' + String(item.name).trim() + '|' + String(item.expiry_date || '');
      if (existing[key]) { skipped += 1; return; }
      existing[key] = true;
      const now = new Date().toISOString();
      meds.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        name: String(item.name).trim(), barcode: barcode || null,
        brand: String(item.brand || '').trim(), manufacturer: String(item.manufacturer || '').trim(),
        imageUrl: String(item.image_url || '').trim(),
        expiryDate: U.DATE_RE.test(item.expiry_date) ? item.expiry_date : '',
        quantity: parseInt(item.quantity, 10) > 0 ? parseInt(item.quantity, 10) : 1,
        unit: U.UNITS.indexOf(item.unit) !== -1 || (typeof item.unit === 'string' && item.unit !== '') ? String(item.unit || '盒') : '盒',
        location: String(item.location || '').trim(), note: String(item.note || '').trim(),
        createdAt: now, updatedAt: now
      });
      imported += 1;
    });
    if (!U.setMeds(meds)) return;
    wx.showToast({ title: '导入完成：新增 ' + imported + ' 条，跳过 ' + skipped + ' 条', icon: 'none' });
    if (this.data.tab === 'med') this.renderMeds();
  }
});
