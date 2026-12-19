import { useEffect, useState } from 'react';

import { appController } from '@/models/AppController';

import { hasOnboardingTourShown } from './OnboardingTourController';
import type { OnboardingConfig } from './types';

const RESOLVE_TIMEOUT_MS = 2000;
const RESOLVE_INTERVAL_MS = 100;

function hasOnboardingAnchor(anchorId: string): boolean {
  return document.querySelector(`[data-onboarding-id="${anchorId}"]`) !== null;
}

/**
 * Find the first unshown tour whose anchors are in the DOM.
 * When `strict` is true, stop at the first unshown tour even if its anchors
 * aren't available yet (return null to keep waiting).
 * When `strict` is false, skip unshown tours without anchors (fallback).
 */
function resolve(configs: OnboardingConfig[], strict: boolean): OnboardingConfig | null {
  if (!appController.user.isReady) return null;

  for (const config of configs) {
    if (hasOnboardingTourShown(config.tourId)) continue;

    const available = config.steps.some(step => hasOnboardingAnchor(step.anchorId));
    if (available) return config;

    // In strict mode, don't skip to lower priority tours — wait for this one
    if (strict) return null;
  }
  return null;
}

/**
 * Pick the first tour that hasn't been shown and whose anchors exist in the DOM.
 * Configs are evaluated in array order (index 0 = highest priority).
 *
 * During the first 2s, higher priority unshown tours block lower ones (strict).
 * After timeout, falls back to any available tour (relaxed).
 */
export function useOnboardingQueue(
  configs: OnboardingConfig[],
  triggerKey?: string,
  enabled = true,
): OnboardingConfig | null {
  const [active, setActive] = useState<OnboardingConfig | null>(null);

  useEffect(() => {
    if (!enabled) {
      setActive(null);
      return;
    }

    let cancelled = false;
    const deadline = Date.now() + RESOLVE_TIMEOUT_MS;

    const poll = () => {
      if (cancelled) return;

      // Phase 1: strict — wait for highest priority tour's anchors
      const strict = Date.now() < deadline;
      const result = resolve(configs, strict);

      if (result) {
        setActive(result);
        return;
      }

      if (strict) {
        setTimeout(poll, RESOLVE_INTERVAL_MS);
      }
      // Phase 2: strict=false already ran, nothing found — no tour to show
    };

    poll();
    return () => {
      cancelled = true;
    };
  }, [configs, enabled, triggerKey]);

  return active;
}
