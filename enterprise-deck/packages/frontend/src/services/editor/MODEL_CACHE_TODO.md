# EditorModelCache 后续优化计划

本文件记录模型缓存系统的后续优化方向，参考 VSCode 的完整实现。

## 当前实现（已完成）

✅ **两层缓存架构**

- `EditorModelCache`：确保同一资源只有一个模型实例
- `FileEditorInput`：通过 modelCache 获取模型，而非直接创建

✅ **核心功能**

- 异步模型创建
- 并发控制（防止重复创建）
- 引用计数管理
- 延迟 dispose（5秒）

✅ **解决的问题**

- Diff view 和普通编辑器共享模型
- 文件保存后所有编辑器实时更新
- FileWatcherService 能够找到模型并 reload

---

## 后续优化方向

### 1. URI 规范化（优先级：高）

**问题**：

- Windows 不区分大小写：`c:\file.ts` vs `C:\file.ts`
- 符号链接：`/link/file.ts` vs `/real/file.ts`
- 路径分隔符：Windows 使用 `\`，POSIX 使用 `/`

**VSCode 的解决方案**：

```typescript
// src/vs/workbench/services/textfile/common/textFileEditorModelManager.ts
resource = this.uriIdentityService.asCanonicalUri(resource);
```

**实施建议**：

- 创建 `URIIdentityService` 或工具函数
- 在 `EditorModelCache.getOrCreate()` 中规范化 key
- 处理大小写、符号链接、路径分隔符

**参考文件**：

- VSCode: `src/vs/platform/uriIdentity/common/uriIdentity.ts`

---

### 2. 完整的引用对象（优先级：中）

**当前问题**：

- 手动调用 `modelCache.release(resource)`
- 容易忘记释放，导致内存泄漏

**VSCode 的解决方案**：

```typescript
// 返回引用对象，而非直接返回模型
interface IReference<T> {
  readonly object: T;
  dispose(): void;
}

const ref = await modelCache.acquire(resource);
try {
  const model = ref.object;
  // 使用 model
} finally {
  ref.dispose(); // 自动释放
}
```

**实施建议**：

- 修改 `getOrCreate()` 返回 `IReference<EditorModel>`
- 在 `dispose()` 中自动调用 `release()`
- 使用 `try-finally` 确保释放

**参考文件**：

- VSCode: `src/vs/base/common/lifecycle.ts` (ReferenceCollection)

---

### 3. 更细粒度的并发控制（优先级：低）

**当前实现**：

- 只防止同一资源的并发创建
- 没有处理快速创建-销毁-再创建的场景

**VSCode 的解决方案**：

```typescript
// 维护进行中的解析队列
private mapResourceToPendingModelResolvers = new Map<URI, Promise<void>>();

private async joinPendingResolves(resource: URI): Promise<void> {
  // 等待所有进行中的解析完成
  while (this.mapResourceToPendingModelResolvers.has(resource)) {
    await this.mapResourceToPendingModelResolvers.get(resource);
  }
}
```

**实施建议**：

- 跟踪所有进行中的操作（创建、销毁、解析）
- 等待前序操作完成再执行新操作

**参考文件**：

- VSCode: `src/vs/workbench/services/textfile/common/textFileEditorModelManager.ts:477-507`

---

### 4. 性能监控和缓存统计（优先级：低）

**建议功能**：

- 缓存命中率统计
- 模型创建/销毁计数
- 引用计数分布
- 内存占用监控

**实施建议**：

```typescript
interface ICacheStats {
  count: number; // 缓存模型数量
  keys: string[]; // 所有缓存键
  hitRate: number; // 命中率
  totalCreations: number; // 总创建次数
  totalDisposals: number; // 总销毁次数
  refCountDistribution: Map<number, number>; // 引用计数分布
}
```

**用途**：

- 调试内存泄漏
- 优化缓存策略
- 性能分析

---

### 5. 跨 Workspace 模型共享（优先级：低）

**当前限制**：

- `EditorModelCache` 是 workspace-scoped
- 不同 workspace 无法共享模型

**VSCode 的实现**：

- `TextFileEditorModelManager` 是全局单例
- 所有 workspace 共享

**权衡**：

- ✅ 优点：减少内存占用，模型复用率更高
- ❌ 缺点：隔离性差，可能有跨 workspace 污染

**实施建议**：

- 评估是否真的需要跨 workspace 共享
- 如果需要，将 `EditorModelCache` 改为全局单例
- 或创建两级缓存：全局 + workspace

---

### 6. 模型类型动态选择（优先级：低）

**当前实现**：

- 在 `FileEditorInput.resolve()` 中判断类型
- 基于 `gitRef` 和 `workspaceId` 参数

**VSCode 的实现**：

```typescript
// 基于 URI scheme 动态选择
if (resource.scheme === 'file') {
  return this.textFileService.files.resolve(resource);
} else if (resource.scheme === 'untitled') {
  return this.untitledTextEditorService.resolve(resource);
} else if (resource.scheme === 'git') {
  return this.gitService.resolve(resource);
}
```

**实施建议**：

- 创建 `ModelResolverRegistry`
- 根据 URI scheme 动态选择 resolver
- 提高扩展性

**参考文件**：

- VSCode: `src/vs/workbench/services/textmodelResolver/common/textModelResolverService.ts`

---

## 实施优先级建议

| 优化项            | 优先级 | 工作量 | 收益 | 建议时机                    |
| ----------------- | ------ | ------ | ---- | --------------------------- |
| URI 规范化        | 高     | 中     | 高   | 发现 Windows/符号链接问题时 |
| 引用对象          | 中     | 中     | 中   | 发现内存泄漏时              |
| 并发控制          | 低     | 低     | 低   | 性能优化阶段                |
| 性能监控          | 低     | 中     | 中   | 调试/优化阶段               |
| 跨 Workspace 共享 | 低     | 高     | 低   | 有明确需求时                |
| 动态类型选择      | 低     | 高     | 低   | 需要扩展新类型时            |

---

## 参考资料

### VSCode 源码

- **模型管理**：`src/vs/workbench/services/textfile/common/textFileEditorModelManager.ts`
- **引用计数**：`src/vs/base/common/lifecycle.ts` (ReferenceCollection)
- **URI 规范化**：`src/vs/platform/uriIdentity/common/uriIdentity.ts`
- **模型解析**：`src/vs/workbench/services/textmodelResolver/common/textModelResolverService.ts`

### 相关文档

- VSCode 架构文档：https://github.com/microsoft/vscode/wiki
- TextFileService 设计：https://github.com/microsoft/vscode/wiki/Text-File-Service

---

**更新记录**：

- 2024-01-XX：初始版本，记录两层架构实现后的优化方向
