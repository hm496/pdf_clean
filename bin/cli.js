#!/usr/bin/env node

const yargs = require('yargs/yargs');
const { hideBin } = require('yargs/helpers');
const path = require('path');
const fs = require('fs');
const cliProgress = require('cli-progress');
const { removePdfWatermark } = require('../src/pdfWatermarkRemover');

// 解析命令行参数
const argv = yargs(hideBin(process.argv))
  .usage('Usage: $0 <input> [options]')
  .command('$0 <input>', 'Remove watermark from PDF file', (yargs) => {
    yargs.positional('input', {
      describe: 'Input PDF file path',
      type: 'string'
    });
  })
  .option('output', {
    alias: 'o',
    describe: 'Output PDF file path',
    type: 'string'
  })
  .option('workers', {
    alias: 'w',
    describe: 'Maximum number of worker threads',
    type: 'number',
    default: require('os').cpus().length
  })
  .option('scale', {
    alias: 'S',
    describe: 'Render scale factor (higher = better quality)',
    type: 'number',
    default: 2
  })
  .option('format', {
    alias: 'f',
    describe: 'Output image format (jpeg or png)',
    type: 'string',
    choices: ['jpeg', 'png'],
    default: 'jpeg'
  })
  .option('quality', {
    alias: 'q',
    describe: 'JPEG quality (0.0-1.0, only for JPEG format)',
    type: 'number',
    default: 0.9
  })
  .option('threshold', {
    alias: 't',
    describe: 'RGB threshold for watermark detection (0-255)',
    type: 'number',
    default: 160
  })
  .option('saturation', {
    alias: 's',
    describe: 'Saturation threshold for grayish detection',
    type: 'number',
    default: 20
  })
  .option('no-progress', {
    describe: 'Disable progress bar',
    type: 'boolean',
    default: false
  })
  .example('$0 input.pdf', 'Remove watermark from input.pdf')
  .example('$0 input.pdf -o output.pdf', 'Specify output file')
  .example('$0 input.pdf -w 4 -S 3', 'Use 4 workers with 3x scale')
  .example('$0 input.pdf -f png' , 'Use PNG format (lossless)')
  .example('$0 input.pdf -f jpeg -q 0.9', 'Use JPEG with 90% quality')
  .example('$0 input.pdf -t 160 -s 20', 'Custom watermark detection thresholds')
  .help('h')
  .alias('h', 'help')
  .version('1.0.0')
  .alias('v', 'version')
  .argv;

/**
 * 主函数
 */
async function main() {
  try {
    const inputPath = path.resolve(argv.input);

    // 检查输入文件是否存在
    if (!fs.existsSync(inputPath)) {
      console.error(`Error: Input file not found: ${inputPath}`);
      process.exit(1);
    }

    // 生成默认输出路径
    const outputPath = argv.output
      ? path.resolve(argv.output)
      : path.join(
          path.dirname(inputPath),
          `${path.basename(inputPath, '.pdf')}_clean.pdf`
        );

    // 检查输出文件是否已存在
    if (fs.existsSync(outputPath)) {
      console.warn(`Warning: Output file already exists and will be overwritten: ${outputPath}`);
    }

    // 创建进度条
    let progressBar = null;
    if (!argv.noProgress) {
      progressBar = new cliProgress.SingleBar({
        format: 'Processing |{bar}| {percentage}% | {value}/{total} pages',
        barCompleteChar: '\u2588',
        barIncompleteChar: '\u2591',
        hideCursor: true
      });
    }

    // 进度回调
    let progressStarted = false;
    const onProgress = (current, total) => {
      if (!progressBar) return;

      if (!progressStarted) {
        progressBar.start(total, 0);
        progressStarted = true;
      }

      progressBar.update(current);

      if (current === total) {
        progressBar.stop();
      }
    };

    // 验证参数
    if (argv.format === 'jpeg' && (argv.quality < 0 || argv.quality > 1)) {
      console.error('Error: JPEG quality must be between 0.0 and 1.0');
      process.exit(1);
    }

    // 执行水印移除
    const startTime = Date.now();

    const stats = await removePdfWatermark(inputPath, outputPath, {
      maxWorkers: argv.workers,
      scale: argv.scale,
      outputFormat: argv.format,
      jpegQuality: argv.quality,
      threshold: argv.threshold,
      saturation: argv.saturation,
      onProgress
    });

    const endTime = Date.now();
    const duration = ((endTime - startTime) / 1000).toFixed(2);

    // 获取文件大小
    const inputStats = fs.statSync(inputPath);
    const outputStats = fs.statSync(outputPath);
    const inputSizeMB = (inputStats.size / 1024 / 1024).toFixed(2);
    const outputSizeMB = (outputStats.size / 1024 / 1024).toFixed(2);
    const compressionRatio = ((1 - outputStats.size / inputStats.size) * 100).toFixed(1);

    // 显示结果
    console.log('\n✅  去除水印完成!');
    console.log(`⏱️ 耗时: ${duration}s`);
    // console.log(`📄 Processed: ${stats.successPages}/${stats.totalPages} pages`);
    // console.log(`📦 Format: ${argv.format.toUpperCase()}${argv.format === 'jpeg' ? ` (quality: ${argv.quality})` : ''}`);
    console.log(`📊 大小: ${inputSizeMB} MB → ${outputSizeMB} MB (${compressionRatio > 0 ? `-${compressionRatio}` : `+${Math.abs(compressionRatio)}`}%)`);

    if (stats.failedPages > 0) {
      console.warn(`⚠️  Failed pages: ${stats.failedPages}`);
      stats.failedPagesDetails.forEach((failed) => {
        console.warn(`   - Page ${failed.pageIndex + 1}: ${failed.error}`);
      });
    }

    console.log(`💾 已存到: ${outputPath}`);

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error);

    if (error.stack && process.env.DEBUG) {
      console.error('\nStack trace:');
      console.error(error.stack);
    }

    process.exit(1);
  }
}

// 运行主函数
main();

