import { i18n } from '@lingui/core';
import { plural, t } from '@lingui/core/macro';

import { explainShellCommandActivity, formatShellCommandExplanation } from './shellCommandExplain';

export const getToolDisplayName = (toolName: string) => {
  const TOOL_DISPLAY_NAMES: Record<string, string> = {
    // Verdent Agent tools
    glob: t`Searching Files`,
    todo_update: t`Updating Todos`,
    file_write: t`Writing Files`,
    file_edit: t`Editing Files`,
    file_edit_parallel: t`Editing Files`,
    apply_patch: t`Editing Files`,
    grep_file: t`Searching Files`,
    grep_content: t`Searching Content`,
    grep: t`Searching Content`,
    list_dir: t`Listing Directory`,
    file_read: t`Reading Files`,
    read_file: t`Reading Files`,
    batch_file_read: t`Reading Files`,
    spawn_subagent: t`Spawn Subagent`,
    web_search: t`Searching Web`,
    web_fetch: t`Reading Web`,
    browser_open: t`Opening browser page`,
    browser_list_tabs: t`Checking browser tabs`,
    browser_observe: t`Inspecting page controls`,
    browser_input: t`Controlling browser`,
    browser_screenshot: t`Capturing browser screenshot`,
    browser_console: t`Checking browser console`,
    browser_network: t`Checking network requests`,
    browser_eval: t`Inspecting page content`,
    bash: t`Running Command`,
    run_shell_command: t`Running Command`,
    bash_background: t`Running Background Command`,
    test_todo_write: t`Updating Todos`,
    exit_plan_mode: t`Planning…`,
    submit_plan: t`Planning…`,
    clarification_tool: t`Clarification`,
    mcp_authorization_tool: t`MCP authorization`,
    view_image: t`Viewing Image`,
    open_in_browser: t`Opening Browser`,

    // legacy tool names
    Glob: t`Search Files`,
    TodoWrite: t`Update todos`,
    Write: t`Edit files`,
    Edit: t`Edit files`,
    MultiEdit: t`Edit files`,
    Grep: t`Search in Files`,
    LS: t`List Files`,
    Read: t`Read Files`,
    Task: t`Invoke Subagent`,
    WebSearch: t`Web Search`,
    WebFetch: t`Fetch`,
    Bash: t`Run command`,
  };
  return TOOL_DISPLAY_NAMES[toolName] || toolName;
};

/**
 * Get the appropriate icon component for a tool based on its name
 */
export const getToolIcon = (toolName: string) => {
  // Import icons only when needed
  const iconMap: Record<string, string> = {
    // File operations
    tool_codebase_research_read: 'Eye',
    file_read: 'Eye',
    read_file: 'Eye',
    batch_file_read: 'Eye',
    Read: 'Eye',

    tool_codebase_change_write: 'FileText',
    file_write: 'FileText',
    Write: 'FileText',

    tool_codebase_change_edit: 'Edit3',
    file_edit: 'Edit3',
    Edit: 'Edit3',

    tool_codebase_change_edit_parallel: 'Edit3',
    file_edit_parallel: 'Edit3',
    MultiEdit: 'Edit3',

    apply_patch: 'FileCode',

    // Search operations
    tool_codebase_research_glob: 'Search',
    glob: 'Search',
    Glob: 'Search',

    tool_codebase_research_grep_content: 'Search',
    grep_content: 'Search',
    grep: 'Search',
    Grep: 'Search',

    tool_codebase_research_grep_file: 'Search',
    grep_file: 'Search',

    tool_codebase_research_ls: 'FolderOpen',
    list_dir: 'FolderOpen',
    LS: 'FolderOpen',

    // Bash commands
    tool_bash: 'Terminal',
    bash: 'Terminal',
    run_shell_command: 'Terminal',
    Bash: 'Terminal',
    tool_bash_background: 'Terminal',
    bash_background: 'Terminal',

    // Web operations
    tool_web_search: 'Globe',
    web_search: 'Globe',
    WebSearch: 'Globe',

    tool_web_fetch: 'Download',
    web_fetch: 'Download',
    WebFetch: 'Download',

    // Agent operations
    tool_spawn_subagent: 'Bot',
    spawn_subagent: 'Bot',
    Task: 'Bot',

    // Todo operations
    tool_todo_update: 'CheckSquare',
    todo_update: 'CheckSquare',
    TodoWrite: 'CheckSquare',
    tool_test_todo_write: 'TestTube',

    // Plan operations
    tool_submit_plan: 'FileCheck',
    submit_plan: 'FileCheck',
    exit_plan_mode: 'FileCheck',

    // Clarification operations
    clarification_tool: 'MessageCircleQuestion',

    mcp_authorization_tool: 'MessageCircleQuestion',
    view_image: 'Eye',
    open_in_browser: 'Globe',
  };

  return iconMap[toolName] || 'Wrench';
};

