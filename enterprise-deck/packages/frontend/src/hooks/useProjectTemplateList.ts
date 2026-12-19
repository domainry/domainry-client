import { useLingui } from '@lingui/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectTemplateSummary } from '../types/projectTemplate';

import {
  localizeProjectTemplateSummary,
} from '../services/projectTemplateApi';

export interface UseProjectTemplateListReturn {
  items: ProjectTemplateSummary[];
  isLoading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Fetch the public project-template list from the CDN manifest. Runs only in
 * web mode; in desktop mode this hook returns an empty list and never makes
 * a network call, so callers can still mount it unconditionally.
 *
 * Errors are exposed via `error` and never thrown; the gallery hides itself
 * silently when the request fails so home page rendering is unaffected.
 */
export function useProjectTemplateList(): UseProjectTemplateListReturn {
  const isWeb = false;
  const { i18n } = useLingui();
  const [items, setItems] = useState<ProjectTemplateSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(isWeb);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
      setItems([]);
      setIsLoading(false);
      setError(null);
      return;

  }, [isWeb, reloadKey]);

  const reload = useCallback(() => {
    setReloadKey(k => k + 1);
  }, []);

  const localizedItems = useMemo(
    () => items.map(item => localizeProjectTemplateSummary(item, i18n.locale)),
    [items, i18n.locale],
  );

  return { items: localizedItems, isLoading, error, reload };
}
