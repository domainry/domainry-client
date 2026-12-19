/**
 * Auto model routing — shared virtual-model-key contract.
 *
 * ModelSelector 里的 "Auto" 是虚拟模型：selection/agentModel 持久化为
 * `auto:<mode>` 形式的 key（不存在于 model catalog）。主进程 channel 识别
 * 该前缀后映射为路由哨兵 + 档位配置，绝不把虚拟 key 交给 agent runtime。
 */

export const AUTO_MODEL_KEY_PREFIX = 'auto:';

export type AutoRoutingMode = 'lite' | 'balance' | 'performance';

export const AUTO_ROUTING_MODES: readonly AutoRoutingMode[] = [
  'lite',
  'balance',
  'performance',
];

export const AUTO_MODEL_LABELS: Record<AutoRoutingMode, string> = {
  lite: 'Auto · Efficiency',
  balance: 'Auto · Balance',
  performance: 'Auto · Performance',
};

export function isAutoModelKey(key: string | undefined): boolean {
  return typeof key === 'string' && key.startsWith(AUTO_MODEL_KEY_PREFIX);
}

export function buildAutoModelKey(mode: AutoRoutingMode): string {
  return `${AUTO_MODEL_KEY_PREFIX}${mode}`;
}

/** 解析虚拟 key 的档位；非法档位返回 undefined（调用方需兜底）。 */
export function parseAutoModelKey(key: string | undefined): AutoRoutingMode | undefined {
  if (!key || !key.startsWith(AUTO_MODEL_KEY_PREFIX)) return undefined;
  const mode = key.slice(AUTO_MODEL_KEY_PREFIX.length);
  return (AUTO_ROUTING_MODES as readonly string[]).includes(mode)
    ? (mode as AutoRoutingMode)
    : undefined;
}
