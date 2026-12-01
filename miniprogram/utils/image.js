// 封面压缩：页面 canvas(type=2d) 上执行，输出 base64 dataURL（与 HTML 版存储格式一致）
const fsm = wx.getFileSystemManager();

function loadImage(canvasNode, src) {
    return new Promise((resolve, reject) => {
        const img = canvasNode.createImage();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('图片读取失败'));
        img.src = src;
    });
}

function canvasToDataUrl(canvasNode, quality) {
    return new Promise((resolve, reject) => {
        wx.canvasToTempFilePath({
            canvas: canvasNode,
            fileType: 'jpg',
            quality: quality,
            success: r => {
                fsm.readFile({
                    filePath: r.tempFilePath,
                    encoding: 'base64',
                    success: fr => resolve('data:image/jpeg;base64,' + fr.data),
                    fail: () => reject(new Error('压缩结果读取失败'))
                });
            },
            fail: () => reject(new Error('压缩失败'))
        });
    });
}

// 相册选照片：等比缩放到长边 320，JPEG 0.62
async function compressAlbum(canvasNode, src) {
    const img = await loadImage(canvasNode, src);
    const maxSide = 320;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    canvasNode.width = w;
    canvasNode.height = h;
    const ctx = canvasNode.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvasToDataUrl(canvasNode, 0.62);
}

// 拍摄封面：取画面中央 3:4 区域（与取景框一致，所见即所得），输出 480x640，JPEG 0.68
async function compressCoverShot(canvasNode, src) {
    const img = await loadImage(canvasNode, src);
    const vw = img.width, vh = img.height;
    const target = 3 / 4;
    let cw, ch;
    if (vw / vh > target) { ch = vh; cw = vh * target; } else { cw = vw; ch = vw / target; }
    const sx = (vw - cw) / 2, sy = (vh - ch) / 2;
    canvasNode.width = 480;
    canvasNode.height = 640;
    const ctx = canvasNode.getContext('2d');
    ctx.clearRect(0, 0, 480, 640);
    ctx.drawImage(img, sx, sy, cw, ch, 0, 0, 480, 640);
    return canvasToDataUrl(canvasNode, 0.68);
}

module.exports = { loadImage, compressAlbum, compressCoverShot };
