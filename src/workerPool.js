const { Worker } = require('worker_threads');
const path = require('path');
const os = require('os');

/**
 * Worker 线程池管理类
 */
class WorkerPool {
  /**
   * 创建 Worker 线程池
   * @param {number} maxWorkers - 最大 Worker 数量
   */
  constructor(maxWorkers = os.cpus().length) {
    this.maxWorkers = maxWorkers;
    this.workers = [];
    this.queue = [];
    this.taskIdCounter = 0;
    this.activeTasks = new Map();
    this.isTerminating = false; // 标记是否正在关闭
  }

  /**
   * 初始化 Worker 线程池
   */
  init() {
    const workerPath = path.join(__dirname, 'worker.js');

    for (let i = 0; i < this.maxWorkers; i++) {
      const worker = new Worker(workerPath);

      worker.on('message', (message) => {
        this._handleMessage(worker, message);
      });

      worker.on('error', (error) => {
        console.error(`Worker error:`, error);
      });

      worker.on('exit', (code) => {
        // 只有在非正常退出且不是主动关闭时才报错
        if (code !== 0 && !this.isTerminating) {
          console.error(`Worker unexpectedly stopped with exit code ${code}`);
        }
      });

      this.workers.push({ worker, busy: false });
    }
  }

  /**
   * 处理 Worker 返回的消息
   * @param {Worker} worker - Worker 实例
   * @param {Object} message - 消息对象
   */
  _handleMessage(worker, message) {
    const { id, success, data, error, pageIndex } = message;

    // 获取对应的任务 Promise
    const task = this.activeTasks.get(id);
    if (!task) {
      console.error(`Task ${id} not found`);
      return;
    }

    // 标记 Worker 为空闲
    const workerItem = this.workers.find((w) => w.worker === worker);
    if (workerItem) {
      workerItem.busy = false;
    }

    // 删除活动任务
    this.activeTasks.delete(id);

    // 完成 Promise
    if (success) {
      task.resolve({ pageIndex, data });
    } else {
      task.reject(new Error(error));
    }

    // 处理队列中的下一个任务
    this._processQueue();
  }

  /**
   * 处理任务队列
   */
  _processQueue() {
    if (this.queue.length === 0) {
      return;
    }

    // 找到空闲的 Worker
    const workerItem = this.workers.find((w) => !w.busy);
    if (!workerItem) {
      return;
    }

    // 从队列中取出任务
    const task = this.queue.shift();

    // 标记 Worker 为忙碌
    workerItem.busy = true;

    // 发送任务给 Worker
    workerItem.worker.postMessage({
      id: task.id,
      args: task.args
    });
  }

  /**
   * 提交任务
   * @param {Object} args - 任务参数
   * @returns {Promise} Promise 对象
   */
  run(args) {
    return new Promise((resolve, reject) => {
      const taskId = this.taskIdCounter++;

      // 创建任务对象
      const task = {
        id: taskId,
        args,
        resolve,
        reject
      };

      // 存储活动任务
      this.activeTasks.set(taskId, task);

      // 添加到队列
      this.queue.push(task);

      // 尝试处理队列
      this._processQueue();
    });
  }

  /**
   * 关闭 Worker 线程池
   */
  async terminate() {
    this.isTerminating = true; // 设置关闭标志
    const promises = this.workers.map((workerItem) =>
      workerItem.worker.terminate()
    );
    await Promise.all(promises);
    this.workers = [];
  }
}

module.exports = WorkerPool;

