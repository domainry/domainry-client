import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Button, Input, Modal } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { appController } from '../../models/AppController';
import {
  logCreateProjectModalClick,
  logCreateProjectModalDisplay,
} from '../../services/cloudProjectTelemetry/projectCreation';

import { ipcService } from '../../services/IPCService';
import { joinPathSegments } from '../../utils/filePath';
import { appViewModel, type CreateProjectLocation } from '../AppViewModel';
import { createProjectForLocation } from './projectCreation';

const NAME_MAX_LENGTH = 50;
const CREATE_PROJECT_FORM_ID = 'create-project-form';

function validationErrorMessage(code: string | null): string | null {
  if (!code) return null;
  if (code === 'NAME_REQUIRED') return t`Name is required.`;
  if (code === 'INVALID_CHARACTERS') {
    return t`Name cannot contain \\ / : * ? " < > | or start/end with space or dot.`;
  }
  if (code === 'NAME_EXISTS') return t`This name is already in use.`;
  return code;
}

export const CreateProjectModal = observer(() => {
  const isOpen = appViewModel.createProjectModalOpen;
  const configuredLocation = appViewModel.createProjectLocation;
  const [name, setName] = useState('');
  const [location, setLocation] = useState<CreateProjectLocation>('local');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const hasLoggedTelemetryDisplayRef = useRef(false);
  const isPicker = appViewModel.createProjectModalVariant === 'picker';
  const shouldTrackNoProjectDialog =
    appViewModel.createProjectModalTelemetrySource === 'no_project_dialog';
  const projectLocation = 'local';

  useEffect(() => {
    if (!isOpen) {
      hasLoggedTelemetryDisplayRef.current = false;
      setName('');
      setError(null);
      setSubmitting(false);
      return;
    }
    setName(t`New project`);
    setLocation(configuredLocation);
  }, [configuredLocation, isOpen]);

  useEffect(() => {
    if (
      !isOpen ||
      !shouldTrackNoProjectDialog ||
      hasLoggedTelemetryDisplayRef.current ||
      !name
    ) {
      return;
    }
    hasLoggedTelemetryDisplayRef.current = true;
    logCreateProjectModalDisplay({
      projectName: name,
      projectType: projectLocation,
    });
  }, [
    isOpen,
    name,
    projectLocation,
    shouldTrackNoProjectDialog,
  ]);

  const handleClose = useCallback(
    (target: 'close' | 'cancal' = 'close') => {
      if (submitting) return;
      if (shouldTrackNoProjectDialog) {
        logCreateProjectModalClick(target, {
          projectName: name,
          projectType: projectLocation,
        });
      }
      appViewModel.closeCreateProject();
    },
    [name, projectLocation, shouldTrackNoProjectDialog, submitting],
  );

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (shouldTrackNoProjectDialog) {
      logCreateProjectModalClick('create_project', {
        projectName: trimmed,
        projectType: projectLocation,
      });
    }
    if (!trimmed) {
      setError(t`Name is required.`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const project = await createProjectForLocation(projectLocation, {
        createLocalProject: () => createLocalProject(trimmed),
      });
      appViewModel.notifyCreateProjectCreated(project);
    } catch (err) {
      setError(err instanceof Error ? err.message : t`Failed to create project.`);
      setSubmitting(false);
    }
  };

  const handleLocationChange = (nextLocation: CreateProjectLocation) => {
    setLocation(nextLocation);
    setError(null);
  };

  const isCloudProject = false;
  const modalTestId = 'create-project-modal';
  const inputTestId = 'create-project-name-input';
  const cancelTestId = 'create-project-cancel';
  const submitTestId = 'create-project-submit';

  const footerContent = (
    <div className='flex w-full items-center justify-end gap-2'>
      <Button
        variant='secondary'
        size={32}
        data-testid={cancelTestId}
        onPress={() => handleClose('cancal')}
        isDisabled={submitting}
      >
        <Trans>Cancel</Trans>
      </Button>
      <Button
        variant='brand'
        size={32}
        type='submit'
        form={CREATE_PROJECT_FORM_ID}
        data-testid={submitTestId}
        isLoading={submitting}
        isDisabled={submitting || !name.trim()}
      >
        {<Trans>Create Project</Trans>}
      </Button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => handleClose('close')}
      data-testid={modalTestId}
      isDismissable={!submitting}
      isKeyboardDismissDisabled={submitting}
      showCloseButton
      header={<Trans>Create Project</Trans>}
      footerContent={footerContent}
      className='w-[480px] max-w-[calc(100vw-32px)]'
      classNames={{
        base: 'border-[0.5px] border-black-clear-10-v2',
        body: 'min-h-0 max-h-none overflow-visible pt-3',
        wrapper: 'items-center justify-center',
      }}
    >
      <form
        id={CREATE_PROJECT_FORM_ID}
        className='w-full'
        onSubmit={event => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <Input
          autoFocus
          id='create-project-name'
          data-testid={inputTestId}
          type='text'
          size={36}
          label={<Trans>Project name</Trans>}
          value={name}
          maxLength={NAME_MAX_LENGTH}
          placeholder={t`e.g. My Project`}
          isDisabled={submitting}
          isInvalid={Boolean(error)}
          errorMessage={error ?? undefined}
          onValueChange={value => {
            setName(value);
            if (error) setError(null);
          }}
        />

      </form>
    </Modal>
  );
});

async function createLocalProject(name: string) {
  const defaultDir = await ipcService.projects.getDefaultProjectDir();
  const validation = await ipcService.projects.validateProjectName(name, defaultDir);
  if (!validation.valid)
    throw new Error(validationErrorMessage(validation.error) ?? t`Invalid project name.`);
  const project = await appController.createProject(joinPathSegments(defaultDir, name));
  await appController.selectProject(project.id);
  return project;
}
