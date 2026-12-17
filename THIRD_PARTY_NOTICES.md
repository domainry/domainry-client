# Third-Party Notices

This repository vendors and adapts components from open-source projects under their respective licenses:

## ZCode UI (`vendor/zcode/`)
- Source: ZCode (`zcode-ui-reference`), including `packages/{ui,services,shared,client,rpc,provider,provider-node,model-option-map,session-control,stream-animate,design-runtime,zcode-cua}` and the `zcodeAgentAdapter` protocol bridge (`apps/web/src/zcode/zcodeAgentAdapter.ts`).
- License: Apache License, Version 2.0 (see `vendor/zcode/LICENSE` and `vendor/zcode/NOTICE.md`).
- Integration notes: The production `@zcode/ui` `<Root />` application shell and styles are mounted unchanged in `apps/web`, with backend transport, identity, and workspace operations adapted exclusively to Praxis Zero-Trust Control Plane (`@domainry/client-core`) and E2EE Relay.

## Open-Source Runtime Dependencies
- React / React DOM (MIT)
- Lexical (`lexical`, MIT)
- Streamdown (Apache-2.0)
- Shiki & `@pierre/diffs` (MIT)
- `cmdk` & `use-stick-to-bottom` (MIT)
- Radix UI (`radix-ui`, MIT)
- Tailwind CSS & `@tailwindcss/typography` (MIT)
- `react-resizable-panels` (MIT)
- `lucide-react` (ISC)
