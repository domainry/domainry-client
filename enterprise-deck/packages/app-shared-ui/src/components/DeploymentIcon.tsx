import { cn } from '@verdent/design';

interface DeploymentIconProps {
  iconHref?: string | null;
  size?: 'sm' | 'title' | 'md';
  className?: string;
}

// Keep the default publish payload identical to the green mark rendered in General.
const DEFAULT_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none"><path fill="#0DC380" d="M13.442 6.25395C13.442 8.25847 12.678 10.0829 11.4276 11.4477L11.425 11.4503C11.3331 11.5408 11.2433 11.634 11.1555 11.7292L11.153 11.7318C9.90304 13.0966 9.13899 14.921 9.13899 16.9255C9.13899 17.5714 9.2181 18.1987 9.36765 18.7978C7.22455 17.9311 5.56427 16.1077 4.9069 13.8516C4.70734 13.1661 4.60016 12.4404 4.60016 11.6896C4.60016 9.76842 5.30194 8.01247 6.4605 6.66875C6.47735 6.64919 6.4947 6.62963 6.51154 6.61008L11.3714 1C12.1814 1.86511 12.7938 2.92012 13.1348 4.09195C13.1378 4.1007 13.1399 4.10945 13.1424 4.11768C13.3374 4.79598 13.442 5.51235 13.442 6.25395Z"/><path fill="#0DC380" d="M10.4249 17.7461C10.4249 15.7415 11.1889 13.9171 12.4393 12.5523L12.4419 12.5497C12.5338 12.4592 12.6236 12.366 12.7114 12.2708L12.7139 12.2682C13.9639 10.9034 14.7279 9.07902 14.7279 7.07451C14.7279 6.42864 14.6488 5.80129 14.4992 5.20225C16.6423 6.0689 18.3026 7.89227 18.96 10.1484C19.1596 10.8339 19.2667 11.5596 19.2667 12.3104C19.2667 14.2316 18.565 15.9875 17.4064 17.3313C17.3895 17.3508 17.3722 17.3704 17.3553 17.3899L12.4955 23C11.6855 22.1349 11.073 21.0799 10.7321 19.9081C10.729 19.8993 10.727 19.8906 10.7245 19.8823C10.5295 19.204 10.4249 18.4877 10.4249 17.7461Z"/></svg>`;

export const DEFAULT_ICON_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(DEFAULT_LOGO_SVG)}`;

export function resolveDeploymentIconHref(iconHref?: string | null): string {
  return iconHref?.trim() || DEFAULT_ICON_DATA_URL;
}

export function DeploymentIcon({
  iconHref,
  size = 'sm',
  className,
}: DeploymentIconProps) {
  const sizeClass = size === 'md' ? 'size-9' : size === 'title' ? 'size-5' : 'size-3.5';
  const resolvedIconHref = resolveDeploymentIconHref(iconHref);

  return (
    <img
      src={resolvedIconHref}
      alt=''
      className={cn(
        'shrink-0 overflow-hidden rounded-[4px] object-cover',
        sizeClass,
        className,
      )}
    />
  );
}
