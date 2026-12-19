import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { SetUpIcon } from '@verdent/design/icons';
import { IconButton, type IconButtonProps } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';

import { appController } from '../../models/AppController';

interface AppSettingButtonProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  hideTooltipArrow?: boolean;
  className?: string;
  tooltipPlacement?: IconButtonProps['placement'];
}

export const AppSettingButton = observer(
  ({
    onOpenChange: setIsPopoverOpen,
    hideTooltipArrow,
    className,
    tooltipPlacement,
  }: AppSettingButtonProps) => {
    useLingui();

    return (
      <IconButton
        icon={<SetUpIcon strokeWidth={1.6} className='text-black-clear-65-v2' />}
        tooltip={t`Settings`}
        hideTooltipArrow={hideTooltipArrow}
        placement={tooltipPlacement}
        className={className}
        onPress={() => {
          setIsPopoverOpen(false);
          appController.openSettings();
        }}
        size='md'
      />
    );
  },
);
