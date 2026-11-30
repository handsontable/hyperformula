<br>
<p align="center">
  <a href="https://hyperformula.handsontable.com/">
    <picture>
      <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/handsontable/hyperformula/develop/resources/hyperformula-logo-black.svg"/>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/handsontable/hyperformula/develop/resources/hyperformula-logo-white.svg"/>
      <img width="420" alt="HyperFormula - A headless spreadsheet, a parser and evaluator of Excel formulas" src="https://raw.githubusercontent.com/handsontable/hyperformula/develop/resources/hyperformula-logo-black.svg"/>
    </picture>
  </a>
</p>

<p align="center">
  <strong>A headless spreadsheet for business web apps</strong>
</p>

<p align="center">
  <a href="https://npmjs.com/package/hyperformula"><img src="https://img.shields.io/npm/dt/hyperformula.svg" alt="npm total downloads"></a>
  <a href="https://npmjs.com/package/hyperformula"><img src="https://img.shields.io/npm/dm/hyperformula.svg" alt="npm monthly downloads"></a>
  <a href="https://github.com/handsontable/hyperformula/graphs/contributors"><img src="https://img.shields.io/github/contributors/handsontable/hyperformula" alt="GitHub contributors"></a>
  <a href="https://snyk.io/test/github/handsontable/hyperformula?targetFile=hyperformula/package.json"><img src="https://snyk.io/test/github/handsontable/hyperformula/badge.svg?targetFile=hyperformula/package.json" alt="Known Vulnerabilities"></a>
  <br>
  <a href="https://app.fossa.io/projects/git%2Bgithub.com%2Fhandsontable%2Fhyperformula?ref=badge_shield"><img src="https://app.fossa.io/api/projects/git%2Bgithub.com%2Fhandsontable%2Fhyperformula.svg?type=shield" alt="FOSSA Status"></a>
  <a href="https://github.com/handsontable/hyperformula/actions?query=workflow%3Abuild+branch%3Amaster"><img src="https://img.shields.io/github/actions/workflow/status/handsontable/hyperformula/build.yml?branch=master" alt="GitHub Workflow Status"></a>
  <a href="https://codecov.io/gh/handsontable/hyperformula"><img src="https://codecov.io/gh/handsontable/hyperformula/branch/master/graph/badge.svg?token=5k9ZQv8azO" alt="codecov"></a>
</p>

---

HyperFormula is a headless spreadsheet built in TypeScript, serving as both a parser and evaluator of spreadsheet formulas. It can be integrated into your browser or utilized as a service with Node.js as your back-end technology.

## What HyperFormula can be used for?

HyperFormula doesn't assume any existing user interface, making it a general-purpose library that can be used in various business applications. Here are some examples:

- Deterministic compute layer for AI & LLMs
- Calculated fields in CRM and ERP software
- Custom spreadsheet-like app
- Business logic builder
- Forms and form builder
- Educational app
- Online calculator

## Features

