import { useEffect, useState } from 'react';
import {
  listBrowserPreviewIntents,
  subscribeBrowserPreviewIntents,
  type BrowserPreviewIntent,
} from '../../../services/editor/BrowserPreviewIntentStore';
import type { BrowserPreviewTarget } from './BrowserPreviewTargetMenu';

function intentToPreviewTarget(intent: BrowserPreviewIntent): BrowserPreviewTarget {
  let origin = intent.sourceUrl;
  try {
    origin = new URL(intent.sourceUrl).origin;
  } catch {
    // Keep the source URL as the display identity.
  }

  return {
    id: intent.id,
    projectId: intent.projectId,
    projectSource: intent.projectSource,
    title: intent.title,
    url: intent.sourceUrl,
    origin,
    urlPath: intent.urlPath,
    routes: intent.routes,
    port: null,
    lastSeenAt: null,
    updatedAt: intent.updatedAt,
    isPreview: true,
  };
}

export function useBrowserPreviewTargets(managerSessionId: string | undefined, disabled: boolean) {
  const [targets, setTargets] = useState<BrowserPreviewTarget[]>([]);

  useEffect(() => {
    if (disabled || !managerSessionId) {
      setTargets([]);
      return;
    }

    const refresh = () => {
      const nextTargets = listBrowserPreviewIntents(managerSessionId, 8).map(intentToPreviewTarget);
      setTargets(nextTargets);
      console.info(
        `[browser-new-tab] phase=targets.ready manager=${managerSessionId} source=intent-cache count=${nextTargets.length} targets=${nextTargets.map(target => `${target.projectSource}:${target.projectId}:${target.urlPath}`).join('|') || '-'}`,
      );
    };
    refresh();
    return subscribeBrowserPreviewIntents(refresh);
  }, [disabled, managerSessionId]);

  return { targets, isLoading: false };
}
