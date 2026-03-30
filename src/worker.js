const { parentPort } = require('worker_threads');
const { processPageAndRemoveWatermark } = require('./watermarkProcessor');

/**
 * Worker 线程处理逻辑
 * 接收主线程发送的任务，处理页面，返回结果或错误
 */
parentPort.on('message', async (task) => {
  try {
    const { id, args } = task;

    // 调用处理函数
    const result = await processPageAndRemoveWatermark(args);

    // 返回成功结果
    parentPort.postMessage({
      id,
      success: true,
      data: result,
      pageIndex: args.pageIndex
    });
  } catch (error) {
    // 返回错误信息
    parentPort.postMessage({
      id,
      success: false,
      error: error.message,
      pageIndex: task.args.pageIndex
    });
  }
});

