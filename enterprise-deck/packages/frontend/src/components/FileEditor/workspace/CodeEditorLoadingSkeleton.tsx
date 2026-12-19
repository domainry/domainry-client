import { Trans } from '@lingui/react/macro';

import { FileBreadcrumb } from './FileBreadcrumb';

const CODE_LINE_SKELETONS = [
  'w-[58%]',
  'w-[82%]',
  'w-[94%]',
  'w-[72%]',
  'w-[88%]',
  'w-[64%]',
  'w-[46%]',
  'w-[76%]',
  'w-[91%]',
  'w-[68%]',
  'w-[96%]',
  'w-[54%]',
  'w-[86%]',
  'w-[62%]',
  'w-[92%]',
  'w-[48%]',
  'w-[78%]',
  'w-[98%]',
  'w-[70%]',
  'w-[84%]',
  'w-[56%]',
  'w-[90%]',
  'w-[66%]',
  'w-[74%]',
] as const;

function ShimmerBar({ className }: { className: string }) {
  return (
    <div className={`relative overflow-hidden rounded-sm bg-black-clear-6-v2 ${className}`}>
      <div className='absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white-clear-25-v2 to-transparent bg-[length:200%_100%]' />
    </div>
  );
}

export function CodeEditorLoadingSkeleton({ filePath }: { filePath: string }) {
  return (
    <div role='status' aria-live='polite' className='flex h-full w-full flex-col overflow-hidden'>
      <span className='sr-only'>
        <Trans>Loading file…</Trans>
      </span>
      <FileBreadcrumb filePath={filePath} />
      <div className='flex-1 overflow-hidden px-4 pt-4' aria-hidden='true'>
        <div className='w-full max-w-[920px] space-y-[6px]'>
          {CODE_LINE_SKELETONS.map((width, index) => (
            <div className='flex h-[14px] items-center gap-4' key={`${width}-${index}`}>
              <ShimmerBar className='h-[12px] w-5 shrink-0' />
              <div className='min-w-0 flex-1'>
                <ShimmerBar className={`h-[12px] ${width}`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
