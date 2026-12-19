# Desktop Workbench shell design contract

## Product context

The Desktop Workbench is a high-density Electron workspace for moving between Manager and Project work, then opening supporting utility surfaces in Main and Detail views. The shell must feel like one desktop application even though the business content is rendered by independent route views.

## Source evidence

- `WorkbenchModel.splitPanel` is the owner of Sidebar, Main, and Detail sizing and visibility.
- `SidebarControls`, `MainTitleBar`, and `DetailControls` already own native drag regions and window controls.
- The design system provides the background, border, text, radius, and icon tokens used by the existing Workbench.
- The reference direction uses a quiet navigation rail and a contained, rounded workspace surface.

## Design principles

1. **One frame, existing panes.** The shell visually contains the three existing panes; it does not create a parallel layout or route system.
2. **Hierarchy by containment.** Product-level navigation lives in a narrow rail. Catalog navigation and work content live inside the workspace frame.
3. **Quiet structure.** Use tokenized surfaces, one-pixel boundaries, and restrained elevation instead of strong color blocks.
4. **Desktop density.** Preserve the 14px base type scale and 32px action rows used by the current Sidebar.

## Visual system

- Canvas: `background-deck-nav-background`.
- Desktop title bars: 44px across the rail, Sidebar, Main, and Detail alignment line.
- Workspace content: existing pane-owned surface tokens.
- Outer boundary: no stroke or shadow; use surface contrast and clipping only.
- Workspace radius: 12px, clipped at the shell boundary.
- Pane boundaries: retain the existing internal dividers because they represent resizable regions.
- Navigation rail: 56px wide; 40px icon targets; 10px radius; black icons from `@verdent/design/icons`.
- The primary rail stack is Projects, Knowledge Bases, then Enterprise. Manager is not exposed as a primary rail destination.
- Catalog sidebars only contain actions scoped to the selected catalog. Skills and Connectors do not appear as duplicated catalog shortcuts.
- The rail and workspace are separated by surface contrast rather than a vertical rule. The workspace surface must retain a visibly rounded top-left corner.
- Knowledge Bases and Enterprise are primary embedded SaaS surfaces. They occupy the complete workspace frame and suppress the Deck Sidebar, Detail, bottom Terminal, and closable Main tabs while active.
- Global account, settings, and feedback actions are vertically anchored to the rail footer.
- Motion: reuse the existing Workbench layout transition and SplitPanel timing.

## Interaction states

- Active rail item uses a darker neutral surface, black icon color, and a subtle shadow.
- Inactive rail items keep black icon color and gain a light neutral hover surface.
- Tooltips and accessible labels are required because rail items are icon-only.
- The rail is not rendered in stack mode. Mobile keeps the existing Sidebar drawer and pane focus behavior.
- The Sidebar footer is a stack-mode fallback only; Desktop must not duplicate global actions in both navigation layers.

## Layout invariants

- `WorkbenchModel`, `SplitPanel`, Main routes, Detail routes, and Bottom Terminal ownership remain unchanged.
- Native window drag and traffic-light spacing remain owned by existing title-bar controls.
- Sidebar/Main/Detail resize handles remain aligned to their current pane boundaries.
- Detail fullscreen continues to cover Main while leaving product navigation and Sidebar behavior intact.
- The shell must not add runtime-mode checks or duplicate capability navigation.
