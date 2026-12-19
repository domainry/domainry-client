import type { AgentModel } from '@verdent/main/types';

import type { CustomPreset } from '@verdent/shared';
import { makeAutoObservable, observable, runInAction } from 'mobx';

import { getSystemPresets, type ModelPreset, type SystemPreset } from '../constants/modelPreset';
import { ipcService } from '../services/IPCService';
import { isExternalAgentModelKey } from '../utils/externalAgentModel';
import { generatePresetId, isMultiModel } from '../utils/modelPresetUtils';
import type { ModelSelectionData } from '../utils/modelSelectionStorage';

export type SystemPresetOverride = Partial<
  Pick<
    SystemPreset,
    | 'agentModel'
    | 'planModel'
    | 'description'
    | 'costMultiplier'
    | 'defaultReasoningLevel'
    | 'reasoningLevels'
  >
>;

class PresetModel {
  customPresets: CustomPreset[] = [];
  systemPresets: SystemPreset[] = [];
  private systemPresetOverrides = new Map<string, SystemPresetOverride>();

  constructor() {
    makeAutoObservable(this, {
      customPresets: observable,
      systemPresets: observable,
    });
  }

  initSystemPresets(): void {
    this.systemPresets = this.applySystemPresetOverrides(getSystemPresets());
  }

  setSystemPresetOverrides(overrides: Record<string, SystemPresetOverride>): void {
    this.systemPresetOverrides = new Map(Object.entries(overrides));
    if (this.systemPresets.length > 0) {
      this.systemPresets = this.applySystemPresetOverrides(this.systemPresets);
    }
  }

  updateSystemPresetsFromCatalog(
    catalog:
      | {
          solution?: {
            presets?: Array<{
              id: string;
              name: string;
              description?: string;
              isDefault?: boolean;
              agentModel?: string;
              planModels?: string[];
              costMultiplier?: number;
              defaultReasoningLevel?: number;
              reasoningLevels?: Array<{ level: number; label: string; hideLabel?: boolean }>;
            }>;
          };
        }
      | null
      | undefined,
    agentModels: AgentModel[] = [],
  ): void {
    const defaultPresets = getSystemPresets();
    const presetSolutions = catalog?.solution?.presets;

    if (!Array.isArray(presetSolutions) || presetSolutions.length === 0) {
      this.systemPresets = this.applySystemPresetOverrides(defaultPresets);
      return;
    }

    const allModelAliases = new Map<string, string>();
    const writeAliases = (model: AgentModel, preserveExisting: boolean) => {
      const candidates = [
        model.key,
        model.label,
        this.buildTokenSignature(model.key),
        this.buildTokenSignature(model.label),
      ].filter(Boolean);
      for (const candidate of candidates) {
        if (preserveExisting && allModelAliases.has(candidate)) {
          continue;
        }
        allModelAliases.set(candidate, model.key);
      }
    };
    // First pass: builtin models (non-byok, non-external-agent) take priority so
    // their aliases (e.g. label "GPT-5.4") are not shadowed by CLI agent models
    // (e.g. codex/gpt-5.4) or BYOK models that share the same label.
    for (const model of agentModels) {
      const isByok = model.key.startsWith('byok:');
      const isExternalAgent = isExternalAgentModelKey(model.key);
      if (isByok || isExternalAgent) {
        continue;
      }
      writeAliases(model, false);
    }
    // Second pass: byok / external-agent models only fill in aliases that no
    // builtin model already claimed.
    for (const model of agentModels) {
      const isByok = model.key.startsWith('byok:');
      const isExternalAgent = isExternalAgentModelKey(model.key);
      if (!isByok && !isExternalAgent) {
        continue;
      }
      writeAliases(model, true);
    }

    const updatedPresets = defaultPresets.map(preset => {
      const nextPreset = this.buildPresetFromSolution(preset, allModelAliases, presetSolutions);
      return nextPreset ?? preset;
    });

    this.systemPresets = this.applySystemPresetOverrides(updatedPresets);
  }

  get allPresets(): ModelPreset[] {
    return [...this.systemPresets, ...this.customPresets];
  }

  findPreset(id: string): ModelPreset | undefined {
    return this.allPresets.find(p => p.id === id);
  }

  isPresetAvailable(preset: ModelPreset, availableModels: Array<{ key: string }>): boolean {
    const availableModelKeys = new Set(availableModels.map(model => model.key));
    if (!availableModelKeys.has(preset.agentModel)) {
      return false;
    }

    return preset.planModel
      .split(',')
      .filter(Boolean)
      .every(modelKey => availableModelKeys.has(modelKey));
  }

