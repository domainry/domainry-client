import { t } from '@lingui/core/macro';
import { Button, Input, Spinner, Textarea } from '@verdent/design';
import type { ProjectWithWorkspacesData } from '@verdent/main/types';
import type { DirectoryEntry } from '@verdent/shared';
import { FileText, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toastController } from '@/components/Toast';
import { appController } from '@/models/AppController';
import { ipcService } from '@/services/IPCService';

const TEXT_KNOWLEDGE_BASE_FILE_EXTENSIONS = [
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.jsonl',
  '.xml',
  '.yaml',
  '.yml',
  '.toml',
  '.ini',
  '.conf',
  '.env',
  '.properties',
  '.log',
  '.sql',
  '.html',
  '.htm',
  '.css',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.py',
  '.go',
  '.java',
  '.c',
  '.cpp',
  '.h',
  '.hpp',
  '.rs',
  '.rb',
  '.php',
  '.sh',
  '.zsh',
  '.bash',
  '.swift',
  '.kt',
  '.kts',
  '.scala',
  '.r',
  '.lua',
  '.dart',
  '.ex',
  '.exs',
  '.erl',
  '.hrl',
  '.clj',
  '.cljs',
  '.edn',
  '.tex',
  '.rst',
] as const;

const TEXT_KNOWLEDGE_BASE_FILE_ACCEPT = [
  'text/*',
  'application/json',
  'application/xml',
  ...TEXT_KNOWLEDGE_BASE_FILE_EXTENSIONS,
].join(',');

function isKnowledgeBaseProject(project: ProjectWithWorkspacesData): boolean {
  return project.settings?.projectKind === 'knowledge_base';
}

function sanitizeDirectoryName(name: string): string {
  const normalized = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '');
  return normalized || `knowledge-base-${Date.now()}`;
}

function sanitizeFileName(name: string): string {
  const normalized = name
    .replace(/[\\/]+/g, '-')
    .replace(/^\.+/, '')
    .trim();
  return normalized || `file-${Date.now()}.txt`;
}

function joinPath(base: string, ...parts: string[]): string {
  const separator = base.includes('\\') && !base.includes('/') ? '\\' : '/';
  const cleanBase = base.replace(/[\\/]+$/, '');
  const cleanParts = parts.map(part => part.replace(/^[\\/]+|[\\/]+$/g, '')).filter(Boolean);
  return [cleanBase, ...cleanParts].join(separator);
}

function normalizeComparablePath(filePath: string): string {
  return filePath.replace(/[\\/]+/g, '/').replace(/\/+$/g, '').toLowerCase();
}

function buildUniqueKnowledgeBaseProjectPath(
  baseDir: string,
  name: string,
  existingProjects: ProjectWithWorkspacesData[],
): string {
  const baseName = sanitizeDirectoryName(name);
  const existingPaths = new Set(
    existingProjects.map(project => normalizeComparablePath(project.path)),
  );
  let directoryName = baseName;
  for (let i = 2; existingPaths.has(normalizeComparablePath(joinPath(baseDir, directoryName))); i++) {
    directoryName = `${baseName}-${i}`;
  }
  return joinPath(baseDir, directoryName);
}

function isTextKnowledgeBaseFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  if (TEXT_KNOWLEDGE_BASE_FILE_EXTENSIONS.some(extension => lowerName.endsWith(extension))) {
    return true;
  }
  return file.type.startsWith('text/') || file.type === 'application/json' || file.type === 'application/xml';
}

