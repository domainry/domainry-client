import { Node, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { NodeViewWrapper, type ReactNodeViewProps, ReactNodeViewRenderer } from '@tiptap/react';
import {
  BarChartIcon,
  ClosureIcon,
  CoderIcon,
  DeepResearchIcon,
  DesignModeIcon,
  DocumentIcon,
  ImageIcon,
  LightBulb20Icon,
  PersonalizationIcon,
  RocketIcon,
  SlidesIcon,
  TasksIcon,
  VideoIcon,
  WorkIcon,
} from '@verdent/design/icons';

export type DisplayLabelIconName =
  | 'personalization'
  | 'rocket'
  | 'lightbulb'
  | 'coder'
  | 'design-mode'
  | 'image'
  | 'video'
  | 'work'
  | 'document'
  | 'bar-chart'
  | 'deep-research'
  | 'slides'
  | 'tasks';

export const DISPLAY_LABEL_ICONS = {
  personalization: PersonalizationIcon,
  rocket: RocketIcon,
  lightbulb: LightBulb20Icon,
  coder: CoderIcon,
  'design-mode': DesignModeIcon,
  image: ImageIcon,
  video: VideoIcon,
  work: WorkIcon,
  document: DocumentIcon,
  'bar-chart': BarChartIcon,
  'deep-research': DeepResearchIcon,
  slides: SlidesIcon,
  tasks: TasksIcon,
} satisfies Record<DisplayLabelIconName, typeof PersonalizationIcon>;

export interface DisplayLabelAttrs {
  id: string;
  label: string;
  icon: string;
  placeholder: string;
  message: string;
}

export interface DisplayLabelOptions {
  onRemove?: (id: string) => void;
}

const displayLabelPluginKey = new PluginKey('displayLabel');

const DisplayLabelView = (props: ReactNodeViewProps<HTMLSpanElement>) => {
  const { id, icon, label } = props.node.attrs as DisplayLabelAttrs;
  const LabelIcon = DISPLAY_LABEL_ICONS[icon as DisplayLabelIconName] ?? PersonalizationIcon;

  return (
    <NodeViewWrapper
      as='span'
      className='display-label-node'
      data-display-label
      data-id={id}
      data-icon={icon}
      data-label={label}
      contentEditable={false}
    >
      <LabelIcon size={12} aria-hidden='true' />
      <span>{label}</span>
      {props.editor.isEditable ? (
        <button
          type='button'
          className='display-label-remove'
          aria-label={`Remove ${label}`}
          onMouseDown={event => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={event => {
            event.preventDefault();
            event.stopPropagation();
            const position = props.getPos();
            if (typeof position === 'number') {
              const afterNodePosition = position + props.node.nodeSize;
              const nodeAfter = props.editor.state.doc.resolve(afterNodePosition).nodeAfter;
              const trailingSpaceLength =
                nodeAfter?.isText && nodeAfter.text?.startsWith(' ') ? 1 : 0;
              props.editor
                .chain()
                .focus()
                .deleteRange({
                  from: position,
                  to: afterNodePosition + trailingSpaceLength,
                })
                .run();
            }
          }}
        >
          <ClosureIcon size={12} aria-hidden='true' />
        </button>
      ) : null}
    </NodeViewWrapper>
  );
};

export const DisplayLabelExtension = Node.create<DisplayLabelOptions>({
  name: 'displayLabel',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,

  addOptions() {
    return {
      onRemove: undefined,
    };
  },

  addAttributes() {
    return {
      id: {
        default: '',
        parseHTML: element => element.getAttribute('data-id') ?? '',
      },
      label: {
        default: '',
        parseHTML: element => element.getAttribute('data-label') ?? '',
      },
      icon: {
        default: 'personalization',
        parseHTML: element => element.getAttribute('data-icon') ?? 'personalization',
      },
      placeholder: {
        default: '',
        rendered: false,
      },
      message: {
        default: '',
        rendered: false,
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-display-label]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const { icon, id, label } = node.attrs as DisplayLabelAttrs;
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-display-label': '',
        'data-id': id,
        'data-icon': icon,
        'data-label': label,
      }),
      label,
    ];
  },

  renderText() {
    return '';
  },

  addNodeView() {
    return ReactNodeViewRenderer(DisplayLabelView);
  },

  addProseMirrorPlugins() {
    const onRemove = this.options.onRemove;

    return [
      new Plugin({
        key: displayLabelPluginKey,
        appendTransaction(transactions, oldState, newState) {
          if (!transactions.some(transaction => transaction.docChanged)) return null;

          const previousIds = new Set<string>();
          oldState.doc.descendants(node => {
            if (node.type.name === 'displayLabel') {
              previousIds.add((node.attrs as DisplayLabelAttrs).id);
            }
          });
          if (previousIds.size === 0) return null;

          let hasDisplayLabel = false;
          newState.doc.descendants(node => {
            if (node.type.name === 'displayLabel') {
              hasDisplayLabel = true;
            }
          });
          if (hasDisplayLabel) return null;

          for (const id of previousIds) {
            onRemove?.(id);
          }
          return null;
        },
      }),
    ];
  },
});
