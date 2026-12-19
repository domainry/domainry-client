import { NodeViewWrapper, ReactNodeViewProps } from '@tiptap/react';
import { Tooltip } from '@verdent/design';

import { CommandIcon } from '@verdent/design/icons';
import { InlineNode } from '../InlineNode';
import { createSuggestionElement } from '../shared/SuggestionElement';

const SlashInlineNode = (props: ReactNodeViewProps) => {
  const isCommandValid = true;

  const content = (
    <NodeViewWrapper
      as='span'
      data-command-element
      data-text={props.node.attrs.text}
      data-title={props.node.attrs.title}
      className='align-middle'
    >
      <InlineNode
        prefix={
          <CommandIcon
            size={12}
            className={isCommandValid ? 'text-[#06B7DB]' : 'text-red-500'}
          />
        }
        text={props.node.attrs.title}
        className={isCommandValid ? undefined : '!text-red-500'}
      />
    </NodeViewWrapper>
  );

  if (!isCommandValid) {
    return (
      <Tooltip content='Command is no longer available' placement='top'>
        {content}
      </Tooltip>
    );
  }

  return content;
};

export const SlashElement = createSuggestionElement({
  name: 'command',
  prefix: '/',
  className: 'text-blue-500',
  nodeIdentityAttribute: 'data-command-element',
  dataAttrs: ['text', 'title'],
  reactElement: SlashInlineNode,
});
