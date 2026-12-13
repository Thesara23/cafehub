## CaféHub `/build`

Treat `/build` as a project instruction to implement the requested feature with CaféHub's mobile and web experience in mind. Use the [Mobile app Figma Make project](https://www.figma.com/make/bn6F3BEfwo59VR9n6iik15/Mobile-app?p=f&t=GBCmLxZcDUmItOQ8-0) as the design reference. Inspect the relevant screens and states before styling them. Use approved screenshots or source exports when the Figma preview is unavailable. Adapt the mobile patterns to larger screens and keep keyboard navigation, focus, contrast, and touch targets usable.

Inspect the existing workflow, give a short implementation plan, and implement the requested slice end to end. Preserve current behavior and data, keep access and order rules on the server, and use migrations for data changes. Web and mobile should share the same backend. Update [the feature inventory](CAFEHUB-STATUS.md) with shipped work, verification, and remaining gaps. See [the full product brief](CAFEHUB-MASTER-PROMPT.md) for scope.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
