import { t } from '@lingui/core/macro';
import React from 'react';
import { Components } from 'react-markdown';

import { toastController } from '@/components/Toast';
import { ipcService } from '../services/IPCService';
import { CodeBlock } from './CodeBlock';
import { MarkdownImage } from './MarkdownComponents';
import { markdownTableComponents } from './MarkdownTableComponents';
import { extractMarkdownCodeLanguage } from './markdownCodeLanguage';
import { MermaidBlock } from './MermaidBlock';

function mergePreviewMarkdownClassNames(
  baseClassName: string,
  className: string | undefined,
): string {
  return className ? `${baseClassName} ${className}` : baseClassName;
}

function previewListItemClassName(className: string | undefined): string {
  const taskListClassName = className?.split(/\s+/).includes('task-list-item')
    ? 'list-none [&>input[type=checkbox]]:mr-2 [&>input[type=checkbox]]:align-middle'
    : '';
  return mergePreviewMarkdownClassNames(
    `text-[13px] leading-[150%] mb-[2px] ${taskListClassName}`.trim(),
    className,
  );
}

export const previewMarkdownComponents: Partial<Components> = {
  // Refactored to use hast-util-to-jsx-runtime via Highlighter component
  pre: ({ children, ...props }: any) => {
    const childArray = React.Children.toArray(children);
    const codeElement = childArray[0] as React.ReactElement | undefined;

    if (!codeElement || !React.isValidElement(codeElement)) {
      return <pre {...props}>{children}</pre>;
    }

    const codeProps = codeElement.props as any;
    const codeClassName = codeProps?.className || '';
    const language =
      extractMarkdownCodeLanguage(codeClassName) ?? 'plaintext';
    const codeString =
      typeof codeProps?.children === 'string' ? codeProps.children : codeProps?.children?.[0] || '';

    if (language === 'mermaid') {
      return <MermaidBlock code={codeString} mode='inner' />;
    }

    return (
      <CodeBlock
        className='w-full overflow-x-auto bg-[#FAFAFA] px-4 pb-4 pt-2 text-[12px] dark:bg-[#242628]'
        code={codeString}
        language={language}
        toolbar
        wrap
      />
    );
  },
  code: ({ children, className }: any) => {
    const language = extractMarkdownCodeLanguage(className);
    const isInline =
      !language && typeof children === 'string' && !children.includes('\n');

    return isInline ? (
      <code className='px-1 py-0.5 bg-black-clear-6-v2 rounded font-mono text-xs'>{children}</code>
    ) : (
      <code className='font-mono'>{children}</code>
    );
  },
  ...markdownTableComponents,
  a: ({ children, href }: any) => {
    const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      if (href) {
        // Handle different types of links
        if (href.startsWith('http://') || href.startsWith('https://')) {
          // External links - open in system browser
          ipcService.file.openExternal(href).catch(() => {
            toastController.error({
              title: t`Failed to open link`,
              description: `${t`Unable to open this link`} ${href}`,
            });
          });
        } else if (href.startsWith('#')) {
          // Anchor links - scroll to element
          const element = document.querySelector(href);
          element?.scrollIntoView({ behavior: 'smooth' });
        } else if (href.startsWith('mailto:')) {
          // Email links
          ipcService.file.openExternal(href).catch(() => {
            toastController.error({
              title: t`Failed to open email`,
              description: t`Unable to open your email app`,
            });
          });
        } else {
          // Other protocols or relative links - treat as external
          ipcService.file.openExternal(href).catch(() => {
            toastController.error({
              title: t`Failed to open link`,
              description: `${t`Unable to open this link`} ${href}`,
            });
          });
        }
      }
    };

    return (
      <a href={href} onClick={handleClick} className='underline cursor-pointer'>
        {children}
      </a>
    );
  },
  p: ({ children, className, node: _node, ...props }: any) => (
    <p
      {...props}
      className={mergePreviewMarkdownClassNames(
        'mt-2 mb-2 text-[12px] leading-[150%] [&:has(+.markdown-code-block)]:mb-0',
        className,
      )}
    >
      {children}
    </p>
  ),
  h1: ({ children }: any) => (
    <h1 className='mt-4 mb-3 text-[14px] font-semibold leading-[150%]'>{children}</h1>
  ),
  h2: ({ children }: any) => (
    <h2 className='mt-[14px] mb-[10px] text-[14px] font-semibold leading-[150%]'>{children}</h2>
  ),
  h3: ({ children }: any) => (
    <h3 className='mt-3 mb-2 text-[13px] font-semibold leading-[150%]'>{children}</h3>
  ),
  h4: ({ children }: any) => (
    <h4 className='mt-[10px] mb-2 text-[12px] font-semibold leading-[150%]'>{children}</h4>
  ),
  h5: ({ children }: any) => (
    <h5 className='mt-2 mb-2 text-[12px] font-semibold leading-[150%]'>{children}</h5>
  ),
  h6: ({ children }: any) => (
    <h6 className='mt-2 mb-2 text-[12px] font-semibold leading-[150%]'>{children}</h6>
  ),
  ul: ({ children, className, node: _node, ...props }: any) => (
    <ul
      {...props}
      className={mergePreviewMarkdownClassNames(
        'list-disc pl-6 mt-[2px] mb-[2px] space-y-1',
        className,
      )}
    >
      {children}
    </ul>
  ),
  ol: ({ children, className, node: _node, ...props }: any) => (
    <ol
      {...props}
      className={mergePreviewMarkdownClassNames(
        'list-decimal pl-6 mt-[2px] mb-[2px] space-y-1',
        className,
      )}
    >
      {children}
    </ol>
  ),
  li: ({ children, className, node: _node, ...props }: any) => (
    <li {...props} className={previewListItemClassName(className)}>
      {children}
    </li>
  ),
  blockquote: ({ children }: any) => (
    <blockquote className='my-4 border-l-4 border-content3 pl-4'>{children}</blockquote>
  ),
  hr: () => <hr className='my-4 border-t border-clear-100' />,
  img: MarkdownImage,
};
