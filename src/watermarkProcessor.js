const { createCanvas } = require('@napi-rs/canvas');
const pdfjs = require('pdfjs-dist/legacy/build/pdf.mjs');

/**
 * 检测像素是否为浅色水印
 * @param {number} r - 红色分量
 * @param {number} g - 绿色分量
 * @param {number} b - 蓝色分量
 * @param {number} threshold - RGB 阈值（默认 160）
 * @param {number} saturationThreshold - 饱和度阈值（默认 20）
 * @returns {boolean} 是否为水印像素
 */
function isWatermarkPixel(r, g, b, threshold = 160, saturationThreshold = 20) {
  // 浅色水印的灰度特征：RGB 值在 threshold-255 范围内
  const isLightColor = r >= threshold && g >= threshold && b >= threshold && r <= 255 && g <= 255 && b <= 255;

  // 颜色饱和度特征：max(R,G,B) - min(R,G,B) <= saturationThreshold（接近灰色）
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const saturation = max - min;
  const isGrayish = saturation <= saturationThreshold;

  return isLightColor && isGrayish;
}

/**
 * 处理单页 PDF 并移除水印
 * @param {Object} args - 处理参数
 * @param {Buffer} args.pdfBuffer - PDF 文件内容
 * @param {number} args.pageIndex - 页码索引（从0开始）
 * @param {number} args.scale - 渲染缩放因子（默认2）
 * @param {string} args.outputFormat - 输出格式 'png' 或 'jpeg'（默认 'png'）
 * @param {number} args.jpegQuality - JPEG 质量（0-1，默认 0.85）
 * @param {number} args.threshold - RGB 阈值，用于水印检测（默认 160）
 * @param {number} args.saturation - 饱和度阈值，用于灰色检测（默认 20）
 * @returns {Promise<Buffer>} 处理后的图片 Buffer
 */
async function processPageAndRemoveWatermark(args) {
  const { pdfBuffer, pageIndex, scale = 2, outputFormat = 'png', jpegQuality = 0.9, threshold = 160, saturation = 20 } = args;

  try {
    // 加载 PDF 文件
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(pdfBuffer) }).promise;

    // 获取指定页面
    const page = await pdf.getPage(pageIndex + 1);

    // 获取页面的视口信息
    const viewport = page.getViewport({ scale });

    // 创建 Canvas
    const canvas = createCanvas(viewport.width, viewport.height);
    const context = canvas.getContext('2d');

    // 渲染 PDF 页面到 Canvas
    const renderContext = {
      canvasContext: context,
      viewport: viewport
    };

    await page.render(renderContext).promise;

    // 获取 Canvas 的像素数据
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // 遍历像素，移除水印
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // const a = data[i + 3]; // 透明度

      // 检测是否为水印像素
      if (isWatermarkPixel(r, g, b, threshold, saturation)) {
        // 替换为纯白色
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        // data[i + 3] 保持不变
      }
    }

    context.clearRect(0, 0, canvas.width, canvas.height);
    // 将修改后的像素数据写回 Canvas
    context.putImageData(imageData, 0, 0);

    let finalCanvas = canvas;
    if (scale !== 1) {
      const scaledWidth = Math.floor(canvas.width / scale);
      const scaledHeight = Math.floor(canvas.height / scale);
      const scaledCanvas = createCanvas(scaledWidth, scaledHeight);
      const scaledContext = scaledCanvas.getContext('2d');

      // 缩小 canvas 内容
      scaledContext.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, scaledWidth, scaledHeight);

      finalCanvas = scaledCanvas;
    }

    // 转换为图片 Buffer
    let buffer;


    if (outputFormat === 'jpeg') {
      // JPEG 格式：文件更小，适合文本内容
      // 质量参数：0-1，0.9 在保持清晰度的同时大幅减小体积
      buffer = finalCanvas.toBuffer('image/jpeg', jpegQuality * 100);
    } else {
      // PNG 格式：无损压缩，但文件较大
      buffer = finalCanvas.toBuffer('image/png');
    }

    console.log(`Page ${pageIndex + 1} - Format: ${outputFormat}, Buffer size: ${(buffer.length / 1024).toFixed(2)} KB`);

    return buffer;
  } catch (error) {
    throw new Error(`Failed to process page ${pageIndex}: ${error.message}`);
  }
}

module.exports = {
  processPageAndRemoveWatermark,
  isWatermarkPixel
};

