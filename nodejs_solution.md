# PDF 去水印系统 - Node.js 实现方案

## 项目概述

本技术方案是对原 Python 版本 PDF 去水印系统的 Node.js 实现，核心功能保持不变。通过使用 `@napi-rs/canvas` 库进行像素级图像处理，使用 `jsPDF` 库进行 PDF 生成和合并，实现高效的医疗文档水印移除。
@napi-rs/canvas 文档为 https://raw.githubusercontent.com/Brooooooklyn/canvas/refs/heads/main/README.md
jsPDF 文档为 https://raw.githubusercontent.com/parallax/jsPDF/refs/heads/master/README.md
---

## 核心技术方案

### 1. 架构设计

#### 1.1 整体架构流程

```
输入PDF → PDF解析和页面分离 → 像素处理 → 临时图像生成 → PDF重建 → PDF合并 → 输出PDF
```

#### 1.2 并行处理架构

- **主进程**：负责 PDF 文件验证、页数统计、结果收集、PDF 合并
- **Worker 池**：使用 Node.js `worker_threads` 进行多线程处理
- **线程通信**：通过消息传递和共享 Buffer 传递处理结果

### 2. 核心算法

#### 2.1 水印检测与移除

**像素判定阈值**：
- 浅色水印的灰度特征：RGB 值在 160-255 范围内
- 颜色饱和度特征：`max(R,G,B) - min(R,G,B) ≤ 10`（接近灰色）
- **处理方式**：将符合条件的像素替换为纯白色 (255, 255, 255)

#### 2.2 分辨率优化

- **2倍分辨率处理**：在转换时采用 2 倍的渲染缩放
- **目的**：确保小字体水印能被精确识别和移除

#### 2.3 图像格式转换流程

```
PDF页面 → Canvas 渲染(2倍分辨率) → 像素处理 → PNG图片 → jsPDF → 合并
```

### 3. 并行处理方案

#### 3.1 任务分配策略

- 每页 PDF 作为一个独立任务
- 任务参数：`{pageIndex, pdfPath}`
- 无任务依赖关系，完全可并行执行

#### 3.2 Worker 线程池配置

- **默认 Worker 数**：CPU 核心数（通过 `os.cpus().length` 获取）
- **可配置参数**：`maxWorkers` 参数
- **任务提交**：使用任务队列模式异步提交
- **结果收集**：使用 Promise.all() 或流式收集结果

#### 3.3 资源管理

- 每个临时文件包含时间戳和随机ID：`temp_page_${timestamp}_${random}.png`
- 处理完成后即时删除临时文件
- 及时释放 Worker 资源，防止内存泄漏

### 4. 错误处理机制

#### 4.1 异常捕获级别

- **文件打开异常**：捕获并报告 PDF 文件损坏或路径错误
- **页面处理异常**：单页失败不影响其他页面
- **线程异常**：捕获 Worker 线程中的错误并中断任务

#### 4.2 容错策略

- 失败页面标记为 `null`，合并时自动跳过
- 最终输出包含所有可处理的页面
- 用户提示中显示失败页数和错误原因

### 5. 性能特点

#### 5.1 时间复杂度

- 单页处理：O(W × H)，其中 W、H 为像素宽高
- 总处理时间：O(总像素数 / 线程数)

#### 5.2 空间复杂度

- 单个临时文件：~原PDF页面大小的 2-4 倍（2倍分辨率）
- 峰值内存：O(线程数 × 单页内存占用)

#### 5.3 优化效果

- 2倍分辨率提高水印检测准确率
- 多线程处理充分利用多核 CPU
- 临时文件流式生成，减少内存压力

---

## 技术栈

| 组件 | 版本      | 用途 |
|------|---------|------|
| @napi-rs/canvas | ^0.1.97 | PDF 页面渲染、像素操作 |
| jsPDF | ^2.5.0  | PDF 生成和合并 |
| pdf-parse | ^1.1.1  | PDF 解析和页数提取 |
| pdfjs-dist | ^4.0.0+ | PDF.js 库，PDF 渲染和内容提取 |
| Node.js | 18.12.0+ | 主要运行环境 |
| worker_threads | 内置库     | 多线程并行处理 |
| fs | 内置库     | 文件系统操作 |
| path | 内置库     | 路径处理 |
| os | 内置库     | 系统信息获取 |

---

## 关键优化点

