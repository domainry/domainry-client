const MAX_LEN = 100;

/**
 * 将任意输入转换为尽量可读且通过 `git check-ref-format --branch` 的分支名。
 * 设计原则：
 * 1) 尽量保留字母数字、点、横线、下划线和斜杠这种“常见安全字符”
 * 2) 其他不合法字符统一替换为连字符 `-`
 * 3) 修正路径段（不以 . 开头、不为 . 或 ..、不以 .lock 结尾）
 * 4) 去除多余/非法结构：连续斜杠、前后斜杠、..、@{、控制字符等
 * 5) 兜底：为空时给默认名，危险开头（-、.）改良
 */
export function toGitBranchName(raw: string, fallback = 'branch'): string {
  // 1) 先截断长度，避免对超长字符串做无意义处理
  let s = (raw ?? '').slice(0, MAX_LEN);

  // 2) 规范化 & 去除控制字符
  s = s
    .normalize('NFC')
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .trim();

  // 3) 统一分隔与替换明显非法字符
  //  - 反斜杠视作路径分隔符
  s = s.replace(/\\/g, '/');

  // 4) 禁止的序列与字符
  //    - 去掉 "@{"
  s = s.replace(/@\{/g, '-');

  //    - 将不在允许集合中的字符替换为连字符
  //      允许集合：字母数字、点、下划线、连字符、斜杠、加号可选（很多人用 release+hotfix）
  //      这里不鼓励空格，统一转为连字符
  s = s.replace(/\s+/g, '-').replace(/[^A-Za-z0-9._\/\-+]/g, '-');

  // 5) 压缩多余的分隔符与点串
  //    - 连续的斜杠 -> 单个
  s = s.replace(/\/{2,}/g, '/');
  //    - 去掉开头/结尾的斜杠
  s = s.replace(/^\/+|\/+$/g, '');
  //    - ".." 不允许，直接用单个点替换（随后会在段级别再修正）
  s = s.replace(/\.\.+/g, '.');

  // 5) 分段修正（逐个路径段保证合法）
  const fixSegment = (seg: string): string => {
    let t = seg;

    // 空段（可能因为清洗产生），用连字符占位
    if (!t) t = '-';

    // 段不能是 "." 或 ".."
    if (t === '.' || t === '..') t = '-';

    // 段不能以 "." 开头（git check-ref-format 要求）
    if (t.startsWith('.')) {
      // 尽量去掉前导点；如果全是点，改为短横
      t = t.replace(/^\.+/, '');
      if (!t) t = '-';
    }

    // 段不能以 ".lock" 结尾
    if (t.endsWith('.lock')) {
      t = `${t.slice(0, -5)}-lok`; // 轻微变形，避免误伤
    }

    // 段末尾避免单独的点（有些工具链对末尾点敏感）
    t = t.replace(/\.+$/, '');

    // 段内再次清理“危险序列”
    // 保守做法：把可能再次出现的保留符替换
    t = t.replace(/[@:~^?\*\[]/g, '-');

    // 段为空则回退
    if (!t) t = '-';
    return t;
  };

  s = s.split('/').map(fixSegment).join('/');

  // 6) 顶层整体修正：不能是单独的 "@"
  if (s === '@') s = 'at';

  // 不要以 "-" 开头（避免命令歧义），若有则前置字母
  if (s.startsWith('-')) s = `x${s}`;

  // 不要以 "." 结尾（保守起见）
  s = s.replace(/\.+$/, '');

  // 7) 兜底：为空则用 fallback
  if (!s) s = fallback;

  return s;
}

export function validBranchName(name: string): boolean {
  return toGitBranchName(name) === name;
}
