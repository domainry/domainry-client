import {
  UserCommandMessageContent,
  UserMentionSkillContent,
  UserMentionSubagentContent,
  UserMessageBlock,
  UserMessageBody,
  UserMessageContent,
} from '@verdent/shared';

const flattenUserMessageContent = (blocks: UserMessageBlock[]): UserMessageContent[] => {
  return blocks.flatMap(block => block.content);
};

export const findFirstCommandInUserMessage = (
  messageBody: UserMessageBody | undefined,
): UserCommandMessageContent | undefined => {
  const contents = flattenUserMessageContent(messageBody?.content || []);
  return contents.find(
    (content): content is UserCommandMessageContent => content.type === 'command',
  );
};

export const findSubagentsInUserMessage = (
  messageBody: UserMessageBody | undefined,
): UserMentionSubagentContent[] => {
  const contents = flattenUserMessageContent(messageBody?.content || []);
  return contents.filter(
    (content): content is UserMentionSubagentContent =>
      content.type === 'mention' && content.subtype === 'subagent',
  );
};

export const getSubagentInUserMessage = (
  messageBody: UserMessageBody | undefined,
  subagentName: string,
) => {
  const subagents = findSubagentsInUserMessage(messageBody);
  return subagents.find(subagent => subagent.name === subagentName);
};

export const findSkillsInUserMessage = (
  messageBody: UserMessageBody | undefined,
): UserMentionSkillContent[] => {
  const contents = flattenUserMessageContent(messageBody?.content || []);
  return contents.filter(
    (content): content is UserMentionSkillContent =>
      content.type === 'mention' && content.subtype === 'skill',
  );
};
