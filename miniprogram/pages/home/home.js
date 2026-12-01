const U = require('../../utils/util.js');

Page({
  data: {
    bookCount: '',
    medCount: ''
  },
  onShow() {
    this.setData({
      bookCount: U.getBooks().length + ' 本藏书',
      medCount: U.getMeds().length + ' 种药品'
    });
  },
  goBooks() { wx.navigateTo({ url: '/pages/books/books' }); },
  goMeds() { wx.navigateTo({ url: '/pages/meds/meds' }); }
});
