import { appController } from '@/models/AppController';
import type { PreviewNavigationRequest } from '@/models/workbenchNavigation';

export type OpenUrlInPreviewOptions = PreviewNavigationRequest;

type DefaultOpenUrlInPreview = (options: OpenUrlInPreviewOptions) => void | Promise<void>;
type OpenUrlInPreviewHandler = (
  options: OpenUrlInPreviewOptions,
  openDefault: DefaultOpenUrlInPreview,
) => boolean;

let openUrlInPreviewHandler: OpenUrlInPreviewHandler | null = null;

export function installOpenUrlInPreviewHandler(handler: OpenUrlInPreviewHandler): () => void {
  openUrlInPreviewHandler = handler;
  return () => {
    if (openUrlInPreviewHandler === handler) {
      openUrlInPreviewHandler = null;
    }
  };
}

export function openUrlInPreview(options: OpenUrlInPreviewOptions): void | Promise<void> {
  const { url } = options;
  if (!url) return;
  console.info(
    `[browser-new-tab] phase=preview.dispatch handler=${openUrlInPreviewHandler ? 'true' : 'false'} project=${options.projectRef ? `${options.projectRef.source}:${options.projectRef.projectId}` : '-'} url=${url}`,
  );
  const openDefault: DefaultOpenUrlInPreview = request => {
    console.info(
      `[browser-new-tab] phase=preview.default project=${request.projectRef ? `${request.projectRef.source}:${request.projectRef.projectId}` : '-'} url=${request.url} routes=${request.routes?.map(route => route.path).join(',') ?? '-'}`,
    );
    if (!appController.router) throw new Error('Workbench navigation is not ready');
    return appController.router.openPreview(request);
  };
  if (openUrlInPreviewHandler?.(options, openDefault)) return;
  return openDefault(options);
}
