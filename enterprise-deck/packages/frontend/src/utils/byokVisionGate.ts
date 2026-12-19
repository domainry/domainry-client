import type { AgentModel } from '@verdent/main/types';

/**
 * BYOK models run against the user's own provider credentials, so the runtime
 * cannot reroute image turns to the built-in vision fallback model. Image
 * input must therefore stay blocked when a text-only BYOK model is selected.
 */
export function isVisionBlockedByokModel(model: AgentModel | undefined): boolean {
  if (!model) return false;
  const isByok = model.source === 'byok' || model.isCustom === true;
  return isByok && model.supportsImages === false;
}
