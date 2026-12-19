import type { LocaleCode } from '@/services/i18n/locales';
import type { JSONContent } from '@tiptap/core';

import type { DisplayLabelIconName } from '../RichTextEditor/DisplayLabel/DisplayLabelExtension';
import demoQuickActions from './quickActions.demo.json';

export type LocalizedText =
  | string
  | {
      default: string;
      translations?: Partial<Record<LocaleCode, string>>;
    };

export type NewTaskPromptContentNode =
  | {
      type: 'text';
      text: string;
    }
  | {
      type: 'placeholder';
      placeholder: string;
      value?: string;
      autoFocus?: boolean;
    };

type RawNewTaskPromptContentNode =
  | {
      type: 'text';
      text: string;
    }
  | {
      type: 'placeholder';
      slotId: string;
      placeholder: string;
      value?: string;
      autoFocus?: boolean;
    };

export interface NewTaskEditorInput {
  prompt?: string;
  content?: NewTaskPromptContentNode[];
}

interface RawNewTaskEditorInput {
  prompt?: string;
  content?: RawNewTaskPromptContentNode[];
}

interface LocalizedEditorInput {
  default: RawNewTaskEditorInput;
  translations?: Partial<Record<LocaleCode, RawNewTaskEditorInput>>;
}

export interface NewTaskPromptOption extends NewTaskEditorInput {
  id: string;
  title: string;
}

export interface NewTaskPromptGroup {
  id: string;
  label: string;
  icon?:
    | 'cloud'
    | 'system'
    | 'tags'
    | 'mobile'
    | 'document'
    | 'bar-chart'
    | 'deep-research'
    | 'slides';
  prompts: NewTaskPromptOption[];
}

export type NewTaskInfoImageNode =
  | {
      type: 'image';
      src: string;
      sources?: never;
      alt?: string;
    }
  | {
      type: 'image';
      src?: never;
      sources: {
        light: string;
        dark: string;
      };
      alt?: string;
    };

export type NewTaskInfoCardContentNode =
  | {
      type: 'title' | 'description';
      text: string;
    }
  | NewTaskInfoImageNode;

export interface NewTaskInfoCard {
  id: string;
  content: NewTaskInfoCardContentNode[];
  background: {
    light: string;
    dark: string;
  };
}

export type NewTaskInfoContentNode =
  | {
      type: 'title' | 'description';
      text: string;
    }
  | NewTaskInfoImageNode
  | {
      type: 'cards';
      items: NewTaskInfoCard[];
    }
  | {
      type: 'callout';
      text: string;
      icon?: 'lightbulb';
    };

export interface NewTaskInfoSection {
  dismissible?: boolean;
  content: NewTaskInfoContentNode[];
}

interface RawNewTaskPromptOption {
  id: string;
  title: LocalizedText;
  input: LocalizedEditorInput;
}

interface RawNewTaskPromptGroup {
  id: string;
  label: LocalizedText;
  icon?: NewTaskPromptGroup['icon'];
  prompts: RawNewTaskPromptOption[];
}

type RawNewTaskInfoCardContentNode =
  | {
      type: 'title';
      text: LocalizedText;
    }
  | {
      type: 'description';
      text: LocalizedText;
    }
  | NewTaskInfoImageNode;

interface RawNewTaskInfoCard {
  id: string;
  content: RawNewTaskInfoCardContentNode[];
  background: {
    light: string;
    dark: string;
  };
}

type RawNewTaskInfoContentNode =
  | {
      type: 'title';
      text: LocalizedText;
    }
  | {
      type: 'description';
      text: LocalizedText;
    }
  | NewTaskInfoImageNode
  | {
      type: 'cards';
      items: RawNewTaskInfoCard[];
    }
  | {
      type: 'callout';
      text: LocalizedText;
      icon?: 'lightbulb';
    };

interface RawNewTaskInfoSection {
  dismissible?: boolean;
  content: RawNewTaskInfoContentNode[];
}

interface RawNewTaskQuickActionBase {
  id: string;
  label: LocalizedText;
  shortLabel?: LocalizedText;
  icon?: DisplayLabelIconName;
  scope?: QuickActionScope;
}

export type RawNewTaskQuickAction = RawNewTaskQuickActionBase &
  (
    | {
        kind: 'explore';
        message?: LocalizedText;
        placeholder: LocalizedText;
        input: LocalizedEditorInput;
        promptGroups?: RawNewTaskPromptGroup[];
        info?: RawNewTaskInfoSection;
      }
    | {
        kind: 'send';
        message: LocalizedText;
      }
  );

