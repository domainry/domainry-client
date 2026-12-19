# BottomSheet

Mobile-first 底部抽屉。两种用法：受控组件 / 命令式 API。

## 受控组件

业务有自己的 open state（持久化、复杂联动）时用。

```tsx
import { BottomSheet } from '@/components/BottomSheet/BottomSheet';

function Example() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <BottomSheet
        isOpen={open}
        onClose={() => setOpen(false)}
        title='Mode'
        content={<ModeList onSelect={() => setOpen(false)} />}
      />
    </>
  );
}
```

## 命令式 API

"点按钮临时弹一层"的场景（模型选择、附件菜单、引用操作）用 service，无需 caller 持有 state。

```tsx
import { bottomSheetService } from '@/components/BottomSheet/bottomSheetService';

function onPickModel() {
  const { close } = bottomSheetService.show({
    title: 'Mode',
    content: (
      <ModelList
        onSelect={model => {
          handlePick(model);
          close();
        }}
      />
    ),
  });
}
```

底层是 `createPortalModal`，单例宿主已挂在 `App.tsx` 的 `<PortalHost />`，无需额外挂载。

## 行为契约

- 遮罩点击 / Esc / 顶部 handle 下拉 → `onClose`
- 拖拽阈值：120px 位移或 0.5 px/ms 速度
- `maxHeight` 默认 `85vh`，保留上方背景区可点关
- 底部内置 `safe-area-inset-bottom` 留白
- Sheet 打开时 `body.overflow=hidden`，sheet 内容区独立滚动 + `overscroll-contain`
- 同一时刻只有一个 sheet。需要嵌套二级，未来扩出 sheetStack；当前保持简单

## 响应式建议

在调用方加 viewport 守卫：

```tsx
import { viewportStore } from '@/utils/viewport';

if (viewportStore.isMobile) {
  bottomSheetService.show({ title, content });
} else {
  popover.show(/* … */);
}
```

后续可在此目录加一个 `responsiveSheetOrPopover` helper 收口这种模式。