/**
 * Generate simplified action text for a tool based on its name and input parameters
 */
export const getSimplifiedToolActionText = (
  toolName: string,
  input?: Record<string, unknown>,
): string => {
  const getIncompleteFileAction = () => {
    switch (toolName) {
      case 'tool_codebase_research_read':
      case 'file_read':
      case 'read_file':
      case 'batch_file_read':
      case 'Read':
        return t`Reading`;
      case 'tool_codebase_change_write':
      case 'file_write':
      case 'Write':
        return t`Writing`;
      case 'tool_codebase_change_edit':
      case 'file_edit':
      case 'Edit':
      case 'tool_codebase_change_edit_parallel':
      case 'file_edit_parallel':
      case 'MultiEdit':
        return t`Editing`;
      default:
        return undefined;
    }
  };

  if (!input) {
    return getIncompleteFileAction() ?? getToolDisplayName(toolName);
  }

  // Helper function to get file name from path
  const getFileName = (path: string) => {
    return path.split('/').pop() || path;
  };

  const getInputPath = (...keys: string[]) => {
    for (const key of keys) {
      const value = input[key];
      if (typeof value === 'string' && value.trim()) {
        return value;
      }
    }
    return '';
  };

  // Helper function to truncate long text
  const truncate = (text: string, maxLength = 30) => {
    if (text.length <= maxLength) return text;
    return `${text.substring(0, maxLength)}...`;
  };

  switch (toolName) {
    // File operations - just show filename
    case 'tool_codebase_research_read':
    case 'file_read':
    case 'read_file':
    case 'batch_file_read':
    case 'Read': {
      if (toolName === 'batch_file_read') {
        const requests = Array.isArray(input.requests) ? input.requests : [];
        const firstRequest = requests[0] as Record<string, unknown> | undefined;
        const firstFile =
          typeof firstRequest?.file === 'string' ? getFileName(firstRequest.file) : '';
        if (firstFile && requests.length > 1) {
          return t`Reading ${firstFile} (+${requests.length - 1})`;
        }
        if (firstFile) {
          return t`Reading ${firstFile}`;
        }
        return t`Reading ${requests.length} snippets`;
      }
      const filePath = getInputPath('file_path', 'path', 'file');
      if (!filePath) {
        return getIncompleteFileAction() ?? getToolDisplayName(toolName);
      }
      const fileName = getFileName(filePath);
      const startLine = Number(input.start_line ?? input.offset);
      const lineCount = Number(input.max_lines ?? input.limit);
      if (Number.isFinite(startLine) && Number.isFinite(lineCount) && lineCount > 0) {
        const endLine = startLine + lineCount - 1;
        return t`Reading ${fileName}:${startLine}-${endLine}`;
      }
      return t`Reading ${fileName}`;
    }

    case 'tool_codebase_change_write':
    case 'file_write':
    case 'Write': {
      const filePath = getInputPath('file_path', 'path', 'file');
      if (!filePath) {
        return getIncompleteFileAction() ?? getToolDisplayName(toolName);
      }
      const fileName = getFileName(filePath);
      return t`Writing ${fileName}`;
    }

    case 'tool_codebase_change_edit':
    case 'file_edit':
    case 'Edit': {
      const filePath = getInputPath('file_path', 'path', 'file');
      if (!filePath) {
        return getIncompleteFileAction() ?? getToolDisplayName(toolName);
      }
      const fileName = getFileName(filePath);
      return t`Editing ${fileName}`;
    }

    case 'tool_codebase_change_edit_parallel':
    case 'file_edit_parallel':
    case 'MultiEdit': {
      const filePath = getInputPath('file_path', 'path', 'file');
      if (!filePath) {
        return getIncompleteFileAction() ?? getToolDisplayName(toolName);
      }
      const editCount = Array.isArray(input.edit_list) ? input.edit_list.length : 1;
      const fileName = getFileName(filePath);
      return t`Editing ${fileName} (${editCount}x)`;
    }

    case 'apply_patch': {
      return t`Editing files`;
    }

    // Search operations - show pattern/query
    case 'tool_codebase_research_glob':
    case 'glob':
    case 'Glob': {
      const pattern = String(input.pattern || '');
      const truncatedPattern = truncate(pattern);
      return t`Searching files: ${truncatedPattern}`;
    }

    case 'tool_codebase_research_grep_content':
    case 'grep_content':
    case 'Grep': {
      const regex = String(input.regex || '');
      const truncatedRegex = truncate(regex, 25);
      return t`Searching files: "${truncatedRegex}"`;
    }

    case 'grep': {
      const pattern = String(input.pattern || '');
      const truncatedPattern = truncate(pattern, 25);
      return t`Searching files: "${truncatedPattern}"`;
    }

    case 'tool_codebase_research_grep_file':
    case 'grep_file': {
      const regex = String(input.regex || '');
      const truncatedRegex = truncate(regex, 25);
      return t`Searching files: "${truncatedRegex}"`;
    }

    case 'tool_codebase_research_ls':
    case 'list_dir':
    case 'LS': {
      const dirPath = String(input.dir_path || '');
      const dirName = getFileName(dirPath) || t`current`;
      return t`Listing ${dirName}`;
    }

    // Bash commands - show command
    case 'tool_bash':
    case 'bash':
    case 'run_shell_command':
    case 'Bash':
    case 'tool_bash_background':
    case 'bash_background': {
      const operation = String(input.operation || 'execute');

      if (operation === 'execute' && input.command) {
        const command = String(input.command || '');
        return formatShellCommandExplanation(explainShellCommandActivity(command), i18n);
      }

      if (operation === 'status') {
        return t`Checking command status`;
      }

      if (operation === 'stop') {
        return t`Stopping command`;
      }

      if (operation === 'output') {
        return t`Reading terminal output`;
      }

      if (operation === 'input') {
        return t`Interacting with terminal`;
      }

      if (operation === 'list') {
        return t`Listing commands`;
      }

      return t`Running command`;
    }

    // Web operations
    case 'tool_web_search':
    case 'web_search':
    case 'WebSearch': {
      const searchTerm = String(input.search_term || '');
      const truncatedTerm = truncate(searchTerm, 25);
      return t`Searching web: "${truncatedTerm}"`;
    }

    case 'tool_web_fetch':
    case 'web_fetch':
    case 'WebFetch': {
      const url = String(input.url || '');
      try {
        const urlObj = new URL(url);
        const hostname = urlObj.hostname;
        return t`Reading web: ${hostname}`;
      } catch {
        const truncatedUrl = truncate(url, 25);
        return t`Reading web: ${truncatedUrl}`;
      }
    }

    // Agent-controlled browser operations
    case 'browser_open': {
      const url = typeof input.url === 'string' ? input.url : '';
      try {
        return t`Opening ${new URL(url).hostname}`;
      } catch {
        return t`Opening browser page`;
      }
    }

    case 'browser_list_tabs':
      return t`Checking browser tabs`;

    case 'browser_observe':
      return t`Inspecting page controls`;

    case 'browser_screenshot':
      return t`Capturing browser screenshot`;

    case 'browser_console':
      return t`Checking browser console`;

    case 'browser_network':
      return t`Checking network requests`;

    case 'browser_eval':
      return t`Inspecting page content`;

    case 'browser_input': {
      const actions = Array.isArray(input.actions)
        ? input.actions.filter(
            (action): action is Record<string, unknown> =>
              action !== null && typeof action === 'object',
          )
        : [input];

      if (actions.length > 1) {
        return t`Performing ${actions.length} browser actions`;
      }

      const action = typeof actions[0]?.action === 'string' ? actions[0].action : '';
      switch (action) {
        case 'click':
          return t`Clicking page element`;
        case 'dblclick':
          return t`Double-clicking page element`;
        case 'mousemove':
          return t`Moving pointer on page`;
        case 'type':
          return t`Typing on page`;
        case 'press_key': {
          const key = typeof actions[0]?.key === 'string' ? actions[0].key : '';
          return key ? t`Pressing ${key}` : t`Pressing a key`;
        }
        case 'scroll':
          return t`Scrolling page`;
        case 'drag':
          return t`Dragging page element`;
        default:
          return t`Controlling browser`;
      }
    }

    // Agent operations
    case 'tool_spawn_subagent':
    case 'spawn_subagent':
    case 'Task': {
      const description = String(input.description || '');
      const subagentType = String(input.subagent_type || '');
      return description ? truncate(description, 30) : subagentType;
    }

    // Todo operations
    case 'tool_todo_update':
    case 'todo_update':
    case 'TodoWrite': {
      const todos = Array.isArray(input.todos) ? input.todos : [];
      let completedCount = 0;
      let inProgressCount = 0;
      let inProgressContent: string | undefined;

      for (let i = 0; i < todos.length; i++) {
        const t: any = todos[i];
        const status = t?.status;
        if (status === 'completed') completedCount++;
        else if (status === 'in_progress') {
          inProgressCount++;
          if (inProgressContent === undefined) inProgressContent = String(t?.content || '');
        }
      }

      // Show current in-progress task if available
      if (inProgressContent) {
        return truncate(inProgressContent, 35);
      }

      // Show progress summary
      if (todos.length > 0 && completedCount === todos.length) {
        return t`All completed`;
      }

      if (completedCount > 0 || inProgressCount > 0) {
        return t`${completedCount}/${todos.length} done`;
      }

      return t`${todos.length} todos`;
    }

    case 'tool_test_todo_write': {
      const tests = Array.isArray(input.tests) ? input.tests : [];
      const testCount = tests.length;
      return plural(testCount, { one: '# test', other: '# tests' });
    }

    // Plan operations
    case 'tool_submit_plan':
    case 'submit_plan': {
      const plan = String(input.plan || '');
      return plan ? t`Planning…` : t`Plan submitted`;
    }

    case 'exit_plan_mode': {
      return t`Exit plan mode`;
    }

    // Clarification operations
    case 'clarification_tool': {
      const questions = Array.isArray(input.questions) ? input.questions : [];
      const questionCount = questions.length;
      return plural(questionCount, { one: '# question', other: '# questions' });
    }

    case 'mcp_authorization_tool': {
      const name =
        typeof input.server_name === 'string' && input.server_name.trim() ? input.server_name : '';
      return name ? truncate(name, 28) : getToolDisplayName(toolName);
    }

    // Default fallback - try to be smart about what to show
    default: {
      // Prioritize showing the most relevant info
      if (input.file_path) {
        return getFileName(String(input.file_path));
      }
      if (input.command) {
        return truncate(String(input.command), 30);
      }
      if (input.pattern) {
        return truncate(String(input.pattern), 30);
      }
      if (input.regex) {
        return `"${truncate(String(input.regex), 25)}"`;
      }
      if (input.search_term) {
        return `"${truncate(String(input.search_term), 25)}"`;
      }
      if (input.url) {
        try {
          const urlObj = new URL(String(input.url));
          return urlObj.hostname;
        } catch {
          return truncate(String(input.url), 25);
        }
      }

      return getToolDisplayName(toolName);
    }
  }
};

