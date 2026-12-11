# Changelog

All notable changes to the `hyperformula-ui` package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Added the `showErrorPopup` option to `FormulaBuilder`. Set it to `false` when the grid shows formula errors itself: Formula Builder then shows no error popup and adds no `aria-describedby` description to error cells, and the grid owns both. `markCell()` still marks the cell and sets `aria-invalid`. The default, `true`, changes nothing. Also added `cellErrorDetails()`, which reads an error value as `{ title, description }`, for example `{ title: "#NAME?", description: "Function name FOO not recognized." }`, with no `description` when the engine gives no message. [#1961](https://github.com/handsontable/hyperformula/pull/1961)
- Added the `referenceLimits` option (`maxColumns`, `maxRows`) to `FormulaBarCell`, so its idle view colors only references within the sheet size. [#1931](https://github.com/handsontable/hyperformula/pull/1931)

### Fixed
- Fixed the editor treating text past the sheet size, such as `=CONCATENATEA1`, or row 0, such as `=A0`, as a cell reference, which could hang the grid. [#1931](https://github.com/handsontable/hyperformula/pull/1931)
- Fixed the function suggestions not opening for letters typed in front of other text, as in `=SU|(A1)` or `=SU|+A1`. Accepting a function before an existing `(` now inserts only its name. A caret inside a name, as in `=S|UM`, no longer opens the list. [#1932](https://github.com/handsontable/hyperformula/pull/1932)

## [0.3.8] - 2026-12-03

### Changed
- Changed the `hyperformula` peer dependency from `^3.0.0` to `>=3.0.0`, so `hyperformula-ui` installs next to HyperFormula 4. [#1919](https://github.com/handsontable/hyperformula/pull/1919)
- **Breaking:** Changed the editor's textarea to a plain multiline textbox. It no longer has `role="combobox"`, `aria-haspopup` or `aria-expanded`, and it sets `aria-controls` only while the suggestion list is shown. Code or tests that find the editor by the combobox role must look for a textbox named "Formula editor" instead. [#1949](https://github.com/handsontable/hyperformula/pull/1949)
- **Breaking:** Changed the formula bar so that focusing its formula area no longer starts an edit. Enter, F2, a typed character or a click starts it. A typed character is added to the end of the cell's formula, as before. Code or tests that start a bar edit by focusing `.hfe-formula-bar__idle` must press Enter or click it instead. [#1949](https://github.com/handsontable/hyperformula/pull/1949)
- Changed the suggestion list and the popup close button to act on a click instead of a mouse press. Pressing a row and releasing the button somewhere else no longer accepts the suggestion. [#1949](https://github.com/handsontable/hyperformula/pull/1949)
- Changed Tab and Shift+Tab in the function help to move focus back to the editor after the last or before the first stop, instead of cycling inside the help. [#1949](https://github.com/handsontable/hyperformula/pull/1949)

### Fixed
- Fixed screen readers staying silent when typing changed the first suggestion, because the active suggestion kept the same id. [#1949](https://github.com/handsontable/hyperformula/pull/1949)
- Fixed the function help's scrollable text having no role or name when it took focus. It is now a region named by the function signature. [#1949](https://github.com/handsontable/hyperformula/pull/1949)
- Fixed the function help, which has a fixed width of 320px, running past the edge of a narrower viewport. It now shrinks to fit. [#1949](https://github.com/handsontable/hyperformula/pull/1949)
- Fixed the formula bar losing the keys typed after the first one when the grid opens its editor with a delay. Typing `+12` quickly now gives `=SUM(A1)+12` instead of `=SUM(A1)+`. [#1949](https://github.com/handsontable/hyperformula/pull/1949)
- Fixed screen readers not reading a formula error after its error popup closed, and reading the error code twice and the full engine message while it was open. An error cell's `aria-describedby` now always lists a hidden node with the first sentence of the message, for example `Function name FOO not recognized.`, and the cell no longer gets `aria-errormessage`. [#1914](https://github.com/handsontable/hyperformula/pull/1914)

## [0.3.7] - 2026-11-23

### Added
- Added the `#CALC!` error literal to the formula lexer, so the editor no longer marks a formula that uses it as invalid. [#1889](https://github.com/handsontable/hyperformula/pull/1889)

### Fixed
- Fixed the error popup staying open with the old error after `markCell()` cleared the cell's error, and showing the old message after `markCell()` changed it. A cell whose error was dismissed with Escape now shows its next error again. [#1899](https://github.com/handsontable/hyperformula/pull/1899)
- Fixed axe reporting `aria-valid-attr-value` on an error cell while its error popup is open. The cell's `aria-describedby` now lists the popup, so screen readers read the error message as the cell's description, and the ids the grid already put there are kept. [#1897](https://github.com/handsontable/hyperformula/pull/1897)

## [0.3.6] - 2026-10-26

### Added
- Added the `rootDocument` and `portalParent` options to `FormulaBuilder`, so the popups, the screen-reader announcements and the styles can live in the grid's iframe document or shadow root. Container selectors are also looked up in that shadow root. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Added fill commit: Ctrl/Cmd+Enter commits the formula to every selected cell when the adapter implements the new optional `commitFill` method, or the `onCommitFill` option is set. Alt+Enter inserts a newline. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Added the `--hfe-error-font-family` CSS variable, used by both a cell's error value and the error popup title. When it is not set, both use `--hfe-font-family`. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Added smaller API pieces used by the fixes below: `FormulaBarCellOptions.tokenPostProcess` and `FormulaBarCell.refresh()`, a `root` argument (document or shadow root) on `StyleInjector.inject()` and `release()` with the `StyleRoot` type, a `ShadowRoot` container for `LiveRegion`, and, for the formula bar's address box, the `AddressBoxNavigation` outcome its navigation callbacks may return and the `onUnavailableTarget` option. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Added the `phrases` option to `FormulaBuilder` and `FormulaEditor`, which translates every accessible name, hint and screen-reader announcement, with the English defaults exported as `DEFAULT_PHRASES`. [#1839](https://github.com/handsontable/hyperformula/pull/1839)

### Changed
- Changed the licence of the `hyperformula-ui` package from GPL-3.0-only to MIT. [#1840](https://github.com/handsontable/hyperformula/pull/1840)
- Changed the font of a cell's error value from the monospace formula font to the host's font (`--hfe-font-family`), to match the error popup title. To keep monospace, set `--hfe-error-font-family: var(--hfe-formula-font-family)`. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Changed the default reference colors (`--hfe-ref-1` to `--hfe-ref-8`) so that each clears a 4.5:1 contrast ratio on the light and dark editor backgrounds and no two look alike. To keep the previous colors, set the eight properties on the class you pass as `className`. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Changed the `FormulaBuilder` constructor to log a warning and use the default placement, instead of throwing, when a `popups.*.container` or `formulaBarContainer` selector matches nothing or is not valid CSS. To fail on a missing container, check it before constructing the builder, or attach it with `attachFormulaBar()`, `attachSuggestionsHost()` or `attachFnHelpHost()`, which still throw. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Changed the address box to reject a cell or range when the adapter's `setActiveCell` or `setSelection` returns `false`, and to announce that it cannot be selected. Both methods now return `boolean | void`: an adapter that already returned a boolean should return `true` on success, and a wrapper declared as returning `void` that returns the wrapped adapter's result must declare `boolean | void`. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Changed the stylesheet to set no `color-scheme`, so the editor, the formula bar, the popups and the grid highlights follow the scheme the host page sets, on `<html>` or on the class passed as `className`, instead of the operating system. A page that sets no scheme now gets the light colors; to follow the operating system, set `color-scheme: light dark` on `<html>`. [#1839](https://github.com/handsontable/hyperformula/pull/1839)

### Fixed
- Fixed a grid pick made with the caret inside an existing cell or range reference: it inserted the pick into the middle of the reference when the caret followed the colon of a range (`=SUM(C1:A1:B2C2)`), and otherwise counted as a click outside the editor, which committed the formula. The pick now replaces the whole reference the caret sits in, at either end included, and Ctrl/Cmd appends after it. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Fixed the editor logging an error on every keystroke, and losing named-expression colors, when the HyperFormula instance has no sheet with the editor's `sheetId`. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Fixed reference picking with `DomRangePicker` and the error popup in a grid inside a shadow root or an iframe: a drag picked only its first cell, the error popup did not open or close with Escape, and the popups did not follow a scroll inside the shadow root. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Fixed a removed named expression staying colored as a reference in the editor and the formula bar after `undo()`, `redo()`, `changeNamedExpression()` or `removeSheet()`. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Fixed the idle formula bar coloring references differently from the editor when the formula contains a named expression. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Fixed `FormulaBuilder.destroy()` throwing, and leaving the popups and styles in the page, when the HyperFormula instance was destroyed first. [#1839](https://github.com/handsontable/hyperformula/pull/1839)
- Fixed slow tokenizing of a long run of apostrophes, which took about 600 ms for 40,000 characters. [#1839](https://github.com/handsontable/hyperformula/pull/1839)

## [0.3.5] - 2026-10-21

### Added
- Added the `hyperformula-ui` package: a formula editor for HyperFormula with syntax and reference highlighting, function autocomplete and help, range picking, and an optional formula bar, connected to any grid through the `IGridAdapter` interface. [#1832](https://github.com/handsontable/hyperformula/pull/1832)
