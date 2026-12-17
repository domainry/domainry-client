# Praxis Code design contract

## One product across devices

Desktop is a Tauri host for the same engineer application shipped as Web/PWA. It does not own a second renderer, component system, session store, or Agent process. Desktop-only code is limited to native window and packaging concerns.

## Runtime boundary

The client never treats the physical computer directory as a Workspace. Local and cloud development both use the same Control → Node → Workspace Container → Runtime chain. Session, Run, approval, file, Diff and terminal state come from Runtime APIs and the durable Workspace Event Log.

## Visual contract

Desktop, Web and Mobile use the shared Domainry Quiet Native visual system selected by Enterprise Console. The visual promise is a quiet, native and trustworthy engineering workspace: conversation and run evidence dominate, while code, Diff, terminal and logs use bounded dark content surfaces instead of turning the whole application dark.

- Canvas `#F5F6F8`, surface `#FFFFFF`, muted surface `#F8F9FB`, ink `#17191C`, secondary text `#60656F`, tertiary text `#8A9099` and divider `#E2E5E9`.
- Primary action `#2457D6`, selection `#EAF0FF`, focus `#7EA2FF`; success `#137A50`, warning `#A15C08`, danger `#B6362E` and information `#3267B8` retain independent semantic roles.
- UI text uses the same system sans stack as Platform; code, IDs, versions, amounts and timestamps use the shared system monospace stack with tabular figures.
- Controls use 7px radii, true panels use 10px, badges alone may use pill geometry, and shadows are limited to dialogs and host-level overlays.
- Desktop keeps a 1320×900 default window, 900×640 minimum size, overlay title bar, under-window material and macOS traffic-light position `(22, 23)`.
- Mobile reorders work around pending approval evidence first, then active conversation and sessions. Approval actions are at least 44px and remain labeled; desktop grids are not merely scaled down.

The warm-paper, fluorescent green and black-header prototype is retired. It must not return through page-local colors or a role-specific theme.

## Motion and accessibility

The shared application owns reduced-motion behavior, keyboard navigation, contrast, focus rings and non-color status cues. Tauri must not override those behaviors with a separate desktop theme.

## Authentication

Praxis Code uses a single centered sign-in column with a blue folded P mark, system type, 44px primary controls and a visible console origin. The server editor expands in place. A separate native dialog names the workspace requesting Codex authorization, with a single primary action and a quiet method switch. Errors replace waiting feedback. Use the same semantic colors, focus outlines and control radii in both themes. Keep short windows scrollable and suppress spinner motion when reduced motion is requested.

## New task

The empty workspace shows a folded blue P without a wordmark. Fine static contours fade toward the edges and frame the mark. The composer has a single restrained blue focus edge. Keep artwork noninteractive and confined to the empty state. Short and narrow windows reduce the illustration first. Conversation history stays visually quiet.
