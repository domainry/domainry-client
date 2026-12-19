/**
 * marshalling - JSON 序列化/反序列化工具
 *
 * 参考 VSCode 的实现，用于安全地序列化和反序列化对象以存储到 IndexedDB。
 * 解决 Monaco 编辑器对象无法直接被结构化克隆的问题。
 */

/**
 * 将对象序列化为 JSON 字符串
 * @param obj 要序列化的对象
 * @returns JSON 字符串
 */
export function stringify(obj: unknown): string {
  return JSON.stringify(obj);
}

/**
 * 从 JSON 字符串反序列化为对象
 * @param text JSON 字符串
 * @returns 反序列化后的对象
 */
export function parse(text: string): any {
  return JSON.parse(text);
}

/**
 * 安全的序列化函数，失败时返回 undefined
 * @param obj 要序列化的对象
 * @returns JSON 字符串或 undefined
 */
export function safeStringify(obj: unknown): string | undefined {
  try {
    return JSON.stringify(obj);
  } catch (error) {
    console.warn('[marshalling] 序列化失败:', error);
    return undefined;
  }
}

/**
 * 安全的反序列化函数，失败时返回 undefined
 * @param text JSON 字符串
 * @returns 反序列化后的对象或 undefined
 */
export function safeParse<T = any>(text: string): T | undefined {
  try {
    return JSON.parse(text);
  } catch (error) {
    console.warn('[marshalling] 反序列化失败:', error);
    return undefined;
  }
}
