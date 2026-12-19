import { AutomationsPage } from '../../AutomationsPage';
import type { MainRouteMap } from '../types';
import { AgentFactoryView } from './views/AgentFactoryView';
import { ArtifactsView } from './views/ArtifactsView';
import { ChannelSetupView } from './views/ChannelSetupView';
import { EnterpriseView } from './views/EnterpriseView';
import { IMChannelEmptyView } from './views/IMChannelEmptyView';
import { IntegrationView } from './views/IntegrationView';
import { KnowledgeBasesView } from './views/KnowledgeBasesView';
import { ManagerSessionView } from './views/ManagerSessionView';
import { ManagerTeamView } from './views/ManagerTeamView';
import { NewTaskView } from './views/NewTaskView';
import { PendingPairingView } from './views/PendingPairingView';
import { ProjectTaskView } from './views/ProjectTaskView';
import { SaasIntegrationsView } from './views/SaasIntegrationsView';
import { SkillsView } from './views/SkillsView';
import { UsageReportView } from './views/UsageReportView';

export const mainRouteMap: MainRouteMap = {
  'new-task': NewTaskView,
  'manager-session': ManagerSessionView,
  'project-task': ProjectTaskView,
  skills: SkillsView,
  'manager-team': ManagerTeamView,
  'im-channel-empty': IMChannelEmptyView,
  integration: IntegrationView,
  automations: AutomationsPage,
  artifacts: ArtifactsView,
  'knowledge-bases': KnowledgeBasesView,
  enterprise: EnterpriseView,
  'agent-factory': AgentFactoryView,
  'saas-integrations': SaasIntegrationsView,
  'usage-report': UsageReportView,
  'channel-setup': ChannelSetupView,
  'pending-pairing': PendingPairingView,
};
