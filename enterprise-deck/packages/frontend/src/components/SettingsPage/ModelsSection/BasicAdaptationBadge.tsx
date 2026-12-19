import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Tooltip } from '@verdent/design/v2';
import { SubtleBadge } from '../../common/SubtleBadge';

export function BasicAdaptationBadge({
  isTooltipOpen,
  showTooltip = true,
}: {
  isTooltipOpen?: boolean;
  showTooltip?: boolean;
}) {
  useLingui();

  const badge = <SubtleBadge data-testid='basic-adaptation-badge'>{t`Basic adaptation`}</SubtleBadge>;

  if (!showTooltip) return badge;

  return (
    <Tooltip
      content={t`Some capabilities are not reported by this model server. Available settings depend on the model.`}
      placement='top'
      offset={4}
      shouldFlip={false}
      isOpen={isTooltipOpen}
      classNames={{ base: 'basic-adaptation-tooltip pointer-events-none z-[100010]' }}
    >
      {badge}
    </Tooltip>
  );
}
