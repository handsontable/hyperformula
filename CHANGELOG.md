# HyperFormula changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Changed `XLOOKUP` with `search_mode` 2 or -2 to find more exact matches in a range that is not sorted, e.g. 3 in 5, 1, 3, 2, 4, where it returned no match before. The result on unsorted data is still not guaranteed. [#1806](https://github.com/handsontable/hyperformula/pull/1806)
- Changed the cell errors the engine produces, including invalidated references, circular references and error values typed into a formula, to carry a message describing their cause. [#1547](https://github.com/handsontable/hyperformula/issues/1547)

### Added

- Added the `RANK.AVG` function, which returns the rank of a number among the numbers of a range, tied numbers getting the average of their ranks. [#1787](https://github.com/handsontable/hyperformula/pull/1787)
- Added a new function: `ERF.PRECISE`. [#1789](https://github.com/handsontable/hyperformula/pull/1789)
- Added the `PERMUT` and `PERMUTATIONA` functions, which count permutations without and with repetition, and `BINOM.DIST.RANGE`, which returns the binomial probability of a range of successes. [#1790](https://github.com/handsontable/hyperformula/pull/1790)
- Added `TEXTBEFORE` and `TEXTAFTER`, which return the text before or after a delimiter, and `TEXTSPLIT`, which splits text into rows and columns. `TEXTSPLIT` spills only when every argument but `pad_with` is a constant, because result dimensions are determined before evaluation. [#1792](https://github.com/handsontable/hyperformula/pull/1792)
- Added the `SORTBY`, `XMATCH` and `LOOKUP` functions. [#1806](https://github.com/handsontable/hyperformula/pull/1806)
- Added the `TOROW` and `TOCOL` dynamic-array functions. [#1828](https://github.com/handsontable/hyperformula/pull/1828)
- Added the `MUNIT`, `MDETERM` and `MINVERSE` matrix functions: the identity matrix, the determinant and the inverse of a square matrix. [#1817](https://github.com/handsontable/hyperformula/pull/1817)
- Added `DetailedCellError.hasMessage`, so a consumer can tell a cell error that never carried a message (e.g. a custom function that omitted one) apart from one with a deliberately empty message — both previously surfaced identically as `message: ''`. [#1547](https://github.com/handsontable/hyperformula/issues/1547)
- Added `DetailedCellError.originFunction` and `DetailedCellError.argumentIndex`, which name what produced a cell error (a function, an operator, or a source such as `reference` or `parser`) and, when it failed to coerce an argument, that argument's position as written. [#1547](https://github.com/handsontable/hyperformula/issues/1547)

### Fixed

- Fixed the parser rejecting formulas with the function-name prefixes that Excel writes into `.xlsx` files (e.g. `_xlfn.XLOOKUP`), which are now ignored and left out of `getCellFormula()`. [#1655](https://github.com/handsontable/hyperformula/issues/1655)
- Fixed approximate `MATCH`, `VLOOKUP` and `HLOOKUP`, and `XLOOKUP` with `search_mode` 2 or -2, misordering text that differs in letter case or accents, e.g. `=MATCH("é", A1:A3, 1)` over a, é, f now returns `2` instead of `1`. [#1806](https://github.com/handsontable/hyperformula/pull/1806)
- Fixed array formulas loaded with `buildFromArray` or `buildFromSheets` never recalculating for a volatile function (`RAND`, `RANDBETWEEN`, `NOW`, `TODAY`), or for `ROW` and `COLUMN` after rows or columns are added or removed. [#1933](https://github.com/handsontable/hyperformula/pull/1933)
- Fixed percentage scaling in `TEXT`: `TEXT(0.0123,"0.00%")` now returns `1.23%` instead of `0.01%`. Quoted or escaped percent signs remain literal. Remove manual multiplication by 100 used to work around the previous behavior. [#1776](https://github.com/handsontable/hyperformula/pull/1776)
- Fixed `moveCells`, and `cut` followed by `paste`, to another sheet making formulas read the wrong sheet, which gave wrong values or made the move or a later edit throw an error. A formula that stays now names the new sheet in references to the moved cells (`=A1*2` becomes `=Sheet2!A1*2`), and a moved formula names the old sheet in references to cells that stay (`=F1*3` becomes `=Sheet1!F1*3`). [#1960](https://github.com/handsontable/hyperformula/pull/1960)
- Fixed formulas failing after `moveCells`, or `cut` followed by `paste`, moved a range onto exactly the cells another formula's range reads: a later edit threw an error or left a stale value. [#1954](https://github.com/handsontable/hyperformula/pull/1954)
- Fixed `moveCells`, and `cut` followed by `paste`, throwing an error after moving cells that include an empty one to another sheet, which also left nothing to undo. [#1951](https://github.com/handsontable/hyperformula/pull/1951)
- Fixed the `ERF` function losing precision near zero and the `ERFC` function losing it for large arguments, which also corrected `NORM.INV`, `NORM.S.INV` and `LOGNORM.INV` in the tails (e.g. `=NORM.S.INV(1e-20)` now returns `-9.2623400898` instead of `-9.1468519416`). [#1795](https://github.com/handsontable/hyperformula/pull/1795)
- Fixed `ROW`, `COLUMN` and `SHEET` keeping their old result after `moveCells`, or `cut` followed by `paste`, moved the cell they point at, and `FORMULATEXT` keeping the old text of a formula whose references moved. [#1959](https://github.com/handsontable/hyperformula/pull/1959)
- Fixed `SEQUENCE` returning `#VALUE!` for a number of rows or columns written in parentheses: `=SEQUENCE((3))` now returns 1, 2 and 3 in one column instead of `#VALUE!`. [#1817](https://github.com/handsontable/hyperformula/pull/1817)
- Fixed `moveCells`, and `cut` followed by `paste`, onto the cells' own address leaving formulas that read the cells with their old values, and making a later `undo()`, `removeRows()`, `clearSheet()` or new formula in those cells throw an error. [#1964](https://github.com/handsontable/hyperformula/pull/1964)
- Fixed `DetailedCellError.address` for a typed-in error, an unparsable formula, or an overflow such as `=10^308*10`: the cell and every formula reading it now report the error's own cell, instead of none and each reader's own address. [#1547](https://github.com/handsontable/hyperformula/issues/1547)
- Fixed `#SPILL!` errors reporting no address; their `address` is now the cell whose array result could not spill. [#1547](https://github.com/handsontable/hyperformula/issues/1547)
- Fixed reading a formula cell's value before it was computed throwing a plain `Error` that did not say which cell it was; it now throws `CellValueNotComputedError`, which carries the cell's address. [#444](https://github.com/handsontable/hyperformula/issues/444)
- Fixed array formulas turning into `#SPILL!` after `rebuildAndRecalculate()`, `updateConfig()`, or loading a serialized sheet back. `getCellSerialized()`, `getSheetSerialized()`, `getAllSheetsSerialized()` and `getRangeSerialized()` now return `null` instead of the spilled value for a cell filled by an array formula of another cell, e.g. `={1,2}` in `A1` serializes to `[['={1,2}']]` instead of `[['={1,2}', 2]]`. [#1745](https://github.com/handsontable/hyperformula/issues/1745)

## [4.0.0] - 2026-12-02

### Changed

- **Breaking change**: Changed the license from GPLv3 to a proprietary license; see [`LICENSE.txt`](https://github.com/handsontable/hyperformula/blob/develop/LICENSE.txt) for the new terms. HyperFormula is no longer available under GPLv3, and the `gpl-v3` license key is now invalid: with `licenseKey: 'gpl-v3'`, functions return `#LIC!` and license-gated API methods throw a `LicenseCapabilityMissingError`. Use a commercial license key instead, or stay on 3.5.0: versions 3.x and earlier remain available under GPLv3. See the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1885](https://github.com/handsontable/hyperformula/pull/1885) [#1905](https://github.com/handsontable/hyperformula/pull/1905)
- **Breaking change**: Changed the `TEXT` function to support more advanced number formats, such as `#,##0.00` and `0.00;(0.00)`. Some masks now return a different text or `#VALUE!`; see the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1716](https://github.com/handsontable/hyperformula/pull/1716)
- **Breaking change**: Changed `stringifyDateTime` and `stringifyDuration` to get the mask without its color tag, such as `[Red]`. See the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1716](https://github.com/handsontable/hyperformula/pull/1716)
- **Breaking change**: Added the `#CALC!` error, which `FILTER` and `UNIQUE` now return instead of `#N/A` when the result would be an empty array, `SEQUENCE` returns instead of `#VALUE!` when the number of rows or columns truncates to 0 (e.g. `=SEQUENCE(0)`), and `TEXTJOIN` returns instead of `#VALUE!` when the result is longer than 32,767 characters, as in Microsoft Excel. `IFNA()` and `ISNA()` no longer catch these errors; use `IFERROR()` or `ISERROR()`. A custom language pack must now translate the `CALC` error, or `registerLanguage()` throws a `MissingTranslationError`. See the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1647](https://github.com/handsontable/hyperformula/issues/1647)
- **Breaking change**: Changed the `INDEX` function to match Microsoft Excel. A row or column past the range now returns `#REF!` instead of `#NUM!`, a fractional row or column is truncated, and a row or column of `0` returns the whole column or row, which spills. Without a column number, `INDEX` returns `#REF!` for a range with more than one row and column instead of using its first column, returns the whole row of an array with more than one row and column, and counts along a one-row range. `INDEX` also accepts the `area_num` argument. See the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1544](https://github.com/handsontable/hyperformula/issues/1544)
- **Breaking change**: Changed the `FILTER` function to return `#VALUE!` for text in its `include` argument, including the empty text and `"TRUE"`, and to return an error found there, as in Microsoft Excel. Before, it dropped those rows, or kept them for `"TRUE"`. For example, a condition column of `=IF(B1>0, TRUE(), "")` now makes `FILTER` return `#VALUE!`; return `FALSE()` instead of `""`. See the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1891](https://github.com/handsontable/hyperformula/pull/1891)
- **Breaking change**: Changed the Polish name of `PDURATION` from `ROCZ.PRZYCH` to `O.CZAS.TRWANIA` and the Turkish name of `VALUE` from `DEĞER` to `SAYIYAÇEVİR`, as in Microsoft Excel, which uses `ROCZ.PRZYCH` for `DURATION` and `DEĞER` for `PRICE`. A Polish or Turkish formula with an old name now calls `DURATION` or `PRICE`; use the new names instead. See the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1848](https://github.com/handsontable/hyperformula/pull/1848)
- **Breaking change**: Changed `getCellValue()`, `getSheetValues()` and the other methods that export cell values to follow the `evaluateNullToZero` option: with the option on, they now return `0` for an empty cell instead of `null`, and `getSheetValues()` fills each row with `0` up to the sheet's width. The changes passed to the `valuesUpdated` event also report `0` for a cleared cell. To check whether a cell is empty, use `isCellEmpty()`. See the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1738](https://github.com/handsontable/hyperformula/pull/1738)
- **Breaking change**: Changed arithmetic and other numeric contexts to read the empty text (`""`) as text instead of as `0`, as in Microsoft Excel: `=""+1`, and `=B1*2` where `B1` is `=IF(A1>0, A1, "")`, now return `#VALUE!`, and `=COUNT("")` returns `0` instead of `1`. Return `0` instead of `""`, or wrap the reference in `N()`, as in `=N(B1)*2`. See the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1768](https://github.com/handsontable/hyperformula/pull/1768)
- **Breaking change**: Changed `SUM`, `AVERAGE`, `MAX` and the other numeric aggregations to read a cell reached through `INDEX`, `CHOOSE`, `IF`, `IFS`, `SWITCH`, `XLOOKUP`, a named expression, or parentheses, such as `(A1)`, as they read a direct reference, as in Microsoft Excel: its text, booleans and blanks are now ignored. For example, with `TRUE` in `B1`, `=SUM(IF(TRUE(), B1))` now returns `0` instead of `1`. To count such a value as before, wrap it in `N()`. See the [migration guide](https://handsontable.com/docs/hyperformula/guide/migration-from-3.x-to-4.0.html). [#1768](https://github.com/handsontable/hyperformula/pull/1768)

### Added

- Added `LINEST` for simple and multiple linear regression, with optional intercept and regression statistics. The `stats` argument must be constant because result dimensions are determined before evaluation. [#1769](https://github.com/handsontable/hyperformula/pull/1769)
- Added the `CONCAT` function, which joins text from values, ranges, and arrays, and returns `#CALC!` when the result is longer than 32,767 characters, and the `VALUETOTEXT` function, which returns a value as text in a concise or a strict format. [#1816](https://github.com/handsontable/hyperformula/pull/1816)
- Added the `AVERAGEIFS` function. [#1732](https://github.com/handsontable/hyperformula/pull/1732)
- Added the `maxParserCacheSize` configuration option, which limits the number of cached formulas, so the parser cache no longer grows without limit in long-running instances that process many distinct formulas. [#1635](https://github.com/handsontable/hyperformula/issues/1635)
- Added the `TYPE` and `ERROR.TYPE` information functions: `TYPE` returns the code of a value's type (number, text, boolean, error, array), and `ERROR.TYPE` returns the code of an error, or `#N/A` for any other value. [#1813](https://github.com/handsontable/hyperformula/pull/1813)
- Added the `emptyAsAbsent` argument-validation option for custom functions, which passes an empty slot of an optional argument to the function as `undefined` instead of the zero value for its type. [#1739](https://github.com/handsontable/hyperformula/pull/1739)
- Added the `GESTEP` function, which returns 1 when a number is greater than or equal to a step (0 by default) and 0 otherwise. [#1788](https://github.com/handsontable/hyperformula/pull/1788)
- Added the `CHOOSECOLS` dynamic-array function. [#1734](https://github.com/handsontable/hyperformula/pull/1734)
- Added the `CHOOSEROWS` dynamic-array function. [#1827](https://github.com/handsontable/hyperformula/pull/1827)
- Added the `ACCRINTM`, `DISC`, `INTRATE`, `PRICEDISC`, `RECEIVED` and `YIELDDISC` functions, which return the accrued interest, discount rate, interest rate, price, amount received and yield of discounted securities and securities that pay interest at maturity. [#1799](https://github.com/handsontable/hyperformula/pull/1799)
- Added the `TAKE` dynamic-array function. [#1722](https://github.com/handsontable/hyperformula/pull/1722)
- Added the regression functions `FORECAST.LINEAR` (also available as `FORECAST`), `INTERCEPT`, `TREND`, `GROWTH`, and `LOGEST`. `LOGEST`, like `LINEST`, requires a constant `stats` argument. [#1802](https://github.com/handsontable/hyperformula/pull/1802)
- Added the `RANK.EQ` function and its alias `RANK`, which return the rank of a number among the numbers of a range, tied numbers sharing the top rank. [#1786](https://github.com/handsontable/hyperformula/pull/1786)
- Added the `COUPDAYBS`, `COUPDAYS`, `COUPDAYSNC`, `COUPNCD`, `COUPNUM` and `COUPPCD` functions, which return the coupon dates of a security, the number of coupons until maturity and the days in and around the coupon period. [#1804](https://github.com/handsontable/hyperformula/pull/1804)
- Added the `PRICE` and `DURATION` functions, which return the price per 100 face value and the Macaulay duration of a security that pays periodic interest. [#1848](https://github.com/handsontable/hyperformula/pull/1848)
- Added the `ACCRINT` function, which returns the accrued interest of a security that pays periodic interest. [#1812](https://github.com/handsontable/hyperformula/pull/1812)
- Added the `ODDFPRICE` and `ODDLPRICE` functions, which return the price per 100 face value of a security with an odd first or last coupon period. [#1850](https://github.com/handsontable/hyperformula/pull/1850)
- Added the `YIELD`, `ODDFYIELD` and `ODDLYIELD` functions, which return the yield of a security that pays periodic interest, with a regular, an odd first or an odd last coupon period. [#1851](https://github.com/handsontable/hyperformula/pull/1851)
- Added the `MDURATION` function, which returns the modified duration of a security that pays periodic interest. [#1849](https://github.com/handsontable/hyperformula/pull/1849)
- Added the `DROP` dynamic-array function. [#1796](https://github.com/handsontable/hyperformula/pull/1796)
- Added the `TRIMRANGE` dynamic-array function. [#1842](https://github.com/handsontable/hyperformula/pull/1842)
- Added the `WRAPROWS`, `WRAPCOLS` and `EXPAND` dynamic-array functions. [#1830](https://github.com/handsontable/hyperformula/pull/1830)
- Added the `PERCENTRANK.INC` (with its `PERCENTRANK` alias), `MODE.MULT`, `FREQUENCY` and `PROB` statistical functions. [#1818](https://github.com/handsontable/hyperformula/pull/1818)
- Added the statistical functions `KURT`, `MODE.SNGL` (with the `MODE` alias), `PERCENTRANK.EXC` and `TRIMMEAN`. [#1800](https://github.com/handsontable/hyperformula/pull/1800)
- Added the `PRICEMAT` and `YIELDMAT` functions, which return the price and the yield of securities that pay interest at maturity. [#1811](https://github.com/handsontable/hyperformula/pull/1811)

### Fixed

- Fixed the `EDATE` function returning the 28th of February instead of the 29th when the shifted date falls in February of a leap year (e.g. `=EDATE(DATE(2028, 1, 31), 1)` now returns `2028-02-29` instead of `2028-02-28`). [#1781](https://github.com/handsontable/hyperformula/pull/1781)
- Fixed the `TEXT` function mishandling masks with thousands grouping (`#,##0`) or with positive, negative and zero sections: `=TEXT(-1.5, "0.00;(0.00)")` now returns `(1.50)` instead of `-1.50;(0.00)`. [#1145](https://github.com/handsontable/hyperformula/issues/1145)
- Fixed approximate `XLOOKUP` ignoring values of a different type in some search modes, and approximate `MATCH`, `VLOOKUP`, and `HLOOKUP` taking such values into account for non-range arrays, single-cell ranges, and binary search over sorted cell ranges; both now behave the same in linear and binary search, consistent with Microsoft Excel. [#1755](https://github.com/handsontable/hyperformula/pull/1755)
- Fixed formulas with consecutive percent operators failing to parse: each `%` now divides by 100, so `=5%%` returns `0.0005`, as in Excel. [#1773](https://github.com/handsontable/hyperformula/pull/1773)
- Fixed `setCellContents` returning a `#ERROR!` parsing error instead of `#SPILL!` for an array formula whose whole-column or whole-row result cannot fit, such as `=SORT(A:A)` entered below the first row. The result now matches the one for the same formula loaded with `buildFromSheets`. [#1797](https://github.com/handsontable/hyperformula/pull/1797)
- Fixed number literals with an uppercase exponent marker, which the lowercase form already accepted: `=1E5` now returns `100000` instead of `#ERROR!`, a parse error. [#1835](https://github.com/handsontable/hyperformula/pull/1835)
- Fixed array formulas over a whole column or row (e.g. `=SORT(A:A)`, `=UNIQUE(A:A)`, `=FILTER(A:A, A:A>0)`) throwing an uncaught `Resizing to smaller array` error, and leaving the old values in the spill, when their result grew larger than it was when first calculated, for example because the source grew or more values matched the `FILTER` condition. They now return the `#SPILL!` error. [#1825](https://github.com/handsontable/hyperformula/issues/1825)
- Fixed functions such as `MATCH`, `INDEX` and `COUNTIF` throwing an uncaught `Unknown array` error when they read a range that exactly matches the area of an array formula returning an error, for example `=MATCH(2, B1:B3, 0)` next to `=SORT(A1:A3)` whose source contains `#DIV/0!`. They now read the range cell by cell. [#1876](https://github.com/handsontable/hyperformula/pull/1876)
- Fixed array formulas spilling past the `maxRows` and `maxColumns` limits: they now return `#SPILL!` when their result extends beyond the sheet edge. [#1774](https://github.com/handsontable/hyperformula/pull/1774)
- Fixed the `ADDRESS` function adding the sheet separator (`!`) when the `sheetName` argument is an empty argument slot (e.g. `=ADDRESS(2,3,1,FALSE(),)` now returns `R2C3` instead of `!R2C3`), while an explicit `""` still adds it. [#1641](https://github.com/handsontable/hyperformula/issues/1641)
- Fixed `IMSUM`, `IMPRODUCT` and `TEXTJOIN` throwing an uncaught `RangeError` for very large ranges, such as `=IMSUM(A1:D40000)`, which stopped the recalculation; they now return a result or an error value in the cell. [#1901](https://github.com/handsontable/hyperformula/pull/1901)
- Fixed `AVEDEV`, `DEVSQ`, `GCD`, `GEOMEAN`, `HARMEAN`, `LCM`, `MEDIAN`, `NPV`, `SKEW` and `SKEW.P` stopping the engine from building on a range of about 125,000 cells or more. [#1800](https://github.com/handsontable/hyperformula/pull/1800)

## [3.5.0] - 2026-10-09

### Added

- Added support for the new license key format. A proprietary key can now grant a subset of the library: a function your key does not include evaluates to a `#LIC!` error, and the matching parts of the API throw a `LicenseCapabilityMissingError`. `getAvailableFunctions()` and `getFunctionDetails()` describe only the functions your key includes. [#1728](https://github.com/handsontable/hyperformula/pull/1728)

### Changed

- Changed the `VERSION` function to return only the HyperFormula version (e.g. `HyperFormula v3.4.0`), without the license key status. [#1728](https://github.com/handsontable/hyperformula/pull/1728)
- Changed the API methods gated by the license key to throw a `LicenseCapabilityMissingError` when the key is missing or invalid, when a classic key has expired, or when a trial key is past its grace period. The gated methods are the ones that edit cells, rows, columns, and sheets, `copy()`, `cut()`, `paste()`, `undo()`, `redo()`, `batch()`, `suspendEvaluation()`, and the methods that add, change, or remove named expressions. Building an engine with named expressions throws the same error, and the matching `isItPossibleTo*()` methods, `isThereSomethingToUndo()`, and `isThereSomethingToRedo()` return `false`. [#1728](https://github.com/handsontable/hyperformula/pull/1728)
- Changed the `MAXPOOL` and `MEDIANPOOL` functions to accept a stride greater than the window size in a cell, where they returned the `#VALUE!` error before. The windows then skip the rows and columns between them, as `calculateFormula()` already did. [#1718](https://github.com/handsontable/hyperformula/pull/1718)

### Fixed

- Fixed the validation of classic (25-character) license keys depending on the time zone: east of UTC, a key that expired the day before the build was released was still accepted, and west of UTC, the console message printed an expiry date one day too early. [#1728](https://github.com/handsontable/hyperformula/pull/1728)
- Fixed the `AVERAGEIF` function returning a division-by-zero error when the calculated average was `0`. [#1733](https://github.com/handsontable/hyperformula/pull/1733)
- Fixed the localized names of `VSTACK` and `HSTACK` in 14 language packs to match Microsoft Excel. [#1748](https://github.com/handsontable/hyperformula/pull/1748)
- Fixed the `MAXPOOL` and `MEDIANPOOL` functions throwing an uncaught `TypeError` or `RangeError`. They now return the `#VALUE!` error when the window is larger than the range or the range dimensions, reduced by the window size, are not whole multiples of the stride, and the `#NUM!` error when the window size or the stride is not a positive integer. [#1718](https://github.com/handsontable/hyperformula/pull/1718)
- Fixed the `VAR`, `STDEV`, `DEVSQ`, `COVARIANCE.P`, `COVARIANCE.S`, `SLOPE`, `STEYX`, `DVAR` and `DSTDEV` functions, their variants, and the matching `SUBTOTAL` modes losing precision on data with a large mean and a small spread. [#1784](https://github.com/handsontable/hyperformula/pull/1784)
- Fixed a bug where `SLOPE` and `STEYX` returned `#NUM!` or an arbitrary number instead of `#DIV/0!` when all the x values are equal. [#1784](https://github.com/handsontable/hyperformula/pull/1784)
- Fixed a bug where `STEYX` returned `#NUM!` or `0` instead of the standard error for points that lie almost on a line. [#1784](https://github.com/handsontable/hyperformula/pull/1784)
- Fixed a bug where `VAR`, `STDEV`, `DVAR`, `DSTDEV`, `COVARIANCE.P`, `COVARIANCE.S`, `SLOPE`, `STEYX`, their variants, and the matching `SUBTOTAL` modes returned an error or `0` for very large or very small values although the result was within the range of numbers, and `DEVSQ` returned `0` for very small values. [#1784](https://github.com/handsontable/hyperformula/pull/1784)
- Fixed the `MOD` function returning a remainder with the sign of the dividend instead of the sign of the divisor, which made the results differ from Excel and Google Sheets for arguments with opposite signs (e.g. `=MOD(-3, 12)` now returns `9` instead of `-3`). [#1747](https://github.com/handsontable/hyperformula/issues/1747)
- Fixed a bug where moving or pasting a formula with an undefined name to another sheet incorrectly added an empty global named expression. [#1728](https://github.com/handsontable/hyperformula/pull/1728)

## [3.4.0] - 2026-08-10

### Added

- Added the `getAvailableFunctions()` and `getFunctionDetails()` instance methods for retrieving function metadata. [#1692](https://github.com/handsontable/hyperformula/pull/1692)
- Added new functions: VSTACK, HSTACK. [#1698](https://github.com/handsontable/hyperformula/pull/1698)
- Added a new function: `XIRR`. [#1701](https://github.com/handsontable/hyperformula/pull/1701)
- Added the UNIQUE function. [#1708](https://github.com/handsontable/hyperformula/pull/1708)
- Added the SORT function. [#1707](https://github.com/handsontable/hyperformula/pull/1707)
- Added an Indonesian (Bahasa Indonesia) language pack. [#1674](https://github.com/handsontable/hyperformula/pull/1674)
- Added a `stringifyCurrency` config option that lets you plug in a custom currency formatter for the `TEXT` function. [#1145](https://github.com/handsontable/hyperformula/issues/1145)

### Fixed

- Fixed the behavior of `MATCH`, `VLOOKUP`, `HLOOKUP`, and `XLOOKUP` functions when the search range contained empty cells. [#1697](https://github.com/handsontable/hyperformula/pull/1697)
- Fixed the `VLOOKUP`, `HLOOKUP`, and `XLOOKUP` functions to return `0` instead of an empty value when the matched cell in the result range is empty. [#1697](https://github.com/handsontable/hyperformula/pull/1697)
- Fixed the page freezing when entering a long string of digits containing a non-digit character near the end (e.g. `012...789a` or `012...789 123`) into a cell. [#1520](https://github.com/handsontable/hyperformula/issues/1520)

## [3.3.0] - 2026-05-20

### Added

- Added 12 database functions: DCOUNT, DSUM, DAVERAGE, DMAX, DMIN, DGET, DPRODUCT, DCOUNTA, DSTDEV, DSTDEVP, DVAR, DVARP. [#1652](https://github.com/handsontable/hyperformula/pull/1652)
- Added new functions: PERCENTILE, PERCENTILE.INC, PERCENTILE.EXC, QUARTILE, QUARTILE.INC, QUARTILE.EXC. [#1650](https://github.com/handsontable/hyperformula/pull/1650)
- Added `maxPendingLazyTransformations` configuration option to control memory usage by limiting accumulated transformations before cleanup. [#1629](https://github.com/handsontable/hyperformula/issues/1629)
- Added a new function: TEXTJOIN. [#1640](https://github.com/handsontable/hyperformula/pull/1640)
- Added a new function: SEQUENCE. [#1645](https://github.com/handsontable/hyperformula/pull/1645)

### Fixed

- Fixed a memory leak in `LazilyTransformingAstService` where the transformations array grew unboundedly, causing increasing memory usage over time. [#1629](https://github.com/handsontable/hyperformula/issues/1629)
- Fixed a memory leak in `UndoRedo` where `oldData` entries for evicted undo stack entries were never cleaned up, causing increasing memory usage over time. [#1629](https://github.com/handsontable/hyperformula/issues/1629)
- Fixed the IRR function returning `#NUM!` error when the initial investment significantly exceeds the sum of returns. [#1628](https://github.com/handsontable/hyperformula/issues/1628)
- Fixed the ADDRESS function ignoring `defaultValue` when arguments are syntactically empty (e.g., `=ADDRESS(2,3,,FALSE())`). [#1632](https://github.com/handsontable/hyperformula/issues/1632)

## [3.2.0] - 2026-02-19

### Added

- Added a new function: IRR. [#1591](https://github.com/handsontable/hyperformula/issues/1591)
- Added a new function: N. [#1585](https://github.com/handsontable/hyperformula/issues/1585)
- Added a new function: VALUE. [#1592](https://github.com/handsontable/hyperformula/issues/1592)

### Fixed

- Fixed `Error Map maximum size exceeded` error when loading big spreadsheets. [#1602](https://github.com/handsontable/hyperformula/issues/1602)

## [3.1.1] - 2025-12-18

### Fixed

- Fixed an issue where cells were not recalculated after adding, removing and renaming sheets. [#1116](https://github.com/handsontable/hyperformula/issues/1116)
- Fixed an issue where overwriting a non-computed cell caused the `Value of the formula cell is not computed` error. [#1194](https://github.com/handsontable/hyperformula/issues/1194)

## [3.1.0] - 2025-10-14

### Changed

- Renamed the `arraySizeMethod` parameter in the `FunctionMetadata` interface to `sizeOfResultArrayMethod`. The `arraySizeMethod` is deprecated and will be removed in one of the next major releases. [#1401](https://github.com/handsontable/hyperformula/issues/1401)
- Renamed the `arrayFunction` parameter in the `FunctionMetadata` interface to `enableArrayArithmeticForArguments`. The `arrayFunction` is deprecated and will be removed in one of the next major releases. [#1401](https://github.com/handsontable/hyperformula/issues/1401)

### Fixed

- Fixed an issue where the `OFFSET` function was ignoring the sheet reference in the provided address. [#1477](https://github.com/handsontable/hyperformula/issues/1477)

## [3.0.1] - 2025-08-11

### Fixed

- Fixed `Edge does not exist` error when a named expression is used twice in the same formula. [#1102](https://github.com/handsontable/hyperformula/issues/1102)
- Fixed typos in the built-in functions guide. [#1517](https://github.com/handsontable/hyperformula/issues/1517)
- Fixed an issue where named expressions added on engine initialization were not updated on changes. [#1501](https://github.com/handsontable/hyperformula/issues/1501)

## [3.0.0] - 2025-01-14

### Added

- Added a new function: XLOOKUP. [#1458](https://github.com/handsontable/hyperformula/issues/1458)

### Changed

- **Breaking change**: Changed ES module build to use `mjs` files and `exports` property in `package.json` to make importing language files possible in Node environment. [#1344](https://github.com/handsontable/hyperformula/issues/1344)
- **Breaking change**: Changed the default value of the `precisionRounding` configuration option to `10`. [#1300](https://github.com/handsontable/hyperformula/issues/1300)
- Make methods `simpleCellAddressToString` and `simpleCellRangeToString` more logical and easier to use. [#1151](https://github.com/handsontable/hyperformula/issues/1151)

### Removed

- **Breaking change**: Removed the `binarySearchThreshold` configuration option. [#1439](https://github.com/handsontable/hyperformula/issues/1439)

## [2.7.1] - 2024-07-18

### Fixed

- Fixed an issue where adding or removing columns with `DenseStrategy` for address mapping resulted in the `Cannot read properties of undefined (reading 'splice')` error. [#1406](https://github.com/handsontable/hyperformula/issues/1406)

## [2.7.0] - 2024-04-10

### Added

- Added method `getNamedExpressionsFromFormula` to extract named expressions from formulas. [#1365](https://github.com/handsontable/hyperformula/issues/1365)
- Added `context` config option for passing data to custom functions. [#1396](https://github.com/handsontable/hyperformula/issues/1396)

## [2.6.2] - 2024-02-15

### Changed

- Removed `unorm` dependency. [#1370](https://github.com/handsontable/hyperformula/issues/1370)

## [2.6.1] - 2023-12-27

### Fixed

- Fixed an issue where operating on ranges of incompatible sizes resulted in a runtime exception. [#1267](https://github.com/handsontable/hyperformula/issues/1267)
- Fixed an issue where the `simpleCellAddressFromString()` method was crashing when called with a non-ASCII character in an unquoted sheet name. [#1312](https://github.com/handsontable/hyperformula/issues/1312)
- Fixed an issue where adding a row to a very large spreadsheet resulted in the `Maximum call stack size exceeded` error. [#1332](https://github.com/handsontable/hyperformula/issues/1332)
- Fixed an issue where using a column-range reference to an empty sheet as a function argument resulted in the `Incorrect array size` error. [#1147](https://github.com/handsontable/hyperformula/issues/1147)
- Fixed an issue where the SUBSTITUTE function wasn't working correctly with regex special characters. [#1289](https://github.com/handsontable/hyperformula/issues/1289)
- Fixed a typo in the JSDoc comment of the `HyperFormula` class. [#1323](https://github.com/handsontable/hyperformula/issues/1323)

## [2.6.0] - 2023-09-19

### Added

- Exported the `EmptyValue` symbol as a public API. This allows custom functions to handle empty cell
  values. [#1232](https://github.com/handsontable/hyperformula/issues/1265)

### Changed

- Improved the efficiency of the default date/time parsing
  methods. [#876](https://github.com/handsontable/hyperformula/issues/876)
- Improved the efficiency of the operations on the dependency
  graph. [#876](https://github.com/handsontable/hyperformula/issues/876)

### Fixed

- Fixed a bug where neighboring exported changes of an array formula were
  missing. [#1291](https://github.com/handsontable/hyperformula/issues/1291)
- Fixed a typo in the source code of the `MatrixPlugin`. [#1306](https://github.com/handsontable/hyperformula/issues/1306)

## [2.5.0] - 2023-05-29

### Added

- Added a new function: ADDRESS. [#1221](https://github.com/handsontable/hyperformula/issues/1221)
- Added a new function: HYPERLINK. [#1215](https://github.com/handsontable/hyperformula/issues/1215)
- Added a new function: IFS. [#1157](https://github.com/handsontable/hyperformula/issues/1157)

### Changed

- Optimized the `updateConfig()` method to rebuild HyperFormula only when the new configuration is different from the
  old one. [#1251](https://github.com/handsontable/hyperformula/issues/1251)

### Fixed

- Fixed the SEARCH function to be case-insensitive regardless of HyperFormula's
  configuration. [#1225](https://github.com/handsontable/hyperformula/issues/1225)

## [2.4.0] - 2023-04-24

### Added

- Exported the `CellError` class as a public API. [#1232](https://github.com/handsontable/hyperformula/issues/1232)
- Exported the `SimpleRangeValue` class as a public
  API. [#1178](https://github.com/handsontable/hyperformula/issues/1178)

### Fixed

- Fixed an `EmptyCellVertex` data integrity issue between the `AddressMapping` and `DependencyGraph`
  objects. [#1188](https://github.com/handsontable/hyperformula/issues/1188)
- Fixed a build issue with M1- and M2-chip MacBooks. [#1166](https://github.com/handsontable/hyperformula/issues/1166)
- Fixed an issue where the order of items returned by `removeColumns()` depended on the address mapping
  policy. [#1205](https://github.com/handsontable/hyperformula/issues/1205)

## [2.3.1] - 2023-03-03

### Fixed

- Fixed an issue where expression names were not allowed to start with a cell
  reference. [#1058](https://github.com/handsontable/hyperformula/issues/1058)
- Fixed an issue where expression names were allowed to start with R1C1-notation references. For better compatibility
  with other spreadsheet software, strings such as `R4C5`, `RC1000`, `R1C` or `RC` can't be used in expression names
  anymore. [#1058](https://github.com/handsontable/hyperformula/issues/1058)
- Fixed an issue where using reversed ranges with absolute addressing could cause the `Incorrect array size`
  error. [#1106](https://github.com/handsontable/hyperformula/issues/1106)
- Fixed an issue where removing a sheet (`removeSheet()`) without clearing it
  (`clearSheet()`) could cause an error. [#1121](https://github.com/handsontable/hyperformula/issues/1121)

## [2.3.0] - 2022-12-22

### Added

- Exported the `ArraySize` class as a public API. [#843](https://github.com/handsontable/hyperformula/issues/843)
- Renamed an internal interface from `ArgumentTypes` to `FunctionArgumentType`, and exported it as a public
  API. [#1108](https://github.com/handsontable/hyperformula/pull/1108)
- Exported `ImplementedFunctions` and `FunctionMetadata` as public
  APIs. [#1108](https://github.com/handsontable/hyperformula/pull/1108)

## [2.2.0] - 2022-11-17

### Added

- Added an American English (`enUS`) language pack. It's a convenience alias: it contains the same translations as the
  existing British English (`enGB`) language pack. [#1025](https://github.com/handsontable/hyperformula/issues/1025)

### Fixed

- Fixed functions VLOOKUP and HLOOKUP to handle duplicates in the way specified by
  the [OpenDocument](https://docs.oasis-open.org/office/OpenDocument/v1.3/os/part4-formula/OpenDocument-v1.3-os-part4-formula.html#HLOOKUP)
  standard. [#1072](https://github.com/handsontable/hyperformula/issues/1072)
- Fixed the MATCH function to handle descending ranges in the way specified by
  the [OpenDocument](https://docs.oasis-open.org/office/OpenDocument/v1.3/os/part4-formula/OpenDocument-v1.3-os-part4-formula.html#MATCH)
  standard. [#1063](https://github.com/handsontable/hyperformula/issues/1063)

## [2.1.0] - 2022-09-08

### Added

- Added two new functions: MAXIFS and MINIFS. [#1049](https://github.com/handsontable/hyperformula/issues/1049)

### Changed

- Changed the rounding strategy of the default time-parsing function to be independent of the `timeFormats`
  configuration option. Now, time values are always rounded to the nearest millisecond (0.001 s).
  [#953](https://github.com/handsontable/hyperformula/issues/953)

### Fixed

- Fixed a rounding issue that caused the TEXT function to incorrectly convert dates and times to
  strings. [#1043](https://github.com/handsontable/hyperformula/issues/1043)
- Fixed an issue where functions SUMIF, SUMIFS, COUNTIF, COUNTIFS, and AVERAGEIF incorrectly handled complex numeric
  values. [#951](https://github.com/handsontable/hyperformula/issues/951)

### Removed

- Removed all polyfills from the CommonJS build and the ES modules build. In the UMD build, kept only the polyfills
  required by the [supported browsers](https://hyperformula.handsontable.com/docs/guide/supported-browsers.html).
  [#1011](https://github.com/handsontable/hyperformula/issues/1011)

## [2.0.1] - 2022-06-14

### Changed

- Changed the following npm scripts (used internally): `docs`, `docs:api`,
  `docs:dev`, `docs:build`, `coverage`, `typings:check`. [#977](https://github.com/handsontable/hyperformula/issues/977)

### Fixed

- Fixed an issue where it was impossible to add a custom function with no
  `parameters`. [#968](https://github.com/handsontable/hyperformula/issues/968)

## [2.0.0] - 2022-04-14

For more information on this release, see:

- [Release notes](https://hyperformula.handsontable.com/docs/guide/release-notes.html)
- [Blog post](https://handsontable.com/blog/articles/2022/04/whats-new-in-hyperformula-2.0.0)
- [Migration guide](https://hyperformula.handsontable.com/docs/guide/migration-from-1.x-to-2.0.html)

### Added

- Added support for reversed ranges. [#834](https://github.com/handsontable/hyperformula/issues/834)
- Added a new configuration option, `ignoreWhiteSpace`, which allows for parsing formulas that contain whitespace
  characters of any kind. [#898](https://github.com/handsontable/hyperformula/issues/898)

### Changed

- **Breaking change**: Removed the `gpu.js` dependency and its use, to speed up the installation
  time. [#812](https://github.com/handsontable/hyperformula/issues/812)
- **Breaking change**: Removed the deprecated `gpujs` and `gpuMode`
  configuration options. [#812](https://github.com/handsontable/hyperformula/issues/812)

### Fixed

- Fixed an issue where the RATE function didn't converge for some
  inputs. [#905](https://github.com/handsontable/hyperformula/issues/905)

## [1.3.1] - 2022-01-11

### Fixed

- Fixed an issue where warnings about deprecated configuration options were getting
  duplicated. [#882](https://github.com/handsontable/hyperformula/issues/882)

## [1.3.0] - 2021-10-20

### Added

- Added a new static property: `defaultConfig`. [#822](https://github.com/handsontable/hyperformula/issues/822)
- The `getFillRangeData()` method can now use one sheet for its source and another sheet for its
  target. [#836](https://github.com/handsontable/hyperformula/issues/836)

### Fixed

- Fixed the handling of Unicode characters and non-letter characters in the
  `PROPER` function. [#811](https://github.com/handsontable/hyperformula/issues/811)
- Fixed unnecessary warnings caused by deprecated configuration
  options. [#830](https://github.com/handsontable/hyperformula/issues/830)
- Fixed the `SUMPRODUCT` function. [#810](https://github.com/handsontable/hyperformula/issues/810)

## [1.2.0] - 2021-09-23

### Changed

- Removed `gpu.js` from optional dependencies and marked config options `gpujs`
  and `gpuMode` as deprecated.

## [1.1.0] - 2021-08-12

### Added

- Added support for the array arithmetic mode in the `calculateFormula()`
  method. [#782](https://github.com/handsontable/hyperformula/issues/782)
- Added a new `CellType` returned by `getCellType`: `CellType.ARRAYFORMULA`. It's assigned to the top-left corner of an
  array, and is recognized by the
  `isCellPartOfArray()` and `doesCellHaveFormula()`
  methods. [#781](https://github.com/handsontable/hyperformula/issues/781)

### Changed

- Deprecated the `binarySearchThreshold` configuration option, as every search of sorted data always uses binary
  search. [#791](https://github.com/handsontable/hyperformula/issues/791)

### Fixed

- Fixed an issue with searching sorted data. [#787](https://github.com/handsontable/hyperformula/issues/787)
- Fixed the `destroy` method to properly destroy HyperFormula
  instances. [#788](https://github.com/handsontable/hyperformula/issues/788)

## [1.0.0] - 2021-07-15

### Added

- Added support for array arithmetic. [#628](https://github.com/handsontable/hyperformula/issues/628)
- Added performance improvements for array handling. [#629](https://github.com/handsontable/hyperformula/issues/629)
- Added ARRAYFORMULA function. [#630](https://github.com/handsontable/hyperformula/issues/630)
- Added FILTER function. [#668](https://github.com/handsontable/hyperformula/issues/668)
- Added ARRAY_CONSTRAIN function. [#661](https://github.com/handsontable/hyperformula/issues/661)
- Added casting to scalars from non-range arrays. [#663](https://github.com/handsontable/hyperformula/issues/663)
- Added support for range interpolation. [#665](https://github.com/handsontable/hyperformula/issues/665)
- Added parsing of arrays in formulas (together with respective config options for separators).
  [#671](https://github.com/handsontable/hyperformula/issues/671)
- Added support for vectorization of scalar functions. [#673](https://github.com/handsontable/hyperformula/issues/673)
- Added support for time in JS `Date()` objects on the
  input. [#648](https://github.com/handsontable/hyperformula/issues/648)
- Added validation of API argument types for simple
  types. [#654](https://github.com/handsontable/hyperformula/issues/654)
- Added named expression handling to engine factories. [#680](https://github.com/handsontable/hyperformula/issues/680)
- Added `getAllNamedExpressionsSerialized` method. [#680](https://github.com/handsontable/hyperformula/issues/680)
- Added parsing of arrays in formulas (together with respective config options for separators).
  [#671](https://github.com/handsontable/hyperformula/issues/671)
- Added utility function for filling ranges with source from other
  range. [#678](https://github.com/handsontable/hyperformula/issues/678)
- Added pretty print for detailedCellError. [#712](https://github.com/handsontable/hyperformula/issues/712)
- Added `simpleCellRangeFromString` and `simpleCellRangeToString`
  helpers. [#720](https://github.com/handsontable/hyperformula/issues/720)
- Added `CellError` to exports. [#736](https://github.com/handsontable/hyperformula/issues/736)
- Added mapping policies to the exports: `AlwaysDense`, `AlwaysSparse`,
  `DenseSparseChooseBasedOnThreshold`. [#747](https://github.com/handsontable/hyperformula/issues/747)
- Added `#SPILL!` error type. [#708](https://github.com/handsontable/hyperformula/issues/708)
- Added large tests for CRUD interactions. [#755](https://github.com/handsontable/hyperformula/issues/755)
- Added support for array arithmetic in plugins. [#766](https://github.com/handsontable/hyperformula/issues/766)
- Added a flag to `getFillRangeData` to support different types of
  offsetting. [#767](https://github.com/handsontable/hyperformula/issues/767)

### Changed

- **Breaking change**: Changed API of many sheet-related methods to take sheetId instead of sheetName as an
  argument. [#645](https://github.com/handsontable/hyperformula/issues/645)
- **Breaking change**: Removed support for matrix formulas (`{=FORMULA}`)
  notation. Engine now supports formulas returning array of values (instead of only scalars).
  [#652](https://github.com/handsontable/hyperformula/issues/652)
- **Breaking change**: Removed numeric matrix detection along with matrixDetection and matrixDetectionThreshold config
  options. [#669](https://github.com/handsontable/hyperformula/issues/669)
- **Breaking change**: Changed API of the following methods to take
  `SimpleCellRange` type argument: `copy`, `cut`, `getCellDependents`,
  `getCellPrecedents`, `getFillRangeData`, `getRangeFormulas`,
  `getRangeSerialized`, `getRangeValues`, `isItPossibleToMoveCells`,
  `isItPossibleToSetCellContents`, `moveCells`. [#687](https://github.com/handsontable/hyperformula/issues/687)
- **Breaking change**: Changed the AGPLv3 license to GPLv3.
- **Breaking change**: Removed the free non-commercial license.
- **Breaking change**: Changed behaviour of `setCellContents` so that it is possible to override space occupied by
  spilled array. [#708](https://github.com/handsontable/hyperformula/issues/708)
- **Breaking change**: Changed behaviour of `addRows/removeRows` so that it is possible to add/remove rows across
  spilled array without changing array size. [#708](https://github.com/handsontable/hyperformula/issues/708)
- **Breaking change**: Changed behaviour of `addColumns/removeColumns` so that it is possible to add/remove columns
  across spilled array without changing array size. [#732](https://github.com/handsontable/hyperformula/issues/732)
- **Breaking change**: Changed config options [#747](https://github.com/handsontable/hyperformula/issues/747):

| before                | after                |
|-----------------------|----------------------|
| matrixColumnSeparator | arrayColumnSeparator |
| matrixRowSeparator    | arrayRowSeparator    |

- **Breaking change**: Changed CellType.MATRIX to
  CellType.ARRAY [#747](https://github.com/handsontable/hyperformula/issues/747)
- **Breaking change**: Changed API methods [#747](https://github.com/handsontable/hyperformula/issues/747):

| before             | after             |
|--------------------|-------------------|
| matrixMapping      | arrrayMapping     |
| isCellPartOfMatrix | isCellPartOfArray |

- **Breaking change**: Changed Exceptions [#747](https://github.com/handsontable/hyperformula/issues/747):

| before                       | after                       |
|------------------------------|-----------------------------|
| SourceLocationHasMatrixError | SourceLocationHasArrayError |
| TargetLocationHasMatrixError | TargetLocationHasArrayError |

- Changed SWITCH function, so it takes array as its first argument.
- Changed TRANSPOSE function, so it works with data of any
  type. [#708](https://github.com/handsontable/hyperformula/issues/708)
- Changed the way how we include `gpu.js` making it even more
  optional [#753](https://github.com/handsontable/hyperformula/issues/753)

### Fixed

- Fixed an issue with arrays and cruds. [#651](https://github.com/handsontable/hyperformula/issues/651)
- Fixed handling of arrays for ROWS/COLUMNS functions. [#677](https://github.com/handsontable/hyperformula/issues/677)
- Fixed an issue with nested named expressions. [#679](https://github.com/handsontable/hyperformula/issues/679)
- Fixed an issue with matrixDetection + number parsing. [#686](https://github.com/handsontable/hyperformula/issues/686)
- Fixed an issue with NOW and TODAY functions. [#709](https://github.com/handsontable/hyperformula/issues/709)
- Fixed an issue with MIN/MAX function caches. [#711](https://github.com/handsontable/hyperformula/issues/711)
- Fixed an issue with caching and order of evaluation. [#735](https://github.com/handsontable/hyperformula/issues/735)

## [0.6.2] - 2021-05-26

### Changed

- Modified a private field in one of the classes to ensure broader compatibility with older TypeScript
  versions. [#681](https://github.com/handsontable/hyperformula/issues/681)

## [0.6.1] - 2021-05-24

### Changed

- Remove redundant `'assert'` dependency from the code. [#672](https://github.com/handsontable/hyperformula/issues/672)

### Fixed

- Fixed library support for IE11. The `unorm` package is added to the
  dependencies. [#675](https://github.com/handsontable/hyperformula/issues/675)

## [0.6.0] - 2021-04-27

### Added

- Added two new fired events, for suspending and resuming
  execution. [#637](https://github.com/handsontable/hyperformula/issues/637)
- Added listing in scopes to `listNamedExpressions`
  method. [#638](https://github.com/handsontable/hyperformula/issues/638)

### Changed

- **Breaking change**: Moved `GPU.js` from `dependencies` to `devDependencies`
  and `optionalDependencies`. [#642](https://github.com/handsontable/hyperformula/issues/642)

### Fixed

- Fixed issues with scoped named
  expression. [#646](https://github.com/handsontable/hyperformula/issues/646) [#641](https://github.com/handsontable/hyperformula/issues/641)
- Fixed an issue with losing formating info about DateTime
  numbers. [#626](https://github.com/handsontable/hyperformula/issues/626)

## [0.5.0] - 2021-04-15

### Added

- Added support for row and column reordering. [#343](https://github.com/handsontable/hyperformula/issues/343)
- Added type inferrence for subtypes for number. [#313](https://github.com/handsontable/hyperformula/issues/313)
- Added parsing of number literals containing '%' or currency symbol (default
  '$'). [#590](https://github.com/handsontable/hyperformula/issues/590)
- Added ability to fallback to plain CPU implementation for functions that uses
  GPU.js [#355](https://github.com/handsontable/hyperformula/issues/355)

### Changed

- **Breaking change**: A change to the type of value returned via serialization
  methods. [#617](https://github.com/handsontable/hyperformula/issues/617)
- An input value should be preserved through serialization more
  precisely. [#617](https://github.com/handsontable/hyperformula/issues/617)
- GPU.js constructor needs to be provided directly to engine
  configuration. [#355](https://github.com/handsontable/hyperformula/issues/355)
- A deprecated config option vlookupThreshold has been
  removed. [#620](https://github.com/handsontable/hyperformula/issues/620)

### Fixed

- Fixed minor issue. [#631](https://github.com/handsontable/hyperformula/issues/631)
- Fixed a bug with serialization of some addresses after
  CRUDs. [#587](https://github.com/handsontable/hyperformula/issues/587)
- Fixed a bug with MEDIAN function implementation. [#601](https://github.com/handsontable/hyperformula/issues/601)
- Fixed a bug with copy-paste operation that could cause out of scope
  references [#591](https://github.com/handsontable/hyperformula/issues/591)
- Fixed a bug with date parsing. [#614](https://github.com/handsontable/hyperformula/issues/614)
- Fixed a bug where accent/case sensitivity was ignored for
  LOOKUPs. [#621](https://github.com/handsontable/hyperformula/issues/621)
- Fixed a bug with handling of no time format/no date format
  scenarios. [#616](https://github.com/handsontable/hyperformula/issues/616)

## [0.4.0] - 2020-12-17

### Added

- Added 50 mathematical functions: ROMAN, ARABIC, FACT, FACTDOUBLE, COMBIN, COMBINA, GCD, LCM, MROUND, MULTINOMIAL,
  QUOTIENT, RANDBETWEEN, SERIESSUM, SIGN, SQRTPI, SUMX2MY2, SUMX2PY2, SUMXMY2, CEILING.MATH, FLOOR.MATH, FLOOR,
  CEILING.PRECISE, FLOOR.PRECISE, ISO.CEILING, COMPLEX, IMABS, IMAGINARY, IMARGUMENT, IMCONJUGATE, IMCOS, IMCOSH, IMCOT,
  IMCSC, IMCSCH, IMDIV, IMEXP, IMLN, IMLOG10, IMLOG2, IMPOWER, IMPRODUCT, IMREAL, IMSEC, IMSECH, IMSIN, IMSINH, IMSQRT,
  IMSUB, IMSUM,
  IMTAN. [#537](https://github.com/handsontable/hyperformula/issues/537) [#582](https://github.com/handsontable/hyperformula/issues/582) [#281](https://github.com/handsontable/hyperformula/issues/281) [#581](https://github.com/handsontable/hyperformula/issues/581)
- Added 106 statistical functions: EXPON.DIST, EXPONDIST, FISHER, FISHERINV, GAMMA, GAMMA.DIST, GAMMADIST, GAMMALN,
  GAMMALN.PRECISE, GAMMA.INV, GAMMAINV, GAUSS, BETA.DIST, BETADIST, BETA.INV, BETAINV, BINOM.DIST, BINOMDIST, BINOM.INV,
  BESSELI, BESSELJ, BESSELK, BESSELY, CHISQ.DIST, CHISQ.DIST.RT, CHISQ.INV, CHISQ.INV.RT, CHIDIST, CHIINV, F.DIST,
  F.DIST.RT, F.INV, F.INV.RT, FDIST, FINV, WEIBULL, WEIBULL.DIST, HYPGEOMDIST, HYPGEOM.DIST, T.DIST, T.DIST.2T,
  T.DIST.RT, T.INV, T.INV.2T, TDIST, TINV, LOGNORM.DIST, LOGNORMDIST, LOGNORM.INV, LOGINV, NORM.DIST, NORMDIST,
  NORM.S.DIST, NORMSDIST, NORM.INV, NORMINV, NORM.S.INV, NORMSINV, PHI, NEGBINOM.DIST, NEGBINOMDIST, POISSON,
  POISSON.DIST, LARGE, SMALL, AVEDEV, CONFIDENCE, CONFIDENCE.NORM, CONFIDENCE.T, DEVSQ, GEOMEAN, HARMEAN, CRITBINOM,
  COVAR, COVARIANCE.P, COVARIANCE.S, PEARSON, RSQ, STANDARDIZE, Z.TEST, ZTEST, F.TEST, FTEST, STEYX, SLOPE, CHITEST,
  CHISQ.TEST, T.TEST, TTEST, SKEW.P, SKEW, WEIBULLDIST, VARS, TINV2T, TDISTRT, TDIST2T, STDEVS, FINVRT, FDISTRT,
  CHIDISTRT, CHIINVRT, COVARIANCEP, COVARIANCES, LOGNORMINV, POISSONDIST,
  SKEWP. [#152](https://github.com/handsontable/hyperformula/issues/152) [#154](https://github.com/handsontable/hyperformula/issues/154) [#160](https://github.com/handsontable/hyperformula/issues/160)
- Added function aliases mechanism. [#569](https://github.com/handsontable/hyperformula/issues/569)
- Added support for scientific notation. [#579](https://github.com/handsontable/hyperformula/issues/579)
- Added support for complex numbers. [#281](https://github.com/handsontable/hyperformula/issues/281)

### Changed

- A **breaking change**: CEILING function implementation to be consistent with existing
  implementations. [#582](https://github.com/handsontable/hyperformula/issues/582)

### Fixed

- Fixed a problem with dependencies not collected for specific
  functions. [#550](https://github.com/handsontable/hyperformula/issues/550) [#549](https://github.com/handsontable/hyperformula/issues/549)
- Fixed a minor problem with dependencies under nested
  parenthesis. [#549](https://github.com/handsontable/hyperformula/issues/549) [#558](https://github.com/handsontable/hyperformula/issues/558)
- Fixed a problem with HLOOKUP/VLOOKUP getting stuck in binary
  search. [#559](https://github.com/handsontable/hyperformula/issues/559) [#562](https://github.com/handsontable/hyperformula/issues/562)
- Fixed a problem with the logic of dependency
  resolving. [#561](https://github.com/handsontable/hyperformula/issues/561) [#563](https://github.com/handsontable/hyperformula/issues/563)
- Fixed a minor bug with ATAN2 function. [#581](https://github.com/handsontable/hyperformula/issues/581)

## [0.3.0] - 2020-10-22

### Added

- Added 9 text functions EXACT, LOWER, UPPER, MID, T, SUBSTITUTE, REPLACE, UNICODE,
  UNICHAR. [#159](https://github.com/handsontable/hyperformula/issues/159)
- Added 5 datetime functions: INTERVAL, NETWORKDAYS, NETWORKDAYS.INTL, WORKDAY,
  WORKDAY.INTL. [#153](https://github.com/handsontable/hyperformula/issues/153)
- Added 3 information functions HLOOKUP, ROW, COLUMN. [#520](https://github.com/handsontable/hyperformula/issues/520)
- Added 5 financial functions FVSCHEDULE, NPV, MIRR, PDURATION,
  XNPV. [#542](https://github.com/handsontable/hyperformula/issues/542)
- Added 12 statistical functions VAR.P, VAR.S, VARA, VARPA, STDEV.P, STDEV.S, STDEVA, STDEVPA, VARP, VAR, STDEVP,
  STDEV. [#536](https://github.com/handsontable/hyperformula/issues/536)
- Added 2 mathematical functions SUBTOTAL, PRODUCT. [#536](https://github.com/handsontable/hyperformula/issues/536)
- Added 15 operator functions HF.ADD, HF.CONCAT, HF.DIVIDE, HF.EQ, HF.GT, HF.GTE, HF.LT, HF.LTE, HF.MINUS, HF.MULTIPLY,
  HF.NE, HF.POW, HF.UMINUS, HF.UNARY_PERCENT, HF.UPLUS. [#543](https://github.com/handsontable/hyperformula/issues/543)

### Fixed

- Fixed multiple issues with VLOOKUP
  function. [#526](https://github.com/handsontable/hyperformula/issues/526) [#528](https://github.com/handsontable/hyperformula/issues/528)
- Fixed MATCH and INDEX functions compatiblity. [#520](https://github.com/handsontable/hyperformula/issues/520)
- Fixed issue with config update that does not preserve named
  expressions. [#527](https://github.com/handsontable/hyperformula/issues/527)
- Fixed minor issue with arithmetic operations error
  messages. [#532](https://github.com/handsontable/hyperformula/issues/532)

## [0.2.0] - 2020-09-22

### Added

- Added 9 text functions LEN, TRIM, PROPER, CLEAN, REPT, RIGHT, LEFT, SEARCH,
  FIND. [#221](https://github.com/handsontable/hyperformula/issues/221)
- Added helper methods for keeping track of cell/range dependencies:
  `getCellPrecedents` and `getCellDependents`. [#441](https://github.com/handsontable/hyperformula/issues/441)
- Added 22 financial functions FV, PMT, PPMT, IPMT, CUMIPMT, CUMPRINC, DB, DDB, DOLLARDE, DOLLARFR, EFFECT, ISPMT,
  NOMINAL, NPER, RATE, PV, RRI, SLN, SYD, TBILLEQ, TBILLPRICE,
  TBILLYIELD. [#494](https://github.com/handsontable/hyperformula/issues/494)
- Added FORMULATEXT function. [#422](https://github.com/handsontable/hyperformula/issues/422)
- Added 8 information functions ISERR, ISNA, ISREF, NA, SHEET, SHEETS, ISBINARY,
  ISFORMULA. [#481](https://github.com/handsontable/hyperformula/issues/481)
- Added 15 date functions: WEEKDAY, DATEVALUE, HOUR, MINUTE, SECOND, TIME, TIMEVALUE, NOW, TODAY, EDATE, WEEKNUM,
  ISOWEEKNUM, DATEDIF, DAYS360, YEARFRAC. [#483](https://github.com/handsontable/hyperformula/issues/483)
- Added 13 trigonometry functions: SEC, CSC, SINH, COSH, TANH, COTH, SECH, CSCH, ACOT, ASINH, ACOSH, ATANH,
  ACOTH. [#485](https://github.com/handsontable/hyperformula/issues/485)
- Added 6 engineering functions: OCT2BIN, OCT2DEC, OCT2HEX, HEX2BIN, HEX2OCT,
  HEX2DEC. [#497](https://github.com/handsontable/hyperformula/issues/497)
- Added a configuration option to evaluate reference to an empty cells as a
  zero. [#476](https://github.com/handsontable/hyperformula/issues/476)
- Added new error type: missing licence. [#306](https://github.com/handsontable/hyperformula/issues/306)
- Added detailed error messages for error values. [#506](https://github.com/handsontable/hyperformula/issues/506)
- Added ability to handle more characters in quoted sheet
  names. [#509](https://github.com/handsontable/hyperformula/issues/509)
- Added support for escaping apostrophe character in quoted sheet
  names. [#64](https://github.com/handsontable/hyperformula/issues/64)

### Changed

- Operation `moveCells` creating cyclic dependencies does not cause losing original
  formula. [#479](https://github.com/handsontable/hyperformula/issues/479)
- Simplified adding new function modules, reworked (simplified) implementations of existing
  modules. [#480](https://github.com/handsontable/hyperformula/issues/480)

### Fixed

- Fixed hardcoding of languages in i18n tests. [#471](https://github.com/handsontable/hyperformula/issues/471)
- Fixed many compilation warnings based on LGTM
  analysis. [#473](https://github.com/handsontable/hyperformula/issues/473)
- Fixed `moveCells` behaviour when moving part of a
  range. [#479](https://github.com/handsontable/hyperformula/issues/479)
- Fixed `moveColumns`/`moveRows` inconsistent behaviour. [#479](https://github.com/handsontable/hyperformula/issues/479)
- Fixed undo of `moveColumns`/`moveRows` operations. [#479](https://github.com/handsontable/hyperformula/issues/479)
- Fixed name-collision issue in translations. [#486](https://github.com/handsontable/hyperformula/issues/486)
- Fixed bug in concatenation + `nullValue`. [#495](https://github.com/handsontable/hyperformula/issues/495)
- Fixed bug when undoing irreversible operation. [#502](https://github.com/handsontable/hyperformula/issues/502)
- Fixed minor issue with CHAR function logic. [#510](https://github.com/handsontable/hyperformula/issues/510)
- Fixed `simpleCellAddressToString` behaviour when converting quoted sheet
  names. [#514](https://github.com/handsontable/hyperformula/issues/514)
- Fixed issues with numeric aggregation functions. [#515](https://github.com/handsontable/hyperformula/issues/515)

## [0.1.3] - 2020-07-21

### Fixed

- Fixed a bug in coercion of empty string to boolean
  value. [#453](https://github.com/handsontable/hyperformula/issues/453)

## [0.1.2] - 2020-07-13

### Fixed

- Fixed a bug in topological ordering module. [#442](https://github.com/handsontable/hyperformula/issues/442)

## [0.1.1] - 2020-07-01

### Fixed

- Fixed a typo in a config option from `useRegularExpresssions` to
  `useRegularExpressions`. [#437](https://github.com/handsontable/hyperformula/issues/437)

## [0.1.0] - 2020-06-25

### Added

- Core functionality of the engine;
- Support for data types: String, Error, Number, Date, Time, DateTime, Duration, Distinct Logical;
- Support for logical operators: =, <>, >, <, >=, <=;
- Support for arithmetic operators: +, -, \*, /, %;
- Support for text operator: &;
- CRUD operations:
  - modifying the value of a single cell,
  - adding/deleting row/column,
  - reading the value or formula from the selected cell,
  - moving a cell or a block of cells,
  - deleting a subset of rows or columns,
  - recalculating and refreshing of a worksheet,
  - batching CRUD operations,
  - support for wildcards and regex inside criterion functions like SUMIF, COUNTIF,
  - named expressions support,
  - support for cut, copy, paste,
  - undo/redo support;
- Following functions: ABS(), ACOS(), AND(), ASIN(), ATAN(), ATAN2(), AVERAGE(), AVERAGEA(), AVERAGEIF(), BASE(),
  BIN2DEC(), BIN2HEX()BIN2OCT(), BITAND(), BITLSHIFT(), BITOR(), BITRSHIFT(), BITXOR(), CEILING(), CHAR(), CHOOSE(),
  CODE(), COLUMNS(), CONCATENATE(), CORREL(), COS(), COT(), COUNT(), COUNTA(), COUNTBLANK(), COUNTIF(), COUNTIFS(),
  COUNTUNIQUE(), DATE(), DAY(), DAYS(), DEC2BIN(), DEC2HEX(), DEC2OCT(), DECIMAL(), DEGREES(), DELTA(), E(), EOMONTH(),
  ERF(), ERFC(), EVEN(), EXP(), FALSE(), IF(), IFERROR(), IFNA(), INDEX(), INT(), ISBLANK(), ISERROR(), ISEVEN(),
  ISLOGICAL(), ISNONTEXT(), ISNUMBER(), ISODD(), ISTEXT(), LN(), LOG(), LOG10(), MATCH(), MAX(), MAXA(), MAXPOOL(),
  MEDIAN(), MEDIANPOOL(), MIN(), MINA(), MMULT(), MOD(), MONTH(), NOT(), ODD(), OFFSET(), OR(), PI(), POWER(), RADIANS()
  , RAND(), ROUND(), ROUNDDOWN(), ROUNDUP(), ROWS(), SIN(), SPLIT(), SQRT(), SUM(), SUMIF(), SUMIFS(), SUMPRODUCT(),
  SUMSQ(), SWITCH(), TAN(), TEXT(), TRANSPOSE(), TRUE(), TRUNC(), VLOOKUP(), XOR(), YEAR();
- Support for volatile functions;
- Cultures supports - can be configured according to the application need;
- Custom functions support;
- Set http://docs.oasis-open.org/office/v1.2/OpenDocument-v1.2-part2.html as a standard to follow;
- Error handling:
  - Division by zero: #DIV/0!,
  - Unknown function name: #NAME?,
  - Wrong type of argument in a function or wrong type of operator: #VALUE!,
  - Invalid numeric values: #NUM!,
  - No value available: #N/A,
  - Cyclic dependency: #CYCLE!,
  - Wrong address reference: #REF;
- Built-in function translation support for 16 languages: English, Czech, Danish, Dutch, Finnish, French, German,
  Hungarian, Italian, Norwegian, Polish, Portuguese, Russian, Spanish, Swedish, Turkish.
