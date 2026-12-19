import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ReviseIcon, SessBrowserIcon } from '@verdent/design/icons';
import React, { useState } from 'react';
import { CodeBlock } from '@/components/CodeBlock';
import ShinyText from '@/components/ShinyText';
import { getSimplifiedToolActionText } from '@/utils/tools';
import { ExpandableWithHeader } from '../../common/ExpandableWithHeader';
import { SolidToolWrapper } from '../../common/SolidToolWrapper';
import type { BaseToolProps } from '../../hooks/helpers';

interface DefaultToolProps extends BaseToolProps {
  renderLabel?: (expanded: boolean) => string;
  icon?: React.ReactNode;
  loadingIcon?: React.ReactNode;
  showIconAfterDisclosure?: boolean;
  renderResult?: () => React.ReactNode;
  hideParameters?: boolean;
  hideResultLabel?: boolean;
  disableExpansion?: boolean;
}

const normalizeToString = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return t`[Unable to display content]`;
  }
};

const DefaultTool: React.FC<DefaultToolProps> = React.memo(props => {
  useLingui();
  const { tool } = props;
  const isBrowserTool = tool.toolName.startsWith('browser_');
  const icon =
    props.icon ||
    (isBrowserTool ? (
      <SessBrowserIcon size={16} className='text-black-clear-45-v2' />
    ) : (
      <ReviseIcon size={16} className='text-black-clear-45-v2' />
    ));
  const renderLabel =
    props.renderLabel ||
    (() =>
      isBrowserTool
        ? getSimplifiedToolActionText(
            tool.toolName,
            tool.toolInput as Record<string, unknown> | undefined,
          )
        : tool.toolName);
  const [isExpanded, setIsExpanded] = useState(false);
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
  // Unified loading treatment: keep the fixed tool-type icon while loading
  // (callers may supply a custom fixed icon via loadingIcon); the shimmer on
  // the label is the loading indicator.
  const displayIcon = isLoading ? (props.loadingIcon ?? icon) : icon;
  const hasResult = Boolean(tool.toolResult) || Boolean(props.renderResult);

  const label = renderLabel(isLoading);

  return (
    <ExpandableWithHeader
      defaultIcon={displayIcon}
      iconAfterDisclosure={props.showIconAfterDisclosure ? displayIcon : undefined}
      renderLabel={() => (isLoading ? <ShinyText>{label}</ShinyText> : label)}
      expanded={isExpanded}
      onExpandChange={setIsExpanded}
      disabled={props.disableExpansion}
    >
      <div className='pt-1'>
        <SolidToolWrapper className='!rounded-[12px]'>
          <div className='flex flex-col gap-3 p-3'>
            {!props.hideParameters &&
              tool.toolInput &&
              Object.keys(tool.toolInput).length > 0 && (
                <div>
                  <div className='mb-2 text-[14px] font-normal leading-5 text-black-clear-85-v2'>
                    <Trans>Parameters:</Trans>
                  </div>
                  <div className='max-h-[150px] overflow-x-hidden overflow-y-auto rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-black-clear-2-v2 p-3 [&>div>div]:!border-0'>
                    <CodeBlock
                      code={normalizeToString(tool.toolInput)}
                      language='json'
                      wrap
                      className='!border-none !bg-transparent text-[13px] leading-5'
                    />
                  </div>
                </div>
              )}

            {hasResult && (
              <div>
                {!props.hideResultLabel && (
                  <div className='mb-2 text-[14px] font-normal leading-5 text-black-clear-85-v2'>
                    <Trans>Result:</Trans>
                  </div>
                )}
                {props.renderResult ? (
                  props.renderResult()
                ) : (
                  <div className='max-h-[300px] overflow-x-hidden overflow-y-auto rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-black-clear-2-v2 p-3 [&>div>div]:!border-0'>
                    <CodeBlock
                      code={normalizeToString(tool.toolResult)}
                      language='json'
                      wrap
                      className='!border-none !bg-transparent text-[13px] leading-5'
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </SolidToolWrapper>
      </div>
    </ExpandableWithHeader>
  );
});

export default DefaultTool;
