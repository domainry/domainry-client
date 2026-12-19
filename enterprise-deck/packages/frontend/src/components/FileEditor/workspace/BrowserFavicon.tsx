import { Website3Icon } from '@verdent/design/icons';
import { useEffect, useState } from 'react';

interface BrowserFaviconProps {
  src?: string | null;
  className?: string;
  fallbackClassName?: string;
}

export function BrowserFavicon({
  src,
  className = 'size-4 shrink-0 rounded-[2px]',
  fallbackClassName = 'shrink-0 text-black-clear-85-v2',
}: BrowserFaviconProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [src]);

  if (!src || failedSrc === src) {
    return <Website3Icon size={16} className={fallbackClassName} />;
  }

  return <img src={src} alt='' className={className} onError={() => setFailedSrc(src)} />;
}
