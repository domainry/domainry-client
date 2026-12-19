# 动画控制系统

## 概述

为了在特定场景下减少动画带来的性能开销，我们创建了一个全局动画控制系统。

## 核心组件

### 1. AnimationProvider

提供全局动画开关上下文的 Provider。

```tsx
import { AnimationProvider } from './contexts/AnimationContext';

<AnimationProvider enabled={true}>{/* 你的应用 */}</AnimationProvider>;
```

### 2. Motion 组件

替代 `framer-motion` 的 `motion` 组件，会根据全局动画开关自动降级。

```tsx
import { Motion } from './components/Motion';

// 使用 Motion 替代 motion.div
<Motion initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
  内容
</Motion>;
```

### 3. AnimatePresence 组件

替代 `framer-motion` 的 `AnimatePresence` 组件，会根据全局动画开关自动降级。

```tsx
import { AnimatePresence, Motion } from './components/Motion';

<AnimatePresence mode='popLayout'>
  {items.map(item => (
    <Motion key={item.id} exit={{ opacity: 0 }}>
      {item.content}
    </Motion>
  ))}
</AnimatePresence>;
```

**重要**: 当动画禁用时，`AnimatePresence` 会直接渲染子元素，跳过所有进入/退出动画逻辑。

### 4. useAnimationEnabled Hook

获取当前动画开关状态。

```tsx
import { useAnimationEnabled } from './contexts/AnimationContext';

function MyComponent() {
  const animationEnabled = useAnimationEnabled();

  return <div>{animationEnabled ? '动画已启用' : '动画已禁用'}</div>;
}
```

### 5. 工具函数

```tsx
import { withAnimationToggle, getAnimationProps } from './utils/animationUtils';

// 条件性返回 variants
const variants = withAnimationToggle(myVariants, animationEnabled);

// 条件性返回动画属性
const props = getAnimationProps(animationEnabled, {
  initial: 'hidden',
  animate: 'visible',
  variants: myVariants,
});
```

## 迁移指南

### 方式一：使用 Motion + AnimatePresence（推荐）

将现有的 `motion.*` 和 `AnimatePresence` 替换为包装组件：

```tsx
// 之前
import { motion, AnimatePresence } from 'framer-motion';

<AnimatePresence mode='popLayout'>
  {items.map(item => (
    <motion.div
      key={item.id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {item.content}
    </motion.div>
  ))}
</AnimatePresence>;

// 之后
import { AnimatePresence, Motion } from '@/components/Motion';

<AnimatePresence mode='popLayout'>
  {items.map(item => (
    <Motion key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {item.content}
    </Motion>
  ))}
</AnimatePresence>;
```

### 方式二：使用 useAnimationEnabled Hook

在组件内部根据动画开关条件性渲染：

```tsx
import { motion } from 'framer-motion';
import { useAnimationEnabled } from '@/contexts/AnimationContext';

function MyComponent() {
  const animationEnabled = useAnimationEnabled();

  if (!animationEnabled) {
    return <div>内容</div>;
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      内容
    </motion.div>
  );
}
```

### 方式三：使用工具函数

```tsx
import { motion } from 'framer-motion';
import { useAnimationEnabled } from '@/contexts/AnimationContext';
import { getAnimationProps } from '@/utils/animationUtils';

function MyComponent() {
  const animationEnabled = useAnimationEnabled();

  return (
    <motion.div
      {...getAnimationProps(animationEnabled, {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
      })}
    >
      内容
    </motion.div>
  );
}
```

## 控制动画开关

动画开关保存在 `appController.animationsEnabled` 中，并持久化到 localStorage。

```tsx
import { appController } from '@/models/AppController';

// 启用动画
appController.toggleAnimations(true);

// 禁用动画
appController.toggleAnimations(false);
```

## 性能优化建议

1. **高频更新的动画**：优先使用 Motion 组件
2. **复杂的动画序列**：考虑在禁用时提供简化的静态版本
3. **列表动画**：在长列表场景下禁用动画可以显著提升性能
4. **移动端/低性能设备**：建议默认禁用动画
