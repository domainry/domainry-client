import { telemetry } from '@/utils/telemetry';
import { setToastErrorReporter } from './ToastController';

export function installToastTelemetryReporter(): void {
  setToastErrorReporter(({ errorCode, errorMessage }) => {
    telemetry.error('error_toast', {
      error_code: errorCode,
      error_message: errorMessage,
    });
  });
}