export const KnowledgeBasesPage = observer(() => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [knowledgeBases, setKnowledgeBases] = useState<ProjectWithWorkspacesData[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [files, setFiles] = useState<DirectoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [filesLoading, setFilesLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const selected = useMemo(
    () => knowledgeBases.find(project => project.id === selectedId) ?? knowledgeBases[0] ?? null,
    [knowledgeBases, selectedId],
  );

  const loadKnowledgeBases = async () => {
    setLoading(true);
    try {
      const projects = await ipcService.projects.getAllWithWorkspaces(
        appController.user.userId ?? '',
      );
      const next = projects.filter(isKnowledgeBaseProject);
      setKnowledgeBases(next);
      setSelectedId(current => {
        if (current && next.some(project => project.id === current)) return current;
        return next[0]?.id ?? null;
      });
    } catch (error) {
      toastController.error({ title: t`Failed to load knowledge bases`, error });
    } finally {
      setLoading(false);
    }
  };

  const loadFiles = async (project: ProjectWithWorkspacesData | null) => {
    if (!project) {
      setFiles([]);
      return;
    }
    setFilesLoading(true);
    try {
      await ipcService.file.createDirectory(project.id, 'files');
      const entries = await ipcService.file.listDirectory(project.id, project.path, 'files');
      setFiles(entries.filter(entry => !entry.isDirectory));
    } catch (error) {
      toastController.error({ title: t`Failed to load files`, error });
    } finally {
      setFilesLoading(false);
    }
  };

  useEffect(() => {
    void loadKnowledgeBases();
  }, []);

  useEffect(() => {
    void loadFiles(selected);
  }, [selected]);

  const handleCreate = async () => {
    const trimmedName = name.trim();
    if (!trimmedName || creating) return;
    setCreating(true);
    try {
      const defaultDir = await ipcService.projects.getDefaultProjectDir();
      const baseDir = joinPath(defaultDir, '.knowledge-bases');
      const existingProjects = (
        await ipcService.projects.getAllWithWorkspaces(appController.user.userId ?? '')
      ).filter(isKnowledgeBaseProject);
      const projectPath = buildUniqueKnowledgeBaseProjectPath(
        baseDir,
        trimmedName,
        existingProjects,
      );
      const project = await ipcService.projects.create({
        name: trimmedName,
        path: projectPath,
        type: 'local',
        userId: appController.user.userId ?? '',
        settings: {
          projectKind: 'knowledge_base',
          knowledgeBase: {
            description: description.trim(),
            createdBy: 'agent_factory',
          },
        },
      });
      await ipcService.file.createDirectory(project.id, 'files');
      setKnowledgeBases(previous => [project, ...previous]);
      setSelectedId(project.id);
      setName('');
      setDescription('');
      toastController.success({ title: t`Knowledge base created` });
    } catch (error) {
      toastController.error({ title: t`Failed to create knowledge base`, error });
    } finally {
      setCreating(false);
    }
  };

  const handleUpload = async (fileList: FileList | null) => {
    if (!selected || !fileList || fileList.length === 0 || uploading) return;
    setUploading(true);
    try {
      const selectedFiles = Array.from(fileList);
      const unsupportedFiles = selectedFiles.filter(file => !isTextKnowledgeBaseFile(file));
      if (unsupportedFiles.length > 0) {
        throw new Error(
          t`Only text files can be uploaded to a knowledge base: ${unsupportedFiles
            .map(file => file.name)
            .join(', ')}`,
        );
      }
      await ipcService.file.createDirectory(selected.id, 'files');
      for (const file of selectedFiles) {
        const content = await file.text();
        const filePath = joinPath(selected.path, 'files', sanitizeFileName(file.name));
        await ipcService.file.writeFile(selected.id, filePath, content);
      }
      await loadFiles(selected);
      toastController.success({ title: t`Files uploaded` });
    } catch (error) {
      toastController.error({ title: t`Failed to upload files`, error });
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDelete = async () => {
    if (!selected) return;
    const confirmed = window.confirm(
      t`Delete knowledge base "${selected.name}" and all its files? This cannot be undone.`,
    );
    if (!confirmed) return;
    try {
      await ipcService.projects.delete(selected.id);
      setKnowledgeBases(previous => previous.filter(project => project.id !== selected.id));
      setSelectedId(null);
      setFiles([]);
      toastController.success({ title: t`Knowledge base deleted` });
    } catch (error) {
      toastController.error({ title: t`Failed to delete knowledge base`, error });
    }
  };

  return (
    <div className='flex h-full min-h-0 flex-col px-5 py-4'>
      <div className='mb-4 flex items-center justify-between'>
        <h1 className='text-lg font-semibold text-text-primary-v2'>{t`Knowledge Bases`}</h1>
        <Button
          size='sm'
          variant='flat'
          startContent={<RefreshCw size={15} />}
          onPress={loadKnowledgeBases}
        >
          {t`Refresh`}
        </Button>
      </div>

      <div className='grid min-h-0 flex-1 grid-cols-[280px_minmax(0,1fr)] gap-4'>
        <div className='flex min-h-0 flex-col gap-3'>
          <div className='rounded-lg border border-border-clear-10-v2 p-3'>
            <div className='mb-2 text-sm font-medium text-text-primary-v2'>{t`New knowledge base`}</div>
            <div className='flex flex-col gap-2'>
              <Input size='sm' label={t`Name`} value={name} onValueChange={setName} />
              <Textarea
                size='sm'
                label={t`Description`}
                minRows={2}
                value={description}
                onValueChange={setDescription}
              />
              <Button
                size='sm'
                color='primary'
                startContent={<Plus size={15} />}
                isLoading={creating}
                isDisabled={!name.trim()}
                onPress={handleCreate}
              >
                {t`Create`}
              </Button>
            </div>
          </div>

          <div className='min-h-0 flex-1 overflow-auto rounded-lg border border-border-clear-10-v2'>
            {loading ? (
              <div className='flex h-32 items-center justify-center'>
                <Spinner size='sm' />
              </div>
            ) : knowledgeBases.length === 0 ? (
              <div className='p-4 text-sm text-text-tertiary-v2'>{t`No knowledge bases`}</div>
            ) : (
              knowledgeBases.map(project => (
                <button
                  key={project.id}
                  type='button'
                  onClick={() => setSelectedId(project.id)}
                  className={`flex w-full flex-col items-start border-b border-border-clear-10-v2 px-3 py-2 text-left last:border-b-0 ${
                    selected?.id === project.id
                      ? 'bg-background-active-v2'
                      : 'hover:bg-background-hover-v2'
                  }`}
                >
                  <span className='text-sm font-medium text-text-primary-v2'>{project.name}</span>
                  <span className='mt-0.5 max-w-full truncate text-xs text-text-tertiary-v2'>
                    {project.settings?.knowledgeBase?.description || project.path}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className='flex min-h-0 flex-col rounded-lg border border-border-clear-10-v2'>
          {selected ? (
            <>
              <div className='flex items-center justify-between border-b border-border-clear-10-v2 px-4 py-3'>
                <div className='min-w-0'>
                  <div className='truncate text-base font-semibold text-text-primary-v2'>
                    {selected.name}
                  </div>
                  <div className='truncate text-xs text-text-tertiary-v2'>{selected.path}</div>
                </div>
                <div className='flex items-center gap-2'>
                  <input
                    ref={fileInputRef}
                    type='file'
                    multiple
                    accept={TEXT_KNOWLEDGE_BASE_FILE_ACCEPT}
                    className='hidden'
                    onChange={event => void handleUpload(event.currentTarget.files)}
                  />
                  <Button
                    size='sm'
                    variant='flat'
                    startContent={<Upload size={15} />}
                    isLoading={uploading}
                    onPress={() => fileInputRef.current?.click()}
                  >
                    {t`Upload`}
                  </Button>
                  <Button
                    size='sm'
                    variant='flat'
                    color='danger'
                    startContent={<Trash2 size={15} />}
                    onPress={handleDelete}
                  >
                    {t`Delete`}
                  </Button>
                </div>
              </div>
              <div className='min-h-0 flex-1 overflow-auto'>
                {filesLoading ? (
                  <div className='flex h-40 items-center justify-center'>
                    <Spinner size='sm' />
                  </div>
                ) : files.length === 0 ? (
                  <div className='p-4 text-sm text-text-tertiary-v2'>{t`No files`}</div>
                ) : (
                  files.map(file => (
                    <div
                      key={file.name}
                      className='flex items-center gap-2 border-b border-border-clear-10-v2 px-4 py-2 last:border-b-0'
                    >
                      <FileText size={16} className='text-text-tertiary-v2' />
                      <span className='min-w-0 flex-1 truncate text-sm text-text-primary-v2'>
                        {file.name}
                      </span>
                      {typeof file.size === 'number' ? (
                        <span className='text-xs text-text-tertiary-v2'>{file.size} B</span>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className='flex h-full items-center justify-center text-sm text-text-tertiary-v2'>
              {t`Select a knowledge base`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
