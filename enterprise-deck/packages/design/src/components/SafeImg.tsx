import React, { useEffect, useState } from 'react';
import { ImageIcon } from '../icons/ImageIcon';
import { cn } from '../utils';
import { AuroraLoader } from './AuroraLoader';

export interface SafeImgProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  /** Override the default fallback content shown when image loading fails. */
  fallback?: React.ReactNode;
  /** Extra classes appended to the default fallback wrapper. */
  fallbackClassName?: string;
  /** Default fallback icon size in px. Default 24. */
  fallbackIconSize?: number;
  /**
   * Loading-state animation:
   * - `'pulse'` (default): breathing gray placeholder block (no icon).
   * - `'aurora'`: animated WebGL aurora background ({@link AuroraLoader}).
   */
  loadingVariant?: 'pulse' | 'aurora';
}

// Subset of ImgHTMLAttributes safe to forward onto a fallback <div>.
type DivPassThroughKeys =
  | 'onClick'
  | 'onMouseEnter'
  | 'onMouseLeave'
  | 'onPointerEnter'
  | 'onPointerLeave'
  | 'style'
  | 'title'
  | 'id';

/**
 * Image wrapper that gracefully degrades to a neutral placeholder on
 * image load failure, avoiding the browser's default broken-image icon.
 * An empty/unresolved `src` is treated as a loading state (not an error),
 * so the loading animation shows until a real src arrives.
 *
 * Once a `src` exists the real `<img>` is rendered directly (no hidden load
 * probe / placeholder swap). Keeping a single persistent `<img>` element means
 * the browser holds the previously decoded frame until the next src is ready,
 * so switching images no longer flickers.
 *
 * The fallback re-applies the user's `className` (so width / aspect /
 * border-radius come along automatically) and overlays a centered icon
 * on a subtle gray background. Pass `fallbackClassName` to add layout
 * tweaks specific to the failure state (e.g. `min-h-[200px]` when the
 * image normally relied on its intrinsic height to size the box).
 */
export const SafeImg: React.FC<SafeImgProps> = ({
  src,
  alt = '',
  className,
  fallback,
  fallbackClassName,
  fallbackIconSize = 24,
  loadingVariant = 'pulse',
  onError,
  ...rest
}) => {
  const [errored, setErrored] = useState<boolean>(false);

  // Reset the error state when src changes (e.g. an async URL finally resolves).
  useEffect(() => {
    setErrored(false);
  }, [src]);

  const passThrough: Pick<React.ImgHTMLAttributes<HTMLImageElement>, DivPassThroughKeys> = {
    onClick: rest.onClick,
    onMouseEnter: rest.onMouseEnter,
    onMouseLeave: rest.onMouseLeave,
    onPointerEnter: rest.onPointerEnter,
    onPointerLeave: rest.onPointerLeave,
    style: rest.style,
    title: rest.title,
    id: rest.id,
  };

  if (errored) {
    if (fallback !== undefined) return <>{fallback}</>;
    return (
      <div
        {...passThrough}
        role='img'
        aria-label={typeof alt === 'string' && alt ? alt : undefined}
        className={cn(
          className,
          'flex items-center justify-center bg-black-clear-6-v2 text-black-clear-25-v2',
          fallbackClassName,
        )}
      >
        <ImageIcon size={fallbackIconSize} />
      </div>
    );
  }

  // No src yet: stay in the loading state instead of firing onError.
  if (!src) {
    if (loadingVariant === 'aurora') {
      return (
        <div
          {...passThrough}
          className={cn(
            className,
            'relative overflow-hidden bg-black-clear-6-v2',
            fallbackClassName,
          )}
        >
          <AuroraLoader className='absolute inset-0 h-full w-full' />
        </div>
      );
    }

    return (
      <div
        {...passThrough}
        className={cn(className, 'bg-black-clear-6-v2 animate-pulse', fallbackClassName)}
      />
    );
  }

  return (
    <img
      {...rest}
      src={src}
      alt={alt}
      className={className}
      onError={e => {
        setErrored(true);
        onError?.(e);
      }}
    />
  );
};

SafeImg.displayName = 'SafeImg';
