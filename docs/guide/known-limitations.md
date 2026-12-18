---
title: "Known limitations"
description: "The known limitations of HyperFormula at its current stage of development."
tags:
  - unsupported features
  - multiple workbooks
  - 3D references
  - dynamic arrays
  - asynchronous functions
  - structured references
---

This page lists the known limitations of HyperFormula at its current development stage:

* Node.js versions older than 13 don't properly compare
culture-insensitive strings. HyperFormula requires the full
International Components for Unicode (ICU) to be supported.
[Learn more](https://nodejs.org/api/intl.html#intl_embed_the_entire_icu_full_icu)
* Multiple workbooks are not supported. One instance of HyperFormula
can handle only one workbook with multiple worksheets at a time.
* For cycle detection, all possible dependencies between cells are
taken into account, even if some of them could be omitted after
the full evaluation of expressions and condition statements. The
most prominent example of this behavior is the "IF" function which
returns a cycle error regardless of whether TRUE or FALSE causes
a circular reference.
* Named ranges behave differently depending on where they are used in a formula. For details, see [Using named ranges in formulas](named-expressions.md#using-named-ranges-in-formulas).
* [Custom functions](custom-functions.md) don't automatically recalculate the size of their [result arrays](custom-functions.md#return-an-array-of-data) when the formula dependencies change.
* An array formula over a whole column or row (e.g., `=SORT(A:A)`) keeps the size it had when it was first calculated. A whole column covers every row of the sheet up to its last used row, in any column. If the result grows past the size it kept, the formula returns the `#SPILL!` error until the result fits again. The result grows when:
  * a value is added to the source, below the data the formula was first calculated with,
  * a value is written below the last used row of the source's sheet, in any column: the formula returns `#SPILL!` the next time it is calculated,
  * more values match a `FILTER` condition.

  Clearing the cells that made the sheet taller doesn't bring the result back, and neither does undoing the edit that added them, because the sheet keeps its size. To bring the result back, do one of these:
  * remove those rows or columns, with [`removeRows()`](../api/classes/hyperformula.md#removerows) or [`removeColumns()`](../api/classes/hyperformula.md#removecolumns),
  * enter the formula again,
  * call [`rebuildAndRecalculate()`](../api/classes/hyperformula.md#rebuildandrecalculate).

  To avoid the error, use a bounded range that is larger than your data, such as `=FILTER(A1:A1000, A1:A1000<>"")`. The formula keeps room for the whole range, so its result grows with the data, but every cell of that room must stay empty: a value in `B500` makes `=FILTER(A1:A1000, A1:A1000<>"")` in `B1` return `#SPILL!`.
* There is no relative referencing in named ranges.
* The library doesn't offer (at least not yet) the following features:
  * 3D references
  * Constant arrays
  * Dynamic arrays
  * Asynchronous functions
  * Structured references ("Tables")
  * Relative named expressions
  * Functions cannot use UI metadata (e.g., hidden rows for SUBTOTAL).

## Nuances of the implemented functions

* HyperFormula immediately instantiates references to single cells to their values, instead of treating them as 1-length ranges, which slightly changes the behavior of some functions (e.g., NPV).
* SUBTOTAL function does not ignore nested subtotals.
* CHISQ.INV, CHISQ.INV.RT, CHISQ.DIST.RT, CHIDIST, CHIINV and CHISQ.DIST (CHISQ.DIST in CDF mode): Running time grows linearly with the value of the second parameter, degrees_of_freedom (slow for values>1e7).
* GAMMA.DIST, GAMMA.INV, GAMMADIST, GAMMAINV (GAMMA.DIST and GAMMADIST in CDF mode): Running time grows linearly with the value of the second parameter, alpha (slow for values>1e7). 
* For certain inputs, the RATE function might have no solutions, or have multiple solutions. Our implementation uses an iterative algorithm (Newton's method) to find an approximation for one of the solutions to within 1e-7. If the approximation is not found after 50 iterations, the RATE function returns the `#NUM!` error.
* The INDEX function returns values, not references: `ISREF(INDEX(A1:C3, 1, 1))` returns `FALSE`, `ROW(INDEX(...))` and `COLUMN(INDEX(...))` return an error, and a range such as `A1:INDEX(A1:C3, 2, 2)` can't be parsed. Its `area_num` argument accepts only `1`, because HyperFormula doesn't support references to more than one area, such as `(A1:B2, D1:D3)`. Unless [array arithmetic mode](arrays.md#array-arithmetic-mode) is on, an array passed as `row_num`, `column_num` or `area_num` is not evaluated element by element; INDEX uses its first value.
* The FILTER function accepts either single rows of equal width or single columns of equal height. In other words, all arrays passed to the FILTER function must have equal dimensions, and at least one of those dimensions must be 1.
* Array-producing functions (e.g., SEQUENCE, MUNIT, FILTER) require their output dimensions to be determinable at parse time. Passing cell references or formulas as dimension arguments (e.g., `=SEQUENCE(A1)`) results in a `#VALUE!` error, because the output size cannot be resolved before evaluation. When such a function with a dimension read from a cell is nested inside another array function, the result can differ from Excel: `=MMULT(B1:D3, MUNIT(A1))` returns `#SPILL!` where Excel spills the product, and `=TRANSPOSE(MUNIT(A1))` returns `#VALUE!`.
* `FILTER` and `UNIQUE` reserve the size of their source before they are evaluated, because the size of their result is not known until then. Near the sheet edge set by [`maxRows`](../api/interfaces/configparams.md#maxrows) and [`maxColumns`](../api/interfaces/configparams.md#maxcolumns), they return `#SPILL!` when that reserved area does not fit, even if the result itself would. For example, with `maxRows` set to `4` and 1 to 4 in `A1:A4`, `=FILTER(A1:A4, A1:A4>2)` in `B3` returns `#SPILL!`.
* `DROP`, `CHOOSECOLS`, `TRIMRANGE`, `WRAPROWS` and `WRAPCOLS` over a whole column or row can't spill later if their result is a single cell when the formula is first calculated, for example `=DROP(A:A, 1)` with values in `A1` and `A2` only. When the sheet then gets taller and the result needs more cells, the formula returns the `#VALUE!` error ("Cell range not allowed.") instead of `#SPILL!`. Undoing the edit doesn't bring the result back. To bring it back, enter the formula again, call [`rebuildAndRecalculate()`](../api/classes/hyperformula.md#rebuildandrecalculate), or remove the added rows or columns. To avoid the error, use a bounded range that is larger than your data, such as `=DROP(A1:A1000, 1)`.
* INDEX spills a whole row or column only when `row_num` or `column_num` is a number and the first argument is a range or an array, such as `=INDEX(A1:C3, 0, 2)`. When the `0` comes from a cell reference or a formula, such as `=INDEX(A1:C3, B5, 2)`, or the first argument is a named expression, the result can't spill and the formula returns a `#VALUE!` error; inside another function, such as `=SUM(INDEX(A1:C3, B5, 2))`, it works. A whole row or column of a whole-column or whole-row reference, such as `=INDEX(A:A, 0)`, doesn't spill either.
* `MODE.MULT` and `FREQUENCY` reserve their result area before evaluation, from the size of every argument of `MODE.MULT` and of the `bins_array` of `FREQUENCY`: `MODE.MULT` half as many rows as values passed to it, rounded down, and at least one, `FREQUENCY` one row per cell of `bins_array` plus one. Rows the result does not fill stay empty, and a value in any reserved cell makes the formula return `#SPILL!`. When one of these arguments has no fixed size before evaluation, the formula takes a single cell, and a result of more than one cell is `#VALUE!`. This is the case for a whole-column or whole-row range such as `A:A` or `2:2`, a named expression, and a function whose result size depends on cell values, such as `SEQUENCE(A1)`. Use a bounded range such as `A1:A100` instead.
* TEXTSPLIT can size its result only when the text, the delimiters, `ignore_empty` and `match_mode` are literals (a number may carry a sign). With any other argument, such as `=TEXTSPLIT(A1, ",")` or `=TEXTSPLIT("a"&",b", ",")`, a result larger than one cell is `#VALUE!`. Inside another function, for example `=INDEX(TEXTSPLIT(A1, ","), 1, 2)`, any argument works, except that a range or array of several cells as the text, `ignore_empty` or `match_mode` is `#VALUE!`.
* The TEXT function does not accept embedded double-quote literals in the format string. In Excel, `""` inside a format string is an escape sequence for a literal `"` character — e.g. `=TEXT(1234.5, "#,##0.00 ""zł""")` returns `"1,234.50 zł"`. If your application requires this escape sequence, supply a custom [`stringifyCurrency`](currency-handling.md) callback.

### TEXT function

* The built-in number formatter does not implement these Excel number formats, so a mask that uses one returns a different result than in Excel:
  * scaling by a grouping character at the end of the number (`0,,`): `=TEXT(5000000, "0,,")` returns `5000000,,`, where Excel returns `5`,
  * the `?` placeholder,
  * scientific notation (`0.00E+00`),
  * `[condition]` comparators,
  * more than one group of digit placeholders: `=TEXT(5551234567, "(000) 000-0000")` returns `(5551234567) 000-0000`, where Excel returns `(555) 123-4567`,
  * a mask that starts with the decimal point: `=TEXT(0.5, ".00")` returns `.01`, where Excel returns `.50`,
  * the `_` padding code: `=TEXT(5, "0_)")` returns `5_)`, where Excel returns `5` followed by a space,
  * the `@` text placeholder: `=TEXT(5, "@")` returns `@`, where Excel returns `5`.
* For these number formats, supply a [`stringifyCurrency`](currency-handling.md) callback. See also [`TEXT` function formats](compatibility-with-microsoft-excel.md#text-function-formats).
* A `.` or `,` in a mask that is neither the decimal nor the grouping separator is text: with `decimalSeparator: ','` and `functionArgSeparator: ';'`, `=TEXT(1,5; "0.00")` returns `2.00`, where Excel in a pl-PL workbook returns `#VALUE!` for that mask.
* `TEXT` does not check the code inside a bracket, other than a color: `=TEXT(5, "0[x]")` returns `5[x]`, where Excel returns `#VALUE!`.
* `TEXT` does not check the letters outside brackets and quotes, so a color name after an escaped bracket is still read as a color: `=TEXT(5, "0\[Red]")` returns `5\` and `=TEXT(5, "\[Red]0")` returns `0`, where Excel reads the bracket as text, rejects the letters after it, and returns `#VALUE!` for both.
* Positive, negative and zero sections apply to number masks only. A date mask is not split into sections: with `dd-mm-yyyy;"neg"` in `A1`, `=TEXT(-5, A1)` returns `25-12-1899;"neg"`, where Excel returns `neg`.

### UNIQUE function

* Comparison of values follows HyperFormula's own equality rules, which honor the `caseSensitive` and `accentSensitive` configuration options. By default comparison is case-insensitive.

### SORT function

* The `SortIndex` argument accepts a single key only. Multi-key sorting through an array constant (for example `=SORT(A1:B9, {1,2})`) is not supported; sort by one column or row at a time.

* The `SortOrder` argument must be exactly `1` (ascending) or `-1` (descending). Any other value returns a `#VALUE!` error.

* Ordering (including mixed types, empty cells, and text collation) follows HyperFormula's own comparison rules, which honor the [`caseSensitive`](../api/interfaces/configparams.md#casesensitive) and [`accentSensitive`](../api/interfaces/configparams.md#accentsensitive) configuration options. By default, both are `false`, so text comparison ignores case and accents (`"a"`, `"A"`, and `"á"` sort as equal). Numbers sort before text, and text before logical values.

### LINEST function

* The `stats` argument controls whether the result has one or five rows. It must be omitted or supplied as a constant: `TRUE()`, `FALSE()`, a number, or the text `"TRUE"` or `"FALSE"`. Parentheses and numeric unary signs are supported. Cell references, named expressions, and calculated expressions such as `1=1` return `#VALUE!`, including when `LINEST` is nested inside another function.

* Result width is determined from the predictor dimensions before evaluation. Changes to values within fixed input ranges and to a referenced `const` argument recalculate normally. Changes to dependency values do not resize the result automatically; this is the existing array-sizing limitation.

* If an input expression returns a different predictor count than predicted, `LINEST` returns `#VALUE!`. For example, filtering predictor columns can change the required result width.

* Very large or very small input magnitudes can reduce numerical accuracy. Intermediate calculations, such as residual sums of squares, can still overflow or underflow, producing `#NUM!` or inaccurate statistics. Rescale inputs to more moderate units where possible. See [LINEST numerical differences](list-of-differences.md#linest) for compatibility considerations.

### CHOOSECOLS function

* Column indexes must be supplied as separate scalar arguments. When an array of indexes is passed, only its first index is used: `=CHOOSECOLS(A1:C3, {1,2})` returns column A only. A range of indexes returns `#VALUE!`.

* A whole-column source can spill when the formula is in the first row, regardless of whether the source is on the same sheet. Below the first row, the formula returns `#SPILL!` because its result would extend beyond the worksheet edge; inside another function, such as `=SUM(CHOOSECOLS(A:A, 1))`, it is computed. In the first row, or inside another function, an empty source returns `#N/A` because its effective range is empty. Finite-height sources are supported.

* HyperFormula reserves a dynamic array's predicted spill range before evaluating the formula. If that range is blocked, a runtime error in a source or non-literal column-index expression can therefore be reported as `#SPILL!`. For a source of finite width, errors in literal column indexes are detected before spill allocation.

### CHOOSEROWS function

* Row indexes must be supplied as separate scalar arguments. Passing multiple indexes through an array or range argument is not supported.

* A whole-row source can spill when the formula is in the first column, regardless of whether the source is on the same sheet. A formula outside the first column returns `#SPILL!` because its result would extend beyond the worksheet edge. An empty source returns `#N/A` because its effective range is empty. Finite-width sources are supported.

* HyperFormula reserves a dynamic array's predicted spill range before evaluating the formula. If that range is blocked, a runtime error in a source or non-literal row-index expression can therefore be reported as `#SPILL!`. Errors in literal row indexes are detected before spill allocation.

* A named expression, or a function whose result size depends on cell values, passed directly as the source returns `#VALUE!` when the result has more than one cell, because its size cannot be predicted before evaluation.

### TREND, GROWTH and LOGEST functions

* `TREND` and `GROWTH` determine their result size before evaluation: from `new_x`, or from `known_y` when `new_x` is omitted. If an input expression returns a different size at evaluation, they return `#VALUE!`.

* `LOGEST` returns the same layout as `LINEST`, and the `LINEST` limitations above apply to it: `stats` must be a constant, and the result width is determined from the predictor dimensions before evaluation.

### TOROW and TOCOL functions

* When TOCOL flattens a whole-column reference, such as `A:A`, that is on the formula's own sheet or may keep blank cells (`ignore` 0 or 2, or an `ignore` read from a cell or computed by a formula), the result spills from the first row only. Below the first row, the formula returns `#SPILL!`, and two or more such columns return `#SPILL!` in any row. A whole column of another sheet with blank cells skipped, such as `=TOCOL(Sheet2!A:A, 1)`, spills in any row. Inside another function, such as `=TAKE(TOCOL(Sheet2!A:A), 5)`, the result is computed. TOROW behaves the same way with whole rows and the first column.

* A whole-column reference flattened by TOROW returns `#SPILL!` when it may keep blank cells, and also with blank cells skipped when it is on the formula's own sheet. A whole column of another sheet with blank cells skipped, such as `=TOROW(Sheet2!A:A, 1)`, spills its kept values.

* TOROW or TOCOL over a whole column or row returned by another function, such as `DROP(Sheet2!A:A, 1)`, can return `#SPILL!` where Excel spills, or spill where Excel returns `#SPILL!`, depending on that function and the cell the TOROW or TOCOL formula is in. For example, `=TOCOL(DROP(Sheet2!A:A, 1), 1)` entered in row 5 returns `#SPILL!` where Excel spills the kept values, and `=TOROW(DROP(Sheet2!A:A, 1))` entered in row 1 spills where Excel returns `#SPILL!`.

* When formulas on two sheets flatten each other's whole columns below the first row and skip blank cells, for example `=TOCOL(Sheet2!A:A, 1)` in cell B5 of Sheet1 and `=TOCOL(Sheet1!A:A, 1)` in cell B5 of Sheet2, the space reserved for each result counts toward the size of the other sheet. Both sheets get taller than their data, and taller again each time one of these formulas is entered again. The results stay correct. TOROW behaves the same way with whole rows right of the first column, and so do `=TOROW(Sheet2!A:A, 1)` in Sheet1 and `=TOCOL(Sheet1!5:5)` in Sheet2.

### OFFSET function

HyperFormula resolves the OFFSET function at parse time rather than during evaluation. The parser inspects the arguments and rewrites the expression into a plain cell reference or range. This keeps the dependency graph accurate but imposes several restrictions.

* The first argument must be a reference to a single cell. Passing a range causes the cell to store a parser error (the API call itself does not throw — read the error via `getCellValue`).

  ```js
  // Cell A1 stores a parser error — the first argument must be a single cell, not a range
  hf.setCellContents({ sheet: 0, row: 0, col: 0 }, '=OFFSET(A1:B1, 0, 0)');
  ```

* The row-shift, column-shift, height, and width arguments must be static integer literals known at parse time. Cell references and formulas passed as shift or size arguments cause the cell to store a parser error.

  ```js
  // Cell A1 stores a parser error — the row-shift argument must be a static integer literal
  hf.setCellContents({ sheet: 0, row: 0, col: 0 }, '=OFFSET(A1, C3, 0)');
  ```

* The height and width arguments must be bare positive integer literals (the parser accepts only `NUMBER` AST nodes). Unary `+` prefixes, parenthesised expressions, values less than 1, and non-integer values are rejected at parse time.

* When the computed target falls outside the sheet, the parser stores a `#REF!` error in the cell at parse time (rather than during evaluation) with the message *Resulting reference is out of the sheet*.

  ```js
  // Cell A1 stores #REF!
  hf.setCellContents({ sheet: 0, row: 0, col: 0 }, '=OFFSET(A1, -1, 0)');
  ```

* OFFSET is resolved at parse time, so `getCellFormula` returns the computed reference, not the original `OFFSET` call.

  ```js
  const hf = HyperFormula.buildFromArray([[1, 45, '=OFFSET(A1, 0, 1)']], {
    // licenseKey: 'your-license-key', // get a key at https://handsontable.com/pricing/?tab=hyperformula
  });
  hf.getCellFormula({ sheet: 0, row: 0, col: 2 }); // '=B1'
  ```

### INDIRECT function

A reference that INDIRECT returns behaves like the same reference typed into the formula: the same cycle rules, and no spilling.

* R1C1 text (with the second argument `FALSE`) is read only with the letters R and C, whatever the `language` option. Localized letters, such as W and K in Polish, return a `#REF!` error.

  ```js
  import { HyperFormula } from 'hyperformula';

  const hf = HyperFormula.buildFromArray([
    [null, null],
    [null, 42],
  ], {
    // licenseKey: 'your-license-key', // get a key at https://handsontable.com/pricing/?tab=hyperformula
  });

  hf.setCellContents({ sheet: 0, row: 0, col: 0 }, '=INDIRECT("R2C2", FALSE())');
  console.log(hf.getCellValue({ sheet: 0, row: 0, col: 0 })); // 42, the value of B2
  ```

* A relative R1C1 reference past an edge of the sheet returns a `#REF!` error: `=INDIRECT("R[-1]C", FALSE())` in row 1 returns `#REF!`, where Excel wraps the reference around to the last row.

* Spill references (`"D1#"`) and references to other workbooks (`"[Book2.xlsx]Sheet1!B2"`) return a `#REF!` error.

* OFFSET does not accept a reference that INDIRECT returns, because OFFSET is resolved at parse time (see the OFFSET function limitations above): `=OFFSET(INDIRECT("B1"), 1, 0)` stores a parser error, while `=OFFSET(B1, 1, 0)` returns the value of B2.

* A range alone in a cell returns a `#VALUE!` error instead of spilling, as `=A1:A2` does.

* A formula that reads a range containing its own cell returns a `#CYCLE!` error, even when the function would read only other cells of the range. For details, see the cycle detection limitation above.

  ```js
  import { HyperFormula } from 'hyperformula';

  const hf = HyperFormula.buildFromArray([[1], [2], [3]], {
    // licenseKey: 'your-license-key', // get a key at https://handsontable.com/pricing/?tab=hyperformula
  });

  // C2 reads A1:C3, which contains C2
  hf.setCellContents({ sheet: 0, row: 1, col: 2 }, '=INDEX(INDIRECT("A1:C3"), 1, 1)');
  console.log(hf.getCellValue({ sheet: 0, row: 1, col: 2 })); // a #CYCLE! error, as for =INDEX(A1:C3, 1, 1)
  ```
