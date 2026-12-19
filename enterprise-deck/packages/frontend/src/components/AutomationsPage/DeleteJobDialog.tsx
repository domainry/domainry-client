import { WarnFillingIcon } from '@verdent/design/icons';
import { AlertModal } from '@verdent/design/v2';
import { useLingui } from '@lingui/react';
import { t } from '@lingui/core/macro';
import { observer } from 'mobx-react-lite';
import type { AutomationsModel } from './AutomationsModel';

export const DeleteJobDialog = observer(function DeleteJobDialog({ model }: { model: AutomationsModel }) {
  useLingui();
  const jobId = model.deleteJobId;
  if (!jobId) return null;
  const job = model.jobs.find(item => item.job_id === jobId) ?? model.selectedJob;
  const jobName = job?.description ?? 'scheduled task';
  return (
    <AlertModal
      isOpen
      onOpenChange={open => !open && (model.deleteJobId = null)}
      placement='center'
      icon={<WarnFillingIcon size={24} className='text-[#F79E42]' />}
      title={t`Delete scheduled task`}
      description={t`Delete "${jobName}"? This will permanently delete the automation and stop any future runs.`}
      cancelText='Cancel'
      confirmText='Delete'
      onCancel={() => { model.deleteJobId = null; }}
      onConfirm={() => void model.deleteJob(jobId)}
      footerLayout='horizontal'
      showCloseButton
      className='w-[320px]'
      classNames={{
        base: 'rounded-[6px]',
        footer: 'px-4 pb-5 pt-5',
      }}
      cancelButtonProps={{ size: 'md', className: '!h-[32px] flex-1 !rounded-[4px]' }}
      confirmButtonProps={{ size: 'md', className: '!h-[32px] flex-1 !rounded-[4px]' }}
    />
  );
});
