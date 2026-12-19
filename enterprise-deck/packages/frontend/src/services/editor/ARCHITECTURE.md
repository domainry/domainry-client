# Editor Architecture Diagram

## 系统层次结构

```
┌─────────────────────────────────────────────────────────────┐
│                      Workspace Level                         │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────────────────────────────────────────────┐   │
│  │            EditorService (Coordinator)                │   │
│  │  - workspaceId, workingDir, projectId                │   │
│  │  - Manages EditorGroups                              │   │
│  │  - Provides unified API                              │   │
│  └──────────────────────────────────────────────────────┘   │
│           │                                   │               │
│           ├───────────┐                       │               │
│           ▼           ▼                       ▼               │
│  ┌─────────────┐ ┌─────────────┐    ┌─────────────────┐     │
│  │ EditorGroup │ │ EditorGroup │    │ EditorModelCache│     │
│  │  (default)  │ │  (session2) │    │  - Ref counting │     │
│  │             │ │             │    │  - Lazy dispose │     │
│  └─────────────┘ └─────────────┘    └─────────────────┘     │
│        │                                      ▲               │
│        └──────────────────────────────────────┘               │
│                     (share models)                            │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                    EditorGroup Level                          │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              EditorGroup                              │   │
│  │  - tabs: IEditorTabState[]                           │   │
│  │  - activeIndex: number                               │   │
│  │  - recentlyClosed: EditorInput[]                     │   │
│  └──────────────────────────────────────────────────────┘   │
│           │                                                   │
│           │ manages                                           │
│           ▼                                                   │
│  ┌─────────────────────────────────────┐                     │
│  │      IEditorTabState                │                     │
│  │  - input: EditorInput               │                     │
│  │  - pinned: boolean                  │                     │
│  │  - viewState?: ViewState            │                     │
│  │  - position?: Position              │                     │
│  └─────────────────────────────────────┘                     │
│           │                                                   │
│           │ contains                                          │
│           ▼                                                   │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                     Input → Model Layer                       │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  EditorInput (Abstract)                                       │
│      │                                                         │
│      ├─ FileEditorInput                                       │
│      │     - filePath: string                                 │
│      │     - resolve() → TextEditorModel                      │
│      │                                                         │
│      └─ DiffEditorInput                                       │
│            ├─ original: FileEditorInput                       │
│            ├─ modified: FileEditorInput                       │
│            └─ resolve() → DiffEditorModel                     │
│                                                                │
│              ┌─────────────────┐                              │
│              │   resolve()     │                              │
│              └────────┬────────┘                              │
│                       │                                        │
│                       ▼                                        │
│                                                                │
│  EditorModel (Abstract)                                        │
│      │                                                         │
│      ├─ TextEditorModel                                       │
│      │     - content: string                                  │
│      │     - originalContent: string                          │
│      │     - isDirty: boolean                                 │
│      │     - save(), reload()                                 │
│      │                                                         │
│      └─ DiffEditorModel                                       │
│            ├─ originalModel: TextEditorModel                  │
│            └─ modifiedModel: TextEditorModel                  │
│                                                                │
└─────────────────────────────────────────────────────────────┘
```

## 数据流图

### 1. 打开文件流程

```
┌─────────────┐
│   User      │
│  Click File │
└──────┬──────┘
       │
       ▼
┌────────────────────────────┐
│ editorService.openFile()   │
│  - filePath                │
│  - groupId                 │
│  - options                 │
└────────┬───────────────────┘
         │
         ▼
┌────────────────────────────┐     ┌─────────────────────┐
│ group.openEditor(input)    │────▶│ Check if exists     │
│                            │     │ (by input.matches)  │
└────────┬───────────────────┘     └─────────────────────┘
         │                                   │
         │ not exists                        │ exists
         ▼                                   ▼
┌────────────────────────────┐     ┌─────────────────────┐
│ Create FileEditorInput     │     │ Activate existing   │
│  - new FileEditorInput()   │     │ tab                 │
└────────┬───────────────────┘     └─────────────────────┘
         │
         ▼
┌────────────────────────────┐
│ Insert into tabs[]         │
│  - after activeTab         │
│  - check MAX_TABS limit    │
└────────┬───────────────────┘
         │
         ▼
┌────────────────────────────┐
│ Set as activeTab           │
└────────────────────────────┘
```

### 2. Model 缓存共享流程

```
Session 1                    Session 2
   │                            │
   │ open file.ts               │
   ▼                            │
FileEditorInput                 │
   │ resolve()                  │
   ▼                            │
EditorModelCache.getOrCreate() │
   │                            │
   ├─ cache miss               │
   ├─ create TextEditorModel   │
   ├─ refCount = 1             │
   │                            │
   │                            │ open same file.ts
   │                            ▼
   │                         FileEditorInput
   │                            │ resolve()
   │                            ▼
   │                  EditorModelCache.getOrCreate()
   │                            │
   │◀───────────────────────────┤ cache HIT!
   │                            ├─ return same model
   │                            ├─ refCount = 2
   │                            │
   ▼                            ▼
TextEditorModel (shared instance)
   - content: "console.log('hello')"
   - isDirty: false
```