  getEffectiveModels(selection: ModelSelectionData): {
    agentModel: string;
    planModel: string;
  } {
    if (selection.type === 'single') {
      return {
        agentModel: selection.id,
        planModel: selection.id,
      };
    }

    const preset = this.findPreset(selection.id);
    if (!preset) {
      const fallback = 'claude-sonnet-5';
      return {
        agentModel: fallback,
        planModel: fallback,
      };
    }

    return {
      agentModel: preset.agentModel,
      planModel: preset.planModel,
    };
  }

  // Add a new method to get effective models with subagent checks
  async getEffectiveModelsWithSubagentCheck(selection: ModelSelectionData): Promise<{
    agentModel: string;
    planModel: string;
  }> {
    const basicModels = this.getEffectiveModels(selection);

    // Check if Multi-Model Planner is disabled for performance preset
    if (
      selection.type === 'preset' &&
      selection.id === 'performance' &&
      isMultiModel(basicModels.planModel)
    ) {
      try {
        const multiModelPlanner = await ipcService.subagents.findByName('Multi-Model Planner');
        if (multiModelPlanner?.disabled) {
          // Use agentModel instead of planModel when Multi-Model Planner is disabled
          return {
            agentModel: basicModels.agentModel,
            planModel: basicModels.agentModel,
          };
        }
      } catch (error) {
        console.warn('Failed to check Multi-Model Planner status:', error);
      }
    }

    return basicModels;
  }

  getDisplayName(
    selection: ModelSelectionData,
    agentModels: { key: string; label: string }[] = [],
  ): string {
    if (selection.type === 'single') {
      const model = agentModels.find(m => m.key === selection.id);
      return model?.label || selection.id;
    }
    const preset = this.findPreset(selection.id);
    return preset?.name || 'Prime mode';
  }

  isMultiModel(presetId: string): boolean {
    const preset = this.findPreset(presetId);
    if (!preset) return false;
    return isMultiModel(preset.planModel);
  }

  private applySystemPresetOverrides(presets: SystemPreset[]): SystemPreset[] {
    if (this.systemPresetOverrides.size === 0) {
      return presets;
    }

    return presets.map(preset => {
      const override = this.systemPresetOverrides.get(preset.id);
      return override ? { ...preset, ...override } : preset;
    });
  }

  private buildPresetFromSolution(
    preset: SystemPreset,
    aliasMap: Map<string, string>,
    solutions:
      | Array<{
          id: string;
          name: string;
          description?: string;
          isDefault?: boolean;
          agentModel?: string;
          planModels?: string[];
          costMultiplier?: number;
          defaultReasoningLevel?: number;
          reasoningLevels?: Array<{ level: number; label: string; hideLabel?: boolean }>;
        }>
      | undefined,
  ): SystemPreset | null {
    const matchedSolution = solutions?.find(solution => solution.id === preset.id);
    if (!matchedSolution) {
      return null;
    }

    const agentModel = this.resolveModelKey(matchedSolution.agentModel, aliasMap);
    const planModel = (matchedSolution.planModels ?? [])
      .map(model => this.resolveModelKey(model, aliasMap))
      .filter((value): value is string => Boolean(value))
      .join(',');

    if (!agentModel || !planModel) {
      return null;
    }

    // Prefer remote-provided think level; fall back to the preset's built-in defaults.
    const defaultReasoningLevel =
      matchedSolution.defaultReasoningLevel ?? preset.defaultReasoningLevel;
    const reasoningLevels =
      matchedSolution.reasoningLevels && matchedSolution.reasoningLevels.length > 0
        ? matchedSolution.reasoningLevels
        : preset.reasoningLevels;

    return {
      ...preset,
      description: matchedSolution.description ?? preset.description,
      agentModel,
      planModel,
      ...(matchedSolution.costMultiplier !== undefined
        ? { costMultiplier: matchedSolution.costMultiplier }
        : {}),
      ...(defaultReasoningLevel !== undefined ? { defaultReasoningLevel } : {}),
      ...(reasoningLevels ? { reasoningLevels } : {}),
    };
  }

  private resolveModelKey(
    rawModel: string | undefined,
    aliasMap: Map<string, string>,
  ): string | undefined {
    if (!rawModel) {
      return undefined;
    }

    return aliasMap.get(rawModel) ?? aliasMap.get(this.buildTokenSignature(rawModel));
  }

  private buildTokenSignature(value: string | undefined): string {
    if (!value) {
      return '';
    }

    return value
      .toLowerCase()
      .split(/[^a-z0-9]+/i)
      .filter(Boolean)
      .sort()
      .join(':');
  }
}

export { PresetModel };
