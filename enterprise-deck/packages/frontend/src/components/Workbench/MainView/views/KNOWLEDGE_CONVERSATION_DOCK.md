# Knowledge Conversation Dock Design Contract

## Identity

The Knowledge Conversation Dock keeps reading, selecting, and asking the Agent in one desktop workspace. It extends the existing Verdent Desktop visual system and conversation components; it is not a second Agent page or a redesign of Verdent Knowledge.

- Attributes: contextual, compact, persistent, operational.
- Evidence: the current full-frame Knowledge route, existing `SessionConversationSurface`, and the supplied expanded/minimized conversation reference.
- Non-goals: new colors, a separate chat runtime, direct unconfirmed Knowledge mutation, or embedding Agent behavior into `@domainry/knowledge-ui`.

## Visual roles

- Canvas, text, border, focus, and status colors use existing `@verdent/design` v2 semantic tokens.
- The expanded conversation is one bordered surface floating above the right side of the Knowledge workspace.
- Feed and composer share that one surface. The composer is separated by a subtle top divider; it does not add another background, border, radius, or shadow.
- The minimized composer is one elevated surface at the bottom-right and follows the same single-boundary rule.
- Typography stays within the Desktop base size: 13px titles and 11–12px metadata.

## Geometry and layout

- Expanded width: `clamp(360px, 36vw, 520px)`; it overlays Knowledge without reflowing the document.
- Minimized width: at most 520px with a 16px viewport inset.
- Radius: 24px for the expanded surface and 20px for the compact composer, reflecting the supplied soft panel reference while retaining tokenized Deck colors.
- Elevation belongs only to the outer floating surface. Nested feed, header, and composer regions stay flat.
- Motion is limited to the existing component feedback; state changes must also be clear through labels and icons.

## Interaction contract

- One stable Agent session belongs to one Knowledge page ID, even if the page title changes.
- Expanded shows the complete feed and composer; minimized shows only the composer with always-visible expand/hide controls; hidden keeps one Agent launcher.
- Selecting “add to conversation” opens the current file composer without navigating away from Knowledge.
- A newly created document session starts with a visible Knowledge reference chip. Mutations continue through the existing proposal and confirmation flow.
- Keyboard focus, tooltips, loading, failure, running, and unread states must remain understandable without color alone.
