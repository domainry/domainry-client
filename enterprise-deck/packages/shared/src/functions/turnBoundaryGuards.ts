import type { TurnBoundaryId } from '../types/index.js';

/**
 * 判断当前 turn 边界 id 是否仍然指向 legacy SQLite message id。
 *
 * 约定：
 * - number: legacy deck messageRepo 主键
 * - string: ts-agent durable turn boundary id
 */
export function isLegacyTurnBoundaryId(value: TurnBoundaryId | null | undefined): value is number {
  return typeof value === 'number';
}