1. **2倍分辨率处理**：确保小字体水印不被遗漏
2. **Worker 线程池**：充分利用多核 CPU，大幅提升处理速度
3. **流式文件处理**：减少内存占用，及时释放资源
4. **过滤算法优化**：RGB 阈值 + 饱和度双重判定，准确度高
5. **容错机制**：单页失败不影响整体输出

---

## 实现细节

### 主要模块

#### `watermarkProcessor.js` - 核心处理模块

**主要函数**：

```javascript
/**
 * 处理单页 PDF 并移除水印
 * @param {Object} args - 处理参数
 * @param {Buffer} args.pdfBuffer - PDF 文件内容
 * @param {number} args.pageIndex - 页码索引（从0开始）
 * @param {number} args.scale - 渲染缩放因子（默认2）
 * @returns {Promise<Buffer>} 处理后的图片 Buffer
 */
async function processPageAndRemoveWatermark(args) {
  // 1. 使用 PDF.js 解析并渲染页面到 Canvas
  // 2. 遍历像素，检测浅色水印
  // 3. 替换水印像素为白色
  // 4. 返回处理后的图片 Buffer
}

/**
 * 检测像素是否为浅色水印
 * @param {number} r - 红色分量
 * @param {number} g - 绿色分量
 * @param {number} b - 蓝色分量
 * @returns {boolean} 是否为水印像素
 */
function isWatermarkPixel(r, g, b) {
  // 检查 RGB 值是否在 160-255 范围内
  // 检查饱和度是否 <= 10
  // 两个条件都满足则认为是水印
}
```

#### `worker.js` - Worker 线程脚本

```javascript
// Worker 线程中的处理逻辑
// 接收主线程发送的任务
// 调用 watermarkProcessor 处理页面
// 返回处理结果或错误
```

#### `pdfWatermarkRemover.js` - 主控制器

**主要函数**：

```javascript
/**
 * 移除 PDF 水印（主函数）
 * @param {string} inputPdfPath - 输入 PDF 文件路径
 * @param {string} outputPdfPath - 输出 PDF 文件路径
 * @param {Object} options - 配置选项
 * @param {number} options.maxWorkers - 最大 Worker 数
 * @param {number} options.scale - 渲染缩放因子
 * @param {Function} options.onProgress - 进度回调
 * @returns {Promise<Object>} 处理结果统计
 */
async function removePdfWatermark(inputPdfPath, outputPdfPath, options = {}) {
  // 1. 验证 PDF 文件，获取页数
  // 2. 创建 Worker 线程池
  // 3. 分配任务到 Worker
  // 4. 收集处理结果
  // 5. 使用 jsPDF 合并处理后的页面
  // 6. 保存输出 PDF
  // 7. 清理临时文件
  // 8. 返回统计信息
}
```

---

## 使用示例

### 基础用法

```javascript
const { removePdfWatermark } = require('./pdfWatermarkRemover');

// 基本用法
await removePdfWatermark('input.pdf', 'output.pdf');

// 指定选项
await removePdfWatermark('input.pdf', 'output.pdf', {
  maxWorkers: 4,
  scale: 2,
  onProgress: (current, total) => {
    console.log(`处理进度: ${current}/${total}`);
  }
});
```

### 与 Express 集成

