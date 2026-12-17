import React from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { IdentitySession } from './console_auth.js';

export type ExecutionMode = 'local' | 'cloud';

interface LocalServiceStatus {
  initialized: boolean;
  running: boolean;
  loopbackEndpoint?: string | null;
  tenantId?: string | null;
  userId?: string | null;
  autostartEnabled: boolean;
  serviceManager: string;
  lastError?: string | null;
  stageTimingsMs: [string, number][];
}

interface LocalCliCandidate {
  command: string;
  rawPath: string;
  resolvedPath: string;
  version?: string | null;
  source: string;
}

interface LocalAgentStatus {
  id: string;
  displayName: string;
  readiness: 'ready' | 'discovered' | 'login_required' | 'incompatible' | 'unauthorized' | 'not_installed';
  reason: string;
  selectedPath?: string | null;
  selectedVersion?: string | null;
  selectedSource?: string | null;
  nativeExecSupported: boolean;
  candidates: LocalCliCandidate[];
}

interface LocalTaskRecord {
  taskId: string;
  sessionId: string;
  agentId: string;
  projectDir: string;
  prompt: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  events: string[];
  diff: string;
  stopReason: string;
  error?: string | null;
}

interface ProjectInspectionReport {
  projectDir: string;
  gitBranch?: string | null;
  techStack: string[];
  packageManagers: string[];
  ruleFiles: string[];
  projectSkills: string[];
  suggestedCommands: { kind: string; command: string; source: string }[];
  discoveredMcpServers: {
    name: string;
    sourceFile: string;
    target: string;
    permissions: string[];
    hadRedactedSecrets: boolean;
    confirmed: boolean;
  }[];
}

interface AuthorizedSkillEntry {
  name: string;
  scope: string;
  path: string;
  authorized: boolean;
}

interface DelegatedJobSummary {
  jobId: string;
  projectId: string;
  callerAgentId: string;
  prompt: string;
  status: string;
  approval?: {
    approvalId: string;
    action: string;
    paramsDigest: string;
  } | null;
}

const READINESS_LABELS: Record<LocalAgentStatus['readiness'], string> = {
  ready: '可用',
  discovered: '已发现',
  login_required: '需登录',
  incompatible: '不兼容',
  unauthorized: '未授权',
  not_installed: '未安装',
};

const RECENT_PROJECTS_KEY = 'praxis.local.recentProjects';

