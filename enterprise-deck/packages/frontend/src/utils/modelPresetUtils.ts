import { nanoid } from 'nanoid';

export function isMultiModel(planModel: string): boolean {
  return planModel.split(',').filter(Boolean).length > 1;
}

export function formatMultiplier(value: number | [number, number]): string {
  if (Array.isArray(value)) {
    return `${value[0]}x-${value[1]}x`;
  }
  return `${value}x`;
}

export interface ModelCostInfo {
  key: string;
  costMultiplier?: number;
}

export function calcCustomPresetCost(
  agentModel: string,
  planModel: string,
  models: ModelCostInfo[],
): number {
  const agentModelInfo = models.find(m => m.key === agentModel);
  const planModelInfo = models.find(m => m.key === planModel);

  const agentCost = agentModelInfo?.costMultiplier ?? 1;
  const planCost = planModelInfo?.costMultiplier ?? 1;
  return (agentCost + planCost) / 2;
}

export interface PresetCostInput {
  costMultiplier?: number | [number, number];
  isSystem?: boolean;
  agentModelKey: string;
  planModelKey: string;
}

const MULTI_MODEL_COST_MULTIPLIER = 1.35;

export function getPresetCostDisplay(
  preset: PresetCostInput,
  models: ModelCostInfo[],
): string | null {
  if (preset.costMultiplier !== undefined) {
    return formatMultiplier(preset.costMultiplier);
  }
  if (!preset.isSystem) {
    const baseCost = calcCustomPresetCost(preset.agentModelKey, preset.planModelKey, models);
    const finalCost = isMultiModel(preset.planModelKey)
      ? baseCost * MULTI_MODEL_COST_MULTIPLIER
      : baseCost;
    return `${finalCost.toFixed(2)}x`;
  }
  return null;
}

export function generatePresetId(): string {
  return `custom-${nanoid()}`;
}
