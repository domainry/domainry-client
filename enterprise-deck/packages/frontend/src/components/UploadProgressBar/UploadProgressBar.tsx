import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { observer } from 'mobx-react-lite';
import { CheckCircleIcon, Loader2Icon, XCircleIcon, XIcon } from 'lucide-react';
import { uploadProgressStore } from '../../stores/UploadProgressStore';

export const UploadProgressBar = observer(() => {
  useLingui();
  const { isUploading, stage, progress, message, error } = uploadProgressStore;

  if (!isUploading) return null;

  const getStageLabel = () => {
    switch (stage) {
      case 'init':
        return t`Initializing…`;
      case 'pack_logs':
        return t`Packing logs…`;
      case 'pack_config':
        return t`Packing config…`;
      case 'pack_git':
        return t`Packing git…`;
      case 'upload':
        return t`Uploading…`;
      case 'complete':
        return t`Completed!`;
      case 'error':
        return t`Failed`;
      default:
        return message;
    }
  };

  const isComplete = stage === 'complete';
  const isError = stage === 'error';

  return (
    <div className='fixed top-3 right-3 z-[200] w-48 p-2 bg-content1 border border-default-200 rounded-lg shadow-md'>
      <div className='flex items-center justify-between gap-1.5 mb-1.5'>
        <div className='flex items-center gap-1.5 min-w-0'>
          {isComplete ? (
            <CheckCircleIcon size={12} className='text-success-500 flex-shrink-0' />
          ) : isError ? (
            <XCircleIcon size={12} className='text-danger-500 flex-shrink-0' />
          ) : (
            <Loader2Icon size={12} className='text-success-500 animate-spin flex-shrink-0' />
          )}
          <span className='text-xs font-medium text-foreground truncate'>{getStageLabel()}</span>
        </div>
        {!isComplete && (
          <button
            onClick={() => uploadProgressStore.cancel()}
            className='p-0.5 hover:bg-default-200 rounded transition-colors flex-shrink-0'
            title={t`Cancel upload`}
          >
            <XIcon size={12} className='text-default-400 hover:text-foreground' />
          </button>
        )}
      </div>

      {!isComplete && !isError && (
        <div className='flex items-center gap-2'>
          <div className='flex-1 h-1 bg-default-200 rounded-full overflow-hidden'>
            <div
              className='h-full bg-success-500 transition-all duration-300'
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className='text-[10px] text-default-400 w-7 text-right'>{progress}%</span>
        </div>
      )}

      {isError && error && <p className='text-[10px] text-danger-500 truncate'>{error}</p>}
    </div>
  );
});
