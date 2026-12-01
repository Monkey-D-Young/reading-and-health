const U = require('../../utils/util.js');

Page({
  data: {
    isEdit: false,
    saving: false,
    error: '',
    barcodeLine: '',
    name: '', brand: '', manufacturer: '',
    expiry: '',
    dateStart: '', dateEnd: '',
    quantity: '1',
    units: U.UNITS, unitIndex: 0,
    location: '', note: '',
    imageUrl: ''
  },

  onLoad(options) {
    const now = new Date();
    const year = now.getFullYear();
    const id = options && options.id;
    let existing = null;
    if (id) existing = U.getMeds().find(m => String(m.id) === String(id)) || null;
    // 扫码新录入：取条码库查询草稿
    const app = getApp();
    const draft = !existing ? (app.globalData.drugDraft || null) : null;
    const barcode = existing ? (existing.barcode || '') : ((options && options.barcode) || '');
    this.editorState = {
      mode: existing ? 'edit' : 'create',
      editingId: existing ? existing.id : null,
      barcode: barcode || (draft && draft.barcode) || '',
      imageUrl: existing ? (existing.imageUrl || '') : ((draft && draft.imageUrl) || '')
    };
    app.globalData.drugDraft = null;
    const expiry = existing && U.DATE_RE.test(existing.expiryDate) ? existing.expiryDate : U.todayString();
    this.setData({
      isEdit: !!existing,
      barcodeLine: this.editorState.barcode !== '' ? '条码 ' + this.editorState.barcode + '（已自动识别）' : '',
      name: existing ? (existing.name || '') : (draft && draft.name || ''),
      brand: existing ? (existing.brand || '') : (draft && draft.brand || ''),
      manufacturer: existing ? (existing.manufacturer || '') : (draft && draft.manufacturer || ''),
      expiry,
      dateStart: (year - 8) + '-01-01',
      dateEnd: (year + 12) + '-12-31',
      quantity: String(existing && typeof existing.quantity === 'number' ? existing.quantity : 1),
      unitIndex: existing ? Math.max(0, U.UNITS.indexOf(existing.unit || '盒')) : 0,
      location: existing ? (existing.location || '') : '',
      note: existing ? (existing.note || '') : (draft && draft.spec ? '规格：' + draft.spec : ''),
      imageUrl: this.editorState.imageUrl
    });
    if (existing) wx.setNavigationBarTitle({ title: '编辑药品' });
  },

  onFieldInput(e) {
    const f = e.currentTarget.dataset.field;
    this.setData({ [f]: e.detail.value });
  },
  onExpChange(e) { this.setData({ expiry: e.detail.value }); },
  onUnitChange(e) { this.setData({ unitIndex: Number(e.detail.value) }); },
  onImageError() { this.setData({ imageUrl: '' }); },

  saveTap() {
    if (this.data.saving) return;
    const name = String(this.data.name || '').trim();
    const expiry = String(this.data.expiry || '').trim();
    if (!name) { this.setData({ error: '请填写药品名称' }); return; }
    if (!U.isValidDate(expiry)) { this.setData({ error: '请选择完整的有效期年月日' }); return; }
    this.setData({ error: '', saving: true });
    const qtyRaw = parseFloat(this.data.quantity);
    const quantity = isFinite(qtyRaw) ? Math.max(0, Math.round(qtyRaw)) : 1;
    const now = new Date().toISOString();
    const meds = U.getMeds();
    const common = {
      name,
      brand: String(this.data.brand || '').trim(),
      manufacturer: String(this.data.manufacturer || '').trim(),
      imageUrl: this.editorState.imageUrl,
      expiryDate: expiry, quantity,
      unit: U.UNITS[this.data.unitIndex] || '盒',
      location: String(this.data.location || '').trim(),
      note: String(this.data.note || '').trim(), updatedAt: now
    };
    if (this.editorState.mode === 'edit') {
      const med = meds.find(m => String(m.id) === String(this.editorState.editingId));
      if (!med) { this.setData({ error: '记录不存在', saving: false }); return; }
      Object.assign(med, common, { barcode: this.editorState.barcode || med.barcode || null });
    } else {
      meds.unshift(Object.assign({}, common, {
        id: Date.now() + Math.floor(Math.random() * 1000),
        barcode: this.editorState.barcode || null,
        createdAt: now
      }));
    }
    if (!U.setMeds(meds)) { this.setData({ saving: false }); return; }
    this.setData({ saving: false });
    wx.showToast({ title: this.editorState.mode === 'edit' ? '已更新' : '已录入' });
    setTimeout(() => wx.navigateBack(), 400);
  },

  cancelTap() {
    wx.navigateBack();
  }
});
