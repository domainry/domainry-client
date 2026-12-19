import { ToastProvider as DesignToastProvider } from '@verdent/design/v2';

export const ToastProvider = () => {
  return <DesignToastProvider placement='top-right' maxVisibleToasts={3} toastOffset={48} />;
};

export const WebToastProvider = () => {
  return <DesignToastProvider placement='top-right' maxVisibleToasts={3} toastOffset={48} />;
};
