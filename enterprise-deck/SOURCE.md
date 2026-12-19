# Verdent Deck Enterprise

The renderer and its first-party UI packages come from `verdent-private/verdent-deck`, branch `feat/private-deploy`, commit `b0633d511f2d8700040072fb88ebd3db24e05055`. The original Workbench Git tree is `60e2c4de41728e1d6bbc1316f976f56959c8a2e0`.

Run `./build-renderer.sh` with pnpm 10.14.0 and access to the Verdent package registry. Output goes to `out/`. The Vite alias resolves the renderer’s shared configuration modules without building the Electron main process. The shared package emits JavaScript without checking its type-only agent dependency.

The desktop host must provide the Verdent IPC and event interfaces before the renderer loads. The renderer build alone does not supply browser sign-in, project storage, or task execution.
