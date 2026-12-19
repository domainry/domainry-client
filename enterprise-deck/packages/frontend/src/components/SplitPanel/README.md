# SplitPanel

多面板水平拖拽布局组件。数据驱动，mobx observable，支持 px 固定面板和 ratio 弹性面板混合布局。

## 快速上手

```ts
import { SplitPanel, SplitPanelView } from '@/components/SplitPanel';

const panel = new SplitPanel({
  panes: [
    { key: 'left', unit: 'px', size: 240, min: 200, max: 400 },
    { key: 'center', unit: 'ratio', size: 1, min: 360 },
    { key: 'right', unit: 'ratio', size: 0.4, min: 320, visible: false },
  ] as const,
  onResizeEnd: sizes => {
    console.log(sizes.left.value); // px 值
    console.log(sizes.center.value); // ratio 权重
    console.log(sizes.right.value); // ratio 权重
  },
});
```

```tsx
<SplitPanelView panel={panel}>
  {key => {
    switch (key) {
      case 'left':
        return <LeftPanel />;
      case 'center':
        return <CenterPanel />;
      case 'right':
        return <RightPanel />;
    }
  }}
</SplitPanelView>
```

## PaneConfig

| 字段      | 类型              | 必填 | 说明                         |
| --------- | ----------------- | ---- | ---------------------------- |
| `key`     | `string`          | ✅   | 面板唯一标识，泛型约束防拼错 |
| `unit`    | `'px' \| 'ratio'` | ✅   | 尺寸模式，见下文             |
| `size`    | `number`          | ✅   | 初始尺寸，含义取决于 `unit`  |
| `min`     | `number`          | ✅   | 最小宽度（px）               |
| `max`     | `number`          | -    | 最大宽度（px），默认无限制   |
| `visible` | `boolean`         | -    | 初始是否可见，默认 `true`    |

## size 的含义

### `unit: 'px'` — 固定像素

`size` 是面板的固定像素宽度。窗口缩放时**不会**跟着伸缩。

```ts
{ key: 'sidebar', unit: 'px', size: 240, min: 200, max: 400 }
// → 初始 240px，拖拽范围 200~400px
```

### `unit: 'ratio'` — 比例权重

`size` 是一个**权重**，所有 ratio 面板按权重瓜分 px 面板扣除后的剩余空间。

```ts
{ key: 'main',   unit: 'ratio', size: 1,   min: 360 }
{ key: 'detail', unit: 'ratio', size: 0.4, min: 320 }
// 总权重 = 1 + 0.4 = 1.4
// main   占剩余空间的 1/1.4 ≈ 71%
// detail 占剩余空间的 0.4/1.4 ≈ 29%
```

拖拽结束后权重自然归一（总和 ≈ 1.0），持久化的值直接反映真实比例，无需心算。

**计算示例：**

```
容器总宽 = 1200px
sidebar(px) = 240px
剩余空间 = 1200 - 240 = 960px

main   = 960 × (1 / 1.4) ≈ 686px
detail = 960 × (0.4 / 1.4) ≈ 274px
```

## 方法

```ts
// 程序化显示/隐藏面板
panel.setVisible('right', true); // 显示
panel.setVisible('right', false); // 隐藏

// 查询面板是否可见
panel.isVisible('right'); // boolean

// 程序化调整尺寸（px 面板传像素，ratio 面板传权重）
panel.resize('left', 300);

// 触发布局计算（通常由 SplitPanelView 的 ResizeObserver 自动调用）
panel.layout(containerWidth);
```

## 功能列表

### 混合布局

px 面板和 ratio 面板可以任意数量、任意顺序混合。px 面板先扣除固定像素，ratio 面板瓜分剩余空间。

### 显隐控制

业务层通过 `setVisible(key, boolean)` 控制面板显隐。隐藏的面板 width=0、不渲染 sash。显示时按持久化的 ratio 权重重新分配空间。

### 拖拽

- 相邻面板之间自动出现 sash（拖拽手柄），仅在两个相邻面板都 visible 时显示
- 拖拽期间**纯像素操作**，只改两个相邻面板的宽度，其他面板不动
- 拖拽用累计 delta（基于 dragStart 时的起始宽度），不受 clamp 累积误差影响
- 拖拽结束后一次性从像素反推权重，N 个面板、任意 unit 组合都不会互相干扰
- **总量守恒**：两个面板的像素总和在拖拽前后恒等，不会溢出或缺失

### 容器 resize

- 非拖拽时：从权重重新分配（px 面板固定，ratio 面板按比例缩放）
- 拖拽中：按比例缩放当前像素快照，不丢失面板比例关系

### min/max 约束

- 拖拽时 clamp 保持总量守恒：left 的上限 = `pool - right.min`
- 布局分配时迭代 clamp：超出 min/max 的面板锁定，多余空间均分给未锁定面板

### 防鼠标粘连

- sash 使用 `setPointerCapture` 锁定事件，鼠标飞出窗口不丢失
- `pointercancel` 兜底释放
- 拖拽中 `document.body` 设置 `cursor: col-resize` + `user-select: none`，拖完立即清理

### mobx 驱动

- SplitPanel 内部状态 `makeAutoObservable`
- SplitPanelView 包 `observer`，直读 `cachedLayout` / `sashes` / `dragSashIndex`
- 零手动同步，零 useState 镜像

## 与 WorkbenchModel 集成

SplitPanel 实例作为 model 的成员，组装逻辑独立成函数：

```ts
function createSplitPanel(sizes: PersistedSizes, onResizeEnd: ...) {
  return new SplitPanel({ panes: [...], onResizeEnd });
}

class WorkbenchModel {
  readonly splitPanel = createSplitPanel(loadSizes(), (s) => this.persistSizes(s));

  openDetail() {
    this.activeDetailRoute = ...;
    this.splitPanel.setVisible('detail', true);
  }

  closeDetail() {
    this.activeDetailRoute = null;
    this.splitPanel.setVisible('detail', false);
  }

  get isDetailOpen() {
    return this.splitPanel.isVisible('detail');
  }
}
```

持久化三个值：`{ sidebarWidth, mainRatio, detailRatio }`。Detail 初始 `visible: false`，由业务层 `openDetail` / `closeDetail` 控制显隐。SplitPanel 不知道持久化，WorkbenchModel 在 `onResizeEnd` 里写 localStorage。

## 设计文档

完整的架构、算法、拖拽流程和设计决策，详见 [DESIGN.md](./DESIGN.md)。

## 不做

- vertical 方向
- 键盘拖拽
- 嵌套 split
- 动画过渡
- snap 折叠（已删除，业务层用 visible 控制显隐更简单）
