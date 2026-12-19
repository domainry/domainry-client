import type { ModelTransport } from '../../models/modelTransport';

export interface MarkdownReadTransport {
  file: Pick<ModelTransport['file'], 'readFile'>;
}

export interface MarkdownSourceContext {
  sourceId: string;
  projectId: number;
  workingDir: string;
  transport: MarkdownReadTransport;
}
