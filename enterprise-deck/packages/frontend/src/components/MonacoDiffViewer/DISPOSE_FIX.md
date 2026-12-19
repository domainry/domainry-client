# DiffFileBlock Dispose 修复说明

## 问题背景

Monaco Editor 0.50+ 版本在 DiffEditor dispose 时存在已知缺陷：

- 错误信息：`InstantiationService has been disposed`
- 影响范围：关闭 diff 视图后可能影响普通文件编辑器
- 官方追踪：
  - [monaco-editor#4612](https://github.com/microsoft/monaco-editor/issues/4612)
  - [monaco-editor#4659](https://github.com/microsoft/monaco-editor/issues/4659)
  - [vscode PR#230713](https://github.com/microsoft/vscode/pull/230713)

## 修复方案

参考 VSCode 官方 PR #230713 的处理思路，实现了以下改进：

### 1. 强制关闭延迟加载的 Widget

在 dispose 前主动关闭所有可能延迟创建的组件：

```typescript
// 关闭 suggest widget（代码补全）
modified.trigger('cleanup', 'hideSuggestWidget', null);

// 关闭 markers navigation（错误/警告导航）
modified.trigger('cleanup', 'closeMarkersNavigation', null);

// 关闭 parameter hints（参数提示）
modified.trigger('cleanup', 'closeParameterHints', null);
```

**原理**：防止在 dispose 期间触发 widget 的延迟实例化，避免访问已释放的 `InstantiationService`。

### 2. 隐藏容器停止交互

```typescript
const container = editor.getContainerDomNode();
if (container) {
  container.style.display = 'none';
}
```

**原理**：物理隔离编辑器，停止所有用户交互事件（mouseover、focus），防止触发新的组件创建。

### 3. 异步 Dispose

```typescript
if (USE_ASYNC_DISPOSE) {
  setTimeout(disposeOriginal, 0);
} else {
  disposeOriginal();
}
```

**原理**：让同步清理（关闭 widget、隐藏容器、重置模型）先完成，Monaco 内部错误不会阻塞我们的清理流程。

### 4. 模型状态检查

```typescript
if (!originalModel || originalModel.isDisposed()) {
  if (originalModel?.isDisposed()) {
    console.warn('[DiffFileBlock] Original model was disposed, recreating:', file.path);
  }
  originalModel = monaco.editor.createModel(...);
}
```

**原理**：自动检测并修复已释放的模型，防止使用脏状态。

### 5. 防重复清理

```typescript
const isCleaningUpRef = useRef(false);

const cleanupEditor = () => {
  if (isCleaningUpRef.current) return;
  isCleaningUpRef.current = true;
  // ... 清理逻辑
};
```

**原理**：防止多个 `useEffect` 同时触发清理导致重复 dispose。

## Dispose 执行顺序

```
1. 清理 RAF 和监听器
   ↓
2. 强制关闭所有 widget（✨ 新增）
   ↓
3. 隐藏编辑器容器
   ↓
4. 重置 DiffEditor 模型（setModel(null)）
   ↓
5. 异步调用原始 dispose（✨ 改进）
   ↓
6. 清理托管的 TextModel
```

## 特性开关

在文件顶部提供了降级开关：

```typescript
// 特性开关：异步 dispose（参考 VSCode PR #230713）
// 如果出现问题，可以设置为 false 快速回退到同步 dispose
const USE_ASYNC_DISPOSE = true;
```

### 使用场景

- `true`（默认）：推荐，参考 VSCode 官方方案
- `false`：降级到同步 dispose，用于紧急回退

## 验证步骤

1. **正常场景测试**
   - 反复打开/关闭 `ChangesEditorPane` 20+ 次
   - 检查控制台是否还有 `InstantiationService has been disposed`

2. **普通文件验证**
   - 关闭 diff 视图后立即打开普通文件
   - 确认编辑器正常渲染，无模型错误

3. **内存监控**
   - 使用 Chrome DevTools Memory Profiler
   - 观察多次打开/关闭后内存是否稳定

## 降级方案

如果仍有问题，可以考虑：

### 方案 A：关闭异步 dispose

```typescript
const USE_ASYNC_DISPOSE = false;
```

### 方案 B：降级 Monaco 版本

```bash
npm install monaco-editor@0.49.0 --save-exact
```

## 参考资料

- [VSCode PR #230713 - Clean up diff editor reference](https://github.com/microsoft/vscode/pull/230713)
- [Monaco Issue #4612 - InstantiationService has been disposed](https://github.com/microsoft/monaco-editor/issues/4612)
- [Monaco Issue #4659 - Memory leaking when disposing Diff editor](https://github.com/microsoft/monaco-editor/issues/4659)
