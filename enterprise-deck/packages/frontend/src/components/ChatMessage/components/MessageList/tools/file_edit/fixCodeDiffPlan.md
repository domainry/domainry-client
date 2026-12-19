# 修复多轮编辑时 Diff 显示问题 - 支持累积变更计算

## 背景

当前在信息流中打开文件编辑的 diff 视图时，使用的是简单的字符串替换方案：

```typescript
const fileModified = original ? fileOriginal.replace(original, modified) : modified;
```

这导致**多轮编辑同一文件时，后续编辑无法正确显示 diff**：

**问题场景**:

```
第一次编辑: 1 → 2  ✅ 正常显示 diff
第二次编辑: 2 → 3  ❌ 失败
  - fileOriginal = "1" (从 checkpoint 获取)
  - original = "2", modified = "3"
  - fileOriginal.replace("2", "3") = "1" (找不到 "2"，替换失败)
```

**期望行为**: 左侧始终显示 checkpoint 的原始文件，右侧显示应用所有累积编辑后的最终内容。

---

## 涉及的工具类型

根据代码库分析，以下 **4 种工具** 会修改文件内容：

| 工具类型             | 修改方式       | 数据来源                                                          |
| -------------------- | -------------- | ----------------------------------------------------------------- |
| `file_edit`          | 单处字符串替换 | `tool.toolInput.old_string` → `tool.toolInput.new_string`         |
| `file_edit_parallel` | 多处字符串替换 | `tool.toolInput.edit_list[]` 每项都有 `old_string` → `new_string` |
| `apply_patch`        | 应用 Git patch | 从 `tool.toolInput.diff` 中提取 `oldString` → `newString`         |
| `file_write`         | 写入完整内容   | `''` → `tool.toolInput.content`                                   |

**特殊说明**: `file_edit_parallel` 不使用 `FileToolBase` 组件，直接渲染 `InlineDiffViewer`，**本次不修改该工具**。

---

## 数据流架构

### Turn 对象结构

```typescript
interface ChatTurnData {
  agentWorkingTree: {
    messages: AgentWorkingTreeMessage[];  // 所有工具调用，按执行顺序排列
  };
  userCheckpointId?: string;              // checkpoint ID
}

interface AgentWorkingTreeToolCallMessage {
  id: string;
  type: 'toolCall';
  toolName: ToolUseName;                  // 如 'file_edit', 'file_write'
  toolInput: ToolsDescription[...];       // 工具参数
  toolStatus: ToolCallStatus;
}
```

### 访问路径

```
TurnItem
  ↓ ChatTurnItemProvider (Context 提供 turn)
  ↓ AgentWorkingTreeView (遍历 tree.messages)
  ↓ ToolExpandDisplay (传递单个 tool)
  ↓ EditTool / WriteTool / ApplyPatchTool
  ↓ FileToolBase (通过 useChatTurnItem() 获取 turn)
```

---

## 解决方案设计

### 核心思路

在 `FileToolBase.handleOpenFile` 中：

1. 从 checkpoint 获取原始文件内容 `fileOriginal`
2. **遍历 turn.agentWorkingTree.messages**，找出所有针对同一文件、且在当前 tool 之前执行的编辑工具
3. **按执行顺序应用累积变更**，得到当前编辑前的文件状态
4. 应用当前编辑，得到最终的 `fileModified`
5. 打开 diff 视图：左侧显示 `fileOriginal`，右侧显示 `fileModified`

### 工具数据提取规则

| 工具类型      | 文件路径                         | Original                                 | Modified                                 |
| ------------- | -------------------------------- | ---------------------------------------- | ---------------------------------------- |
| `file_edit`   | `toolInput.file_path`            | `toolInput.old_string`                   | `toolInput.new_string`                   |
| `apply_patch` | 从 `parsePatchInput` 提取 `path` | 从 `extractDiffContent` 提取 `oldString` | 从 `extractDiffContent` 提取 `newString` |
| `file_write`  | `toolInput.file_path`            | `''`                                     | `toolInput.content`                      |

---

## 实施计划

### 任务 1: 创建累积变更计算工具函数

**文件**: 新建 `packages/frontend/src/components/ChatMessage/components/MessageList/tools/file_edit/applyFileEdits.ts`

**功能**: 提供两个核心函数：

#### 1.1 `extractEditInfo` - 从 tool 中提取编辑信息

