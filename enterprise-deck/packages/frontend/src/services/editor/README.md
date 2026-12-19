# Editor Service Architecture

VS Code 风格的编辑器架构实现,用于 Verdent Deck 的文件编辑功能。

## 核心概念

### EditorInput

**职责**: 表示编辑器的"输入侧" —— 即**要编辑什么**

- 包含元数据和身份标识
- 管理生命周期和能力(capabilities)
- 解析(resolve)为 EditorModel
- 支持序列化和反序列化

**示例**:

- `FileEditorInput` - 文件编辑器输入
- `DiffEditorInput` - 对比编辑器输入

### EditorModel

**职责**: 表示实际的**编辑内容/数据**

- 与 EditorInput 分离,允许多个 Input 共享同一个 Model
- 管理内容状态(脏标记、版本号)
- 处理加载、保存、刷新逻辑

**示例**:

- `TextEditorModel` - 文本文件模型
- `DiffEditorModel` - 对比模型(包装两个子模型)

### EditorGroup

**职责**: 管理一组编辑器标签页

- 标签页状态管理(打开、关闭、切换)
- 固定(pin)、重排序
- 最近关闭记录(支持"重新打开")

### EditorService

**职责**: Workspace 级别的编辑器协调服务

- 管理多个 EditorGroup
- 提供统一的编辑器打开接口
- 协调 ModelCache

### EditorModelCache

**职责**: Workspace 级别的模型缓存

- 引用计数管理
- 延迟释放(5秒后无引用才释放)
- 跨 Session/EditorGroup 共享模型

---

## 架构优势

### 1. **分离关注点**

```
EditorInput (元数据)  ─resolve→  EditorModel (数据)
      ↓                              ↓
  可序列化                      可共享/缓存
```

### 2. **Workspace 级别缓存**

所有 Worktree/Session 共享同一个 `EditorModelCache`:

```
WorkspaceA
  ├─ SessionA1 (EditorGroup)
  │   └─ FileEditorInput → TextEditorModel (cached)
  └─ SessionA2 (EditorGroup)
      └─ FileEditorInput → TextEditorModel (same instance!)
```

### 3. **灵活的 Diff 支持**

```typescript
// 创建 Diff Editor
const original = new FileEditorInput({ filePath: 'file.ts', ... });
const modified = new FileEditorInput({ filePath: 'file.ts.new', ... });
const diffInput = new DiffEditorInput(undefined, undefined, original, modified);

await editorGroup.openEditor(diffInput);
```

### 4. **智能标签管理**

- 自动去重(相同文件不重复打开)
- 智能插入(VSCode 行为: 新标签插在活动标签右侧)
- 智能清理(达到上限时关闭最旧的非固定、非脏标签)

---

## 使用示例

### 打开文件

```typescript
const editorService = new EditorService({
  workspaceId: 'workspace-1',
  workingDir: '/path/to/project',
  projectId: 123,
});

// 在默认组打开文件
await editorService.openFile('src/main.ts', 'default', {
  pinned: true,
});
```

### 打开 Diff

```typescript
await editorService.openDiff(
  'file.ts', // original
  'file.ts.new', // modified
  'default', // group ID
  { pinned: true },
);
```

### 管理标签

```typescript
const group = editorService.getGroup('default');

// 切换标签
group.setActiveEditor(1);

// 关闭标签
group.closeEditor(0);

// 重新打开最近关闭
await group.reopenLastClosed();

// 移动标签
group.moveTab(2, 0); // 从索引 2 移到 0
```

### 持久化状态

```typescript
// 获取可序列化的状态
const input = group.activeInput;
const untyped = input?.toUntyped();

// 存储到 IndexedDB
await persistenceService.save(workspaceId, sessionId, untyped);

// 恢复
const restored = await persistenceService.load(workspaceId, sessionId);
const input = new FileEditorInput({ ...restored });
await group.openEditor(input);
```

---

## 与现有 `EditorTabModel` 的对比

| 方面             | 旧架构 (`EditorTabModel`) | 新架构 (`EditorService`)                        |
| ---------------- | ------------------------- | ----------------------------------------------- |
| **模型管理**     | Tab 内部包含 content      | Input → Model 分离                              |
| **缓存**         | 无缓存,每次重新加载       | Workspace 级别 ModelCache                       |
| **Diff 支持**    | 特殊 `DiffEditorTab` 类型 | 组合 `DiffEditorInput` (两个 `FileEditorInput`) |
| **Session 隔离** | 每个 worktree 独立        | 跨 Session 共享 Model                           |
| **序列化**       | 手动序列化 tab 对象       | `toUntyped()` 标准接口                          |
| **扩展性**       | 注册 `TabDescriptor`      | 继承 `EditorInput`                              |

---

## 迁移计划

### Phase 1: 基础架构 ✅

- [x] 创建核心实体 (EditorInput, EditorModel, EditorGroup)
- [x] 实现 FileEditorInput 和 TextEditorModel
- [x] 实现 DiffEditorInput 和 DiffEditorModel
- [x] 实现 EditorService 和 EditorModelCache

### Phase 2: UI 集成

- [ ] 创建 `EditorGroupView` 组件(替换现有 `FileEditor`)
- [ ] 适配 `EditorTabBar` 使用新的 `EditorGroup`
- [ ] 迁移 Monaco 编辑器集成

### Phase 3: Diff 编辑器

- [ ] 创建 `DiffEditorView` 组件
- [ ] 集成 Monaco Diff Editor
- [ ] 支持 Git Diff 场景

### Phase 4: 持久化

- [ ] 实现 `EditorPersistenceService`
- [ ] Session 级别状态保存/恢复
- [ ] Workspace 级别 Recent Files

### Phase 5: 清理

- [ ] 逐步移除旧的 `EditorTabModel`
- [ ] 删除 `TabRegistry` (用 Input 继承替代)
- [ ] 更新文档和类型定义

---

## 参考

- **VS Code 源码**: `src/vs/workbench/common/editor/`
  - `editorInput.ts`
  - `editorModel.ts`
  - `diffEditorInput.ts`
  - `diffEditorModel.ts`

- **设计文档**: `docs/FILE_EXPLORER_REFACTORING.md`
