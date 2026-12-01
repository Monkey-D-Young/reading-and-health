const IMG = require('../../utils/image.js');

Page({
  data: {
    camTip: '正在打开摄像头…',
    shooting: false,
    camFailed: false
  },

  onCamReady() {
    this.setData({ camTip: '把书封对准取景框，框内就是拍出的画面' });
  },

  onCamError() {
    this.setData({ camTip: '无法打开摄像头（检查权限），请返回改用「选照片」', camFailed: true });
  },

  getCanvas() {
    return new Promise((resolve, reject) => {
      if (this.canvasNode) { resolve(this.canvasNode); return; }
      wx.createSelectorQuery().in(this)
        .select('#shotCanvas').fields({ node: true })
        .exec(res => {
          if (res && res[0] && res[0].node) {
            this.canvasNode = res[0].node;
            resolve(res[0].node);
          } else reject(new Error('canvas 不可用'));
        });
    });
  },

  async shootTap() {
    if (this.data.shooting || this.data.camFailed) return;
    this.setData({ shooting: true, camTip: '正在处理…' });
    const ctx = wx.createCameraContext();
    ctx.takePhoto({
      quality: 'high',
      success: async res => {
        try {
          // 中央 3:4 裁切（与取景框一致，所见即所得），输出 480x640 JPEG 0.68
          const canvas = await this.getCanvas();
          const data = await IMG.compressCoverShot(canvas, res.tempImagePath);
          getApp().globalData.pendingCoverData = data;
          wx.showToast({ title: '已拍摄' });
          setTimeout(() => wx.navigateBack(), 300);
        } catch (e) {
          this.setData({ shooting: false, camTip: '处理失败，请重试' });
        }
      },
      fail: () => this.setData({ shooting: false, camTip: '拍摄失败，请重试' })
    });
  },

  backTap() {
    wx.navigateBack();
  }
});