```typescript
interface FileEditInfo {
  filePath: string;
  original: string;
  modified: string;
  isFileWrite: boolean; // 特殊标记，file_write 会清空之前的累积
}

function extractEditInfo(tool: AgentWorkingTreeToolCallMessage): FileEditInfo | null {
  const { toolName, toolInput } = tool;

  if (!toolInput) return null;

  // 处理 file_edit
  if (toolName === 'file_edit') {
    return {
      filePath: toolInput.file_path,
      original: toolInput.old_string,
      modified: toolInput.new_string,
      isFileWrite: false,
    };
  }

  // 处理 apply_patch
  if (toolName === 'apply_patch') {
    const operations = parsePatchInput(toolInput);
    if (!operations[0]) return null;

    const diffContent = extractDiffContent(operations[0].diff, operations[0].type);

    return {
      filePath: operations[0].path,
      original: diffContent?.oldString || '',
      modified: diffContent?.newString || '',
      isFileWrite: false,
    };
  }

  // 处理 file_write
  if (toolName === 'file_write') {
    return {
      filePath: toolInput.file_path,
      original: '',
      modified: toolInput.content,
      isFileWrite: true,
    };
  }

  return null;
}
```

#### 1.2 `applyCumulativeEdits` - 应用累积编辑

```typescript
function applyCumulativeEdits(baseContent: string, edits: FileEditInfo[]): string {
  let content = baseContent;

  for (const edit of edits) {
    // file_write 直接覆盖所有内容
    if (edit.isFileWrite) {
      content = edit.modified;
      continue;
    }

    // 字符串替换
    if (edit.original) {
      // 检查是否能找到 original
      if (!content.includes(edit.original)) {
        console.warn('[applyCumulativeEdits] Cannot find original content to replace:', {
          original: edit.original.slice(0, 50),
        });
        continue;
      }
      content = content.replace(edit.original, edit.modified);
    } else {
      // 没有 original，直接使用 modified（例如新文件）
      content = edit.modified;
    }
  }

  return content;
}
```

**导出**:

```typescript
export { extractEditInfo, applyCumulativeEdits };
export type { FileEditInfo };
```

---

### 任务 2: 修改 FileToolBase 组件

**文件**: `packages/frontend/src/components/ChatMessage/components/MessageList/tools/file_edit/FileToolBase.tsx`

#### 2.1 添加导入

```diff
+ import { extractEditInfo, applyCumulativeEdits } from './applyFileEdits';
+ import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared/types/chat-state';
```

#### 2.2 修改 `handleOpenFile` 函数

**位置**: 第 47-82 行

**修改前**:

```typescript
const fileModified = original ? fileOriginal.replace(original, modified) : modified;
```

**修改后**:

```typescript
const handleOpenFile = async () => {
  if (isLoading || !filePath) return;

  const sessionId = session.id;
  const fromCheckpointId = turn?.userCheckpointId;
  const workspacePath = workspace.path;

  if (!sessionId || !fromCheckpointId) {
    console.error('[FileToolBase] Missing checkpoint ID');
    return;
  }

  let relativeFilePath = filePath;
  if (workspacePath && filePath.startsWith(workspacePath)) {
    relativeFilePath = filePath.slice(workspacePath.length).replace(/^\//, '');
  }

  try {
    // 1. 获取 checkpoint 原始内容
    const fileOriginal = await ipcService.sessions.getCheckpointFileContent(
      sessionId,
      fromCheckpointId,
      relativeFilePath,
    );

    // 2. 收集当前 turn 内所有针对同一文件的历史编辑
    const allToolCalls = (turn.agentWorkingTree.messages || []).filter(
      (msg): msg is AgentWorkingTreeToolCallMessage => msg.type === 'toolCall',
    );

    const currentToolIndex = allToolCalls.findIndex(t => t.id === tool.id);

    const previousEdits = allToolCalls
      .slice(0, currentToolIndex) // 只取当前 tool 之前的
      .map(extractEditInfo)
      .filter((edit): edit is NonNullable<typeof edit> => {
        // 过滤出针对同一文件的编辑
        if (!edit) return false;

        // 处理绝对路径 vs 相对路径
        const editFilePath = edit.filePath;
        const isSameFile =
          editFilePath === filePath ||
          editFilePath === relativeFilePath ||
          (workspacePath &&
            editFilePath.startsWith(workspacePath) &&
            editFilePath.slice(workspacePath.length).replace(/^\//, '') === relativeFilePath);

        return isSameFile;
      });

    // 3. 应用所有历史编辑
    const cumulativeContent = applyCumulativeEdits(fileOriginal, previousEdits);

    // 4. 应用当前编辑
    const fileModified = original ? cumulativeContent.replace(original, modified) : modified;

    // 5. 打开 diff 视图
    workspace.layout.openIncrementalDiffInEditor({
      filePath,
      original: fileOriginal, // 左侧：始终是 checkpoint 原始内容
      modified: fileModified, // 右侧：累积所有编辑后的最终内容
      uniqueId: `${tool.id}-${Date.now()}`,
    });
  } catch (error) {
    console.error('[FileToolBase] Failed to get checkpoint content:', error);
  }
};
```

