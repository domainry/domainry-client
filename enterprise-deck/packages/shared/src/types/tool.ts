export interface ReadToolInput {
  file_path: string;
  start_line?: number;
  max_lines?: number;
  page_offset?: number;
  page_limit?: number;
  /** 实际观察是下面这两个字段 */
  limit?: number;
  offset?: number;
}

export interface ApplyPatchObjectInput {
  type: 'create_file' | 'update_file' | 'delete_file';
  path: string;
  diff?: string;
}

export interface BatchFileReadInput {
  requests: Array<{
    file: string;
    start_line?: number;
    end_line?: number;
  }>;
}

/** Verdent 的工具描述 */
export interface ToolsDescription {
  spawn_subagent: {
    description: string;
    instructions: string;
    subagent_type: string;
    display_name?: string;
  };

  bash: {
    command: string;
    timeout_ms?: number;
    summary?: string;
  };

  /** 兼容别名：run_shell_command */
  run_shell_command: {
    command: string;
    timeout_ms?: number;
    summary?: string;
  };

  /** 后台 bash 命令执行工具 */
  bash_background: {
    /** 操作类型：执行命令、查看状态、停止、获取输出、发送输入、列出会话 */
    operation: 'execute' | 'status' | 'stop' | 'output' | 'input' | 'list';
    /** 要执行的命令（仅在 execute 操作时需要） */
    command?: string;
    /** 会话 ID（用于标识特定的后台会话） */
    session_id?: string;
    /** 命令执行超时时间（毫秒） */
    timeout_ms?: number;
    /** 等待输出的时间（毫秒） */
    output_wait_ms?: number;
    /** 要发送给会话的输入内容（仅在 input 操作时需要） */
    input?: string;
  };

  glob: {
    pattern: string;
    dir_path?: string;
    exclude?: string[];
    limit?: number;
  };

  /** 统一 grep 工具（非 GPT 模型使用；GPT 保留 grep_content / grep_file） */
  grep: {
    pattern: string;
    path?: string;
    glob?: string;
    type?: string;
    output_mode?: 'content' | 'files_with_matches' | 'count_matches';
    '-i'?: boolean;
    '-n'?: boolean;
    '-A'?: number;
    '-B'?: number;
    '-C'?: number;
    head_limit?: number;
    offset?: number;
    multiline?: boolean;
    include_ignored?: boolean;
  };

  grep_content: {
    regex: string;
    search_path?: string;
    glob?: string;
    before?: number;
    after?: number;
    ignore_case?: boolean;
    limit?: number;
    multi_line?: boolean;
  };

  grep_file: {
    regex: string;
    search_path?: string;
    glob?: string;
    ignore_case?: boolean;
    limit?: number;
    multi_line?: boolean;
  };

  list_dir: {
    dir_path: string;
    exclude?: string[];
    max_depth?: number;
  };

  exit_plan_mode: {
    reason: string;
  };

  file_read: ReadToolInput;

  /** 兼容别名：read_file */
  read_file: ReadToolInput;

  batch_file_read: BatchFileReadInput;

  file_edit: {
    file_path: string;
    old_string: string;
    new_string: string;
    multiple?: boolean;
  };

  file_edit_parallel: {
    file_path: string;
    edit_list: Array<{
      old_string: string;
      new_string: string;
      multiple?: boolean;
    }>;
  };

  /** 适配 GPT-5 的 edit file 工具 */
  apply_patch:
    | {
        /** 需要应用的 patch 内容 */
        input: string;
      }
    | ApplyPatchObjectInput;

  file_write: {
    file_path: string;
    content: string;
  };

  web_fetch: {
    url: string;
    query: string;
  };

  open_in_browser: {
    url: string;
    title?: string;
    routes?: Array<{ path: string; label: string }>;
  };

  /** @deprecated Historical Cloud preview calls; new calls use open_in_browser. */
  web_open_in_browser: {
    url: string;
    title?: string;
    routes: Array<{ path: string; label: string }>;
  };

  todo_update: {
    todos: Array<{
      content: string;
      status: 'pending' | 'in_progress' | 'completed';
      note?: string;
    }>;
  };

  test_todo_write: {
    tests: Array<{
      id: string;
      desc: string;
      priority: string;
      status: string;
      version: string;
    }>;
  };

  web_search: {
    search_term: string;
    max_results?: number;
    objective?: string;
  };

  submit_plan: {
    /** @deprecated use title and content instead of plan */
    plan?: string;
    title?: string;
    content?: string;
  };

  ask_for_plan_details: {
    need_show: boolean;
  };

  clarification_tool: {
    questions: ClarificationToolQuestion[];
  };