export function LocalDevWorkbench({
  controlUrl,
  session,
  isDesktop,
  onSwitchToCloud,
  onLogout,
}: {
  controlUrl: string;
  session: IdentitySession;
  isDesktop: boolean;
  onSwitchToCloud: () => void;
  onLogout: () => void;
}) {
  const tenantId = session.tenantId || 'tenant-default';
  const userId = session.userId || 'local-user';
  const deviceId = `${navigator.platform || 'desktop'}-${userId}`;
  const recentProjectsKey = `${RECENT_PROJECTS_KEY}:${tenantId}:${userId}`;
  const draftKey = (dir: string) => `praxis.local.draft:${tenantId}:${userId}:${dir}`;
  const sessionKey = (dir: string) => `praxis.local.session:${tenantId}:${userId}:${dir}`;

  const [status, setStatus] = React.useState<LocalServiceStatus | null>(null);
  const [agents, setAgents] = React.useState<LocalAgentStatus[]>([]);
  const [projects, setProjects] = React.useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`${RECENT_PROJECTS_KEY}:${session.tenantId || 'tenant-default'}:${session.userId || 'local-user'}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [selectedProject, setSelectedProject] = React.useState('');
  const [projectInput, setProjectInput] = React.useState('');
  const [cloneRepoUrl, setCloneRepoUrl] = React.useState('');
  const [cloneDestDir, setCloneDestDir] = React.useState('');
  const [inspection, setInspection] = React.useState<ProjectInspectionReport | null>(null);
  const [confirmedMcp, setConfirmedMcp] = React.useState<Record<string, boolean>>({});
  const [customPathInput, setCustomPathInput] = React.useState('');
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [prompt, setPrompt] = React.useState('');
  const [tasks, setTasks] = React.useState<LocalTaskRecord[]>([]);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [attachSessionInput, setAttachSessionInput] = React.useState('');
  const [attachedNotice, setAttachedNotice] = React.useState<string | null>(null);
  const [authorizedRoutes, setAuthorizedRoutes] = React.useState<string[]>([]);
  const [loadedSkills, setLoadedSkills] = React.useState<AuthorizedSkillEntry[]>([]);
  const [diagnostics, setDiagnostics] = React.useState<string | null>(null);
  const [pendingApprovals, setPendingApprovals] = React.useState<DelegatedJobSummary[]>([]);
  const [grantId, setGrantId] = React.useState<string | null>(null);
  const [bgWorkerEnabled, setBgWorkerEnabled] = React.useState(false);
  const [showCodeInstaller, setShowCodeInstaller] = React.useState(false);
  const [installUrl, setInstallUrl] = React.useState('');
  const [installSha256, setInstallSha256] = React.useState('');
  const [installSig, setInstallSig] = React.useState('');
  const [installPubKey, setInstallPubKey] = React.useState('');
  const [installVersion, setInstallVersion] = React.useState('1.0.0');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const refreshAgents = React.useCallback(async () => {
    if (!isDesktop) return;
    const list = await invoke<LocalAgentStatus[]>('desktop_local_code_request', {
      method: 'GET',
      path: '/v1/local/agents',
      body: null,
    });
    setAgents(list);
  }, [isDesktop]);

  const refreshAuthorizedSkills = React.useCallback(async (projectDir?: string) => {
    if (!isDesktop) return;
    try {
      const res = await invoke<{
        authorizedModelRoutes: string[];
        skills: AuthorizedSkillEntry[];
      }>('desktop_local_code_request', {
        method: 'POST',
        path: '/v1/local/skills',
        body: { projectDir: projectDir || null },
      });
      setAuthorizedRoutes(res.authorizedModelRoutes ?? []);
      setLoadedSkills(res.skills ?? []);
    } catch {
      setLoadedSkills([]);
    }
  }, [isDesktop]);

  const handleInitialize = React.useCallback(async () => {
    if (!isDesktop) {
      setError('本机开发模式需在 Praxis 桌面客户端中运行。');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await invoke<LocalServiceStatus>('desktop_local_initialize', {
        tenantId,
        userId,
        deviceId,
        autostart: false,
      });
      setStatus(next);

      // Request personal-device grant from Control (independent of cloud runtime allocation, B09a/B09b)
      // and push the active grant into local Praxis Code.
      const base = controlUrl.replace(/\/$/, '');
      try {
        const res = await fetch(`${base}/api/code/v1/personal-devices/grants`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(session.accessToken ? { authorization: `Bearer ${session.accessToken}` } : {}),
          },
          body: JSON.stringify({
            deviceId,
            deviceOs: navigator.platform || 'desktop',
            boundProjectPaths: projects,
            requireToolApproval: true,
            ttlSeconds: 28800,
          }),
        });
        if (res.ok) {
          const issued = (await res.json()) as {
            GrantID?: string;
            AuthorizedModelRoutes?: string[];
            ApprovedPlugins?: string[];
            RequireToolApproval?: boolean;
            ExpiresAt?: string;
          };
          if (issued.GrantID) {
            setGrantId(issued.GrantID);
            setAuthorizedRoutes(issued.AuthorizedModelRoutes ?? []);
            const expUnix = issued.ExpiresAt
              ? Math.floor(new Date(issued.ExpiresAt).getTime() / 1000)
              : Math.floor(Date.now() / 1000) + 28800;
            await invoke('desktop_local_code_request', {
              method: 'POST',
              path: '/v1/local/policy',
              body: {
                tenantId,
                userId,
                deviceId,
                grantId: issued.GrantID,
                controlUrl: base,
                controlBearerToken: session.accessToken || undefined,
                authorizedModelRoutes: issued.AuthorizedModelRoutes ?? [],
                approvedPlugins: issued.ApprovedPlugins ?? [],
                requireToolApproval: issued.RequireToolApproval ?? true,
                expiresAtUnix: expUnix,
                revoked: false,
              },
            });
          }
        }
      } catch {
        // Keep local service usable with initial bound identity if Control personal-device endpoint is unreachable
      }

      await refreshAgents();
      await refreshAuthorizedSkills(selectedProject || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [isDesktop, tenantId, userId, deviceId, controlUrl, session.accessToken, projects, refreshAgents]);

  const handleLogoutWithRevoke = React.useCallback(async () => {
    if (grantId) {
      const base = controlUrl.replace(/\/$/, '');
      try {
        await fetch(`${base}/api/code/v1/personal-devices/grants/revoke`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(session.accessToken ? { authorization: `Bearer ${session.accessToken}` } : {}),
          },
          body: JSON.stringify({ grantId, reason: 'user_logout' }),
        });
      } catch {
        // best-effort remote revoke
      }
      setGrantId(null);
    }
    if (isDesktop && status?.running) {
      try {
        await invoke('desktop_local_lifecycle', { action: 'stop' });
      } catch {
        // ignore stop failure during logout
      }
    }
    onLogout();
  }, [grantId, controlUrl, session.accessToken, isDesktop, status?.running, onLogout]);

  const inspectAuthorizedProject = React.useCallback(async (dir: string) => {
    if (!isDesktop || !dir) return;
    try {
      const report = await invoke<ProjectInspectionReport>('desktop_local_code_request', {
        method: 'POST',
        path: '/v1/local/projects/inspect',
        body: { projectDir: dir },
      });
      setInspection(report);
    } catch {
      setInspection(null);
    }
  }, [isDesktop]);

  const handleAttachDeviceSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSessionId = attachSessionInput.trim();
    if (!targetSessionId || !grantId) {
      setError('请先初始化本机设备授权并输入要接续的会话 ID。');
      return;
    }
    setBusy(true);
    setError(null);
    setAttachedNotice(null);
    try {
      const base = controlUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/api/code/v1/personal-devices/sessions/attach`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(session.accessToken ? { authorization: `Bearer ${session.accessToken}` } : {}),
        },
        body: JSON.stringify({
          sessionId: targetSessionId,
          grantId,
          deviceId,
          openNew: false,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || `接续会话失败（HTTP ${res.status}）`);
      }
      setSessionId(targetSessionId);
      setAttachSessionInput('');
      setAttachedNotice(`已将当前设备（${deviceId}）接续到会话 ${targetSessionId}；退出或撤权时将自动断开。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  // C10: On-demand WebSocket data-plane for attached cross-device sessions with:
  // - Single active socket guard (cancels pending retry & closes superseded socket — zero duplicates)
  // - App-level {"type":"ping"} heartbeat every 25s + 60s dead-peer timeout
  // - Bounded exponential backoff with jitter; stops permanently on 1008 (grant_revoked)
  // - Guaranteed cleanup of socket & timers on unmount/logout/revoke.
  React.useEffect(() => {
    if (!sessionId || !grantId || !status?.running) return;
    let disposed = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let lastActivityAt = Date.now();
    let retryDelayMs = 1000;

    const clearTimers = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      clearTimers();
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close(1000, 'superseded_reconnect');
      }
      const wsBase = controlUrl.replace(/\/$/, '').replace(/^http/i, 'ws');
      const wsUrl = `${wsBase}/api/code/v1/personal-devices/ws/${encodeURIComponent(sessionId)}/${encodeURIComponent(grantId)}/${encodeURIComponent(deviceId)}`;
      let socket: WebSocket;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        return;
      }
      ws = socket;
      socket.onopen = () => {
        if (disposed || ws !== socket) {
          socket.close(1000, 'stale_open');
          return;
        }
        retryDelayMs = 1000;
        lastActivityAt = Date.now();
        heartbeatTimer = window.setInterval(() => {
          if (disposed || ws !== socket) return;
          if (Date.now() - lastActivityAt > 60_000) {
            socket.close(4000, 'heartbeat_timeout');
            return;
          }
          if (socket.readyState === WebSocket.OPEN) {
            socket.send('{"type":"ping"}');
          }
        }, 25_000);
      };
      socket.onmessage = ev => {
        if (disposed || ws !== socket || typeof ev.data !== 'string') return;
        lastActivityAt = Date.now();
        if (ev.data.trim() === '{"type":"pong"}') return;
        setAttachedNotice(`实时会话同步事件：${ev.data.slice(0, 120)}`);
      };
      socket.onclose = ev => {
        if (ws !== socket) return;
        ws = null;
        clearTimers();
        if (disposed) return;
        // Close code 1008 (Policy Violation) = grant_revoked -> stop immediately, do NOT reconnect.
        if (ev.code === 1008) {
          setGrantId(null);
          setSessionId(null);
          setAttachedNotice(null);
          setStatus(null);
          setError('远端设备授权已撤销（WS 1008），已立即断开实时连接。');
          return;
        }
        const jitter = Math.floor(Math.random() * 500);
        retryTimer = window.setTimeout(connect, retryDelayMs + jitter);
        retryDelayMs = Math.min(retryDelayMs * 2, 30_000);
      };
    };

    connect();
    return () => {
      disposed = true;
      clearTimers();
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close(1000, 'client_cleanup');
      }
      ws = null;
    };
  }, [sessionId, grantId, status?.running, controlUrl, deviceId]);

  // C10: Periodically verify active personal-device grant with Control so remote revocation
  // immediately disconnects local sessions on this device.
  React.useEffect(() => {
    if (!isDesktop || !grantId || !status?.running) return;
    const base = controlUrl.replace(/\/$/, '');
    const timer = window.setInterval(() => {
      void fetch(`${base}/api/code/v1/personal-devices/grants/verify`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(session.accessToken ? { authorization: `Bearer ${session.accessToken}` } : {}),
        },
        body: JSON.stringify({ grantId, deviceId }),
      })
        .then(async res => {
          if (res.status === 403) {
            setGrantId(null);
            setSessionId(null);
            setAttachedNotice(null);
            setStatus(null);
            setError('当前设备授权已被撤销或过期，已自动断开本机会话。');
            try {
              await invoke('desktop_local_lifecycle', { action: 'stop' });
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {});
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [isDesktop, grantId, status?.running, controlUrl, session.accessToken, deviceId]);

  const handleSelectProject = React.useCallback((dir: string) => {
    setSelectedProject(dir);
    // C04: Re-verify directory authorization on selection/re-login before restoring isolated draft & session.
    void (async () => {
      if (isDesktop && status?.running) {
        try {
          await invoke('desktop_local_code_request', {
            method: 'POST',
            path: '/v1/local/projects/authorize',
            body: { projectDir: dir },
          });
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
          setSelectedProject('');
          return;
        }
      }
      try {
        const draft = localStorage.getItem(draftKey(dir));
        setPrompt(draft || '');
        const savedSess = localStorage.getItem(sessionKey(dir));
        setSessionId(savedSess || null);
      } catch {
        // ignore
      }
      void inspectAuthorizedProject(dir);
      void refreshAuthorizedSkills(dir);
    })();
  }, [isDesktop, status?.running, inspectAuthorizedProject, refreshAuthorizedSkills, tenantId, userId]);

  const handleAuthorizeProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const dir = projectInput.trim();
    if (!dir) return;
    setBusy(true);
    setError(null);
    try {
      const res = await invoke<{ authorizedDir: string; projects: string[] }>('desktop_local_code_request', {
        method: 'POST',
        path: '/v1/local/projects/authorize',
        body: { projectDir: dir },
      });
      setProjects(res.projects);
      handleSelectProject(res.authorizedDir);
      setProjectInput('');
      try {
        localStorage.setItem(recentProjectsKey, JSON.stringify(res.projects.slice(0, 10)));
      } catch {
        // ignore storage quota errors
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeProject = async (dir: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await invoke<{ revoked: boolean; projects: string[] }>('desktop_local_code_request', {
        method: 'POST',
        path: '/v1/local/projects/revoke',
        body: { projectDir: dir },
      });
      setProjects(res.projects);
      if (selectedProject === dir) {
        setSelectedProject('');
        setInspection(null);
      }
      try {
        localStorage.setItem(recentProjectsKey, JSON.stringify(res.projects.slice(0, 10)));
      } catch {
        // ignore
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCloneRepository = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneRepoUrl.trim() || !cloneDestDir.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await invoke<{ authorizedDir: string; projects: string[] }>('desktop_local_code_request', {
        method: 'POST',
        path: '/v1/local/projects/clone',
        body: {
          repoUrl: cloneRepoUrl.trim(),
          destDir: cloneDestDir.trim(),
          gitBearerToken: session.accessToken || undefined,
        },
      });
      setProjects(res.projects);
      handleSelectProject(res.authorizedDir);
      setCloneRepoUrl('');
      setCloneDestDir('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectCustomCli = async (agentId: string) => {
    const p = customPathInput.trim();
    if (!p) return;
    setBusy(true);
    setError(null);
    try {
      const list = await invoke<LocalAgentStatus[]>('desktop_local_code_request', {
        method: 'POST',
        path: '/v1/local/agents/select',
        body: { agentId, executablePath: p, isCustom: true },
      });
      setAgents(list);
      setCustomPathInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || !selectedProject) return;
    setBusy(true);
    setError(null);
    try {
      const idempotencyKey = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const rec = await invoke<LocalTaskRecord>('desktop_local_code_request', {
        method: 'POST',
        path: '/v1/local/tasks',
        body: {
          sessionId,
          idempotencyKey,
          agentId: 'codex',
          projectDir: selectedProject,
          prompt: prompt.trim(),
        },
      });
      setSessionId(rec.sessionId);
      try {
        localStorage.setItem(sessionKey(selectedProject), rec.sessionId);
      } catch {
        // ignore
      }
      if (grantId && !sessionId) {
        const base = controlUrl.replace(/\/$/, '');
        void fetch(`${base}/api/code/v1/personal-devices/sessions/attach`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(session.accessToken ? { authorization: `Bearer ${session.accessToken}` } : {}),
          },
          body: JSON.stringify({
            sessionId: rec.sessionId,
            grantId,
            deviceId,
            openNew: true,
          }),
        }).catch(() => {});
      }
      setTasks(prev => [rec, ...prev]);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelTask = async (taskId: string) => {
    try {
      const updated = await invoke<LocalTaskRecord>('desktop_local_code_request', {
        method: 'POST',
        path: `/v1/local/tasks/${taskId}/cancel`,
        body: null,
      });
      setTasks(prev => prev.map(t => (t.taskId === taskId ? updated : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleBackgroundWorker = async () => {
    const next = !bgWorkerEnabled;
    setBusy(true);
    setError(null);
    try {
      await invoke('desktop_local_code_request', {
        method: 'POST',
        path: '/v1/local/background-worker',
        body: {
          enabled: next,
          controlUrl: controlUrl.replace(/\/$/, ''),
          controlBearerToken: session.accessToken || undefined,
          executorId: deviceId,
        },
      });
      setBgWorkerEnabled(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifiedInstallCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDesktop || !installUrl.trim() || !installSha256.trim() || !installSig.trim() || !installPubKey.trim()) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await invoke('desktop_local_install_code', {
        downloadUrl: installUrl.trim(),
        expectedSha256Hex: installSha256.trim(),
        signatureB64: installSig.trim(),
        publicKeyB64: installPubKey.trim(),
        version: installVersion.trim() || '1.0.0',
      });
      setShowCodeInstaller(false);
      await handleInitialize();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const refreshPendingApprovals = React.useCallback(async () => {
    const base = controlUrl.replace(/\/$/, '');
    try {
      const res = await fetch(`${base}/api/code/v1/delegated-jobs`, {
        credentials: 'include',
        headers: session.accessToken ? { authorization: `Bearer ${session.accessToken}` } : undefined,
      });
      if (!res.ok) return;
      const body = (await res.json()) as { jobs?: DelegatedJobSummary[] };
      setPendingApprovals((body.jobs ?? []).filter(j => j.status === 'waiting_approval' && j.approval));
    } catch {
      // ignore background poll errors
    }
  }, [controlUrl, session.accessToken]);

  const handleResolveDelegatedApproval = async (job: DelegatedJobSummary, approve: boolean) => {
    if (!job.approval) return;
    setBusy(true);
    setError(null);
    try {
      const base = controlUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/api/code/v1/delegated-jobs/${job.jobId}/approve`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(session.accessToken ? { authorization: `Bearer ${session.accessToken}` } : {}),
        },
        body: JSON.stringify({
          approvalId: job.approval.approvalId,
          paramsDigest: job.approval.paramsDigest,
          approve,
        }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `审批提交失败（HTTP ${res.status}）`);
      }
      await refreshPendingApprovals();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  React.useEffect(() => {
    void refreshPendingApprovals();
    const timer = window.setInterval(() => void refreshPendingApprovals(), 10_000);
    return () => window.clearInterval(timer);
  }, [refreshPendingApprovals]);

  const handleLifecycle = async (action: 'stop' | 'uninstall' | 'diagnostics') => {
    if (!isDesktop) return;
    setBusy(true);
    setError(null);
    try {
      const res = await invoke<unknown>('desktop_local_lifecycle', { action });
      if (action === 'diagnostics') {
        setDiagnostics(JSON.stringify(res, null, 2));
      } else {
        setStatus(null);
        setAgents([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const codexAgent = agents.find(a => a.id === 'codex');

  return (
    <div style={{ maxWidth: 920, margin: '32px auto', padding: '0 24px', fontFamily: 'system-ui, sans-serif' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Praxis 本机开发</h1>
          <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 13 }}>
            Client ⇄ 本机 Praxis Code ⇄ 已安装的 Codex CLI · 无需 Docker / Podman / 云端开发机
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={onSwitchToCloud} disabled={busy}>
            切换到云端开发
          </button>
          <button type="button" onClick={() => void handleLogoutWithRevoke()} disabled={busy}>
            退出登录
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" style={{ padding: 12, marginBottom: 16, background: '#fef2f2', color: '#991b1b', borderRadius: 8 }}>
          {error}
        </div>
      )}

      <section style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <strong>1. 本机 Praxis Code 服务</strong>
            <div style={{ fontSize: 13, color: '#475569', marginTop: 4 }}>
              {status?.running
                ? `运行中（${status.serviceManager} · ${status.loopbackEndpoint}）`
                : '未启动 · 点击一次即可初始化并启动当前用户的本机 Code 服务'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => void handleInitialize()} disabled={busy}>
              {status?.running ? '重新检测' : '初始化本机'}
            </button>
            {isDesktop && (
              <button type="button" onClick={() => setShowCodeInstaller(v => !v)} disabled={busy}>
                修复 / 安装 Code
              </button>
            )}
            {status?.running && (
              <>
                <button type="button" onClick={() => void handleToggleBackgroundWorker()} disabled={busy}>
                  {bgWorkerEnabled ? '关闭后台接单' : '开启后台接单'}
                </button>
                <button type="button" onClick={() => void handleLifecycle('stop')} disabled={busy}>
                  停止
                </button>
                <button type="button" onClick={() => void handleLifecycle('diagnostics')} disabled={busy}>
                  脱敏诊断
                </button>
                <button type="button" onClick={() => void handleLifecycle('uninstall')} disabled={busy}>
                  卸载服务
                </button>
              </>
            )}
          </div>
        </div>
        {showCodeInstaller && (
          <form onSubmit={e => void handleVerifiedInstallCode(e)} style={{ marginTop: 12, padding: 10, background: '#f8fafc', borderRadius: 8, display: 'grid', gap: 6, fontSize: 12 }}>
            <strong>从企业受控源验签安装 / 修复本机 Praxis Code（SHA256 + Ed25519，失败自动回滚）</strong>
            <input type="text" value={installUrl} onChange={e => setInstallUrl(e.target.value)} placeholder="受控下载地址 https://..." style={{ padding: '4px 8px' }} />
            <input type="text" value={installSha256} onChange={e => setInstallSha256(e.target.value)} placeholder="预期 SHA256 十六进制摘要" style={{ padding: '4px 8px' }} />
            <input type="text" value={installSig} onChange={e => setInstallSig(e.target.value)} placeholder="Ed25519 签名（Base64）" style={{ padding: '4px 8px' }} />
            <input type="text" value={installPubKey} onChange={e => setInstallPubKey(e.target.value)} placeholder="发布公钥（Base64 32 字节）" style={{ padding: '4px 8px' }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="text" value={installVersion} onChange={e => setInstallVersion(e.target.value)} placeholder="版本号" style={{ width: 120, padding: '4px 8px' }} />
              <button type="submit" disabled={busy}>验签安装并启动</button>
            </div>
          </form>
        )}
        {status?.stageTimingsMs && status.stageTimingsMs.length > 0 && (
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 8 }}>
            阶段耗时：{status.stageTimingsMs.map(([k, ms]) => `${k} ${ms}ms`).join(' · ')}
          </div>
        )}
        {status?.running && (
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #e2e8f0', fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>
                <strong>企业模型路由授权：</strong>
                {authorizedRoutes.length > 0 ? authorizedRoutes.join(' · ') : '尚未分配默认模型路由'}
              </span>
              {authorizedRoutes.length === 0 && (
                <a
                  href={`${controlUrl.replace(/\/$/, '')}/#models/routes`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: '#2563eb', fontWeight: 600 }}
                >
                  申请模型路由授权 →
                </a>
              )}
            </div>
            {loadedSkills.length > 0 && (
              <div style={{ marginTop: 6, color: '#475569' }}>
                <strong>按权限已加载 Skill：</strong>
                {loadedSkills
                  .map(s => `${s.name}（${s.scope === 'personal' ? '个人' : '项目'}${s.authorized ? '' : ' · 未授权已拦截'}）`)
                  .join(' · ')}
              </div>
            )}
            <form onSubmit={e => void handleAttachDeviceSession(e)} style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
              <span style={{ color: '#475569' }}>
                多设备接续{sessionId ? `（当前会话：${sessionId}）` : ''}：
              </span>
              <input
                type="text"
                value={attachSessionInput}
                onChange={e => setAttachSessionInput(e.target.value)}
                placeholder="输入其他设备的会话 ID"
                style={{ flex: 1, padding: '4px 8px', fontSize: 12 }}
              />
              <button type="submit" disabled={busy || !grantId || !attachSessionInput.trim()}>
                接续会话
              </button>
            </form>
            {attachedNotice && (
              <div style={{ marginTop: 4, color: '#15803d' }}>{attachedNotice}</div>
            )}
          </div>
        )}
      </section>

      <section style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong>2. 本机 Agent 状态（由 Praxis Code 核验）</strong>
          <button type="button" onClick={() => setShowAdvanced(v => !v)}>
            {showAdvanced ? '隐藏高级设置' : '高级设置'}
          </button>
        </div>
        {agents.length === 0 ? (
          <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>请先启动本机 Praxis Code 服务以检测已安装的 CLI。</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
            {agents.map(agent => (
              <li key={agent.id} style={{ padding: 10, background: '#f8fafc', borderRadius: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span><strong>{agent.displayName}</strong></span>
                  <span>{READINESS_LABELS[agent.readiness]}</span>
                </div>
                <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>{agent.reason}</div>
                {showAdvanced && agent.selectedPath && (
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                    路径：{agent.selectedPath} · 来源：{agent.selectedSource || '未知'} · 版本：{agent.selectedVersion || '未探测'}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {showAdvanced && status?.running && (
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <input
              type="text"
              value={customPathInput}
              onChange={e => setCustomPathInput(e.target.value)}
              placeholder="手动指定 Codex CLI 可执行文件路径（禁止项目目录内同名程序）"
              style={{ flex: 1, padding: '6px 10px' }}
            />
            <button type="button" onClick={() => void handleSelectCustomCli('codex')} disabled={busy}>
              指定 Codex 路径
            </button>
          </div>
        )}
      </section>

      <section style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 16, marginBottom: 16 }}>
        <strong>3. 授权本机项目并向 Codex 发起任务</strong>
        <form onSubmit={e => void handleAuthorizeProject(e)} style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <input
            type="text"
            value={projectInput}
            onChange={e => setProjectInput(e.target.value)}
            placeholder="输入或粘贴本机项目目录绝对路径，例如 /Users/you/Projects/demo"
            style={{ flex: 1, padding: '6px 10px' }}
          />
          <button type="submit" disabled={busy || !status?.running}>
            授权项目目录
          </button>
        </form>
        {projects.length > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {projects.map(p => (
              <span key={p} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  onClick={() => handleSelectProject(p)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: selectedProject === p ? '2px solid #2563eb' : '1px solid #cbd5e1',
                    background: selectedProject === p ? '#eff6ff' : '#fff',
                  }}
                >
                  {p}
                </button>
                <button
                  type="button"
                  title="撤销该项目目录授权"
                  disabled={busy || !status?.running}
                  onClick={() => void handleRevokeProject(p)}
                  style={{ padding: '4px 6px', fontSize: 12 }}
                >
                  撤销
                </button>
              </span>
            ))}
          </div>
        )}

        <details style={{ marginTop: 10 }}>
          <summary style={{ fontSize: 12, color: '#475569', cursor: 'pointer' }}>粘贴仓库地址一键克隆并打开</summary>
          <form onSubmit={e => void handleCloneRepository(e)} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <input
              type="text"
              value={cloneRepoUrl}
              onChange={e => setCloneRepoUrl(e.target.value)}
              placeholder="https://github.com/org/repo.git"
              style={{ flex: 1, padding: '6px 10px' }}
            />
            <input
              type="text"
              value={cloneDestDir}
              onChange={e => setCloneDestDir(e.target.value)}
              placeholder="目标空目录，例如 /Users/you/Projects/repo"
              style={{ flex: 1, padding: '6px 10px' }}
            />
            <button type="submit" disabled={busy || !status?.running}>
              安全克隆
            </button>
          </form>
        </details>

        {inspection && (
          <div style={{ marginTop: 12, padding: 10, background: '#f8fafc', borderRadius: 8, fontSize: 12 }}>
            <div>
              <strong>项目识别：</strong>
              分支 {inspection.gitBranch || '非 Git'} · 技术栈 {inspection.techStack.join(' / ') || '通用'} · 包管理器 {inspection.packageManagers.join(' / ') || '无'}
            </div>
            {inspection.ruleFiles.length > 0 && (
              <div style={{ marginTop: 4 }}>项目规则：{inspection.ruleFiles.join(', ')}</div>
            )}
            {inspection.projectSkills.length > 0 && (
              <div style={{ marginTop: 4 }}>项目 Skill：{inspection.projectSkills.join(', ')}</div>
            )}
            {inspection.suggestedCommands.length > 0 && (
              <div style={{ marginTop: 4 }}>
                建议命令（未经授权不会自动执行）：{inspection.suggestedCommands.map(c => `${c.kind}: ${c.command}`).join(' · ')}
              </div>
            )}
            {inspection.discoveredMcpServers.length > 0 && (
              <div style={{ marginTop: 6 }}>
                <strong>已发现 MCP 配置（已剥离明文凭据，需确认后启用）：</strong>
                {inspection.discoveredMcpServers.map(m => (
                  <label key={`${m.sourceFile}:${m.name}`} style={{ display: 'block', marginTop: 2 }}>
                    <input
                      type="checkbox"
                      checked={!!confirmedMcp[m.name]}
                      onChange={e => {
                        const next = { ...confirmedMcp, [m.name]: e.target.checked };
                        setConfirmedMcp(next);
                        if (selectedProject && isDesktop) {
                          const enabledNames = Object.entries(next)
                            .filter(([, v]) => v)
                            .map(([k]) => k);
                          void invoke('desktop_local_code_request', {
                            method: 'POST',
                            path: '/v1/local/projects/mcp/confirm',
                            body: { projectDir: selectedProject, serverNames: enabledNames },
                          }).catch(err => setError(err instanceof Error ? err.message : String(err)));
                        }
                      }}
                    />{' '}
                    {m.name}（来源 {m.sourceFile} · 目标 {m.target} · 权限 {m.permissions.join(', ')}
                    {m.hadRedactedSecrets ? ' · 已拦截凭据明文' : ''}）
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        <form onSubmit={e => void handleSubmitTask(e)} style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <input
            type="text"
            value={prompt}
            onChange={e => {
              setPrompt(e.target.value);
              if (selectedProject) {
                try {
                  localStorage.setItem(draftKey(selectedProject), e.target.value);
                } catch {
                  // ignore
                }
              }
            }}
            placeholder={
              selectedProject
                ? `在 ${selectedProject} 中通过 Codex 执行任务...`
                : '请先授权并选择一个本机项目目录'
            }
            disabled={busy || !selectedProject || codexAgent?.readiness !== 'ready'}
            style={{ flex: 1, padding: '8px 10px' }}
          />
          <button
            type="submit"
            disabled={busy || !selectedProject || !prompt.trim() || codexAgent?.readiness !== 'ready'}
          >
            发送任务
          </button>
        </form>

        {tasks.length > 0 && (
          <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
            {tasks.map(t => (
              <div key={t.taskId} style={{ padding: 12, background: '#f8fafc', borderRadius: 8 }}>
                <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span><strong>{t.prompt}</strong> · 状态：{t.status}（{t.stopReason}）</span>
                  {t.status === 'running' && (
                    <button type="button" onClick={() => void handleCancelTask(t.taskId)}>
                      取消任务
                    </button>
                  )}
                </div>
                {t.error && <div style={{ color: '#991b1b', fontSize: 12, marginTop: 4 }}>{t.error}</div>}
                {t.events.length > 0 && (
                  <pre style={{ fontSize: 12, overflowX: 'auto', margin: '8px 0 0' }}>
                    {t.events.join('\n')}
                  </pre>
                )}
                {t.diff && (
                  <details style={{ marginTop: 8 }}>
                    <summary style={{ fontSize: 12, cursor: 'pointer' }}>查看文件变更（git diff）</summary>
                    <pre style={{ fontSize: 12, overflowX: 'auto' }}>{t.diff}</pre>
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {pendingApprovals.length > 0 && (
        <section style={{ border: '1px solid #f59e0b', background: '#fffbeb', borderRadius: 10, padding: 16, marginBottom: 16 }}>
          <strong>待审批的委托编码任务（{pendingApprovals.length}）</strong>
          <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', display: 'grid', gap: 8 }}>
            {pendingApprovals.map(job => (
              <li key={job.jobId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 13 }}>
                <span>
                  <strong>{job.projectId}</strong>（发起方：{job.callerAgentId}）· 动作：{job.approval?.action} · {job.prompt}
                </span>
                <span style={{ display: 'flex', gap: 6 }}>
                  <button type="button" disabled={busy} onClick={() => void handleResolveDelegatedApproval(job, true)}>
                    批准
                  </button>
                  <button type="button" disabled={busy} onClick={() => void handleResolveDelegatedApproval(job, false)}>
                    拒绝
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {diagnostics && (
        <section style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 16 }}>
          <strong>脱敏诊断报告（仅本机预览，不自动外发）</strong>
          <pre style={{ fontSize: 12, overflowX: 'auto', marginTop: 8 }}>{diagnostics}</pre>
        </section>
      )}
    </div>
  );
}
