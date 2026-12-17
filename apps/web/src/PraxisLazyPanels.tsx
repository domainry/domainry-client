import { lazy, Suspense, type ComponentProps } from 'react';

// Keep the extensionless imports distinct from the UI shell's .js aliases.
const Settings = lazy(() => import('@/SettingsPage').then(m => ({ default: m.SettingsPage })));
const TerminalPane = lazy(() => import('@/SidePaneTerminalPane').then(m => ({ default: m.SidePaneTerminalPane })));
const AutomationEditor = lazy(() => import('@/settings/AutomationEditView').then(m => ({ default: m.AutomationEditView })));
const PluginStore = lazy(() => import('./PraxisPluginCatalog.js'));

const pending = <div role="status" className="flex h-full items-center justify-center text-sm text-muted-foreground">正在加载…</div>;

export function SettingsPage(props: ComponentProps<typeof Settings>) {
  return <Suspense fallback={pending}><Settings {...props} /></Suspense>;
}

export function SidePaneTerminalPane(props: ComponentProps<typeof TerminalPane>) {
  return <Suspense fallback={pending}><TerminalPane {...props} /></Suspense>;
}

export function AutomationEditView(props: ComponentProps<typeof AutomationEditor>) {
  return <Suspense fallback={pending}><AutomationEditor {...props} /></Suspense>;
}

export function PluginStorePage(props: ComponentProps<typeof PluginStore>) {
  return <Suspense fallback={pending}><PluginStore {...props} /></Suspense>;
}
