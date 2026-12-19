import type { ComponentRenderProps } from '../../react';
import React, { useEffect, useMemo, useState } from 'react';

import type { ImageProps } from '../catalog';

import { ImagePreviewModal } from '@/components/RichTextEditor/ImageAttachment/ImagePreviewModal';
import { useFontColorStyle } from './shared';

function isAllowedImageSrc(src: string): boolean {
  return /^(https?:|data:|blob:)/i.test(src);
}

export function Image({ element }: ComponentRenderProps<ImageProps>) {
  const {
    src,
    alt,
    caption,
    maxHeight = 400,
    objectFit = 'contain',
    borderRadius,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { src: '' };
  const fontColorStyle = useFontColorStyle();
  const [hasError, setHasError] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const isAllowedSrc = useMemo(() => isAllowedImageSrc(src), [src]);

  useEffect(() => {
    setHasError(!isAllowedSrc);
  }, [isAllowedSrc]);

  const imageData = useMemo(
    () => (src && isAllowedSrc ? [{ id: src, name: alt || 'image', objectUrl: src }] : []),
    [alt, isAllowedSrc, src],
  );

  if (!src) return null;

  const resolvedRadius = borderRadius ?? 6;

  return (
    <>
      <figure
        className={`flex flex-col gap-2 ${customClassName ?? ''}`}
        style={customStyle as React.CSSProperties | undefined}
      >
        <div
          className='flex items-center justify-center overflow-hidden bg-black-clear-4-v2 border-[0.5px] border-black-clear-6-v2'
          style={{
            maxHeight,
            borderRadius: resolvedRadius,
          }}
        >
          {hasError ? (
            <div
              className='flex h-full min-h-[120px] w-full flex-col items-center justify-center gap-2 px-4 py-6 text-center text-black-clear-45-v2'
              style={{ minHeight: Math.min(maxHeight, 120) }}
            >
              <svg width='28' height='28' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
                <path
                  d='M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z'
                  stroke='currentColor'
                  strokeWidth='1.5'
                />
                <path
                  d='m8 15 2.5-2.5 2 2L16 11l2 2.5'
                  stroke='currentColor'
                  strokeWidth='1.5'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                />
                <circle cx='9' cy='9' r='1.25' fill='currentColor' />
                <path
                  d='M7 7l10 10'
                  stroke='currentColor'
                  strokeWidth='1.5'
                  strokeLinecap='round'
                />
              </svg>
              <span className='text-[12px] leading-[18px]'>{alt || 'Image failed to load'}</span>
            </div>
          ) : (
            <img
              src={src}
              alt={alt || ''}
              className='w-full cursor-zoom-in transition-opacity hover:opacity-90'
              style={{
                maxHeight,
                borderRadius: resolvedRadius,
                objectFit,
              }}
              onClick={() => setIsPreviewOpen(true)}
              onError={() => setHasError(true)}
            />
          )}
        </div>
        {caption && (
          <figcaption
            className='text-[12px] leading-5 text-black-clear-45-v2'
            style={fontColorStyle}
          >
            {caption}
          </figcaption>
        )}
      </figure>
      <ImagePreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        images={imageData}
        initialImageId={src}
      />
    </>
  );
}
