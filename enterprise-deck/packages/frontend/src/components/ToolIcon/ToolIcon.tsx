import { FolderNewIcon, SessBrowserIcon, SkillsIcon } from '@verdent/design/icons';
import {
  Bot,
  CheckSquare,
  Download,
  Edit3,
  Eye,
  FileCheck,
  FileText,
  Globe,
  Plug,
  Search,
  SquareCheckBig,
  Terminal,
  TestTube,
  Wrench,
} from 'lucide-react';
import React from 'react';

interface ToolIconProps {
  toolName: string;
  className?: string;
}

export const ToolIcon: React.FC<ToolIconProps> = ({ toolName, className = 'w-3 h-3' }) => {
  if (toolName.startsWith('browser_')) {
    return <SessBrowserIcon className={className} />;
  }

  const getIconComponent = (name: string) => {
    switch (name) {
      // File operations
      case 'tool_codebase_research_read':
      case 'file_read':
      case 'read_file':
      case 'Read':
        return <Eye className={className} />;

      case 'tool_codebase_change_write':
      case 'file_write':
      case 'Write':
        return <FileText className={className} />;

      case 'tool_codebase_change_edit':
      case 'file_edit':
      case 'Edit':
      case 'tool_codebase_change_edit_parallel':
      case 'file_edit_parallel':
      case 'MultiEdit':
      case 'apply_patch':
        return <Edit3 className={className} />;

      // Search operations
      case 'tool_codebase_research_glob':
      case 'glob':
      case 'Glob':
      case 'tool_codebase_research_grep_content':
      case 'grep':
      case 'grep_content':
      case 'Grep':
      case 'tool_codebase_research_grep_file':
      case 'grep_file':
        return <Search className={className} />;

      case 'tool_codebase_research_ls':
      case 'list_dir':
      case 'LS':
        return <FolderNewIcon className={className} />;

      // Bash commands
      case 'tool_bash':
      case 'bash':
      case 'run_shell_command':
      case 'Bash':
      case 'tool_bash_background':
      case 'bash_background':
        return <Terminal className={className} />;

      // Web operations
      case 'tool_web_search':
      case 'web_search':
      case 'WebSearch':
        return <Globe className={className} />;

      case 'tool_web_fetch':
      case 'web_fetch':
      case 'WebFetch':
        return <Download className={className} />;

      // Agent operations
      case 'tool_spawn_subagent':
      case 'spawn_subagent':
      case 'Task':
        return <Bot className={className} />;

      // Todo operations
      case 'tool_todo_update':
      case 'todo_update':
      case 'TodoWrite':
        return <CheckSquare className={className} />;

      case 'tool_test_todo_write':
        return <TestTube className={className} />;

      // Plan operations
      case 'tool_submit_plan':
      case 'submit_plan':
      case 'exit_plan_mode':
        return <FileCheck className={className} />;

      // Clarification operations
      case 'clarification_tool':
        return <SquareCheckBig className={className} />;

      case 'mcp_authorization_tool':
        return <Plug className={className} />;

      // Skill operations
      case 'skill':
        return <SkillsIcon className={className} />;

      // Default fallback
      default:
        return <Wrench className={className} />;
    }
  };

  return getIconComponent(toolName);
};
