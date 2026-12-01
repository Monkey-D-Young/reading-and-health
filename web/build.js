// 组装网页版单文件应用：node build.js
// 将 app.src.html（源码模板）、jsqr.js（条码识别库）与小程序资源目录中的首页图标
// 合并为一个可直接双击打开的 读书与健康.html
const fs = require('fs');
const path = require('path');

const here = __dirname;
const tpl = fs.readFileSync(path.join(here, 'app.src.html'), 'utf8');
const jsqr = fs.readFileSync(path.join(here, 'jsqr.js'), 'utf8');
const toDataUrl = p => 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');

const bookIcon = toDataUrl(path.join(here, '..', 'miniprogram', 'assets', 'book-icon.png'));
const medIcon = toDataUrl(path.join(here, '..', 'miniprogram', 'assets', 'med-icon.png'));

const out = tpl
    .replace('/* __JSQR_LIB__ */', jsqr)
    .replace('__BOOK_ICON_DATA__', bookIcon)
    .replace('__MED_ICON_DATA__', medIcon);

if (out.indexOf('__BOOK_ICON_DATA__') !== -1 || out.indexOf('__MED_ICON_DATA__') !== -1) {
    console.error('图标占位符未注入，请检查 miniprogram/assets 下的图标文件');
    process.exit(1);
}

const outFile = path.join(here, '读书与健康.html');
fs.writeFileSync(outFile, out);
console.log('已生成:', outFile, (out.length / 1024).toFixed(1) + ' KB');