---

### 任务 3: 处理边界情况

#### 3.1 工具函数中添加错误处理

在 `extractEditInfo` 中添加 try-catch：

```typescript
function extractEditInfo(tool: AgentWorkingTreeToolCallMessage): FileEditInfo | null {
  try {
    // ... 现有逻辑
  } catch (error) {
    console.warn('[extractEditInfo] Failed to extract edit info:', error);
    return null;
  }
}
```

#### 3.2 处理 apply_patch 的复杂情况

`apply_patch` 支持两种输入格式：

```typescript
// 格式 1: 字符串
{ input: string }

// 格式 2: 对象
{ type: 'create_file' | 'update_file' | 'delete_file', path: string, diff?: string }
```

在 `extractEditInfo` 中需要兼容处理：

```typescript
if (toolName === 'apply_patch') {
  try {
    // parsePatchInput 已经处理了两种格式
    const operations =
      'input' in toolInput ? parsePatchInput(toolInput.input) : parsePatchInput(toolInput);

    if (!operations[0]) return null;

    const { path, diff, type } = operations[0];

    // 删除文件操作不参与累积
    if (type === 'delete_file') return null;

    if (!diff) return null;

    const diffContent = extractDiffContent(diff, type);

    return {
      filePath: path,
      original: diffContent?.oldString || '',
      modified: diffContent?.newString || '',
      isFileWrite: false,
    };
  } catch (error) {
    console.warn('[extractEditInfo] Failed to parse apply_patch:', error);
    return null;
  }
}
```

#### 3.3 处理文件路径匹配

在 `FileToolBase` 中，需要处理绝对路径和相对路径的匹配：

```typescript
const normalizeFilePath = (path: string, workspacePath?: string): string => {
  if (!workspacePath) return path;
  if (path.startsWith(workspacePath)) {
    return path.slice(workspacePath.length).replace(/^\//, '');
  }
  return path;
};

// 在过滤时使用
const previousEdits = allToolCalls
  .slice(0, currentToolIndex)
  .map(extractEditInfo)
  .filter((edit): edit is NonNullable<typeof edit> => {
    if (!edit) return false;

    const normalizedEditPath = normalizeFilePath(edit.filePath, workspacePath);
    const normalizedCurrentPath = normalizeFilePath(filePath, workspacePath);

    return normalizedEditPath === normalizedCurrentPath;
  });
```

---

### 任务 4: 添加调试日志

在 `FileToolBase.handleOpenFile` 中添加调试信息：

```typescript
// 在应用累积编辑后
console.debug('[FileToolBase] Cumulative edits applied:', {
  filePath,
  totalEdits: previousEdits.length,
  editSequence: previousEdits.map(e => ({
    original: e.original.slice(0, 20),
    modified: e.modified.slice(0, 20),
    isFileWrite: e.isFileWrite,
  })),
  originalLength: fileOriginal.length,
  cumulativeLength: cumulativeContent.length,
  finalLength: fileModified.length,
});
```

---

## 影响范围

### 修改的文件

1. **新建**: `packages/frontend/src/components/ChatMessage/components/MessageList/tools/file_edit/applyFileEdits.ts`
   - 新增工具函数，无破坏性影响

2. **修改**: `packages/frontend/src/components/ChatMessage/components/MessageList/tools/file_edit/FileToolBase.tsx`
   - 仅修改 `handleOpenFile` 函数的内部逻辑
   - 不改变组件接口，不影响外部调用

### 不影响的部分

