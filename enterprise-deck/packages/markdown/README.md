# verdent-markdown

一个面向 React 的 Markdown Editor SDK（A markdown editor SDK），基于 **Milkdown** + **CodeMirror 6**，并内置 **Mermaid** diagram 渲染/预览/下载能力。

## Features / 能力清单

- Rich Markdown editing：CommonMark + GFM（table、task list、strikethrough…）
- Code block：CodeMirror 6 node view（syntax highlight + keymaps）
- Mermaid：` ```mermaid ` 自动渲染为图，支持 zoom / preview / download（SVG string 回调）
- Outline / Index：根据 heading 生成左侧目录并同步滚动高亮（best-effort）
- Theme：`light | dark`（CSS variables）

## TL;DR / 快速接入

```bash
# 1) install package
npm i verdent-markdown

# 2) install peer deps (required)
npm i \
  @milkdown/core @milkdown/ctx @milkdown/kit @milkdown/preset-commonmark @milkdown/preset-gfm @milkdown/prose @milkdown/react @milkdown/theme-nord \
  @codemirror/autocomplete @codemirror/commands @codemirror/lang-javascript @codemirror/lang-markdown @codemirror/language @codemirror/language-data @codemirror/search @codemirror/state @codemirror/view \
  antd framer-motion mermaid react react-dom
```

````tsx
import Container from 'verdent-markdown';
import 'verdent-markdown/dist/styles.css';

export default function Demo() {
  return <Container defaultValue={'# Hello\\n\\n```mermaid\\ngraph TD\\nA-->B\\n```\\n'} />;
}
````

> Why peer deps? 因为本 SDK 把编辑器底层（Milkdown/CodeMirror/React 等）声明为 `peerDependencies`，由宿主应用统一管理版本，避免 duplicate bundle/React instance 问题。

## Installation / 安装说明（更详细）

### 1) Install SDK

- npm：`npm i verdent-markdown`
- pnpm：`pnpm add verdent-markdown`
- yarn：`yarn add verdent-markdown`

### 2) PeerDependencies checklist（务必安装）

你可以直接对照 `package.json -> peerDependencies` 安装；核心分三类：

1. **React runtime**：`react` / `react-dom`
2. **Editor engine**：`@milkdown/*` + `@codemirror/*`
3. **UI/Runtime**：`antd` / `framer-motion` / `mermaid`

如果你的项目已经有其中一部分（比如 React、antd），只需要补齐缺失的 peer deps 即可。

## Usage / 使用方式

本 SDK 对外只导出一个 React component：`Container`（同时支持 default export + named export）。

```tsx
import Container, { Container as VerdentMarkdown } from 'verdent-markdown';
import type { ContainerProps } from 'verdent-markdown';
```

### 1) Styles & Assets（必须做）

SDK 的样式被打包为一个文件：`dist/styles.css`，并携带 icon font（`iconfont.woff2`）。

在你的 app 入口引入一次即可：

```ts
import 'verdent-markdown/dist/styles.css';
```

Bundler requirements / 构建要求：

- 需要支持从 `node_modules` import `.css`
- 需要能处理 CSS 中的 `url(iconfont.woff2?...)`（webpack/vite/next 一般默认 OK）

### 2) Basic integration（最小可用）

```tsx
import React, { useState } from 'react';
import Container from 'verdent-markdown';
import 'verdent-markdown/dist/styles.css';

export default function EditorPage() {
  const [md, setMd] = useState('# Title\\n\\nSome text...');
  return <Container defaultValue={md} theme='light' onMdChange={next => setMd(next)} />;
}
```

Notes / 注意：

- `defaultValue` 既是初始值，也是“受控更新入口”（controlled-ish）：当你传入新的 `defaultValue` 时，编辑器会 `replaceAll()` 覆盖内容。
- `onMdChange` 会在用户编辑后回调最新 markdown string（类型声明为 `any`，实际为 `string`）。

### 3) Theme（dark / light）

```tsx
<Container theme='dark' defaultValue={md} />
```

你也可以跟随系统 theme / app theme：

```tsx
<Container theme={isDarkMode ? 'dark' : 'light'} defaultValue={md} />
```

### 4) Mermaid workflow（预览/下载回调）

当用户编辑如下代码块时：

````md
```mermaid
graph TD
  A[Start] --> B{Decision}
  B -->|Yes| C[OK]
  B -->|No| D[Fix]
```
````

SDK 会渲染 diagram，并在 toolbar 中提供 preview / download。你只需要接 `onMermaidPreview` / `onMermaidDownload` 拿到 SVG string：

```tsx
<Container
  defaultValue={md}
  onMermaidPreview={svg => {
    const win = window.open('', '_blank');
    win?.document.write(svg);
    win?.document.close();
  }}
  onMermaidDownload={svg => {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'diagram.svg';
    a.click();
    URL.revokeObjectURL(url);
  }}
/>
```

## API Reference / Props

```ts
export interface ContainerProps {
  defaultValue: string;
  theme?: 'dark' | 'light';
  onMdChange?: (v: any) => void;
  onMermaidDownload?: (v: any) => void; // v is SVG string
  onMermaidPreview?: (v: any) => void; // v is SVG string
}
```

## Next.js / SSR 注意事项

此组件会使用 `window` / `document` / `navigator.clipboard` 等 browser-only API，因此：

- Next.js App Router：在使用组件的文件顶部加 `'use client'`
- 或者 dynamic import：`dynamic(() => import('...'), { ssr: false })`

并且全局样式 `verdent-markdown/dist/styles.css` 需要在 Next 允许的入口（比如 `app/layout.tsx`）引入。

## Troubleshooting / 常见问题

- Icon 不显示：确认已 `import 'verdent-markdown/dist/styles.css'`，并且你的 bundler 能加载 `woff2`。
- React hooks error / duplicated React：确保宿主应用只装一份 React（peer deps 版本一致）。
- Mermaid 不渲染：确认 fenced code block 的 language 是 `mermaid`，并且语法正确。

## Local Development / 开发与构建

```bash
npm run build
npm run dev
```

## License

MIT
