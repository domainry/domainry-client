import { t } from '@lingui/core/macro';

export type ChatMode = 'normal' | 'plan' | 'manager' | 'longrun';

/**
 * Resolve user-facing label for a chat mode.
 *
 * Note: `longrun` is the engineering name (long-running orchestrator session).
 * It is presented as "Goal mode" in user-facing copy across all surfaces.
 */
export function modeLabel(mode: ChatMode): string {
  switch (mode) {
    case 'plan':
      return t`Plan mode`;
    case 'manager':
      return t`Manager mode`;
    case 'longrun':
      return t`Goal mode`;
    default:
      return t`Normal mode`;
  }
}
