import { Trans } from '@lingui/react/macro';
import { Button } from '@verdent/design';
import { RelatedIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { GitModel } from '../../models/GitModel';

export const GitNotInitializedPane = observer(({ gitModel }: { gitModel: GitModel }) => {
  const [isInitializing, setIsInitializing] = useState(false);

  const handleInit = async () => {
    setIsInitializing(true);
    try {
      await gitModel.initGitRepo();
    } finally {
      setIsInitializing(false);
    }
  };

  return (
    <div className='flex flex-col items-center justify-center h-full w-full gap-4 px-6 text-center'>
      <RelatedIcon size={32} className='text-clear-400' />
      <div className='text-[13px] text-clear-600'>
        <Trans>This project is not a Git repository yet.</Trans>
      </div>
      <Button
        size='sm'
        variant='solid'
        className='rounded-[4px] bg-clear-900 text-clear-reverse-800 h-5 whitespace-nowrap px-1.5'
        onPress={handleInit}
        isLoading={isInitializing}
      >
        <Trans>Initialize Git Repository</Trans>
      </Button>
    </div>
  );
});
