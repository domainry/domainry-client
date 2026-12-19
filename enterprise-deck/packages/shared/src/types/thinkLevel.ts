/**
 * Single 模式的 ThinkLevel 配置
 * agentModel 为具体的 model key
 */
export interface SingleThinkLevel {
  thinkLevel: number;
}

/**
 * Preset 模式的 ThinkLevel 配置
 * agentModel 为实际的 model key
 * presetId 保存 preset id 用于恢复
 * thinkLevel 表示当前 mode 对应的思考级别
 */
export interface PresetThinkLevel {
  thinkLevel: number;
  presetId: string;
  multiModelEnabled?: boolean;
}

/**
 * 历史数据兼容：无 thinkLevel 相关字段
 * 使用空接口而非 Record<string, never> 避免类型兼容性问题
 */

export type LegacyThinkLevel = object;

/**
 * ThinkLevel 联合类型
 */
export type ThinkLevelConfig = SingleThinkLevel | PresetThinkLevel | LegacyThinkLevel;
