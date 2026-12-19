import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type { ComponentRenderProps } from '../../react';
import React, { useCallback } from 'react';

import type { LinkProps } from '../catalog';

import { toastController } from '@/components/Toast';
import { ipcService } from '@/services/IPCService';
import { useFontColorStyle } from './shared';

export function Link({ element }: ComponentRenderProps<LinkProps>) {
  const {
    href,
    text,
    target,
    style: customStyle,
    className: customClassName,
  } = element.props ?? {
    href: '',
  };
  useLingui();
  const fontColorStyle = useFontColorStyle();

  const isAllowedExternalHref =
    href.startsWith('http://') ||
    href.startsWith('https://') ||
    href.startsWith('mailto:') ||
    href.startsWith('tel:');

  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      if (!href) return;

      if (href.startsWith('#')) {
        const targetElement = document.querySelector(href);
        targetElement?.scrollIntoView({ behavior: 'smooth' });
        return;
      }

      const openError = href.startsWith('mailto:')
        ? {
            title: t`Failed to open email`,
            description: t`Unable to open your email app`,
          }
        : {
            title: t`Failed to open link`,
            description: `${t`Unable to open this link`} ${href}`,
          };

      if (isAllowedExternalHref) {
        ipcService.file.openExternal(href).catch(() => {
          toastController.error(openError);
        });
        return;
      }

      console.warn('[taskflow] Blocked external link with unsupported scheme', href);
    },
    [href, isAllowedExternalHref],
  );

  if (!href) return null;

  return (
    <a
      href={href}
      target={target}
      rel={target === '_blank' ? 'noreferrer' : undefined}
      onClick={handleClick}
      className={`inline-block max-w-full truncate cursor-pointer underline underline-offset-2 transition-colors hover:text-status-info-info-v2 ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {text || href}
    </a>
  );
}