- **EditTool / WriteTool / ApplyPatchTool**: 这些组件传递给 `FileToolBase` 的 props 保持不变
- **file_edit_parallel**: 不使用 `FileToolBase`，本次不修改
- **diff 视图组件**: 接收的参数格式不变

### 受益场景

所有通过 `FileToolBase` 打开 diff 的工具：

- `file_edit` ✅
- `apply_patch` ✅
- `file_write` ✅

---

## 代码 Diff 示例

### FileToolBase.tsx 核心改动

```diff
  const handleOpenFile = async () => {
    if (isLoading || !filePath) return;

    const sessionId = session.id;
    const fromCheckpointId = turn?.userCheckpointId;
    const workspacePath = workspace.path;

    if (!sessionId || !fromCheckpointId) {
      console.error('[FileToolBase] Missing checkpoint ID');
      return;
    }

    let relativeFilePath = filePath;
    if (workspacePath && filePath.startsWith(workspacePath)) {
      relativeFilePath = filePath.slice(workspacePath.length).replace(/^\//, '');
    }

    try {
      const fileOriginal = await ipcService.sessions.getCheckpointFileContent(
        sessionId,
        fromCheckpointId,
        relativeFilePath,
      );

+     // 收集并应用累积编辑
+     const allToolCalls = (turn.agentWorkingTree.messages || []).filter(
+       (msg): msg is AgentWorkingTreeToolCallMessage => msg.type === 'toolCall'
+     );
+
+     const currentToolIndex = allToolCalls.findIndex(t => t.id === tool.id);
+
+     const previousEdits = allToolCalls
+       .slice(0, currentToolIndex)
+       .map(extractEditInfo)
+       .filter((edit): edit is NonNullable<typeof edit> => {
+         if (!edit) return false;
+         const normalizedEditPath = normalizeFilePath(edit.filePath, workspacePath);
+         const normalizedCurrentPath = normalizeFilePath(filePath, workspacePath);
+         return normalizedEditPath === normalizedCurrentPath;
+       });
+
+     const cumulativeContent = applyCumulativeEdits(fileOriginal, previousEdits);
+
-     const fileModified = original ? fileOriginal.replace(original, modified) : modified;
+     const fileModified = original ? cumulativeContent.replace(original, modified) : modified;

      workspace.layout.openIncrementalDiffInEditor({
        filePath,
        original: fileOriginal,
        modified: fileModified,
        uniqueId: `${tool.id}-${Date.now()}`,
      });
    } catch (error) {
      console.error('[FileToolBase] Failed to get checkpoint content:', error);
    }
  };
```

---

## 架构图

```mermaid
graph TD
    A[Turn Messages] --> B{遍历所有 toolCall}
    B --> C[过滤同文件 & 当前tool之前]
    C --> D[extractEditInfo]
    D --> E1[file_edit: old_string → new_string]
    D --> E2[apply_patch: 解析 diff]
    D --> E3[file_write: '' → content]
    E1 --> F[FileEditInfo 数组]
    E2 --> F
    E3 --> F
    F --> G[applyCumulativeEdits]
    G --> H{遍历每个编辑}
    H --> I1[isFileWrite? 直接覆盖]
    H --> I2[否则: replace]
    I1 --> J[累积后的内容]
    I2 --> J
    J --> K[应用当前编辑]
    K --> L[打开 Diff 视图]
    L --> M[左: checkpoint原始]
    L --> N[右: 累积最终内容]
```

---

## 总结

### 核心改动

1. **新建工具函数** (`applyFileEdits.ts`): 提供编辑信息提取和累积应用的能力
2. **修改 FileToolBase**: 在打开 diff 前，先应用所有历史编辑

### 关键设计

- **顺序保证**: 依赖 `turn.agentWorkingTree.messages` 数组的顺序
- **路径匹配**: 兼容绝对路径和相对路径
- **file_write 特殊处理**: 识别为"覆盖操作"，直接替换所有内容
- **错误容错**: 单个编辑提取失败不影响整体流程

### 预期效果

**修复前**:

```
第一次编辑: 1 → 2  ✅
第二次编辑: 2 → 3  ❌ (显示 1 → 1)
```

**修复后**:

```
第一次编辑: 1 → 2  ✅
第二次编辑: 1 → 3  ✅ (左侧显示原始 1，右侧显示累积后的 3)
```
