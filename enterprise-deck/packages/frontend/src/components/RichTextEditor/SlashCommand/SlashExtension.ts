import { PluginKey } from '@tiptap/pm/state';
import Suggestion from '@tiptap/suggestion';

import { CustomSlashCommand } from '@verdent/main/types';
import { findSuggestionMatch } from '../shared/findSuggestionMatch';
import { SlashElement } from './SlashElement';
import { renderSlashCommands } from './render';

export interface SlashExtensionOptions {
  getProjectCommandsDir: () => string;
  getProjectId?: () => number | undefined;
  getManagerMode?: () => boolean;
  getCliAgent?: () => string | undefined;
}

export const SlashExtension = SlashElement.extend<SlashExtensionOptions>({
  priority: 200,

  addProseMirrorPlugins() {
    return [
      Suggestion<CustomSlashCommand, CustomSlashCommand>({
        editor: this.editor,
        char: '/',
        allow: ({ state, range }) => {
          const fullText = state.doc.textBetween(range.from, range.to, '\uFFFC', '\uFFFC');
          const query = fullText.slice(1);
          if (/^\s/.test(query) || /\s{2,}/.test(query)) {
            return false;
          }

          // Dismiss when the query looks like a path or URL (contains '/')
          if (query.includes('/')) {
            return false;
          }

          let hasCommandNode = false;
          state.doc.descendants(node => {
            if (node.type.name === 'command') {
              hasCommandNode = true;
              return false;
            }
            return true;
          });

          if (hasCommandNode) {
            const { $from } = state.selection;
            return $from.parentOffset === 0;
          }

          return true;
        },
        pluginKey: new PluginKey('slashSuggestion'),
        command: ({ editor, range, props }) => {
          editor
            .chain()
            .focus()
            .deleteRange(range)
            .insertContent([
              {
                type: 'command',
                attrs: { title: props.title },
              },
              {
                type: 'text',
                text: ' ',
              },
            ])
            .run();
        },
        findSuggestionMatch: config => findSuggestionMatch(config),
        render: renderSlashCommands({
          getProjectCommandsDir: this.options.getProjectCommandsDir,
          getProjectId: this.options.getProjectId,
          getManagerMode: this.options.getManagerMode,
          getCliAgent: this.options.getCliAgent,
        }),
      }),
    ];
  },
});