interface NewTaskQuickActionBase {
  id: string;
  label: string;
  shortLabel?: string;
  icon?: DisplayLabelIconName;
  scope?: QuickActionScope;
}

export type QuickActionScope = 'manager' | 'project';

export type NewTaskQuickAction = NewTaskQuickActionBase &
  (
    | ({
      kind: 'explore';
      message?: string;
      placeholder: string;
      promptGroups?: NewTaskPromptGroup[];
      info?: NewTaskInfoSection;
    } & NewTaskEditorInput)
    | {
        kind: 'send';
        message: string;
      }
  );

export const RAW_QUICK_ACTIONS_DEMO = demoQuickActions as RawNewTaskQuickAction[];

function resolveLocalizedText(value: LocalizedText, locale: LocaleCode): string {
  if (typeof value === 'string') return value;
  return value.translations?.[locale]?.trim() || value.default;
}

function resolveEditorInput(
  input: LocalizedEditorInput,
  locale: LocaleCode,
): NewTaskEditorInput {
  const resolved = input.translations?.[locale] ?? input.default;
  return {
    prompt: resolved.prompt,
    content: resolved.content?.map(node => {
      if (node.type === 'text') return node;
      const { slotId: _slotId, ...editorNode } = node;
      return editorNode;
    }),
  };
}

function resolveInfo(
  info: RawNewTaskInfoSection | undefined,
  locale: LocaleCode,
): NewTaskInfoSection | undefined {
  if (!info) return undefined;
  return {
    ...info,
    content: info.content.map<NewTaskInfoContentNode>(node => {
      if (node.type === 'title' || node.type === 'description' || node.type === 'callout') {
        return { ...node, text: resolveLocalizedText(node.text, locale) };
      }
      if (node.type === 'cards') {
        return {
          ...node,
          items: node.items.map(item => ({
            ...item,
            content: item.content.map<NewTaskInfoCardContentNode>(cardNode =>
              cardNode.type === 'title' || cardNode.type === 'description'
                ? { ...cardNode, text: resolveLocalizedText(cardNode.text, locale) }
                : cardNode,
            ),
          })),
        };
      }
      return node;
    }),
  };
}

export function localizeQuickActions(
  actions: RawNewTaskQuickAction[],
  locale: LocaleCode,
): NewTaskQuickAction[] {
  const availableActions = actions.filter(
    action =>
      !['create_image', 'edit_image', 'create_video', 'generate_image', 'generate_video'].includes(
        action.id,
      ),
  );
  return availableActions.map(action => {
    const base = {
      id: action.id,
      label: resolveLocalizedText(action.label, locale),
      shortLabel: action.shortLabel ? resolveLocalizedText(action.shortLabel, locale) : undefined,
      icon: action.icon,
      scope: action.scope,
    };
    if (action.kind === 'send') {
      return {
        ...base,
        kind: action.kind,
        message: resolveLocalizedText(action.message, locale),
      };
    }

    return {
      ...base,
      ...resolveEditorInput(action.input, locale),
      kind: action.kind,
      message: action.message
        ? resolveLocalizedText(action.message, locale)
        : undefined,
      placeholder: resolveLocalizedText(action.placeholder, locale),
      promptGroups: action.promptGroups?.map(group => ({
        ...group,
        label: resolveLocalizedText(group.label, locale),
        prompts: group.prompts.map(prompt => ({
          id: prompt.id,
          title: resolveLocalizedText(prompt.title, locale),
          ...resolveEditorInput(prompt.input, locale),
        })),
      })),
      info: resolveInfo(action.info, locale),
    };
  });
}

export const QUICK_ACTIONS_DEMO = localizeQuickActions(RAW_QUICK_ACTIONS_DEMO, 'en');

export function getQuickActionsForScope(
  actions: NewTaskQuickAction[],
  scope: QuickActionScope,
): NewTaskQuickAction[] {
  return actions.filter(action => !action.scope || action.scope === scope);
}

export function quickActionInputToEditorContent(input: NewTaskEditorInput): JSONContent[] {
  if (input.content) {
    return input.content.map(node => {
      if (node.type === 'text') {
        return { type: 'text', text: node.text };
      }
      return {
        type: 'inlinePlaceholder',
        attrs: {
          placeholder: node.placeholder,
          value: node.value ?? '',
          autoFocus: node.autoFocus ?? false,
        },
      };
    });
  }
  return input.prompt ? [{ type: 'text', text: input.prompt }] : [];
}
