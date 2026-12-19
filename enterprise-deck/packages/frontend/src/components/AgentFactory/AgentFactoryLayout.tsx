import { t } from '@lingui/core/macro';
import { Bot, Key, Library, Plus, Send } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { createContext, useContext, useState, type ReactNode } from 'react';

export type AgentFactoryPage = 'create' | 'agents' | 'knowledge-bases' | 'api-keys' | 'publish';
interface AgentFactoryNavContext {
  currentPage: AgentFactoryPage;
  setPage: (page: AgentFactoryPage) => void;
  /** agent id to pass to publish page */
  publishAgentId: number | null;
  setPublishAgentId: (id: number | null) => void;
  /** Navigate to the publish tab, optionally preselecting an agent */
  goPublish: (agentId?: number | null) => void;
}

const NavContext = createContext<AgentFactoryNavContext>({
  currentPage: 'create',
  setPage: () => {},
  publishAgentId: null,
  setPublishAgentId: () => {},
  goPublish: () => {},
});

export function useAgentFactoryNav() {
  return useContext(NavContext);
}

interface NavItem {
  id: AgentFactoryPage;
  label: () => string;
  icon: ReactNode;
}

const navItems: NavItem[] = [
  { id: 'create', label: () => t`Create agent`, icon: <Plus size={18} /> },
  { id: 'agents', label: () => t`My Agents`, icon: <Bot size={18} /> },
  { id: 'knowledge-bases', label: () => t`Knowledge Bases`, icon: <Library size={18} /> },
  { id: 'publish', label: () => t`Publish`, icon: <Send size={18} /> },
  { id: 'api-keys', label: () => t`API Keys`, icon: <Key size={18} /> },
];

interface AgentFactoryLayoutProps {
  children: (page: AgentFactoryPage, navTick: number, publishAgentId: number | null) => ReactNode;
}

export const AgentFactoryLayout = observer(({ children }: AgentFactoryLayoutProps) => {
  const [currentPage, setCurrentPage] = useState<AgentFactoryPage>('create');
  const [publishAgentId, setPublishAgentId] = useState<number | null>(null);
  const [navTick, setNavTick] = useState(0);

  const setPage = (page: AgentFactoryPage) => {
    setCurrentPage(page);
    // Clicking a sidebar nav item directly (other than publish) clears any
    // preselected publish agent so the publish tab starts fresh.
    if (page !== 'publish') {
      setPublishAgentId(null);
    }
    // Bump tick so the content can force-reset to the page's root view,
    // even when re-clicking the already-active nav item.
    setNavTick(t => t + 1);
  };

  const goPublish = (agentId?: number | null) => {
    setPublishAgentId(agentId ?? null);
    setCurrentPage('publish');
    setNavTick(t => t + 1);
  };

  return (
    <NavContext.Provider
      value={{ currentPage, setPage, publishAgentId, setPublishAgentId, goPublish }}
    >
      <div className='flex h-full w-full overflow-hidden'>
        {/* Sidebar */}
        <div className='flex flex-col w-[200px] min-w-[200px] border-r border-black-clear-4-v2 bg-background-secondary-v2 py-3 px-2 gap-1'>
          <div className='text-xs font-semibold text-text-tertiary-v2 uppercase tracking-wider px-2 mb-2'>
            Agent Factory
          </div>
          {navItems.map(item => (
            <button
              key={item.id}
              type='button'
              onClick={() => setPage(item.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors w-full text-left ${
                currentPage === item.id
                  ? 'bg-background-active-v2 text-text-primary-v2'
                  : 'text-text-secondary-v2 hover:bg-background-hover-v2 hover:text-text-primary-v2'
              }`}
            >
              {item.icon}
              <span>{item.label()}</span>
            </button>
          ))}
        </div>
        {/* Content */}
        <div className='flex-1 overflow-auto'>{children(currentPage, navTick, publishAgentId)}</div>
      </div>
    </NavContext.Provider>
  );
});
