import { PluginKey } from '@tiptap/pm/state';
import Suggestion from '@tiptap/suggestion';
import { levelToScope } from '@verdent/shared/functions';

import { findSuggestionMatch } from '../shared/findSuggestionMatch';
import type { MentionContext } from './MentionContext';
import type { MentionResult } from './MentionController';
import { MentionElement } from './MentionElement';
import { encodeKnowledgeScopeReference } from './knowledgeMention';
import { renderMentionSuggestion } from './render';

export const getMentionAttrs = (item: MentionResult) => {
  if (item.type === 'fs') {
    return {
      title: item.file.filename,
      text: item.file.filepath,
      isDirectory: item.file.isDirectory,
      type: 'fs',
    };
  }
  if (item.type === 'subagent') {
    return {
      title: item.subagent.name,
      text: item.subagent.name,
      color: item.subagent.color,
      description: item.subagent.description,
      agentType: item.subagent.agentType,
      type: 'subagent',
    };
  }
  if (item.type === 'task') {
    return {
      title: item.task.name,
      text: item.task.name,
      sessionId: item.task.id,
      type: 'task',
    };
  }
  if (item.type === 'plan') {
    return {
      title: item.plan.name,
      text: item.plan.name,
      planId: item.plan.toolReqId ?? item.plan.id,
      sessionId: item.plan.sessionId,
      path: item.plan.path,
      type: 'plan',
      mtimeMs: item.plan.mtimeMs,
    };
  }
  if (item.type === 'skill') {
    return {
      title: item.skill.name,
      text: item.skill.name,
      skillId: item.skill.id,
      description: item.skill.description,
      scope: levelToScope(item.skill.level),
      type: 'skill',
    };
  }
  if (item.type === 'terminal') {
    return {
      title: item.terminal.name,
      text: item.terminal.id,
      terminalId: item.terminal.id,
      selectContent: item.terminal.selectContent,
      type: 'terminal',
    };
  }
  if (item.type === 'project') {
    const ws = item.project.workspaces[0];
    const workspaceLabel = ws?.type === 'base' ? 'Base' : ws?.name;
    const title = workspaceLabel ? `${item.project.name} ${workspaceLabel}` : item.project.name;
    return {
      title,
      text: item.project.name,
      projectId: String(item.project.id),
      projectPath: ws?.path || item.project.path,
      branch: ws?.branch,
      workspaceId: ws?.id,
      workspaceName: ws?.name,
      type: 'project',
    };
  }
  if (item.type === 'workspace') {
    const workspaceLabel = item.workspace.type === 'base' ? 'Base' : item.workspace.name;
    const title = `${item.workspace.projectName} ${workspaceLabel}`;
    return {
      title,
      text: item.workspace.projectName,
      projectId: String(item.workspace.projectId),
      workspaceId: item.workspace.id,
      workspaceName: item.workspace.name,
      projectPath: item.workspace.path,
      branch: item.workspace.branch,
      type: 'project',
    };
  }
  if (item.type === 'knowledge_scope') {
    return {
      title: item.knowledge.title,
      text: item.knowledge.reference.pathKey,
      type: 'knowledge_scope',
      knowledgeScopeReference: encodeKnowledgeScopeReference(item.knowledge.reference),
    };
  }
  return null;
};

export const MentionExtension = MentionElement.extend<{
  context: MentionContext;
}>({
  priority: 200,
  addProseMirrorPlugins() {
    return [
      Suggestion<MentionResult, MentionResult>({
        editor: this.editor,
        char: '@',
        startOfLine: false,
        pluginKey: new PluginKey('mentionSuggestion'),
        allow: ({ state, range, editor }) => {
          if (!editor.isFocused) {
            return false;
          }
          const fullText = state.doc.textBetween(range.from, range.to, '\uFFFC', '\uFFFC');
          const query = fullText.slice(1);
          if (/^\s/.test(query) || /\s{2,}/.test(query)) {
            return false;
          }
          return true;
        },
        command: ({ editor, range, props }) => {
          const mentionAttrs = getMentionAttrs(props);
          if (!mentionAttrs) return;
          editor
            .chain()
            .focus()
            .deleteRange(range)
            .insertContent([
              {
                type: 'mention',
                attrs: mentionAttrs,
              },
              {
                type: 'text',
                text: ' ',
              },
            ])
            .run();
        },
        findSuggestionMatch: config => findSuggestionMatch(config),
        render: renderMentionSuggestion(this.options.context),
      }),
    ];
  },
});