### 3. Diff Editor 创建流程

```
┌───────────────────────────────────┐
│ editorService.openDiff()          │
│  - originalPath                   │
│  - modifiedPath                   │
└──────────┬────────────────────────┘
           │
           ├─────────────────┬───────────────┐
           ▼                 ▼               ▼
┌──────────────────┐  ┌──────────────┐  ┌──────────────┐
│ Create original  │  │ Create       │  │ Create       │
│ FileEditorInput  │  │ modified     │  │ DiffEditor   │
│                  │  │ FileEditor   │  │ Input        │
│                  │  │ Input        │  │              │
└──────────────────┘  └──────────────┘  └──────┬───────┘
                                               │
                                               ▼
                                  ┌────────────────────────┐
                                  │ DiffEditorInput        │
                                  │  - original: left      │
                                  │  - modified: right     │
                                  │  - getName()           │
                                  │    "file.ts ↔ file.ts" │
                                  └────────────────────────┘
                                               │
                                               ▼ resolve()
                                  ┌────────────────────────┐
                                  │ DiffEditorModel        │
                                  │  - originalModel       │
                                  │  - modifiedModel       │
                                  └────────────────────────┘
```

### 4. Session 持久化流程

```
┌────────────────────────────────────────────────────────────┐
│                      Save Flow                              │
└────────────────────────────────────────────────────────────┘

EditorGroup                  PersistenceService              IndexedDB
    │                               │                            │
    │ serialize()                   │                            │
    ├──────────────────────────────▶│                            │
    │                               │ saveGroup()                │
    │   IPersistedEditorGroup       ├───────────────────────────▶│
    │   {                           │                            │
    │     tabs: [                   │     workspaceId: "ws1"     │
    │       {                       │     groupId: "default"     │
    │         type: "file",         │     state: {...}           │
    │         input: {              │                            │
    │           resource: "..."     │                            │
    │         },                    │                            │
    │         pinned: true,         │                            │
    │         viewState: {...}      │                            │
    │       }                       │                            │
    │     ],                        │                            │
    │     activeIndex: 0            │                            │
    │   }                           │                            │
    │                               │                            │

┌────────────────────────────────────────────────────────────┐
│                     Restore Flow                            │
└────────────────────────────────────────────────────────────┘

WorkspaceProvider            PersistenceService              EditorService
    │                               │                            │
    │ init workspace                │                            │
    ├──────────────────────────────▶│                            │
    │                               │ loadGroup()                │
    │                               │                            │
    │   IPersistedEditorGroup       │                            │
    │◀──────────────────────────────┤                            │
    │                               │                            │
    │ for each tab                  │                            │
    ├───────────────────────────────────────────────────────────▶│
    │                               │   openFile()               │
    │                               │   - from untyped input     │
    │                               │   - restore viewState      │
    │                               │   - restore pinned         │
```

## 关键设计模式

### 1. **分离模式** (Separation of Concerns)

- **EditorInput**: 身份和元数据
- **EditorModel**: 数据和状态
- **EditorGroup**: 组织和管理

### 2. **工厂模式** (Factory Pattern)

```typescript
// Input 负责创建 Model
class FileEditorInput {
  async resolve(): Promise<TextEditorModel> {
    return new TextEditorModel({ ... });
  }
}
```

### 3. **组合模式** (Composite Pattern)

```typescript
class DiffEditorInput {
  constructor(
    readonly original: EditorInput, // 组合两个 input
    readonly modified: EditorInput,
  ) {}
}
```

### 4. **引用计数** (Reference Counting)

```typescript
class EditorModelCache {
  private _refCounts = new Map<string, number>();

  getOrCreate(key, factory) {
    // 增加引用计数
    refCount++;
  }

  release(key) {
    // 减少引用计数
    // 当 refCount == 0 时延迟释放
  }
}
```

### 5. **观察者模式** (Observer Pattern)

```typescript
class EditorInput {
  private _onWillDispose: (() => void)[] = [];

  onWillDispose(callback) {
    this._onWillDispose.push(callback);
  }
}
```

## 与 VS Code 的对应关系

| VS Code               | Verdent Deck       | 说明           |
| --------------------- | ------------------ | -------------- |
| `EditorInput`         | `EditorInput`      | 编辑器输入抽象 |
| `EditorModel`         | `EditorModel`      | 编辑器模型抽象 |
| `FileEditorInput`     | `FileEditorInput`  | 文件输入实现   |
| `TextFileEditorModel` | `TextEditorModel`  | 文本模型实现   |
| `DiffEditorInput`     | `DiffEditorInput`  | Diff 输入实现  |
| `DiffEditorModel`     | `DiffEditorModel`  | Diff 模型实现  |
| `EditorGroup`         | `EditorGroup`      | 编辑器组       |
| `EditorService`       | `EditorService`    | 编辑器服务     |
| `ITextModelService`   | `EditorModelCache` | 模型缓存服务   |
