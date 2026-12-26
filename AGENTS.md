<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

<!-- BEGIN:vocabspeak-ui-guardrails -->
# VocabSpeak Cross-Device UI & Layout Guardrails (MANDATORY)

Every UI edit, new component, modal, or page MUST strictly follow these permanent rules across **all Android/iOS phones (`320px–430px × 600px–850px`)** and **all laptops/desktops (`1024px–1440px+`)**:

1. **Preserve Brand Theme:** Never alter the established obsidian (`#0f0f1a`), cyan, emerald, and glassmorphism visual identity unless explicitly instructed by the user.
2. **Modals Must Fit One Phone Screen (No Clipped Boxes / No Awkward Inner Scrolling):**
   - Always center modals on ALL viewports (`fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4`), never drop them flush to the bottom edge with `items-end p-0`.
   - Always structure modals as `flex max-h-[92dvh] flex-col overflow-hidden` with a **pinned header** (`shrink-0`, `✕` close button always visible) and **pinned footer** (`shrink-0`, action buttons always reachable).
   - Keep mobile modal padding & vertical spacing compact (`p-3`, `gap-2`, `mt-2.5`) so standard Android/iOS screens (`640px` height) show the entire modal without needing to scroll inside the box.
3. **Zero Narrow Word-Wrapping on Mobile (`320px–390px`):**
   - Never place audio/action buttons side-by-side next to multi-word sentences inside cards or chat bubbles on mobile — put controls in a clean header/footer row so text gets **100% full width**.
   - Keep outer page padding compact on mobile (`px-2.5 py-3 sm:px-6 sm:py-8`) and avoid horizontal overflow (`overflow-x-hidden`, `min-w-0`, `break-words`).
4. **Compact, Balanced Mobile Grids:**
   - Switcher tabs (e.g., Zero to Spoken / Real-Life Missions) and compact paired panels (e.g., Synonyms / Antonyms) should stay side-by-side (`grid-cols-2 gap-2`) where legible so key content stays above the fold.
5. **Pre-Deploy Verification:**
   - Before deploying any UI change, verify `npx tsc --noEmit` and `npx eslint` pass with zero errors and confirm layout parameters work cleanly at both `330×640` mobile and `1280×800` desktop viewports.
<!-- END:vocabspeak-ui-guardrails -->
