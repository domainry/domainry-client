/**
 * 从 Markdown 中提取第一个 H1 标题
 */
export function extractFirstH1(markdown: string): string | null {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : null;
}

/**
 * 将文本转换为 slug（小写、去特殊符号、空格转连字符）
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s\u4e00-\u9fa5-]/g, '') // 保留字母、数字、中文、空格、连字符
    .replace(/\s+/g, '-') // 空格转连字符
    .replace(/-+/g, '-') // 多个连字符合并
    .replace(/^-+|-+$/g, ''); // 去除首尾连字符
}

/**
 * 生成唯一的 Plan 文件相对路径
 * @param baseSlug 基础 slug
 * @param existsCheck 检查文件是否存在的函数
 * @returns 唯一的文件名（不含路径前缀）
 */
export async function uniquePlanFilename(
  baseSlug: string,
  existsCheck: (filename: string) => Promise<boolean>,
): Promise<string> {
  let filename = `${baseSlug}.plan.md`;
  let counter = 2;

  while (await existsCheck(filename)) {
    filename = `${baseSlug}-${counter}.plan.md`;
    counter++;
  }

  return filename;
}

/**
 * 生成默认的 Plan 文件名（基于时间戳）
 */
export function generateDefaultPlanSlug(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hour = String(now.getHours()).padStart(2, '0');
  const minute = String(now.getMinutes()).padStart(2, '0');
  return `plan-${year}${month}${day}-${hour}${minute}`;
}