/**
 * Generate action text for a tool based on its name and input parameters
 */
export const getToolActionText = (toolName: string, input?: Record<string, unknown>): string => {
  if (!input) {
    return getToolDisplayName(toolName);
  }

  // Helper function to truncate long text
  const truncate = (text: string, maxLength = 50) => {
    if (text.length <= maxLength) return text;
    return `${text.substring(0, maxLength)}...`;
  };

  // Helper function to get relative path
  const getRelativePath = (path: string) => {
    if (path.startsWith('/Users/')) {
      const segments = path.split('/');
      const homeIndex = segments.findIndex(seg => seg === 'Users');
      if (homeIndex >= 0 && homeIndex + 2 < segments.length) {
        return `~/${segments.slice(homeIndex + 2).join('/')}`;
      }
    }
    return path;
  };

  switch (toolName) {
    // Bash commands
    case 'tool_bash':
    case 'bash':
    case 'run_shell_command':
    case 'Bash': {
      const command = String(input.command || '');
      return formatShellCommandExplanation(explainShellCommandActivity(command), i18n);
    }

    case 'tool_bash_background':
    case 'bash_background': {
      const command = String(input.command || '');
      return formatShellCommandExplanation(explainShellCommandActivity(command), i18n);
    }

    // File operations
    case 'tool_codebase_research_read':
    case 'file_read':
    case 'read_file':
    case 'batch_file_read':
    case 'Read': {
      if (toolName === 'batch_file_read') {
        const requests = Array.isArray(input.requests) ? input.requests : [];
        const count = requests.length;
        return count > 0 ? t`Read ${count} snippets` : t`Read snippets`;
      }
      const filePath = String(input.file_path || '');
      const fileName = filePath.split('/').pop() || filePath;
      if (input.start_line && input.max_lines) {
        const startLine = Number(input.start_line);
        const endLine = startLine + Number(input.max_lines) - 1;
        return t`Read ${fileName} (lines ${startLine}-${endLine})`;
      }
      return t`Read ${fileName}`;
    }

    case 'tool_codebase_change_write':
    case 'file_write':
    case 'Write': {
      const writeFilePath = String(input.file_path || '');
      const writeFileName = writeFilePath.split('/').pop() || writeFilePath;
      return t`Write ${writeFileName}`;
    }

    case 'tool_codebase_change_edit':
    case 'file_edit':
    case 'Edit': {
      const editFilePath = String(input.file_path || '');
      const editFileName = editFilePath.split('/').pop() || editFilePath;
      return t`Edit ${editFileName}`;
    }

    case 'tool_codebase_change_edit_parallel':
    case 'file_edit_parallel':
    case 'MultiEdit': {
      const multiEditFilePath = String(input.file_path || '');
      const multiEditFileName = multiEditFilePath.split('/').pop() || multiEditFilePath;
      const editCount = Array.isArray(input.edit_list) ? input.edit_list.length : 1;
      return t`Edit ${multiEditFileName} (${editCount} changes)`;
    }

    case 'apply_patch': {
      const patchInput = String(input.input || '');
      const lines = patchInput.split('\n').length;
      return t`Apply patch (${lines} lines)`;
    }

    // Search operations
    case 'tool_codebase_research_glob':
    case 'glob':
    case 'Glob': {
      const pattern = String(input.pattern || '');
      const dirPath = input.dir_path ? getRelativePath(String(input.dir_path)) : '';
      return dirPath ? t`Search files: ${pattern} in ${dirPath}` : t`Search files: ${pattern}`;
    }

    case 'tool_codebase_research_grep_content':
    case 'grep_content':
    case 'Grep': {
      const regex = String(input.regex || '');
      const truncatedRegex = truncate(regex, 30);
      const searchPath = input.search_path ? getRelativePath(String(input.search_path)) : '';
      return searchPath
        ? t`Search content: "${truncatedRegex}" in ${searchPath}`
        : t`Search content: "${truncatedRegex}"`;
    }

    case 'tool_codebase_research_grep_file':
    case 'grep_file': {
      const fileRegex = String(input.regex || '');
      const truncatedRegex = truncate(fileRegex, 30);
      const fileSearchPath = input.search_path ? getRelativePath(String(input.search_path)) : '';
      return fileSearchPath
        ? t`Search files: "${truncatedRegex}" in ${fileSearchPath}`
        : t`Search files: "${truncatedRegex}"`;
    }

    case 'tool_codebase_research_ls':
    case 'list_dir':
    case 'LS': {
      const lsPath = String(input.dir_path || '');
      const relativePath = getRelativePath(lsPath);
      return t`List ${relativePath}`;
    }

    // Web operations
    case 'tool_web_search':
    case 'web_search':
    case 'WebSearch': {
      const searchTerm = String(input.search_term || '');
      const truncatedTerm = truncate(searchTerm, 30);
      return t`Web search: "${truncatedTerm}"`;
    }

    case 'tool_web_fetch':
    case 'web_fetch':
    case 'WebFetch': {
      const url = String(input.url || '');
      try {
        const urlObj = new URL(url);
        const domain = urlObj.hostname;
        return t`Fetch from ${domain}`;
      } catch {
        const truncatedUrl = truncate(url, 30);
        return t`Fetch: ${truncatedUrl}`;
      }
    }

    // Agent operations
    case 'tool_spawn_subagent':
    case 'spawn_subagent':
    case 'Task': {
      const description = String(input.description || '');
      const subagentType = String(input.subagent_type || '');
      if (description) {
        const truncatedDesc = truncate(description, 30);
        return t`Spawn ${subagentType} agent: ${truncatedDesc}`;
      }
      return t`Spawn ${subagentType} agent`;
    }

    // Todo operations
    case 'tool_todo_update':
    case 'todo_update':
    case 'TodoWrite': {
      const todos = Array.isArray(input.todos) ? input.todos : [];
      const todoCount = todos.length;
      const completedCount = todos.filter((todo: any) => todo.status === 'completed').length;
      const pendingCount = todos.filter((todo: any) => todo.status === 'pending').length;
      const inProgressCount = todos.filter((todo: any) => todo.status === 'in_progress').length;

      const parts = [];
      if (completedCount > 0) parts.push(t`${completedCount} completed`);
      if (inProgressCount > 0) parts.push(t`${inProgressCount} in progress`);
      if (pendingCount > 0) parts.push(t`${pendingCount} pending`);

      const summary = parts.length ? parts.join(', ') : '';
      return summary
        ? t`Update todos (${todoCount} total: ${summary})`
        : t`Update todos (${todoCount} total)`;
    }

    case 'tool_test_todo_write': {
      const tests = Array.isArray(input.tests) ? input.tests : [];
      const testCount = tests.length;
      return plural(testCount, {
        one: 'Write test todos (# test)',
        other: 'Write test todos (# tests)',
      });
    }

    // Plan operations
    case 'tool_submit_plan':
    case 'submit_plan': {
      const plan = String(input.plan || '');
      const truncatedPlan = truncate(plan, 40);
      return t`Submit plan: ${truncatedPlan}`;
    }

    case 'exit_plan_mode': {
      const reason = String(input.reason || '');
      const truncatedReason = truncate(reason, 40);
      return reason ? t`Exit plan mode: ${truncatedReason}` : t`Exit plan mode`;
    }

    // Clarification operations
    case 'clarification_tool': {
      const questions = Array.isArray(input.questions) ? input.questions : [];
      const questionCount = questions.length;
      return plural(questionCount, { one: 'Asking # question', other: 'Asking # questions' });
    }

    case 'mcp_authorization_tool': {
      const name =
        typeof input.server_name === 'string' && input.server_name.trim() ? input.server_name : '';
      return name ? t`MCP authorization: ${truncate(name, 40)}` : getToolDisplayName(toolName);
    }

    // Default fallback
    default: {
      const toolDisplayName = getToolDisplayName(toolName);
      // Try to find a meaningful parameter to include
      if (input.command) {
        const command = truncate(String(input.command), 30);
        return t`${toolDisplayName}: ${command}`;
      }
      if (input.file_path) {
        const fileName = String(input.file_path).split('/').pop() || String(input.file_path);
        return t`${toolDisplayName}: ${fileName}`;
      }
      if (input.pattern) {
        const pattern = truncate(String(input.pattern), 30);
        return t`${toolDisplayName}: ${pattern}`;
      }
      if (input.regex) {
        const regex = truncate(String(input.regex), 30);
        return t`${toolDisplayName}: "${regex}"`;
      }
      if (input.search_term) {
        const term = truncate(String(input.search_term), 30);
        return t`${toolDisplayName}: "${term}"`;
      }
      if (input.url) {
        try {
          const urlObj = new URL(String(input.url));
          const domain = urlObj.hostname;
          return t`${toolDisplayName}: ${domain}`;
        } catch {
          const truncatedUrl = truncate(String(input.url), 30);
          return t`${toolDisplayName}: ${truncatedUrl}`;
        }
      }

      return toolDisplayName;
    }
  }
};
