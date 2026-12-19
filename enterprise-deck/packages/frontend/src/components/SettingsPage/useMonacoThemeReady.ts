import { useEffect, useState } from 'react';

import { ensureShikiMonacoReady } from '../FileEditor/workspace/monacoRuntime';

/**
 * Settings-side Monaco editors share the same Shiki themes as the file editor.
 * Themes are only registered after the highlighter boots, so gate rendering on
 * it to avoid falling back to Monaco's built-in palette.
 */
export function useMonacoThemeReady(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void ensureShikiMonacoReady().then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return ready;
}
