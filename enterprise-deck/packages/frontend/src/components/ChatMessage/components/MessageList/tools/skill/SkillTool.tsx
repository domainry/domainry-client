import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { useSkillMetadataOpenability } from '@/components/ChatMessage/hooks/useSkillMetadataOpenability';
import ShinyText from '@/components/ShinyText';
import styled from '@emotion/styled';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { SidebarSkillsIcon } from '@verdent/design/icons';
import path from 'path-browserify';
import React, { useCallback, useMemo } from 'react';
import { ToolPropsForName } from '../../hooks/helpers';

const Container = styled.div`
  width: 100%;
  background-color: transparent;
`;

const Header = styled.div<{ $clickable?: boolean }>`
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--color-black-clear-45-v2);
  cursor: ${props => (props.$clickable ? 'pointer' : 'default')};
  user-select: none;
  font-size: 14px;
  line-height: 20px;
  transition: color 0.2s ease;

  &:hover {
    color: ${props =>
      props.$clickable ? 'var(--color-black-clear-85-v2)' : 'var(--color-black-clear-45-v2)'};
  }

  svg {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }
`;

const SkillTool: React.FC<ToolPropsForName<'skill'>> = React.memo(({ tool }) => {
  useLingui();
  const skillName = tool.toolInput?.skill || 'unknown';
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
  const isError = tool.toolStatus === 'error';
  const { workspace, project } = useChatMessageContext();
  const skillContext = useMemo(
    () => ({
      workspacePath: workspace.path,
      projectId: project.id,
    }),
    [workspace.path, project.type, project.id],
  );
  const openability = useSkillMetadataOpenability(skillContext, {
    transport: project.transport,
    cacheNamespace: project.key,
  });
  const canOpenSkill = openability.canOpenSkill(skillName);

  const displayText = isLoading
    ? `${t`Reading skill`} ${skillName}`
    : `${t`Read skill`} ${skillName}`;

  const handleClick = useCallback(async () => {
    if (!skillName || skillName === 'unknown') return;
    try {
      const result = await openability.ensureCanOpenSkill(skillName);
      if (!result.canOpen || !result.path) return;
      const skillMdPath = path.join(result.path, 'SKILL.md');
      await workspace.layout.openMarkdownPreviewTab(skillMdPath, `${skillName} (SKILL.md)`, {
        fileTreeVisible: false,
      });
    } catch (error) {
      console.error('Failed to open skill file:', error);
    }
  }, [skillName, openability, workspace.layout]);

  return (
    <Container style={{ paddingBlock: 'var(--tool-row-block-padding, 4px)' }}>
      <Header $clickable={canOpenSkill} onClick={canOpenSkill ? handleClick : undefined}>
        <SidebarSkillsIcon size={14} />
        {isLoading ? <ShinyText>{displayText}</ShinyText> : <span>{displayText}</span>}
        {isError && <div className='h-[4px] w-[4px] rounded-full bg-danger-500 flex-none ml-2' />}
      </Header>
    </Container>
  );
});

export default SkillTool;
