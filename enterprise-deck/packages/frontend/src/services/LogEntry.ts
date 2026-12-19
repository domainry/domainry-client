export enum LogEntry {
  inputboxAction = 3,
  signin = 5,
  chatPayment = 49,
  userCenterDisplay = 24,
  logout = 25,
  userCenterDetail = 26,
  userCenterPayment = 27,

  chatbox = 11,
  clarification = 12,
  plan = 13,
  code = 14,
  checkpoint = 17,
  performance = 20,
  chatDuration = 21,
  modelsDisplay = 62,
  models = 63,
  modelsAction = 64,
  createWorkspace = 69,
  openIDE = 71,
  feedback = 28,
  feedbackSubmit = 29,
  mcp = 30,
  mcpAddNew = 31,
  mcpAction = 32,
  subagent = 33,
  subagentCreate = 34,
  subagentAction = 35,
  rules = 36,
  rulesAction = 37,
  gitInstall = 73,
  reviewChanges = 74,
  editorPanel = 75,
  convFinish = 86,
  explorer = 76,
  appSetting = 77,
  projectSetting = 78,
  home = 79,
  skillsDisplay = 94,
  skillsCreate = 95,
  skillsAction = 96,
  nextAction = 97,
  taskMenu = 99,
  tagFilter = 100,
  switchAccount = 87,
  freeTrialActivated = 103,
  workspacePanel = 104,
  multiModelTask = 105,
  terminal = 106,
  remoteConnection = 107,
  noProjectDialog = 109,
  toolCall = 110,
  taskCard = 112,
  managerPanel = 113,
  managerEntry = 114,
  /** Integration 设置页列表/详情 display + click */
  integrationAction = 116,
  /** Browser 面板展现/点击 */
  browserPanel = 118,
  /** Sidebar 面板展现/点击 */
  sidebarPanel = 119,
  /** Manager — 版本更新弹窗展现/点击 */
  versionUpdateTip = 120,
  /** My Creations 面板展现/点击 */
  myCreationsPanel = 121,
  /** Cloud Agent — Template 列表页展现/点击 */
  templateList = 126,
  /** Cloud Agent — Template 单个模版预览展现/点击 */
  templateItem = 127,
  download = 128,
  /** Design Gallery (设计画廊) 展现/点击 */
  design = 129,
  /** App 使用时长 */
  appDuration = 130,
  /** Manager / Cloud Agent — prompt 引导展现点击 */
  promptGuide = 133,
  /** Manager — 全局搜索展现/点击 */
  globalSearch = 134,
  /** Manager — 信息流搜索展现/点击 */
  feedSearch = 135,
  /** Manager 概览浮层（Recent Progress / Working Projects）展现/点击 */
  managerSummaryPanel = 136,
  /** App 设置 — General 页面展现/点击 */
  generalSetting = 138,
  /** Manager Team 页面展现/点击 */
  managerTeam = 141,
  /** 单个 Manager 配置页展现/点击 */
  managerConfig = 142,
  /** IM Channel 页面 / 建联流程展现点击 */
  imChannel = 143,
  /** 满意度反馈组件展现/点击 */
  satisfaction = 144,
  /** 会话侧边导航索引展现 / 点击 */
  sideNavIndex = 145,
  /** 未选择项目时的创建项目弹窗展现 / 点击 */
  createProjectModal = 146,
  /** 信息流用户登录卡展现 / 点击 */
  feedUserSignInCard = 151,
  /** QuickAction 一级菜单点击 */
  quickAction = 152,
}
