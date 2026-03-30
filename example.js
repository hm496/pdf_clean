/**
 * PDFClean 使用示例
 */

const { removePdfWatermark } = require('./src/pdfWatermarkRemover');
const path = require('path');

async function example1() {
  console.log('=== Example 1: 基础用法 ===');

  await removePdfWatermark(
    path.join(__dirname, '005.pdf'),
    path.join(__dirname, 'output.pdf')
  );
}

async function example2() {
  console.log('\n=== Example 2: 带进度回调 ===');

  await removePdfWatermark(
    path.join(__dirname, 'input.pdf'),
    path.join(__dirname, 'output_with_progress.pdf'),
    {
      maxWorkers: 4,
      scale: 2,
      onProgress: (current, total) => {
        const percentage = ((current / total) * 100).toFixed(1);
        console.log(`处理进度: ${current}/${total} (${percentage}%)`);
      }
    }
  );
}

async function example3() {
  console.log('\n=== Example 3: 高质量处理 ===');

  await removePdfWatermark(
    path.join(__dirname, 'input.pdf'),
    path.join(__dirname, 'output_high_quality.pdf'),
    {
      maxWorkers: 2,
      scale: 3, // 3倍渲染,更高质量
      onProgress: (current, total) => {
        console.log(`📄 ${current}/${total} 页已完成`);
      }
    }
  );
}

// 运行示例
async function runExamples() {
  try {
    // 选择要运行的示例
    // await example1();
    await example2();
    // await example3();

    console.log('\n✅ 所有示例执行完成!');
  } catch (error) {
    console.error('❌ 错误:', error.message);
    if (process.env.DEBUG) {
      console.error(error.stack);
    }
  }
}

// 如果直接运行此文件
if (require.main === module) {
  runExamples();
}

module.exports = {
  example1,
  example2,
  example3
};