- [Function syntax compatible with Microsoft Excel](https://handsontable.com/docs/hyperformula/guide/compatibility-with-microsoft-excel.html) and [Google Sheets](https://handsontable.com/docs/hyperformula/guide/compatibility-with-google-sheets.html)
- High-speed parsing and evaluation of spreadsheet formulas
- [A library of over 400 built-in functions](https://handsontable.com/docs/hyperformula/guide/built-in-functions.html)
- [Support for custom functions](https://handsontable.com/docs/hyperformula/guide/custom-functions.html)
- [Support for Node.js](https://handsontable.com/docs/hyperformula/guide/server-side-installation.html#install-with-npm-or-yarn)
- [Support for undo/redo](https://handsontable.com/docs/hyperformula/guide/undo-redo.html)
- [Support for CRUD operations](https://handsontable.com/docs/hyperformula/guide/basic-operations.html)
- [Support for clipboard](https://handsontable.com/docs/hyperformula/guide/clipboard-operations.html)
- [Support for named expressions](https://handsontable.com/docs/hyperformula/guide/named-expressions.html)
- [Support for data sorting](https://handsontable.com/docs/hyperformula/guide/sorting-data.html)
- [Support for formula localization with 18 built-in languages](https://handsontable.com/docs/hyperformula/guide/i18n-features.html)
- Easy integration with any front-end or back-end application
- Available under a [commercial license](https://handsontable.com/get-a-quote)
- Maintained by the team that stands behind the [Handsontable](https://handsontable.com/) data grid

## Documentation

- [Client-side installation](https://handsontable.com/docs/hyperformula/guide/client-side-installation.html)
- [Server-side installation](https://handsontable.com/docs/hyperformula/guide/server-side-installation.html)
- [Basic usage](https://handsontable.com/docs/hyperformula/guide/basic-usage.html)
- [Configuration options](https://handsontable.com/docs/hyperformula/guide/configuration-options.html)
- [List of built-in functions](https://handsontable.com/docs/hyperformula/guide/built-in-functions.html)
- [API Reference](https://handsontable.com/docs/hyperformula/api/)

## Integrations

- [Integration with React](https://handsontable.com/docs/hyperformula/guide/integration-with-react.html#demo)
- [Integration with Angular](https://handsontable.com/docs/hyperformula/guide/integration-with-angular.html#demo)
- [Integration with Vue](https://handsontable.com/docs/hyperformula/guide/integration-with-vue.html#demo)
- [Integration with Svelte](https://handsontable.com/docs/hyperformula/guide/integration-with-svelte.html#demo)

## Installation and usage

Install the library from [npm](https://www.npmjs.com/package/hyperformula) like so:

```bash
npm install hyperformula
```

Once installed, you can use it to develop applications tailored to your specific business needs. Here, we've used it to craft a form that calculates mortgage payments using the `PMT` formula.

HyperFormula needs a license key. Before you run the example, replace `your-license-key` with your key; to get one, see [HyperFormula pricing](https://handsontable.com/pricing/?tab=hyperformula). Without a valid key, functions return the `#LIC!` error, and license-gated methods, such as `addSheet()` and `copy()`, throw a `LicenseCapabilityMissingError`. For details, see [License key](https://handsontable.com/docs/hyperformula/guide/license-key.html).

```js
import { HyperFormula } from 'hyperformula';

// Create a HyperFormula instance
const hf = HyperFormula.buildEmpty({
  licenseKey: 'your-license-key', // replace with your license key
});

// Add an empty sheet
const sheetName = hf.addSheet('Mortgage Calculator');
const sheetId = hf.getSheetId(sheetName);

// Enter the mortgage parameters
hf.addNamedExpression('AnnualInterestRate', '8%');
hf.addNamedExpression('NumberOfMonths', 360);
hf.addNamedExpression('LoanAmount', 800000);

// Use the PMT function to calculate the monthly payment
hf.setCellContents({ sheet: sheetId, row: 0, col: 0 }, [['Monthly Payment', '=PMT(AnnualInterestRate/12, NumberOfMonths, -LoanAmount)']]);

// Display the result
console.log(`${hf.getCellValue({ sheet: sheetId, row: 0, col: 0 })}: ${hf.getCellValue({ sheet: sheetId, row: 0, col: 1 })}`);
```

See full example on [GitHub](https://github.com/handsontable/hyperformula-demos/tree/4.0.x/mortgage-calculator).

HyperFormula ships an official Claude skill and machine-readable docs, so your AI coding agent can scaffold, configure, and debug HyperFormula correctly. To install the skill in Claude Code, or to point Cursor, GitHub Copilot, or another agent at the docs, see [Set up your coding agent](https://handsontable.com/docs/hyperformula/guide/setup-coding-agent.html). You can also connect any MCP-capable agent to the first-party [docs MCP server](https://handsontable.com/docs/javascript-data-grid/docs-mcp-server/) — semantic search over the full HyperFormula and Handsontable knowledge base: docs guides, API reference, code recipes, release notes, blog posts, and GitHub issues, always current with the latest release.

## Contributing

Contributions are welcome, but before you make them, please read the [Contributing Guide](https://handsontable.com/docs/hyperformula/guide/contributing.html) and accept the [Contributor License Agreement](https://goo.gl/forms/yuutGuN0RjsikVpM2).

## License

HyperFormula is proprietary software. See [`LICENSE.txt`](https://github.com/handsontable/hyperformula/blob/develop/LICENSE.txt) for the license terms. A commercial license can be purchased by [contacting our team](https://handsontable.com/get-a-quote) at Handsontable.

Copyright (c) Handsoncode
