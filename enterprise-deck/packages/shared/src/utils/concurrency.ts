/**
 * 并发控制工具 - 限制同时执行的异步任务数量
 * 替代 p-limit 等第三方库，零依赖实现
 */

/**
 * 批量处理任务，限制并发数量
 * @param items 待处理的数据项
 * @param processor 处理函数，接收单个数据项返回 Promise
 * @param concurrency 最大并发数（默认 5）
 * @returns 所有处理结果的数组（保持顺序）
 */
export async function batchProcess<T, R>(
  items: T[],
  processor: (item: T, index: number) => Promise<R>,
  concurrency = 5,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  const executing: Promise<void>[] = [];
  const currentIndex = 0;

  for (let i = 0; i < items.length; i++) {
    const index = i;
    const item = items[index];

    // 创建任务
    const task = processor(item, index).then(result => {
      results[index] = result;
    });

    executing.push(task);

    // 当达到并发上限时，等待其中一个完成
    if (executing.length >= concurrency) {
      await Promise.race(executing);
      // 移除已完成的任务
      const completedIndex = executing.findIndex(p => {
        // 检查 promise 是否已完成（通过包装检测）
        let isResolved = false;
        p.then(() => {
          isResolved = true;
        }).catch(() => {
          isResolved = true;
        });
        return isResolved;
      });
      if (completedIndex !== -1) {
        executing.splice(completedIndex, 1);
      }
    }
  }

  // 等待所有剩余任务完成
  await Promise.all(executing);
  return results;
}

/**
 * 批量处理任务（忽略单个失败）
 * @param items 待处理的数据项
 * @param processor 处理函数
 * @param concurrency 最大并发数
 * @returns 成功的结果数组（失败项被过滤）
 */
export async function batchProcessAllSettled<T, R>(
  items: T[],
  processor: (item: T, index: number) => Promise<R>,
  concurrency = 5,
): Promise<R[]> {
  const results = await batchProcess(
    items,
    async (item, index) => {
      try {
        return { status: 'fulfilled' as const, value: await processor(item, index) };
      } catch (error) {
        return { status: 'rejected' as const, reason: error };
      }
    },
    concurrency,
  );

  return results.filter(r => r.status === 'fulfilled').map(r => r.value);
}
