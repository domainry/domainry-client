import { MonacoThemeService } from './MonacoThemeService';

const registeredServices = [MonacoThemeService];

export { MonacoThemeService } from './MonacoThemeService';
export {
  initShikiHighlighter,
  getShikiHighlighter,
  isShikiReady,
  SUPPORTED_LANGS,
} from './ShikiHighlighter';

export function ensureMonacoThemeServicesRegistered(): void {
  for (const serviceCtor of registeredServices) {
    if (!serviceCtor) {
      throw new Error('MonacoTheme 服务注册失败');
    }
  }

  void MonacoThemeService;
}
