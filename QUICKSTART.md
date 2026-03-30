# PDFClean 快速开始指南

## 安装状态 ✅

你的 `pdfclean` 命令行工具已经成功安装并配置完成!

## 已安装的依赖

- ✅ @napi-rs/canvas (^0.1.62) - PDF 渲染和像素处理
- ✅ jspdf (^2.5.1) - PDF 生成
- ✅ pdfjs-dist (^4.0.379) - PDF 解析
- ✅ pdf-parse (^1.1.1) - PDF 页数提取
- ✅ yargs (^17.7.2) - 命令行参数解析
- ✅ cli-progress (^3.12.0) - 进度条显示
- ✅ chalk (^4.1.2) - 终端颜色输出

## 使用方法

### 1. 基础使用

```bash
# 处理 PDF 文件(自动生成 input_clean.pdf)
pdfclean input.pdf

# 指定输出文件名
pdfclean input.pdf -o output.pdf
```

### 2. 高级选项

```bash
# 使用 4 个 Worker 线程
pdfclean input.pdf -w 4

# 使用 3 倍渲染缩放(更高质量)
pdfclean input.pdf -s 3

# 组合使用
pdfclean input.pdf -o clean.pdf -w 4 -s 3

# 禁用进度条
pdfclean input.pdf --no-progress
```

### 3. 查看帮助

```bash
# 查看版本
pdfclean --version

# 查看帮助信息
pdfclean --help
```

## 程序化使用

如果你想在 Node.js 代码中使用:

```javascript
const { removePdfWatermark } = require('./src/pdfWatermarkRemover');

// 基本用法
await removePdfWatermark('input.pdf', 'output.pdf');

// 带进度回调
await removePdfWatermark('input.pdf', 'output.pdf', {
  maxWorkers: 4,
  scale: 2,
  onProgress: (current, total) => {
    console.log(`进度: ${current}/${total}`);
  }
});
```

或者运行示例文件:

```bash
node example.js
```

## 项目结构

```
pdf_img/
├── bin/
│   └── cli.js              # CLI 命令入口
├── src/
│   ├── index.js            # 主模块导出
│   ├── pdfWatermarkRemover.js  # 核心控制器
│   ├── watermarkProcessor.js   # 水印检测和移除算法
│   ├── worker.js           # Worker 线程脚本
│   └── workerPool.js       # Worker 线程池管理
├── example.js              # 使用示例
├── package.json            # 项目配置
└── README.md               # 完整文档
```

## 水印检测原理

系统使用双重判定机制:

1. **RGB 范围**: 像素值在 160-255 范围内
2. **饱和度**: max(R,G,B) - min(R,G,B) ≤ 10

满足两个条件的像素被识别为水印并替换为白色。

## 性能优化建议

### Worker 线程数选择

- **轻量级 PDF**: 使用默认值(CPU 核心数)
- **大文件 PDF**: `-w 2` 或 `-w 4` 避免内存压力
- **小文件批量**: 使用最大核心数

### 渲染缩放选择

- **标准质量**: `-s 2` (默认,推荐)
- **高质量**: `-s 3` (处理时间更长)
- **快速处理**: `-s 1.5` (质量略降)

### 内存优化

如果遇到内存问题:

```bash
# 降低并发和缩放
pdfclean large.pdf -w 2 -s 1.5
```

## 测试命令

验证工具是否正常工作:

```bash
# 检查版本
pdfclean --version

# 查看帮助
pdfclean --help

# 如果你有测试 PDF 文件
pdfclean test.pdf -o test_clean.pdf
```

## 故障排查

### 命令未找到

如果显示 "command not found":

```bash
cd /Users/wangchong/CODE/self/pdf_img
npm link
```

### 依赖问题

如果遇到依赖错误:

```bash
cd /Users/wangchong/CODE/self/pdf_img
rm -rf node_modules package-lock.json
npm install
npm link
```

### 查看详细错误

使用 DEBUG 环境变量:

```bash
DEBUG=1 pdfclean input.pdf
```

## 下一步

1. 准备一个带水印的 PDF 文件
2. 运行 `pdfclean yourfile.pdf`
3. 查看生成的 `yourfile_clean.pdf`

享受使用 PDFClean! 🎉

