# SplitPanel 设计文档

## 定位

SplitPanel 是一个数据驱动的多面板水平拖拽布局引擎，支持 px（固定像素）和 ratio（比例权重）混合面板。所有状态用 mobx observable 管理，View 层（`SplitPanelView`）只做 DOM 映射和事件转发，不含任何布局计算逻辑。

## 架构总览

```
┌─────────────────────────────────────────────────────────────────┐
│                      SplitPanelView (React)                     │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ ResizeObserver  ──→  panel.layout(width)                 │   │
│  │ PointerEvents   ──→  panel.dragStart / dragMove / dragEnd│   │
│  │ observer()      ←──  panel.cachedLayout / sashes         │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                              │ 读取
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      SplitPanel (Model)                         │
│                                                                 │
│  panes: PaneState[]       ← 逻辑配置（key, unit, size, min/max）│
│  cachedLayout: PaneLayout[] ← 物理像素快照（left, width）       │
│  totalSize: number        ← 容器总宽度                          │
│  dragging: boolean        ← 拖拽状态标志                        │
│  drag: DragState          ← 当前拖拽的瞬态数据（非 observable） │
│                                                                 │
│  核心方法：                                                      │
│  layout() → distribute() → cachedLayout                         │
│  dragStart() / dragMove() / dragEnd()                           │
│  setVisible() / resize()                                        │
└─────────────────────────────────────────────────────────────────┘
```

## 数据模型

### 逻辑值 vs 物理值

这是理解整个组件的关键区分：

|            | **逻辑值** `pane.size`               | **物理值** `cachedLayout[i].width`        |
| ---------- | ------------------------------------ | ----------------------------------------- |
| 含义       | 面板"应该多大"的声明                 | 面板此刻在屏幕上的实际像素宽度            |
| px 面板    | 像素值（如 240）                     | 同左（clamp 后可能不同）                  |
| ratio 面板 | 权重（如 1, 0.4）                    | 像素值（如 686, 274）                     |
| 谁写       | `distribute` / `syncSizesFromLayout` | `distribute` / `dragMove` / `scaleLayout` |
| 什么时候用 | 布局计算的输入                       | 渲染定位的输入                            |

拖拽期间**只改物理值**，逻辑值冻结。这保证了拖拽过程中不会出现权重漂移。

### PaneState

```ts
type PaneState = {
  key: string; // 面板唯一标识
  unit: 'px' | 'ratio';
  size: number; // 逻辑值
  min: number; // 最小宽度 (px)
  max: number; // 最大宽度 (px)，默认 Infinity
  visible: boolean; // 是否参与布局
};
```

### DragState（非 observable，纯瞬态）

```ts
type DragState = {
  sashIndex: number; // sash 左侧面板索引
  rightIndex: number; // sash 右侧面板索引（跳过隐藏面板）
  startWidths: [number, number]; // dragStart 时左右面板的像素宽度快照
  accumDelta: number; // 从 dragStart 到现在的累计鼠标位移
};
```

### PaneLayout（渲染输出）

```ts
type PaneLayout = {
  key: string;
  left: number; // 绝对定位的 left 偏移 (px)
  width: number; // 面板宽度 (px)
};
```

View 层直接读 `cachedLayout` 数组，对每个面板用 `position: absolute` + `left` + `width` 定位。

## 布局计算

### distribute — 从逻辑值到物理值

这是核心算法，由 `distributeAndCache()` 调用，负责把 `pane.size` 翻译成像素宽度。

```
输入：所有 visible 的 panes + totalSize (容器宽度)
输出：每个面板的像素宽度数组
```

**步骤：**

```
1. px 面板先占位
   ┌──────────────────────────────────────────────┐
   │ sidebar(px) = clamp(260, 200, 400) = 260     │
   │ remaining = totalSize - 260 = 940            │
   └──────────────────────────────────────────────┘

2. ratio 面板按权重瓜分 remaining
   ┌──────────────────────────────────────────────┐
   │ totalRatio = main.size + detail.size = 1.4   │
   │ main   = (1.0 / 1.4) × 940 ≈ 671            │
   │ detail = (0.4 / 1.4) × 940 ≈ 269            │
   └──────────────────────────────────────────────┘

3. 迭代 clamp（最多 5 轮）
   ┌──────────────────────────────────────────────┐
   │ 如果 detail 算出来 < min(320):               │
   │   锁定 detail = 320                          │
   │   excess = 269 - 320 = -51                   │
   │   main 吸收: 671 + (-51) = 620               │
   │                                               │
   │ 如果 main 620 仍 >= min(360) → 收敛，结束    │
   └──────────────────────────────────────────────┘
```

