import { defaultValueCtx, Editor, editorViewOptionsCtx, rootCtx } from '@milkdown/core';
import { i18n as defaultI18n, type I18n } from '@lingui/core';
import {
  listItemBlockComponent,
  listItemBlockConfig,
} from '@milkdown/kit/component/list-item-block';
import { tableBlock } from '@milkdown/kit/component/table-block';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { history } from '@milkdown/kit/plugin/history';
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener';
import { gfm } from '@milkdown/kit/preset/gfm';
import { replaceAll } from '@milkdown/kit/utils';
import { commonmark } from '@milkdown/preset-commonmark';
import { Milkdown, MilkdownProvider, useEditor, useInstance } from '@milkdown/react';
import _ from 'lodash';
import { useEffect, useRef, useState } from 'react';

import { toggleBulletList, toggleOrderList } from '@/plugins/list-item';
import { codeBlockCommCtx, codeBlockPlugin } from '@plugins/code-block';
import { markdownI18nCtx } from '@plugins/i18n';
import { tableConfig } from '@plugins/table';
import { createToolbarPlugin, insertToChatCtx, SelectionInfo } from '@plugins/toolbar';
import styles from './index.module.less';

import { CollapseFileTreeIcon, SideNavigationIcon } from '@verdent/design/icons';

import './milkdown.less';

interface MilkdownEditorProps {
  defaultValue: string;
  isEditable?: boolean;
  onDomChange?: () => void;
  onMdChange?: (v: any) => void;
  onMermaidDownload?: (v: any) => void;
  onMermaidPreview?: (v: any) => void;
  onInsertToChat?: (selection: SelectionInfo) => void;
  onInsertToNewTask?: (selection: SelectionInfo) => void;
  i18n: I18n;
  theme: 'dark' | 'light';
}

const MilkdownEditor = (props: MilkdownEditorProps) => {
  const {
    defaultValue,
    isEditable = true,
    onDomChange = () => {},
    onMdChange = () => {},
    onMermaidPreview = () => {},
    onMermaidDownload = () => {},
    onInsertToChat,
    onInsertToNewTask,
    i18n,
    theme,
  } = props;
  const prevDefaultValueRef = useRef(defaultValue);

  useEditor(
    root =>
      Editor.make()
        .config(ctx => {
          ctx.set(rootCtx, root);
          ctx.set(defaultValueCtx, defaultValue);
          ctx.set(editorViewOptionsCtx, { editable: () => isEditable });
        })
        .use(listener)
        .use(codeBlockCommCtx)
        .use(codeBlockPlugin)
        .use(insertToChatCtx)
        .use(markdownI18nCtx)
        .use(createToolbarPlugin)
        .config(ctx => {
          ctx.set(codeBlockCommCtx.key, {
            onMermaidDownload,
            onMermaidPreview,
            isDark: theme === 'dark',
          });
        })
        .config(ctx => {
          ctx.set(insertToChatCtx.key, {
            onInsertToChat,
            onInsertToNewTask,
          });
        })
        .config(ctx => {
          ctx.set(markdownI18nCtx.key, i18n);
        })
        .config(ctx => {
          const listenerPlugin = ctx.get(listenerCtx);
          listenerPlugin.mounted(ctx => {
            onDomChange();
          });
          listenerPlugin.markdownUpdated((ctx, md) => {
            prevDefaultValueRef.current = md;
            onMdChange(md);
            onDomChange();
          });
        })
        .config(ctx => tableConfig(ctx))
        .use(commonmark)
        .use(tableBlock)
        .use(gfm)
        .use(clipboard)
        .use(toggleOrderList)
        .use(toggleBulletList)
        .config(ctx => {
          ctx.set(listItemBlockConfig.key, {
            renderLabel: ({ label, listType, checked }) => {
              if (checked != null) {
                return checked ? '☑' : '□';
              }
              return listType === 'bullet' ? '⦁' : label;
            },
          });
        })
        .use(listItemBlockComponent)
        .use(history),
    [i18n, theme],
  );

  const [loading, getEditor] = useInstance();

  useEffect(() => {
    if (loading) return;
    const editor = getEditor();
    editor?.action(ctx => {
      ctx.set(editorViewOptionsCtx, { editable: () => isEditable });
    });
  }, [loading, getEditor, isEditable]);

  useEffect(() => {
    if (loading) return;
    if (prevDefaultValueRef.current === defaultValue) return;
    prevDefaultValueRef.current = defaultValue;
    const editor = getEditor();
    if (!editor) return;
    editor.action(replaceAll(defaultValue, true));
    onDomChange();
  }, [loading, defaultValue, getEditor, onDomChange]);

  return <Milkdown />;
};

export interface ContainerProps {
  defaultValue: string;
  isEditable?: boolean;
  theme?: 'dark' | 'light';
  onMdChange?: (v: any) => void;
  onMermaidDownload?: (v: any) => void;
  onMermaidPreview?: (v: any) => void;
  onInsertToChat?: (selection: SelectionInfo) => void;
  onInsertToNewTask?: (selection: SelectionInfo) => void;
  i18n?: I18n;
}