```javascript
const express = require('express');
const multer = require('multer');
const { removePdfWatermark } = require('./pdfWatermarkRemover');

const app = express();
const upload = multer({ dest: 'uploads/' });

app.post('/remove-watermark', upload.single('pdf'), async (req, res) => {
  try {
    const inputPath = req.file.path;
    const outputPath = `outputs/${Date.now()}.pdf`;

    await removePdfWatermark(inputPath, outputPath, {
      onProgress: (current, total) => {
        // 可通过 WebSocket 发送进度
      }
    });

    res.download(outputPath);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

---

## 任务列表

### Phase 1：环境搭建与基础功能验证

- [ ] **T1.1** Node.js 环境搭建
  - [ ] 检查 Node.js 版本 >= 18.12.0
  - [ ] 初始化项目：`npm init`
  - [ ] 安装核心依赖：canvas、jsPDF、pdf-parse、pdfjs-dist
  - [ ] 验证 canvas 编译环境（macOS 需要 Xcode 工具链）

- [ ] **T1.2** 项目结构初始化
  - [ ] 创建目录结构：src/、test/、examples/、temp/
  - [ ] 编写 package.json 配置脚本
  - [ ] 初始化 .gitignore

- [ ] **T1.3** PDF 解析模块开发
  - [ ] 实现 PDF 文件读取和验证
  - [ ] 集成 PDF.js 进行页面内容解析
  - [ ] 编写 PDF 页数提取函数
  - [ ] 实现页面渲染到 Canvas 的逻辑

### Phase 2：核心水印移除算法实现

- [ ] **T2.1** 像素处理核心模块
  - [ ] 实现像素遍历和提取逻辑
  - [ ] 编写水印检测函数（RGB 阈值 + 饱和度判定）
  - [ ] 实现像素替换逻辑（修改 Canvas ImageData）
  - [ ] 测试单页水印移除效果

- [ ] **T2.2** Canvas 渲染优化
  - [ ] 实现 2 倍分辨率渲染
  - [ ] 优化 Canvas 内存管理
  - [ ] 测试不同分辨率的效果

- [ ] **T2.3** 图片格式转换
  - [ ] 实现 Canvas 转 PNG 的逻辑
  - [ ] 实现 Canvas 转 PDF 的逻辑
  - [ ] 测试图片质量和文件大小

### Phase 3：Worker 线程池实现

- [ ] **T3.1** Worker 线程通信框架
  - [ ] 编写 Worker 脚本框架
  - [ ] 实现主线程与 Worker 的消息通信
  - [ ] 处理线程中的错误捕获和传递
  - [ ] 测试单个 Worker 的功能

- [ ] **T3.2** Worker 线程池管理
  - [ ] 实现 Worker 线程池类
  - [ ] 实现任务队列和分配逻辑
  - [ ] 实现动态 Worker 扩缩容
  - [ ] 测试多个 Worker 的并行处理

- [ ] **T3.3** 进度监控和回调
  - [ ] 实现进度计算逻辑
  - [ ] 实现进度回调机制
  - [ ] 添加性能指标收集

### Phase 4：PDF 合并与输出

- [ ] **T4.1** 单页 PDF 生成
  - [ ] 使用 jsPDF 从图片生成单页 PDF
  - [ ] 保证页面大小和清晰度
  - [ ] 测试 PDF 输出质量

- [ ] **T4.2** 多页 PDF 合并
  - [ ] 实现 PDF 合并算法
  - [ ] 保持原始页面顺序
  - [ ] 处理页面大小差异

- [ ] **T4.3** 文件输出和清理
  - [ ] 实现临时文件管理
  - [ ] 确保完整处理后删除临时文件
  - [ ] 处理文件删除异常

### Phase 5：错误处理与容错机制

- [ ] **T5.1** 异常捕获和处理
  - [ ] 添加输入验证（文件存在性、格式检查）
  - [ ] 实现单页处理异常捕获
  - [ ] 实现 Worker 异常处理
  - [ ] 编写详细的错误消息

- [ ] **T5.2** 容错策略实现
  - [ ] 实现失败重试机制（可选）
  - [ ] 实现故障转移（单页失败继续处理其他页）
  - [ ] 编写处理统计和报告

- [ ] **T5.3** 日志系统集成
  - [ ] 集成日志库（winston 或 pino）
  - [ ] 实现分级日志记录
  - [ ] 添加调试和性能日志

### Phase 6：测试与验证

- [ ] **T6.1** 单元测试编写
  - [ ] 编写像素检测算法测试
  - [ ] 编写 Canvas 渲染测试
  - [ ] 编写 Worker 通信测试
  - [ ] 目标覆盖率 >= 80%

- [ ] **T6.2** 集成测试
  - [ ] 完整流程的端到端测试
  - [ ] 多页 PDF 处理测试
  - [ ] 边界情况测试（单页、大文件等）

- [ ] **T6.3** 性能测试和基准
  - [ ] 建立不同 PDF 大小的基准数据
  - [ ] 测试不同 Worker 数的性能
  - [ ] 生成性能报告

### Phase 7：功能扩展

- [ ] **T7.1** 参数配置系统
  - [ ] 支持命令行参数
  - [ ] 支持配置文件（JSON）
  - [ ] 实现参数验证

- [ ] **T7.2** CLI 工具开发
  - [ ] 编写命令行接口
  - [ ] 实现进度条显示（使用 cli-progress 等）
  - [ ] 添加详细的帮助信息

- [ ] **T7.3** Web API 服务
  - [ ] 使用 Express 构建 REST API
  - [ ] 实现文件上传和下载
  - [ ] 添加请求验证和速率限制

### Phase 8：文档与部署

- [ ] **T8.1** 使用文档编写
  - [ ] 编写 README（安装、使用、配置）
  - [ ] 编写 API 文档
  - [ ] 编写参数调优指南
  - [ ] 编写常见问题 FAQ

- [ ] **T8.2** 项目打包
  - [ ] 配置 npm 脚本（build、test、start 等）
  - [ ] 创建 package-lock.json
  - [ ] 准备发布到 npm（可选）

- [ ] **T8.3** 部署配置
  - [ ] 编写 Dockerfile
  - [ ] 编写 docker-compose.yml（可选）
  - [ ] 准备生产环境配置

### Phase 9：优化与改进

- [ ] **T9.1** 性能优化
  - [ ] 分析内存占用，优化高峰期内存
  - [ ] 调优 Worker 线程数
  - [ ] 考虑实现流式处理大型 PDF

- [ ] **T9.2** 用户体验优化
  - [ ] 改进错误提示信息
  - [ ] 添加实时进度反馈
  - [ ] 支持处理中断和恢复

- [ ] **T9.3** 算法优化
  - [ ] 收集真实医疗文档样本
  - [ ] 微调水印检测参数
  - [ ] 考虑自适应参数调整

---

## 技术难点和解决方案

### 难点 1：PDF 页面渲染到 Canvas

**问题**：canvas 库不能直接解析 PDF，需要先转换。

**解决方案**：使用 PDF.js 库解析 PDF，获取每页的内容，然后在 Node.js canvas 上渲染。

### 难点 2：像素级精确水印检测

**问题**：医疗文档中水印参数多样，简单阈值可能失效。

**解决方案**：
- 使用双重判定：RGB 范围 + 饱和度
- 支持参数配置化
- 收集样本进行参数微调

### 难点 3：多线程间的内存管理

**问题**：Canvas 对象和大型 Buffer 在线程间传输造成内存压力。

**解决方案**：
- 使用 Transferable Objects 在线程间转移 Buffer 所有权
- 及时释放 Canvas 对象
- 监控内存占用，必要时限制并发任务数

### 难点 4：jsPDF 合并保持原始排版

**问题**：从图片重建 PDF 可能失去原始的文本可选性等特性。

**解决方案**：
- 接受这个限制，将输出 PDF 作为最终显示版本
- 考虑保留原始 PDF 的元数据（如标题、作者等）

---

## 风险评估

| 风险 | 可能性 | 影响 | 缓解措施 |
|------|--------|------|---------|
| Canvas 编译失败 | 中 | 高 | 提供预编译二进制、Docker 支持 |
| 大文件内存溢出 | 中 | 高 | 流式处理、分批处理、内存监控 |
| 水印参数不适配 | 高 | 中 | 参数可配置、样本库、参数建议 |
| Worker 线程池死锁 | 低 | 高 | 超时机制、进程监控 |
| PDF 格式兼容性 | 中 | 中 | 测试多种 PDF 类型、错误恢复 |
| 临时文件清理失败 | 低 | 中 | 定期清理机制、磁盘监控 |

---

## 后续优化方向

1. **GPU 加速**：使用 WebGL 或 CUDA 加速像素操作
2. **机器学习**：训练模型自动检测最优水印参数
3. **云端处理**：支持云存储、批量处理和异步任务
4. **Web 前端**：提供 React/Vue 前端界面
5. **性能监控**：实时监控处理进度和资源占用
6. **增量处理**：支持仅处理修改的页面

---

## 总结

该 Node.js 版本 PDF 去水印系统通过结合**像素级图像处理**、**多线程并行处理**和**容错机制**，实现了高效、稳定的医疗文档水印移除功能。相比 Python 版本，Node.js 版本具有以下优势：

- **更好的异步 I/O**：充分利用事件驱动特性
- **更强的扩展性**：易于集成 Web 服务、CLI 工具等
- **跨平台部署**：使用 Docker 容器化，简化部署
- **生态丰富**：npm 生态提供丰富的工具和库

系统设计充分考虑了可扩展性、容错性和性能优化，具有较强的工程质量和使用价值。

