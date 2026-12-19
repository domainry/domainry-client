# 动画系统迁移检查清单

本文档帮助你快速迁移现有的 framer-motion 代码到新的动画控制系统。

## ✅ 迁移步骤

### 1. 查找所有 framer-motion 使用

在项目中搜索以下导入语句：

```bash
# 搜索 motion 导入
grep -r "from 'framer-motion'" packages/frontend/src --include="*.tsx" --include="*.ts"

# 或使用 ripgrep
rg "from 'framer-motion'" packages/frontend/src
```

### 2. 替换导入语句

#### 之前：

```tsx
import { motion, AnimatePresence } from 'framer-motion';
```

#### 之后：

```tsx
import { Motion, AnimatePresence } from '@/components/Motion';
```

### 3. 替换组件

#### Motion 组件

```tsx
// 之前
<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
  内容
</motion.div>

// 之后
<Motion initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
  内容
</Motion>
```

#### AnimatePresence 组件

```tsx
// 之前
import { AnimatePresence } from 'framer-motion';

// 之后
import { AnimatePresence } from '@/components/Motion';
```

**注意**：`AnimatePresence` 使用方式完全相同，只需更改导入来源。

### 4. 完整示例

#### 列表动画（之前）

```tsx
import { motion, AnimatePresence } from 'framer-motion';

<AnimatePresence mode='popLayout' initial={false}>
  {allSessions.map(session => (
    <motion.div
      initial={{ opacity: 0, y: -20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.8 }}
      transition={{ duration: 0.15 }}
      layout
      key={session.id}
    >
      <TaskListItem session={session} />
    </motion.div>
  ))}
</AnimatePresence>;
```

#### 列表动画（之后）

```tsx
import { AnimatePresence, Motion } from '@/components/Motion';

<AnimatePresence mode='popLayout' initial={false}>
  {allSessions.map(session => (
    <Motion
      initial={{ opacity: 0, y: -20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.8 }}
      transition={{ duration: 0.15 }}
      layout
      key={session.id}
    >
      <TaskListItem session={session} />
    </Motion>
  ))}
</AnimatePresence>;
```

## 📋 已迁移文件示例

参考以下文件了解迁移示例：

- `src/components/TaskList/TaskListExample.tsx` - 完整的列表动画示例
- `src/examples/AnimationExamples.tsx` - 5 个不同场景的示例

## 🔍 需要迁移的常见模式

### 1. 简单淡入淡出

```tsx
// 之前
<motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>

// 之后
<Motion initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
```

### 2. 带 variants 的动画

```tsx
// 之前
<motion.div variants={fadeInVariants} initial="hidden" animate="visible">

// 之后
<Motion variants={fadeInVariants} initial="hidden" animate="visible">
```

### 3. 悬停动画

```tsx
// 之前
<motion.button whileHover={{ scale: 1.05 }}>

// 之后
<Motion whileHover={{ scale: 1.05 }}>
  <button>点击</button>
</Motion>
```

### 4. 布局动画

```tsx
// 之前
<motion.div layout>

// 之后
<Motion layout>
```

### 5. 拖拽动画

```tsx
// 之前
<motion.div drag dragConstraints={{ left: 0, right: 100 }}>

// 之后
<Motion drag dragConstraints={{ left: 0, right: 100 }}>
```

## 🚫 不需要迁移的情况

以下情况**不需要**修改，可以继续使用原生 framer-motion：

1. **其他 framer-motion hooks**

   ```tsx
   import { useAnimation, useMotionValue } from 'framer-motion';
   // 这些继续使用原始导入，无需更改
   ```

2. **motion 的其他元素类型** (如果你只使用 `motion.div` 之外的元素)

   ```tsx
   import { motion } from 'framer-motion';

   // 目前 Motion 组件只支持 div
   // 如需其他元素，暂时继续使用 motion.*
   <motion.span>...</motion.span>
   <motion.button>...</motion.button>
   ```

## 🎯 验证迁移

完成迁移后：

1. **运行类型检查**

   ```bash
   pnpm run typecheck
   ```

2. **测试动画开关**
   - 打开设置页面 (Settings → Appearance)
   - 切换 "Enable Animations" 开关
   - 验证动画是否正确开启/关闭

3. **检查性能**
   - 禁用动画后，应该能感受到明显的性能提升
   - 特别是在列表滚动等高频场景

## 💡 提示

- 一次迁移一个文件，避免一次性大量改动
- 优先迁移性能敏感的组件（如长列表、高频更新组件）
- 保持提交粒度小，便于回滚
- 迁移完成后在 PR 中注明是"动画系统迁移"

## ❓ 常见问题

### Q: Motion 组件支持所有 HTML 元素吗？

A: 目前 Motion 组件只支持 `div`。如果需要其他元素，可以在 Motion 内部嵌套使用。

### Q: 迁移后动画行为会改变吗？

A: 不会。当动画启用时，行为与原生 framer-motion 完全一致。

### Q: 是否必须迁移所有 framer-motion 使用？

A: 不是必须的，但建议优先迁移高频使用的动画组件以获得最佳性能收益。

### Q: AnimatePresence 的 mode 属性还支持吗？

A: 是的，完全支持。所有 AnimatePresence 的属性都保持不变。
