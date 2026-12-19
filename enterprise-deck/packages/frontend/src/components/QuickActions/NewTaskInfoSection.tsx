import { t } from '@lingui/core/macro';
import { ClosureIcon, LightBulbLitIcon } from '@verdent/design/icons';
import { Tooltip } from '@verdent/design/v2';
import clsx from 'clsx';
import { useTheme } from '../ThemeContext';
import type {
  NewTaskInfoCardContentNode,
  NewTaskInfoImageNode,
  NewTaskInfoSection as NewTaskInfoSectionConfig,
} from './quickActionsConfig';

function ConfiguredImage({ node, className }: { node: NewTaskInfoImageNode; className: string }) {
  const { theme } = useTheme();
  const src = node.sources ? node.sources[theme === 'dark' ? 'dark' : 'light'] : node.src;

  return <img src={src} alt={node.alt ?? ''} className={className} />;
}

function InfoCardContent({ node }: { node: NewTaskInfoCardContentNode }) {
  switch (node.type) {
    case 'title':
      return (
        <h3 className='min-w-0 break-words text-[14px] font-medium leading-[22px] text-black-clear-85-v2'>
          {node.text}
        </h3>
      );
    case 'description':
      return (
        <p className='min-w-0 break-words text-[12px] leading-[18px] text-black-clear-65-v2'>
          {node.text}
        </p>
      );
    case 'image':
      return <ConfiguredImage node={node} className='h-auto w-full shrink-0' />;
  }
}

interface NewTaskInfoSectionProps {
  info: NewTaskInfoSectionConfig;
  isCompact: boolean;
  onDismiss: () => void;
}

export function NewTaskInfoSection({ info, isCompact, onDismiss }: NewTaskInfoSectionProps) {
  const { theme } = useTheme();

  return (
    <div className='relative flex flex-col gap-3'>
      {info.dismissible && (
        <Tooltip
          content={t`Don't show again`}
          placement='top-end'
          triggerClassName='absolute right-0 top-0 z-10 inline-flex'
        >
          <button
            type='button'
            aria-label={t`Don't show again`}
            onClick={onDismiss}
            className='flex size-4 items-center justify-center text-black-clear-35-v2'
          >
            <ClosureIcon size={16} />
          </button>
        </Tooltip>
      )}

      {info.content.map((node, index) => {
        const key = `${node.type}-${index}`;
        const previousNode = info.content[index - 1];
        switch (node.type) {
          case 'title':
            return (
              <h2
                key={key}
                className='px-0.5 pr-6 text-[14px] font-medium leading-[22px] text-black-clear-85-v2'
              >
                {node.text}
              </h2>
            );
          case 'description':
            return (
              <p
                key={key}
                className={clsx(
                  'px-0.5 text-[12px] leading-[18px] text-black-clear-65-v2',
                  previousNode?.type === 'title' && '-mt-3',
                )}
              >
                {node.text}
              </p>
            );
          case 'image':
            return <ConfiguredImage key={key} node={node} className='h-auto w-full' />;
          case 'cards':
            return (
              <div
                key={key}
                className={clsx(
                  'grid gap-3',
                  isCompact ? 'grid-cols-1' : 'new-task-info-cards-aligned grid-cols-3',
                )}
              >
                {node.items.map(card => (
                  <article
                    key={card.id}
                    className={clsx(
                      'min-w-0 overflow-hidden rounded-[10px] p-4',
                      isCompact
                        ? 'flex flex-col gap-2'
                        : 'new-task-info-card-aligned grid',
                    )}
                    style={{
                      backgroundImage: card.background[theme === 'dark' ? 'dark' : 'light'],
                    }}
                  >
                    {card.content.map((cardNode, cardNodeIndex) => (
                      <InfoCardContent
                        key={`${cardNode.type}-${cardNodeIndex}`}
                        node={cardNode}
                      />
                    ))}
                  </article>
                ))}
              </div>
            );
          case 'callout':
            return (
              <div
                key={key}
                className='flex w-full items-center gap-1.5 rounded-[10px] border border-black-clear-4-v2 bg-background-manger-modal-v2 px-4 py-3 text-black-clear-65-v2'
              >
                {node.icon === 'lightbulb' && <LightBulbLitIcon className='size-3.5 shrink-0' />}
                <p className='min-w-0 flex-1 text-[12px] leading-[18px]'>{node.text}</p>
              </div>
            );
        }
      })}
    </div>
  );
}
