import { isNil } from 'lodash-es';
import type { UserMessageBlock, UserMessageBody, UserMessageContent } from '../types/index.js';

// Map frontend command names to agent-facing command names
const COMMAND_ALIAS: Record<string, string> = {
  new: 'clear',
};

class MessageSerializer {
  userMessageBlocksToText(blocks: UserMessageBlock[]) {
    return blocks
      .map(block => {
        const blockContent = block.content
          .map(item => {
            if (item.type === 'text') return item.text;
            if (item.type === 'command') {
              const agentCommand = COMMAND_ALIAS[item.command] ?? item.command;
              return ` /${agentCommand} `;
            }
            if (item.type === 'mention') {
              if (item.subtype === 'subagent') {
                return ` @${item.agentType ?? item.name} subagent `;
              }
              if (item.subtype === 'conflict') {
                return ` @${item.path} (conflict) `;
              }
              if (item.subtype === 'session') {
                return ` @${item.name} session [id:${item.sessionId}] `;
              }
              if (item.subtype === 'plan') {
                return ` @${item.name} plan `;
              }
              if (item.subtype === 'skill') {
                const scopeTag = item.scope ? ` [scope=${item.scope}]` : '';
                return ` @${item.name} skill${scopeTag} `;
              }
              if (item.subtype === 'terminal') {
                if (item.selectContent) {
                  return ` @Terminal:${item.name}\n\`\`\`The active terminal's selection:\n${item.selectContent}\n\`\`\`\n`;
                }
                return ` @Terminal:${item.name} `;
              }
              if (item.subtype === 'project') {
                const workspaceSuffix = item.workspaceName ? ` (${item.workspaceName})` : '';
                const meta: string[] = [];
                if (item.projectPath) meta.push(`path:${item.projectPath}`);
                if (item.branch) meta.push(`branch:${item.branch}`);
                const metaSuffix = meta.length > 0 ? ` [${meta.join(', ')}]` : '';
                return ` @${item.name}${workspaceSuffix} project${metaSuffix} `;
              }
              if (item.subtype === 'element') {
                if (item.selectContent) {
                  return ` ${item.name}\n${item.selectContent}\n`;
                }
                return ` ${item.name} `;
              }
              if (item.subtype === 'image-annotation') {
                return ` [Image Annotation: ${item.imagePath}, Mask: ${item.maskPath}] ${item.comment} `;
              }
              if (item.subtype === 'knowledge') {
                return ` @${item.name} knowledge `;
              }
              if (item.subtype === 'knowledge_scope') {
                return ` @${item.name} knowledge scope `;
              }
              // File mention with optional line range
              const lineRange =
                !isNil(item.startLine) && !isNil(item.endLine)
                  ? `:${item.startLine}-${item.endLine}`
                  : '';
              return ` @${item.path}${lineRange} `;
            }
            if (item.type === 'img') return `![Image: ${item.alt}](${item.path})`;
            return '';
          })
          .join('');
        return `${blockContent}\n\n`;
      })
      .join('');
  }

  userMessageToText(msgBody: UserMessageBody) {
    return this.userMessageBlocksToText(msgBody.content);
  }

  userMessageToVerdentJSONMessage(msgBody: UserMessageBody) {
    const result: UserMessageContent[] = [];
    const agentTextBody: UserMessageBody = {
      ...msgBody,
      content: msgBody.content.map(block => ({
        ...block,
        content: block.content.flatMap(item => {
          if (item.type !== 'display_label') return item;
          return item.message ? [{ type: 'text' as const, text: item.message }] : [];
        }),
      })),
    };

    // Merge adjacent text parts so paragraph separators are never emitted as
    // standalone whitespace-only parts. The provider outbound sanitizer drops
    // whitespace-only text parts (they trigger 4xx on some providers), which
    // used to swallow all newlines between paragraphs before the model saw them.
    const pushContent = (item: UserMessageContent) => {
      const last = result[result.length - 1];
      if (item.type === 'text' && last?.type === 'text') {
        // Copy-on-merge: `last` may alias an item from the original msgBody.
        result[result.length - 1] = { type: 'text', text: last.text + item.text };
        return;
      }
      result.push(item);
    };

    msgBody.content.forEach((block, blockIndex) => {
      const blockContent: UserMessageContent[] = block.content.flatMap(item => {
        if (item.type === 'command') {
          const agentCommand = COMMAND_ALIAS[item.command] ?? item.command;
          return { type: 'command', command: `/${agentCommand}`, content: item.content };
        }
        if (item.type === 'mention' && item.subtype === 'terminal' && item.selectContent) {
          return [
            {
              type: 'text' as const,
              text: `@Terminal:${item.name}\n\`\`\`The active terminal's selection:\n${item.selectContent}\n\`\`\`\n`,
            },
          ];
        }
        if (item.type === 'mention' && item.subtype === 'element') {
          if (item.selectContent) {
            return [
              {
                type: 'text' as const,
                text: ` ${item.name}\n${item.selectContent}\n`,
              },
            ];
          }
          return [{ type: 'text' as const, text: ` ${item.name} ` }];
        }
        return item;
      });
      blockContent.forEach(pushContent);
      if (blockIndex < msgBody.content.length - 1) {
        pushContent({ type: 'text', text: '\n' });
      }
    });

    return {
      ...msgBody,
      content: result,
      rawText: this.userMessageToText(agentTextBody),
    };
  }

  userMessageToVerdentMessage(msgBody: UserMessageBody) {
    return JSON.stringify(this.userMessageToVerdentJSONMessage(msgBody));
  }
}

export const messageSerializer = new MessageSerializer();
