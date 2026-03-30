const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const pdfjs = require('pdfjs-dist/legacy/build/pdf.mjs');
const { jsPDF } = require('jspdf');
const WorkerPool = require('./workerPool');
const os = require('os');

/**
 * 获取 PDF 页数
 * @param {string} pdfPath - PDF 文件路径
 * @returns {Promise<number>} 页数
 */
async function getPdfPageCount(pdfPath) {
  const pdfBuffer = await fs.readFile(pdfPath);
  // 加载 PDF 文件
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(pdfBuffer) }).promise;
  const num = pdf.numPages;
  return num;
}

/**
 * 验证 PDF 文件
 * @param {string} pdfPath - PDF 文件路径
 * @returns {Promise<void>}
 */
async function validatePdfFile(pdfPath) {
  try {
    await fs.access(pdfPath);
  } catch (error) {
    throw new Error(`PDF file not found: ${pdfPath}`);
  }

  const stat = await fs.stat(pdfPath);
  if (!stat.isFile()) {
    throw new Error(`Path is not a file: ${pdfPath}`);
  }

  if (path.extname(pdfPath).toLowerCase() !== '.pdf') {
    throw new Error(`File is not a PDF: ${pdfPath}`);
  }
}

/**
 * 移除 PDF 水印（主函数）
 * @param {string} inputPdfPath - 输入 PDF 文件路径
 * @param {string} outputPdfPath - 输出 PDF 文件路径
 * @param {Object} options - 配置选项
 * @param {number} options.maxWorkers - 最大 Worker 数
 * @param {number} options.scale - 渲染缩放因子
 * @param {string} options.outputFormat - 输出图片格式 'png' 或 'jpeg'（默认 'jpeg'）
 * @param {number} options.jpegQuality - JPEG 质量（0-1，默认 0.85）
 * @param {number} options.threshold - RGB 阈值，用于水印检测（默认 160）
 * @param {number} options.saturation - 饱和度阈值，用于灰色检测（默认 20）
 * @param {Function} options.onProgress - 进度回调
 * @returns {Promise<Object>} 处理结果统计
 */
async function removePdfWatermark(inputPdfPath, outputPdfPath, options = {}) {
  const {
    maxWorkers = os.cpus().length,
    scale = 2,
    outputFormat = 'jpeg',
    jpegQuality = 0.85,
    threshold = 160,
    saturation = 20,
    onProgress = null
  } = options;

  console.log(`开始去除水印...`);
  console.log(`输入文件: ${inputPdfPath}`);
  console.log(`输出文件: ${outputPdfPath}`);
  // console.log(`Max workers: ${maxWorkers}`);
  // console.log(`Scale: ${scale}x`);
  console.log(`输出格式: ${outputFormat.toUpperCase()}${outputFormat === 'jpeg' ? ` (quality: ${jpegQuality})` : ''}`);

  // 1. 验证 PDF 文件
  await validatePdfFile(inputPdfPath);

  // 2. 获取页数
  const pageCount = await getPdfPageCount(inputPdfPath);
  console.log(`总页数: ${pageCount}`);

  // 3. 读取 PDF 文件
  const pdfBuffer = await fs.readFile(inputPdfPath);

  // 4. 创建 Worker 线程池
  const workerPool = new WorkerPool(maxWorkers);
  workerPool.init();

  // 5. 分配任务到 Worker
  const tasks = [];
  for (let i = 0; i < pageCount; i++) {
    const task = workerPool.run({
      pdfBuffer: pdfBuffer,
      pageIndex: i,
      scale,
      outputFormat,
      jpegQuality,
      threshold,
      saturation
    });

    task.then(() => {
      if (onProgress) {
        onProgress(i + 1, pageCount);
      }
    });

    tasks.push(task);
  }

  // 6. 收集处理结果
  // console.log('Processing pages...');
  const results = await Promise.allSettled(tasks);

  // 7. 统计成功和失败的页面
  const successResults = [];
  const failedPages = [];

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      successResults.push(result.value);
    } else {
      failedPages.push({ pageIndex: index, error: result.reason.message });
      console.error(`Page ${index + 1} failed:`, result.reason.message);
    }
  });

  if (successResults.length === 0) {
    throw new Error('All pages failed to process');
  }

  // 8. 使用 jsPDF 合并处理后的页面
  console.log(`Merging ${successResults.length} pages into PDF...`);

  // 对结果按页码排序
  successResults.sort((a, b) => a.pageIndex - b.pageIndex);

  // 创建 jsPDF 实例（使用第一页的尺寸）
  const firstPageBuffer = successResults[0].data;
  const firstPageDimensions = await getImageDimensions(firstPageBuffer);

  const widthPX = firstPageDimensions.width / scale;
  const heightPX = firstPageDimensions.height / scale;

  const pdf = new jsPDF({
    orientation: widthPX > heightPX ? 'landscape' : 'portrait',
    unit: 'px',
    format: [widthPX, heightPX],
    compress: true, // 启用 PDF 内容流压缩
    precision: 2 // 减少坐标精度以减小文件大小
  });

  // 添加第一页 - 使用压缩参数以减小 PDF 大小
  const imageFormat = outputFormat === 'jpeg' ? 'JPEG' : 'PNG';
  const compression = outputFormat === 'jpeg' ? 'MEDIUM' : 'FAST';

  pdf.addImage(firstPageBuffer, imageFormat, 0, 0, widthPX, heightPX, undefined, compression);

  // 添加剩余页面
  for (let i = 1; i < successResults.length; i++) {
    const pageBuffer = successResults[i].data;
    const imageDimensions = await getImageDimensions(pageBuffer);

    pdf.addPage([widthPX, heightPX]);
    pdf.addImage(pageBuffer, imageFormat, 0, 0, widthPX, heightPX, undefined, compression);
  }

  // 9. 保存输出 PDF
  const outputBuffer = Buffer.from(pdf.output('arraybuffer'));
  await fs.writeFile(outputPdfPath, outputBuffer);

  // 10. 关闭 Worker 线程池
  await workerPool.terminate();

  // 11. 返回统计信息
  const stats = {
    totalPages: pageCount,
    successPages: successResults.length,
    failedPages: failedPages.length,
    failedPagesDetails: failedPages,
    outputPath: outputPdfPath
  };

  console.log('\n=== Processing Complete ===');
  console.log(`Total pages: ${stats.totalPages}`);
  console.log(`Success: ${stats.successPages}`);
  console.log(`Failed: ${stats.failedPages}`);
  console.log(`Output: ${stats.outputPath}`);

  return stats;
}

/**
 * 获取图片尺寸
 * @param {Buffer} imageBuffer - 图片 Buffer
 * @returns {Promise<{width: number, height: number}>} 图片尺寸
 */
async function getImageDimensions(imageBuffer) {
  const { loadImage } = require('@napi-rs/canvas');
  const image = await loadImage(imageBuffer);
  return {
    width: image.width,
    height: image.height
  };
}

module.exports = {
  removePdfWatermark,
  getPdfPageCount,
  validatePdfFile
};

