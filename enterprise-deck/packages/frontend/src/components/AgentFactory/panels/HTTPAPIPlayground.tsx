import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { Copy } from 'lucide-react';

import { resolveIntegrationPublicBaseUrl } from '../../../utils/integrationBaseUrl';
import { appController } from '../../../models/AppController';
import { toastController } from '@/components/Toast';
import { useAgentFactoryNav } from '../AgentFactoryLayout';

interface HTTPAPIPlaygroundProps {
  /** The agent selected on the publish page, used as the example agent_id. */
  agentId: number;
  agentName?: string;
}

interface EndpointParam {
  name: string;
  type: string;
  required?: boolean;
  desc: string;
}

interface EndpointDoc {
  method: 'POST' | 'GET';
  path: string;
  summary: string;
  stream?: boolean;
  params?: EndpointParam[];
  pathParams?: EndpointParam[];
  responseFields: EndpointParam[];
}

const methodColor: Record<string, string> = {
  POST: 'text-green-600',
  GET: 'text-blue-600',
};

export const HTTPAPIPlayground = observer(({ agentId, agentName }: HTTPAPIPlaygroundProps) => {
  const { setPage } = useAgentFactoryNav();

  const displayBaseUrl = useMemo(
    () =>
      resolveIntegrationPublicBaseUrl(
        appController.settings?.internal?.stage,
        typeof import.meta !== 'undefined' ? import.meta.env?.VITE_DECK_INTEGRATION_URL : undefined,
      ),
    [],
  );

  const endpoints = useMemo<EndpointDoc[]>(
    () => [
      {
        method: 'POST',
        path: '/api/v1/agent-runs',
        summary:
          'Send a message to an agent and start a run. In sync mode the response contains the final reply; in async mode it returns a run_id to poll.',
        params: [
          { name: 'agent_id', type: 'integer', required: true, desc: 'Target agent ID.' },
          { name: 'message', type: 'string', required: true, desc: 'The user message to send to the agent.' },
          {
            name: 'response_mode',
            type: 'string',
            desc: 'blocking (wait for the result, bounded by timeout) or async (return a run_id immediately). Defaults to blocking.',
          },
          {
            name: 'timeout_seconds',
            type: 'integer',
            desc: 'Max seconds to wait in sync mode before returning. Ignored in async mode.',
          },
          {
            name: 'new_session',
            type: 'boolean',
            desc: 'Start a fresh conversation session instead of reusing an existing one.',
          },
          {
            name: 'external_session_id',
            type: 'string',
            desc: 'Your own session identifier to map runs to a conversation on your side.',
          },
          { name: 'metadata', type: 'object', desc: 'Arbitrary key-value metadata attached to the run.' },
        ],
        responseFields: [
          { name: 'run_id', type: 'string', desc: 'Unique ID of this run. Use it to poll the run status.' },
          { name: 'status', type: 'string', desc: 'Run status: pending / running / completed / failed.' },
          { name: 'reply', type: 'string', desc: 'The agent reply (present in sync mode when completed).' },
          { name: 'session_id', type: 'string', desc: 'Resolved internal session ID.' },
          { name: 'reused_session', type: 'boolean', desc: 'Whether an existing session was reused.' },
          { name: 'error', type: 'string', desc: 'Error message when the run failed.' },
          { name: 'created_at', type: 'integer', desc: 'Unix timestamp when the run was created.' },
        ],
      },
      {
        method: 'POST',
        path: '/api/v1/agent-runs/stream',
        stream: true,
        summary:
          'Send a message to an agent and stream the run over Server-Sent Events until it completes or fails.',
        params: [
          { name: 'agent_id', type: 'integer', required: true, desc: 'Target agent ID.' },
          { name: 'message', type: 'string', required: true, desc: 'The user message to send to the agent.' },
          {
            name: 'new_session',
            type: 'boolean',
            desc: 'Start a fresh conversation session instead of reusing an existing one.',
          },
          {
            name: 'external_session_id',
            type: 'string',
            desc: 'Your own session identifier to map runs to a conversation on your side.',
          },
          { name: 'metadata', type: 'object', desc: 'Arbitrary key-value metadata attached to the run.' },
        ],
        responseFields: [
          { name: 'run.created', type: 'SSE event', desc: 'Run metadata after the request is accepted.' },
          { name: 'run.queued', type: 'SSE event', desc: 'Internal queue message id for this run.' },
          { name: 'agent.event', type: 'SSE event', desc: 'A streamed agent event correlated to this run.' },
          { name: 'run.completed', type: 'SSE event', desc: 'Final successful run payload with reply.' },
          { name: 'run.failed', type: 'SSE event', desc: 'Final failed run payload with error.' },
        ],
      },
      {
        method: 'GET',
        path: '/api/v1/agent-runs/:run_id',
        summary: 'Fetch the latest status and result of a run. Poll this endpoint after an async request.',
        pathParams: [{ name: 'run_id', type: 'string', required: true, desc: 'The run_id returned by POST /api/v1/agent-runs.' }],
        responseFields: [
          { name: 'run_id', type: 'string', desc: 'Unique ID of the run.' },
          { name: 'status', type: 'string', desc: 'Run status: pending / running / completed / failed.' },
          { name: 'reply', type: 'string', desc: 'The agent reply once the run is completed.' },
          { name: 'error', type: 'string', desc: 'Error message when the run failed.' },
          { name: 'completed_at', type: 'integer', desc: 'Unix timestamp when the run finished.' },
        ],
      },
    ],
    [],
  );

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toastController.success({ title: 'Copied' });
  };

  const exampleBody = useMemo(
    () =>
      JSON.stringify(
        {
          agent_id: agentId,
          message: 'Hello, how are you?',
          response_mode: 'blocking',
          timeout_seconds: 120,
          new_session: true,
        },
        null,
        2,
      ),
    [agentId],
  );
  const streamExampleBody = useMemo(
    () =>
      JSON.stringify(
        {
          agent_id: agentId,
          message: 'Hello, how are you?',
          external_session_id: 'customer-123',
          new_session: false,
        },
        null,
        2,
      ),
    [agentId],
  );

  return (
    <div className="flex flex-col gap-6 max-w-[1000px] pb-16">
      {/* Auth note */}
      <div className="rounded-lg border border-border-clear-10-v2 p-4">
        <h3 className="text-sm font-semibold text-text-primary-v2 mb-2">
          <Trans>Authentication</Trans>
        </h3>
        <p className="text-xs text-text-secondary-v2">
          <Trans>
            All HTTP API requests are authenticated with an API key passed as a Bearer token in the
            Authorization header:
          </Trans>
        </p>
        <div className="mt-2 flex items-center gap-2 bg-background-secondary-v2 rounded px-3 py-2">
          <code className="text-xs font-mono text-text-primary-v2 flex-1">
            Authorization: Bearer &lt;your_api_key&gt;
          </code>
          <button
            type="button"
            onClick={() => setPage('api-keys')}
            className="text-xs text-brand-primary-v2 hover:underline whitespace-nowrap"
          >
            <Trans>Manage API keys →</Trans>
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="text-xs text-text-secondary-v2">
            <Trans>Base URL</Trans>
          </span>
          <code className="text-xs font-mono text-text-primary-v2">{displayBaseUrl}</code>
        </div>
      </div>

      {/* Endpoint list */}
      {endpoints.map(ep => (
        <div key={`${ep.method} ${ep.path}`} className="rounded-lg border border-border-clear-10-v2 overflow-hidden">
          {/* Endpoint header */}
          <div className="flex items-center gap-2 bg-background-secondary-v2 px-4 py-3 border-b border-border-clear-10-v2">
            <span className={`text-xs font-mono font-bold ${methodColor[ep.method]}`}>{ep.method}</span>
            <code className="text-sm font-mono text-text-primary-v2 flex-1">{ep.path}</code>
            <button
              type="button"
              onClick={() => copyToClipboard(`${displayBaseUrl}${ep.path}`)}
              className="p-1 rounded hover:bg-background-hover-v2"
              title="Copy URL"
            >
              <Copy size={14} />
            </button>
          </div>

          <div className="p-4 flex flex-col gap-4">
            <p className="text-xs text-text-secondary-v2">{ep.summary}</p>

            {/* Path params */}
            {ep.pathParams && ep.pathParams.length > 0 && (
              <div className="flex flex-col gap-2">
                <h4 className="text-xs font-semibold text-text-primary-v2">
                  <Trans>Path parameters</Trans>
                </h4>
                <ParamTable params={ep.pathParams} />
              </div>
            )}

            {/* Body params */}
            {ep.params && ep.params.length > 0 && (
              <div className="flex flex-col gap-2">
                <h4 className="text-xs font-semibold text-text-primary-v2">
                  <Trans>Request body (JSON)</Trans>
                </h4>
                <ParamTable params={ep.params} />
              </div>
            )}

            {/* Response */}
            <div className="flex flex-col gap-2">
              <h4 className="text-xs font-semibold text-text-primary-v2">
                <Trans>Response fields</Trans>
              </h4>
              <ParamTable params={ep.responseFields} />
            </div>

            {/* Example for POST */}
            {ep.method === 'POST' && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-text-primary-v2">
                    <Trans>Example</Trans>
                    {agentName ? <span className="text-text-tertiary-v2 font-normal"> · {agentName}</span> : null}
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        `${ep.stream ? 'curl -N' : 'curl'} -X POST "${displayBaseUrl}${ep.path}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer <your_api_key>" \\\n  -d '${ep.stream ? streamExampleBody : exampleBody}'`,
                      )
                    }
                    className="text-xs text-brand-primary-v2 hover:underline flex items-center gap-1"
                  >
                    <Copy size={12} /> <Trans>Copy cURL</Trans>
                  </button>
                </div>
                <pre className="rounded-md border border-border-clear-10-v2 bg-background-secondary-v2 px-3 py-2 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap">
{`${ep.stream ? 'curl -N' : 'curl'} -X POST "${displayBaseUrl}${ep.path}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <your_api_key>" \\
  -d '${ep.stream ? streamExampleBody : exampleBody}'`}
                </pre>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
});

function ParamTable({ params }: { params: EndpointParam[] }) {
  return (
    <div className="rounded-md border border-border-clear-10-v2 overflow-hidden">
      {params.map((p, idx) => (
        <div
          key={p.name}
          className={`flex flex-col gap-0.5 px-3 py-2 ${
            idx !== params.length - 1 ? 'border-b border-border-clear-10-v2' : ''
          }`}
        >
          <div className="flex items-center gap-2">
            <code className="text-[11px] font-mono text-text-primary-v2">{p.name}</code>
            <span className="text-[10px] text-text-tertiary-v2">{p.type}</span>
            {p.required && (
              <span className="text-[10px] text-danger-400 font-medium">required</span>
            )}
          </div>
          <span className="text-[11px] text-text-secondary-v2">{p.desc}</span>
        </div>
      ))}
    </div>
  );
}