迭代 clamp 解决的问题：单轮 clamp 后某个面板可能被挤到 min 以下，需要把多余空间重新分配，直到所有面板都在 min/max 范围内或无法再调整。

### distributeAndCache — 写入物理快照

`distribute()` 返回的 `widths[]` 是按 active panes（仅 visible）顺序排列的。`distributeAndCache()` 负责把它映射回全量 `cachedLayout[]`（含 hidden panes，width=0），然后调 `rebuildLeftPositions()` 算 left。

```
panes:        [sidebar✓, main✓, detail✗]
active:       [sidebar,  main]
widths:       [260,      940]
                ↓
cachedLayout: [{left:0, width:260}, {left:260, width:940}, {left:1200, width:0}]
```

### layout(totalSize) — 入口

```
layout(totalSize)
  ├─ 正常 → distributeAndCache()     // 从逻辑值重算
  └─ 拖拽中 → scaleLayout(totalSize)  // 等比缩放像素快照
```

拖拽中走 `scaleLayout` 是因为 `distribute` 会用冻结的 `pane.size` 重算，会把拖拽中用户正在调整的宽度覆盖掉。

## 拖拽

### 三阶段

```
dragStart(sashIndex)  →  dragMove(delta) × N  →  dragEnd()
    │                         │                       │
    │ 快照 startWidths        │ 只改 cachedLayout      │ 像素→逻辑值
    │ 初始化 DragState        │ 不改 pane.size         │ syncSizesFromLayout()
    │ dragging = true         │                       │ fireResizeEnd()
    │                         │                       │ dragging = false
```

### 累计 delta 而非增量

`dragMove` 接收每帧的增量 delta，但内部累加到 `accumDelta`，实际计算用 `startWidth + accumDelta`。

**为什么不用增量？** 因为每帧都 clamp，误差会累积：

```
❌ 增量方式:
  width = 200 (min=200)
  帧1: delta=-5 → clamp(195, 200, 400) = 200 → 丢失 -5
  帧2: delta=+3 → clamp(203, 200, 400) = 203  ← 实际应该是 198

✅ 累计方式:
  startWidth = 200, accumDelta = 0
  帧1: accumDelta = -5 → clamp(200-5, 200, 400) = 200
  帧2: accumDelta = -2 → clamp(200-2, 200, 400) = 200  ← 正确
```

### 两条拖拽路径

**按 sash 左右两个面板的 unit 是否相同分支：**

| 场景         | 路径            | 说明                                          |
| ------------ | --------------- | --------------------------------------------- |
| ratio↔ratio | A. pool 守恒    | 两个权重面板在 pool 内转移像素                |
| px↔px       | A. pool 守恒    | 两个像素面板在 pool 内转移像素                |
| px↔ratio    | B. redistribute | 改 px 宽度后所有 ratio 按权重重新分配剩余空间 |

代码里的判定是 `leftPane.unit !== rightPane.unit`，所以同 unit 自动复用 pool 路径，不需要为 px↔px 单独写代码。

#### 路径 A: 同 unit（pool 守恒）

```
pool = startWidths[0] + startWidths[1]   // 两个面板宽度之和，恒定
rawLeft = startWidths[0] + accumDelta
newLeft = clamp(rawLeft, leftMin, leftMax)
newRight = pool - newLeft                 // 总量守恒
```

约束推导：

```
leftMin = max(left.min, pool - right.max)   // left 不能小到让 right 超过 max
leftMax = min(left.max, pool - right.min)   // left 不能大到让 right 低于 min
```

pool 守恒保证只有这两个面板参与，其余面板纹丝不动。px↔px 和 ratio↔ratio 共用这条路径 — 都是"两个面板之间转移像素"。

#### 路径 B: px↔ratio（如 sidebar↔main）

```
1. 改 px 面板的像素宽度:
   newPx = clamp(startPx + accumDelta × direction, px.min, px.max)

2. 算剩余空间:
   remaining = totalSize - 所有 px 面板宽度之和

3. 所有 ratio 面板按原始权重瓜分 remaining（与 distribute 相同的迭代 clamp）
```

**为什么不用 pool 守恒？** 假设 sidebar(px) + main(ratio) + detail(ratio)，sidebar 拖宽时：

- pool 方式只改 main → detail 的像素纹丝不动 → 但 remaining 减小了，detail 的比例承诺被打破
- redistribute 方式按权重重新分给 main + detail → 两者同步等比缩小 → 更直觉

