# E2E coverage map

The e2e layer is a **basic integration smoke** tier: it proves the FormulaBuilder is wired up
and functional in a real page, not that every editor behavior is correct. Deep behavioral
coverage is owned by the unit suite (`packages/core/tests`); do not port behavior cases here.

## What runs

One shared factory — `runBasicSuite(descriptor)` in `tests/_shared/basicSuite.ts` — is invoked
from a one-line `tests/<framework>/<adapter>/formula-builder.spec.ts`. Tests are **DOM-only**:
they touch only `.hfe-editor__input` and `#result`, with no `window.*` demo hooks.

**Editor-only demo** (`js/basic`) — 1 check:

1. **computes** — type `=1+2` in the editor; `#result` shows `3`.

**Accessibility** — `runA11ySuite(descriptor)` in `tests/_shared/a11ySuite.ts`, invoked from
`tests/<framework>/<adapter>/a11y.spec.ts`. These checks need a real browser: accessible names
and roles as Chromium computes them, focus moves, pointer press and release, and layout.

1. **textbox** — the editor is a textbox named "Formula editor", not a combobox; `aria-controls`
   names the listbox only while it is shown.
2. **refilter** — typing that changes the first suggestion changes `aria-activedescendant`.
3. **click, not press** — pressing a suggestion accepts nothing; releasing on the same row
   accepts it, and the editor keeps focus.
4. **press released elsewhere** — a press on one row released on another accepts nothing.
5. **function help Tab exit** — F6 focuses the help body (a region named by the signature);
   Shift+Tab from it, or Tab past the last stop, returns focus to the editor.
6. **narrow viewport** — at 300px wide, the function help stays inside the viewport.

The formula bar is not covered here: no demo route wires one up.

## Matrix

The suite boots one demo dev server (`e2e/playwright.config.ts` `webServer`): demo-js (5173).

| framework | port | demos (each = one basic spec) |
| --- | --- | --- |
| js | 5173 | basic (editor-only) |

When adding a demo route, add its descriptor to `DEMOS` in `tests/_shared/demos.ts` and drop a
one-line spec at `tests/<framework>/<adapter>/formula-builder.spec.ts`.
