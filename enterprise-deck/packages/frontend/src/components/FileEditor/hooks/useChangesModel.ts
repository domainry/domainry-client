import { useEffect, useRef, useState } from 'react';
import { ChangesEditorModel } from '../../../services/editor/ChangesEditorModel';

interface UseChangesModelParams {
  sessionId?: string;
  fromCheckpointId?: string;
  toCheckpointId?: string;
  commitHash?: string;
  projectId?: number;
  workingDir?: string;
}

interface UseChangesModelResult {
  model: ChangesEditorModel | null;
  isLoading: boolean;
  error: string | null;
}

/**
 * Manages ChangesEditorModel lifecycle: create, load, dispose.
 * Supports both session diff and commit diff modes.
 */
export function useChangesModel(params: UseChangesModelParams): UseChangesModelResult {
  const { sessionId, fromCheckpointId, toCheckpointId, commitHash, projectId, workingDir } = params;

  const [model, setModel] = useState<ChangesEditorModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const modelRef = useRef<ChangesEditorModel | null>(null);

  useEffect(() => {
    let mounted = true;

    const newModel = new ChangesEditorModel(
      sessionId,
      fromCheckpointId,
      toCheckpointId,
      commitHash,
      projectId,
      workingDir,
    );

    modelRef.current = newModel;
    setModel(newModel);
    setIsLoading(true);
    setError(null);

    newModel
      .load()
      .then(() => {
        if (mounted) {
          setIsLoading(newModel.isLoading);
          setError(newModel.error);
        }
      })
      .catch((err: unknown) => {
        if (mounted) {
          const msg = err instanceof Error ? err.message : 'Failed to load changes';
          setError(msg);
          setIsLoading(false);
        }
      });

    return () => {
      mounted = false;
      newModel.dispose();
      modelRef.current = null;
    };
  }, [sessionId, fromCheckpointId, toCheckpointId, commitHash, projectId, workingDir]);

  return { model, isLoading, error };
}
