export const LAYOUT_WIDTHS = {
  /** AssistantMessageOperationBar 进入紧凑模式的宽度阈值 */
  OPERATION_BAR_COMPACT_THRESHOLD: 600,
  /** AnalysisCard 进入紧凑模式的宽度阈值 */
  ANALYSIS_CARD_COMPACT_THRESHOLD: 400,
  /** Chatbox 进入紧凑模式的宽度阈值 */
  CHATBOX_COMPACT_THRESHOLD: 540,
  /** 回复面板 Chatbox 进入紧凑模式的宽度阈值（多了 trailing 工具区，需更早收起） */
  REPLY_CHATBOX_COMPACT_THRESHOLD: 540,
  /** 左侧面板默认宽度 */
  LEFT_PANEL_DEFAULT_WIDTH: 200,
  /** 左侧面板最小宽度 */
  LEFT_PANEL_MIN_WIDTH: 200,
  /** 聊天框面板默认宽度 */
  CHATBOX_DEFAULT_WIDTH: 1000,
  /** 聊天框面板最小宽度 */
  CHATBOX_PANEL_MIN_WIDTH: 376,
  /** 详情面板默认宽度 */
  DETAIL_PANEL_DEFAULT_WIDTH: 1000,
  /** 详情面板最小宽度 */
  DETAIL_PANEL_MIN_WIDTH: 376,
  /** Task 列表面板默认宽度 */
  TASK_PANEL_DEFAULT_WIDTH: 224,
  /** Task 列表面板最小宽度 */
  TASK_PANEL_MIN_WIDTH: 224,
  /** Task 列表面板收起宽度 */
  TASK_PANEL_COLLAPSED_WIDTH: 48,
  /** Minimum terminal panel height */
  MIN_TERMINAL_HEIGHT: 100,
  /** Minimum top pane height (above terminal) */
  MIN_TOP_PANE_HEIGHT: 300,
} as const;
