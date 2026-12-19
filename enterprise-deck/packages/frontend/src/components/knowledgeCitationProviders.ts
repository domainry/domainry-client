import { isAllowedExternalAppLink } from './markdownExternalLinks';

export type KnowledgeCitationLinkKind = 'verdent_knowledge' | 'feishu' | 'filez' | 'api_push';

interface KnowledgeCitationProviderDescriptor {
  kind: KnowledgeCitationLinkKind;
  sourceLabel: string;
  matches(url: URL, raw: string): boolean;
}

const IDENTIFIER = /^[A-Za-z0-9_-]{1,128}$/;
const RETRIEVAL_PROVIDER_KINDS = new Set<KnowledgeCitationLinkKind>([
  'verdent_knowledge',
  'feishu',
  'filez',
  'api_push',
]);

const providers: KnowledgeCitationProviderDescriptor[] = [
  {
    kind: 'api_push',
    sourceLabel: 'Enterprise Knowledge',
    // API Push can use any authority-owned HTTPS deep link, so URL shape alone
    // is not an identity boundary. MarkdownComponents selects this kind only
    // when the signed-in host persisted an api_push retrieval context.
    matches: () => false,
  },
  {
    kind: 'verdent_knowledge',
    sourceLabel: 'Verdent Knowledge',
    matches: candidate => {
      const libraryId = candidate.searchParams.get('knowledge_library');
      const libraryKind = candidate.searchParams.get('knowledge_kind');
      const pageId = candidate.searchParams.get('knowledge_page');
      return ['http:', 'https:'].includes(candidate.protocol) && candidate.pathname === '/' &&
        Boolean(libraryId && pageId) && (libraryKind === 'personal' || libraryKind === 'shared') &&
        candidate.searchParams.get('knowledge_mode') === 'read';
    },
  },
  {
    kind: 'feishu',
    sourceLabel: 'Feishu Knowledge',
    matches: (candidate, raw) => {
      if (isAllowedExternalAppLink(raw)) return true;
      const hostname = candidate.hostname.toLowerCase();
      return (hostname === 'feishu.cn' || hostname.endsWith('.feishu.cn') ||
        hostname === 'larksuite.com' || hostname.endsWith('.larksuite.com')) &&
        /^\/(?:wiki|docx|file|sheets|slides|base|mindnotes)\/[A-Za-z0-9_-]+\/?$/.test(candidate.pathname);
    },
  },
  {
    kind: 'filez',
    sourceLabel: 'Filez',
    matches: candidate => {
      if (candidate.protocol !== 'filez:' || candidate.hostname !== 'ent' ||
        !candidate.pathname.startsWith('/')) return false;
      const keys = [...candidate.searchParams.keys()];
      const neid = candidate.searchParams.getAll('neid');
      const nsid = candidate.searchParams.getAll('nsid');
      return keys.length === 2 && new Set(keys).size === 2 &&
        neid.length === 1 && nsid.length === 1 &&
        IDENTIFIER.test(neid[0]) && IDENTIFIER.test(nsid[0]);
    },
  },
];

export function classifyKnowledgeCitationHref(
  href: string | undefined,
): KnowledgeCitationLinkKind | null {
  if (!href) return null;
  try {
    const candidate = new URL(href);
    if (candidate.username || candidate.password) return null;
    if (
      candidate.protocol === 'verdent-knowledge:' &&
      candidate.hostname === 'retrieval' &&
      candidate.pathname === '/document' &&
      [...candidate.searchParams.keys()].length === 3 &&
      new Set(candidate.searchParams.keys()).size === 3
    ) {
      const provider = candidate.searchParams.get('provider') as KnowledgeCitationLinkKind | null;
      const spaceID = candidate.searchParams.get('space_id');
      const documentID = candidate.searchParams.get('doc_id');
      if (
        provider && RETRIEVAL_PROVIDER_KINDS.has(provider) &&
        spaceID && spaceID.length <= 128 &&
        documentID && documentID.length <= 256
      ) {
        return provider;
      }
      return null;
    }
    return providers.find(provider => provider.matches(candidate, href))?.kind ?? null;
  } catch {
    return null;
  }
}

export function knowledgeCitationSourceLabel(kind: KnowledgeCitationLinkKind): string {
  return providers.find(provider => provider.kind === kind)?.sourceLabel ?? kind;
}
