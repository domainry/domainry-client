 // 下游 provider 返回错误（proxy error_code = 80010）

/**
 * Verdent proxy 下游 provider 错误的业务码。
 * 与 packages/agent-base/core/src/errors.ts PROXY_CODE_MAP 中的 80010 对应。
 */
const BYOK_UPSTREAM_PROVIDER_ERROR_CODE = 80010;

/**
 * 检测 stream_error.text / Error.message 中是否包含 BYOK 下游 provider 错误
 * （proxy error_code = 80010）。兼容两种载体：
 *   1) classifyError 之前的原始 JSON 字符串（含 `"error_code":80010`）
 *   2) classifyError 之后的 ErrorCode 字符串（`BYOK_UPSTREAM_PROVIDER_ERROR`）
 */
export function isByokUpstreamProviderError(error: string): boolean {
  if (!error || typeof error !== 'string') return false;
  if (error.toLowerCase().includes('byok_upstream_provider_error')) return true;
  // 容忍 JSON 内部各种空白格式：{"error_code":80010} / { "error_code" : 80010 }
  return /"error_code"\s*:\s*80010\b/.test(error);
}

/**
 * 检测是否是BYOK相关错误 - 包括 4 种 BYOK 配置错误 + 1 种下游 provider 错误（80010）
 */
export function isByokApiError(error: string): boolean {
  if (!error || typeof error !== 'string') return false;

  const errorLower = error.toLowerCase();

  return (
    errorLower.includes('type_required') ||
    errorLower.includes('type_not_allowed') ||
    errorLower.includes('unsupported byok provider') ||
    isByokUpstreamProviderError(error)
  );
}

/**
 * 从错误消息中提取BYOK提供商类型
 */
export function extractByokProvider(error: string): string {
  if (!error) return '';

  const errorLower = error.toLowerCase();
  if (errorLower.includes('openai')) return 'openai';
  if (errorLower.includes('anthropic')) return 'anthropic';
  if (errorLower.includes('openrouter')) return 'openrouter';

  return '';
}

/**
 * 从 80010 错误体中尽力提取 provider 真实错误文案。
 * 用于日志 / 后续可选展示。优先级：
 *   provider_error.body.error.message → provider_error.body.message → provider_error.raw_body
 * 找不到时返回 undefined。
 */
export function extractProviderErrorMessage(error: string): string | undefined {
  if (!error || typeof error !== 'string') return undefined;

  // 在字符串中找到第一个看起来像顶层 JSON 的子串（错误信息常被包成
  // `Verdent proxy request failed (xxx): {json} [diag]` 这种形式）。
  const firstBrace = error.indexOf('{');
  const lastBrace = error.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace <= firstBrace) return undefined;

  const slice = error.slice(firstBrace, lastBrace + 1);
  let parsed: unknown;
  try {
    parsed = JSON.parse(slice);
  } catch {
    return undefined;
  }

  if (!parsed || typeof parsed !== 'object') return undefined;
  const providerError = (parsed as Record<string, unknown>).provider_error;
  if (!providerError || typeof providerError !== 'object') return undefined;

  const pe = providerError as Record<string, unknown>;
  const body = pe.body;
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>;
    const errField = b.error;
    if (errField && typeof errField === 'object') {
      const msg = (errField as Record<string, unknown>).message;
      if (typeof msg === 'string' && msg.trim()) return msg;
    }
    if (typeof b.message === 'string' && b.message.trim()) return b.message;
  }
  if (typeof pe.raw_body === 'string' && pe.raw_body.trim()) return pe.raw_body;

  return undefined;
}

export { BYOK_UPSTREAM_PROVIDER_ERROR_CODE };
