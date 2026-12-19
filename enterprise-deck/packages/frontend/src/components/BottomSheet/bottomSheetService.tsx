import type { ReactNode } from 'react';
import { BottomSheet } from '@verdent/app-shared-ui';

import { createPortalModal } from '../portalHostService';

// ---------------------------------------------------------------------------
// bottomSheetService — 命令式打开 BottomSheet
//   适合"点按钮临时弹一层"的场景（模型选择、附件菜单、引用操作菜单等），
//   不需要 caller 自己 lift state。
//
// 与 createPortalModal 协作：单例注册一次，全局复用；同一时刻只有一个 sheet。
// 如果未来需要堆叠（嵌套二级 sheet），再扩出 sheetStack 即可，当前保持简单。
// ---------------------------------------------------------------------------

export interface BottomSheetOptions {
  title?: ReactNode;
  content: ReactNode;
  maxHeight?: string;
  showHandle?: boolean;
  showCloseButton?: boolean;
  sheetClassName?: string;
  backdropClassName?: string;
  /** 关闭回调（包括用户主动关、点遮罩、Esc、下拉关闭）。 */
  onClose?: () => void;
}

interface InternalProps extends BottomSheetOptions {
  /** Service-only: 在内部 close 时通知调用方。 */
  __onCloseExternal?: () => void;
}

const controller = createPortalModal<InternalProps>(({ isOpen, onClose, ...rest }) => {
  const handleClose = () => {
    rest.__onCloseExternal?.();
    onClose();
  };
  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={handleClose}
      title={rest.title}
      content={rest.content}
      maxHeight={rest.maxHeight}
      sheetClassName={rest.sheetClassName}
      backdropClassName={rest.backdropClassName}
      showHandle={rest.showHandle}
      showCloseButton={rest.showCloseButton}
    />
  );
});

export const bottomSheetService = {
  show(options: BottomSheetOptions): { close: () => void } {
    controller.open({ ...options, __onCloseExternal: options.onClose });
    return { close: () => controller.close() };
  },
  close(): void {
    controller.close();
  },
};