`direction` 处理 px 面板在 sash 左边还是右边的情况：

```
[sidebar(px)] | [main(ratio)]   → px在左，direction = +1 (delta正=变宽)
[main(ratio)] | [sidebar(px)]   → px在右，direction = -1 (delta正=左面板变宽=px变窄)
```

### syncSizesFromLayout — 物理值→逻辑值

dragEnd 时调用，从 `cachedLayout.width`（像素）反推 `pane.size`（逻辑值）：

```
px 面板:    pane.size = cachedLayout[i].width       // 直接写回像素值
ratio 面板: pane.size = cachedLayout[i].width / remaining   // 算出权重
                        └── remaining = totalSize - 所有 px 面板宽度之和
```

拖拽结束后所有 ratio 面板的 size 之和 ≈ 1.0（归一化）。

### scaleLayout — 拖拽中 resize

用户拖着 sash 的同时窗口大小变了：

```
scale = newTotal / oldTotal
每个面板宽度 × scale（最后一个用减法兜底 round 漂移）
startWidths 也 × scale（保证后续 dragMove 计算正确）
```

有意不做 min/max 约束 — 拖拽中强制 clamp 会导致面板跳跃。dragEnd 后下一次 `layout()` 会走 `distribute` 修正。

## 显隐

```ts
panel.setVisible('detail', true); // 显示
panel.setVisible('detail', false); // 隐藏
```

内部翻 `pane.visible` → `distributeAndCache()`。ratio 用权重所以天然归一，不需要手动算百分比变化。

隐藏面板的 `cachedLayout[i].width = 0`，View 层对 width=0 的面板设 `display: none`。sash getter 只在相邻面板都 visible 时生成分割线。

## Sash（分割线）

```ts
get sashes(): { left: number; index: number }[] {
  // 遍历 panes，对每对相邻的 visible 面板生成一个 sash
  // sash.index = 左侧面板的索引
  // sash.left = 左侧面板的右边缘 (left + width)
}
```

View 层用 `index` 关联 `dragStart`，用 `left` 定位 sash div。

sash div 宽 4px（视觉 1px + 两侧各 1.5px 透明点击区），`setPointerCapture` 保证鼠标飞出也能跟踪。

## View 层

`SplitPanelView` 职责：

1. **ResizeObserver** → 容器宽度变化时调 `panel.layout(width)`
2. **渲染面板** → 遍历 `cachedLayout`，每个面板 `position: absolute` + `left` + `width`
3. **渲染 sash** → 遍历 `panel.sashes`，每个 sash 一个 div
4. **事件转发** → `onPointerDown` → `dragStart` + 注册 pointermove/pointerup → `dragMove`/`dragEnd`
5. **cleanup** → useEffect return 里断开 ResizeObserver + 防御性清理拖拽 body 样式

render function 接收 `(key: K) => ReactNode`，业务层通过 key switch 返回对应面板内容。

## 持久化

SplitPanel 不知道持久化。业务层（WorkbenchModel）在 `onResizeEnd` 回调里写 localStorage：

```
onResizeEnd(sizes) → 存 { sidebarWidth, mainRatio, detailRatio }
```

下次初始化时从 localStorage 读取，喂给 `PaneConfig.size`。

## 设计决策与取舍

| 决策                          | 原因                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------- |
| ratio 用权重不用百分比        | 面板动态显隐时权重天然归一，百分比需要手动重算                                   |
| 拖拽只改物理值                | 避免权重漂移，逻辑值到 dragEnd 一次性写回                                        |
| 累计 delta                    | 避免 clamp 累积误差                                                              |
| px↔ratio 拖拽走 redistribute | pool 守恒只改两个面板，第三个 ratio 面板不动会导致比例承诺失效                   |
| ratio↔ratio 拖拽走 pool 守恒 | 只改两个面板最直觉，其余面板不动                                                 |
| scaleLayout 不做 min/max      | 拖拽中强制 clamp 会导致面板跳跃                                                  |
| DragState 非 observable       | 纯瞬态，不驱动渲染，只有 `dragging` 布尔值需要 observable                        |
| 迭代 clamp 最多 5 轮          | 实际 2 轮就收敛，5 轮是安全上界                                                  |
| 不做 snap 折叠                | 已验证 snap 与 visible/route 状态同步有大量 edge case，业务层 visible 控制更简单 |
| 依赖 mobx                     | 组件活在 mobx 体系里，不做伪通用                                                 |
