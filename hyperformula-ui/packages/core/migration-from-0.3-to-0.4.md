---
title: "Migrating from 0.3 to 0.4"
description: "Upgrade hyperformula-ui from version 0.3.x to 0.4.0, which changes the editor's role and how the formula bar starts an edit."
tags:
  - migration
  - migrate
  - upgrade
  - breaking changes
  - v0.4
  - accessibility
  - combobox
  - formula bar
---

To upgrade `hyperformula-ui` from 0.3.x to 0.4.0, follow this guide.

Version 0.4.0 fixes how the formula editor works with screen readers, the keyboard and the mouse. Most apps need no change. Code and tests that find the editor by its role, start a formula bar edit with focus, or fire mouse events by hand do.

## The editor is no longer a combobox

The editor's textarea is now a plain multiline textbox. It no longer has `role="combobox"`, `aria-haspopup` or `aria-expanded`. It keeps `aria-autocomplete="list"` and `aria-activedescendant`, and it has `aria-controls` only while the suggestion list shows.

A `<textarea>` cannot carry the combobox role, so axe reported the old markup as `aria-allowed-role`.

### Update your code

Find the editor as a textbox named by the `formulaEditor` phrase, "Formula editor" by default:

```js
// before
page.getByRole('combobox');

// after
page.getByRole('textbox', { name: 'Formula editor' });
```

To know whether the suggestion list is open, check `aria-controls` on the textarea instead of `aria-expanded`.

## Focus no longer starts a formula bar edit

In 0.3, moving the focus onto the formula bar's idle view (`.hfe-formula-bar__idle`) started an edit, for example on Tab. In 0.4, focus alone does nothing. One of these starts the edit:

* A click on the idle view.
* Enter or F2.
* A printable key. The character goes into the editor.

### Update your code

If your code or tests start a bar edit by focusing the idle view, press Enter or click it instead:

```js
// before
await page.locator('.hfe-formula-bar__idle').focus();

// after
await page.locator('.hfe-formula-bar__idle').focus();
await page.keyboard.press('Enter');
```

## Suggestions and the close button act on click

In 0.3, a suggestion row and a popup's close button acted on `mousedown`. In 0.4, they act on `click`, and only when the mouse button goes down and up on the same row or button. A press on one row and a release on another accepts nothing.

### Update your code

Tests that fire only a `mousedown` event on a suggestion or the close button must fire a click instead:

```js
// before
row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

// after
row.click();
```

## Tab leaves the function help

In 0.3, Tab and Shift+Tab cycled through the function help once F6 moved the focus into it. In 0.4, Tab after the last stop, or Shift+Tab before the first one, returns the focus to the editor. The help stays open.

The help's text area now has `role="region"`, named by the function signature.

## Suggestion option ids

In 0.3, option ids followed the row position (`<listbox-id>-option-0`). In 0.4, an id comes from the suggestion's kind and name, so it no longer changes when you type and the list refilters. Do not build ids by hand: read the active option from `aria-activedescendant`.
