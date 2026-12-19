export interface CustomPreset {
  id: string;
  name: string;
  type: 'custom';
  agentModel: string;
  planModel: string;
}