const Container = (props: ContainerProps) => {
  const {
    defaultValue = '',
    isEditable = true,
    theme = 'light',
    onMdChange = () => {},
    onMermaidDownload = () => {},
    onMermaidPreview = () => {},
    onInsertToChat,
    onInsertToNewTask,
    i18n = defaultI18n,
  } = props;

  // observe监视器
  const observe = useRef<IntersectionObserver | null>(null);
  // 滚动锁
  const isClickScrolling = useRef(false);
  // container ref
  const containerRef = useRef<HTMLDivElement>(null);
  // plan detail模块的ref
  const planDetailRef = useRef<HTMLDivElement>(null);

  // 激活状态的左侧索引index
  const [activeIndex, setActiveIndex] = useState<Element | null>(null);
  // planDetailIndexList，当前左侧的索引
  const [planDetailIndexList, setPlanDetailIndexList] = useState<Element[]>([]);
  // 同步或获取，防止react的闭包陷阱
  const planDetailIndexListRef = useRef(planDetailIndexList);
  // 当前的detail-index目录是否折叠
  const [isIndexFold, setIsIndexFold] = useState(true);
  // 当前页面宽度的mode，large or small
  const [pageSize, setPageSize] = useState<'small' | 'large'>('small');

  useEffect(() => {
    planDetailIndexListRef.current = planDetailIndexList;
  }, [planDetailIndexList]);

  // 当子组件markdown完成挂载时
  const handleDomChange = _.debounce(() => {
    if (containerRef.current) {
      const milkdownProseMirror = (containerRef.current as HTMLElement).querySelector(
        '.ProseMirror',
      );
      const headList = Array.from(milkdownProseMirror?.children || []).filter(child =>
        child.hasAttribute('id'),
      );

      if (observe.current) {
        observe.current.disconnect(); // 销毁
      }

      observe.current = new IntersectionObserver(
        entries => {
          entries.forEach(entry => {
            const top = entry.boundingClientRect.top;
            if (top < 100 && !isClickScrolling.current) {
              setActiveIndex(entry.target);
            }
          });
        },
        {
          root: containerRef.current! as HTMLElement,
          threshold: 1, // 完全展现或消失
        },
      );

      // 把一些有子元素的元素过滤掉
      const dataFormat = headList.filter(item => !item?.children?.[0]);
      dataFormat.forEach(item => {
        (observe.current as IntersectionObserver).observe(item);
      });
      setPlanDetailIndexList(dataFormat);
    }
  }, 500);
  // // 处理index列表的点击
  const handleIndexClick = (index: Element) => {
    isClickScrolling.current = true;
    const rect = index.getBoundingClientRect();
    if (planDetailRef?.current) {
      const containerElement = planDetailRef.current as Element;
      const wrapperScrollTop = containerElement.scrollTop;
      containerElement.scrollTop = wrapperScrollTop + rect.top - 80;
      setActiveIndex(index);
    }
  };
  // 在scroll上挂一个监听，用于恢复observe
  const handleScrollEnd = () => {
    setTimeout(() => {
      isClickScrolling.current = false;
    }, 100);
  };
  // 处理一下resize之后的样式
  const handleResize = _.debounce(() => {
    if (containerRef.current) {
      const windowWidth = containerRef.current.clientWidth;
      if (windowWidth >= 1320) {
        // 超过824的像素部分，index和右侧内容平分
        setPageSize('large');
        setIsIndexFold(false);
      }
      if (windowWidth < 1320) {
        setPageSize('small');
        setIsIndexFold(true);
      }
    }
  }, 300);
  // 添加挂载的监听
  useEffect(() => {
    const planDetailDom = planDetailRef.current;
    if (planDetailDom) {
      planDetailDom.addEventListener('scrollend', handleScrollEnd);
    }
    handleResize(); // 先执行一遍
    window.addEventListener('resize', handleResize);
    return () => {
      if (planDetailDom) {
        planDetailDom.removeEventListener('scrollend', handleScrollEnd);
      }
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div ref={containerRef} className={`${styles['container']} ${theme}`}>
      <div
        className={`${styles['plan-index']} ${styles[pageSize]} ${isIndexFold ? styles.fold : styles.unfold}`}
      >
        <div
          className={styles['plan-index-fold-icon']}
          onClick={() => setIsIndexFold(!isIndexFold)}
        >
          {isIndexFold ? (
            <SideNavigationIcon size={14} />
          ) : (
            <CollapseFileTreeIcon size={14} />
          )}
        </div>
        <div className={styles['plan-index-content']}>
          {!isIndexFold
            ? planDetailIndexList.map(index => {
                return (
                  <div
                    className={`${styles['plan-index-item']} ${styles[index.tagName]} ${activeIndex === index ? styles.active : ''}`}
                    onClick={() => handleIndexClick(index)}
                  >
                    {index.innerHTML}
                  </div>
                );
              })
            : null}
        </div>
      </div>
      <div ref={planDetailRef} className={styles['plan-detail']}>
        <MilkdownProvider key={theme}>
          <MilkdownEditor
            defaultValue={defaultValue}
            isEditable={isEditable}
            onDomChange={handleDomChange}
            onMdChange={onMdChange}
            onMermaidDownload={onMermaidDownload}
            onMermaidPreview={onMermaidPreview}
            onInsertToChat={onInsertToChat}
            onInsertToNewTask={onInsertToNewTask}
            i18n={i18n}
            theme={theme}
          />
        </MilkdownProvider>
      </div>
    </div>
  );
};

export type { SelectionInfo };
export default Container;