  /**
   * Pauses the agent turn until the user completes MCP OAuth or skips.
   * Protocol: control action submit_mcp_auth; downstream prompt.mcp_auth_input
   * { server_name, status: authorized | skipped } (see AgentMessageAdapter).
   */
  mcp_authorization_tool: {
    server_name: string;
  };

  skill: {
    skill: string;
  };

  activate_plan_mode: Record<string, never>;

  ask_user_confirmation: {
    action_type: string[];
    title: string;
    options: Array<{
      id: string;
      label: string;
      description?: string;
      args?: Record<string, unknown>;
    }>;
  };

  submit_code_review: {
    findings: Array<{
      title: string;
      body: string;
      confidence_score: number;
      priority: number;
      code_location: {
        absolute_file_path: string;
        line_range: {
          start: number;
          end: number;
        };
      };
    }>;
    overall_correctness: string;
    overall_explanation: string;
    overall_confidence_score: number;
    pending?: boolean;
  };

  codex_dynamic_tool: {
    tool: string;
    arguments: string;
    status?: string;
  };

  codex_collab_tool: {
    tool: string;
    sender_thread_id?: string;
    receiver_thread_id?: string;
    new_thread_id?: string;
    prompt?: string;
    agent_status?: string;
    status?: string;
  };

  codex_review: {
    review: string;
    phase: string;
  };

  codex_plan: {
    plan: Array<{
      step: string;
      status: string;
    }>;
  };

  codex_diff: Record<string, unknown>;

  knowledge_read_reference: {
    reference: import('./knowledge.js').KnowledgeSelectionReference;
  };

  knowledge_propose_edit: {
    reference: import('./knowledge.js').KnowledgeSelectionReference;
    targetBlockId: string;
    baseDraftRevision: number;
    expectedBlockSha256: string;
    replacementText: string;
    comment?: string;
  };

  knowledge_apply_edit: {
    libraryId: string;
    pageId: string;
    suggestionId: string;
    expectedSuggestionRevision: number;
    expectedDraftRevision: number;
  };

  knowledge_write_document: {
    turn_ref: string;
    operation: 'create' | 'replace';
    title?: string;
    body: string;
  };

  knowledge_command_capabilities: {
    turn_ref: string;
  };

  knowledge_execute_command: {
    turn_ref: string;
    action: string;
    arguments?: string[];
    path_parameters?: Record<string, string>;
    query?: Record<string, string[]>;
    body?: unknown;
  };
}

export type ClarificationToolQuestion =
  | {
      question: string;
      options: string[];
      question_type: 'single' | 'mult';
    }
  | {
      question: string;
      options?: undefined;
      question_type: 'form';
    };

export type ToolUseName = keyof ToolsDescription | `mcp_${string}`;

export type ToolInput<T extends ToolUseName> = T extends keyof ToolsDescription
  ? ToolsDescription[T]
  : Record<string, unknown>;

/** Supported tool name for the MCP authorization card and control flow. */
export const MCP_AUTHORIZATION_TOOL_NAMES = ['mcp_authorization_tool'] as const;

export type McpAuthorizationToolName = (typeof MCP_AUTHORIZATION_TOOL_NAMES)[number];

export const MCP_AUTHORIZATION_TOOL_NAME_SET: ReadonlySet<string> = new Set<string>(
  MCP_AUTHORIZATION_TOOL_NAMES,
);

export function isMcpAuthorizationToolName(
  name: string | undefined | null,
): name is McpAuthorizationToolName {
  return !!name && MCP_AUTHORIZATION_TOOL_NAME_SET.has(name);
}

/**
 * 交互式工具（需要用户反馈/授权才能继续 turn）的"所有已知名字"。
 *
 * 单一数据源：所有"判定一个 tool 是不是需要用户反馈的交互卡片"的地方都必须走
 * `isInteractiveToolName`，不要再散落维护各自的白名单（历史上折叠逻辑、
 * deferred-trace、状态机各维护了一份互不一致的名单，导致部分交互工具在
 * `agent_pending` 后被折叠、用户看不到确认/授权入口）。
 *
 * 注意：MCP 授权工具名走 `isMcpAuthorizationToolName` 判定，不在此常量内枚举。
 */
export const INTERACTIVE_TOOL_NAMES = [
  'submit_plan',
  'clarification_tool',
  'ask_for_plan_details',
  'submit_code_review',
  'ask_user_confirmation',
  'exit_plan_mode',
  'knowledge_apply_edit',
  'knowledge_write_document',
  'knowledge_execute_command',
] as const;

export const INTERACTIVE_TOOL_NAME_SET: ReadonlySet<string> = new Set<string>(
  INTERACTIVE_TOOL_NAMES,
);

export function isInteractiveToolName(name: string | undefined | null): boolean {
  if (!name) return false;
  if (isMcpAuthorizationToolName(name)) return true;
  return INTERACTIVE_TOOL_NAME_SET.has(name);
}
