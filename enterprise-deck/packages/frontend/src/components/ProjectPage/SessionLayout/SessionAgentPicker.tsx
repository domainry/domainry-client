
import { useEffect, useMemo, useState } from 'react';
import { appController } from '@/models/AppController';
import { SessionModel } from '@/models/SessionModel';
import { WorkspaceModel } from '@/models/WorkspaceModel';
import { resolveIntegrationBaseUrl } from '@/utils/integrationBaseUrl';

type AgentOption = {
  id: number;
  name: string;
  avatar_url?: string;
};

interface SessionAgentPickerProps {
  session?: SessionModel;
  workspace: WorkspaceModel;
}

export function SessionAgentPicker({ session, workspace }: SessionAgentPickerProps) {
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const baseUrl = useMemo(
    () =>
      resolveIntegrationBaseUrl(
        appController.settings?.internal?.stage,
        typeof import.meta !== 'undefined' ? import.meta.env?.VITE_DECK_INTEGRATION_URL : undefined,
      ),
    [],
  );

  const currentValue = session?.agentFactoryAgentId ?? workspace.defaultAgentFactoryAgentId ?? null;
  const currentLabel =
    session?.agentFactoryAgentName ?? workspace.defaultAgentFactoryAgentName ?? 'Verdent';

  useEffect(() => {
    return;

  }, [baseUrl]);

  // Agent picker is feature-flag off for now: hidden in both local and web modes
  // until the agent-factory rollout is finalised. Re-enable by flipping
  // `sessionAgentPickerEnabled` to true (the underlying `isWebMode()` guard
  // below still keeps it hidden in local mode).
  const sessionAgentPickerEnabled = false;
  return null;
  return null;

}
