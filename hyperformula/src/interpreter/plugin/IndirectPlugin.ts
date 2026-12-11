/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {AbsoluteCellRange, AbsoluteColumnRange, AbsoluteRowRange, SimpleCellRange, simpleCellRange} from '../../AbsoluteCellRange'
import {CellError, ErrorType, simpleCellAddress, SimpleCellAddress} from '../../Cell'
import {FormulaVertex} from '../../DependencyGraph/FormulaVertex'
import {ErrorMessage} from '../../error-message'
import {Maybe} from '../../Maybe'
import {ProcedureAst} from '../../parser'
import {
  simpleCellAddressFromString,
  simpleCellRangeFromString,
  simpleColumnRangeFromString,
  simpleRowRangeFromString,
} from '../../parser/addressRepresentationConverters'
import {RANGE_OPERATOR, SHEET_NAME_PATTERN} from '../../parser/parser-consts'
import {SimpleRangeValue} from '../../SimpleRangeValue'
import {EVALUATION_DEFERRED} from '../EvaluationDeferred'
import {InterpreterState} from '../InterpreterState'
import {namedReference} from '../namedReference'
import {InterpreterValue} from '../InterpreterValue'
import {FunctionArgumentType, FunctionPlugin, FunctionPluginTypecheck, ImplementedFunctions} from './FunctionPlugin'

const R1C1_CELL = /^R(\[-?\d+\]|\d+)?C(\[-?\d+\]|\d+)?$/i
const R1C1_ROW = /^R(\[-?\d+\]|\d+)?$/i
const R1C1_COLUMN = /^C(\[-?\d+\]|\d+)?$/i
const SHEET_NAME_PREFIX = new RegExp(`^${SHEET_NAME_PATTERN}`)

/**
 * The text of a reference split at the "!" that ends its sheet name.
 */
interface ReferenceText {
  /** The sheet name without quotes, or undefined if the text names no sheet. */
  sheetName: Maybe<string>,
  /** The reference after the sheet name, without the spaces and line feeds that Excel ignores after the "!". */
  reference: string,
  /** The reference after the sheet name as written: Excel ignores no spaces before whole rows ("Sheet1! 1:2"). */
  writtenReference: string,
}

/**
 * Converts the number after R or C to a 0-based index: an absolute 1-based number, a relative [offset] from the base,
 * or nothing (offset 0).
 */
function r1c1Coordinate(part: string | undefined, base: number): number {
  if (part === undefined) {
    return base
  }
  if (part.startsWith('[')) {
    return base + Number(part.slice(1, -1))
  }
  return Number(part) - 1
}

/**
 * Parses one R1C1 cell: R and C, each followed by a coordinate (see {@link r1c1Coordinate}).
 */
function r1c1CellAddress(text: string, sheet: number, formulaAddress: SimpleCellAddress): Maybe<SimpleCellAddress> {
  const match = R1C1_CELL.exec(text)
  if (match === null) {
    return undefined
  }
  return simpleCellAddress(sheet, r1c1Coordinate(match[2], formulaAddress.col), r1c1Coordinate(match[1], formulaAddress.row))
}

/**
 * Parses one R1C1 whole row (R2) or whole column (C2), matched by the given pattern, to a 0-based index.
 */
function r1c1Index(pattern: RegExp, text: string, base: number): Maybe<number> {
  const match = pattern.exec(text)
  return match === null ? undefined : r1c1Coordinate(match[1], base)
}

/**
 * Parses both corners of a reference with the given parser; a single cell, row or column is both corners.
 * Returns undefined if the reference has more than two corners or the parser rejects one.
 */
function parseCorners<T>(reference: string, parseCorner: (corner: string) => Maybe<T>): Maybe<[T, T]> {
  const corners = reference.split(RANGE_OPERATOR)
  if (corners.length > 2) {
    return undefined
  }
  const start = parseCorner(corners[0])
  const end = parseCorner(corners[corners.length - 1])
  return start === undefined || end === undefined ? undefined : [start, end]
}

/**
 * Returns the range with its corners in order, like Excel: "B2:A1" is A1:B2, "C:B" is B:C. Whole columns and rows stay
 * whole columns and rows; any other range stays a range of cells, so a coordinate that overflowed to Infinity (a row
 * number of 309 digits) exceeds the sheet limits instead of passing for a whole column or row.
 */
function sortedRange(range: SimpleCellRange): AbsoluteCellRange {
  const {start, end} = range
  if (range instanceof AbsoluteColumnRange) {
    return new AbsoluteColumnRange(start.sheet, Math.min(start.col, end.col), Math.max(start.col, end.col))
  }
  if (range instanceof AbsoluteRowRange) {
    return new AbsoluteRowRange(start.sheet, Math.min(start.row, end.row), Math.max(start.row, end.row))
  }
  return new AbsoluteCellRange(
    simpleCellAddress(start.sheet, Math.min(start.col, end.col), Math.min(start.row, end.row)),
    simpleCellAddress(start.sheet, Math.max(start.col, end.col), Math.max(start.row, end.row)),
  )
}

/**
 * Removes trailing spaces and line feeds, as Excel ignores them; any other whitespace makes the text invalid. A loop,
 * not a regex: /[ \n]+$/ takes quadratic time on a long run of spaces followed by another character.
 */
function trimTrailingSpacesAndLineFeeds(text: string): string {
  let end = text.length
  while (end > 0 && (text[end - 1] === ' ' || text[end - 1] === '\n')) {
    end--
  }
  return text.slice(0, end)
}

/**
 * Removes leading spaces and line feeds. Anchored at the start, this regex takes linear time.
 */
function trimLeadingSpacesAndLineFeeds(text: string): string {
  return text.replace(/^[ \n]+/, '')
}

/**
 * Removes the spaces and line feeds around ":" between two cells ("A1 : B2"), as Excel does. Excel keeps them between
 * whole columns or rows ("A: B" is invalid), so the text stays as it is unless `isCell` accepts both corners.
 */
function trimAroundRangeOperator(reference: string, isCell: (corner: string) => boolean): string {
  const corners = reference.split(RANGE_OPERATOR)
  if (corners.length !== 2) {
    return reference
  }
  const start = trimTrailingSpacesAndLineFeeds(corners[0])
  const end = trimLeadingSpacesAndLineFeeds(corners[1])
  return isCell(start) && isCell(end) ? `${start}${RANGE_OPERATOR}${end}` : reference
}

/**
 * Removes the quotes around a sheet name like 'My Sheet', where '' stands for one quote.
 */
function unquoteSheetName(name: string): string {
  if (name.length >= 2 && name.startsWith("'") && name.endsWith("'")) {
    return name.slice(1, -1).replace(/''/g, "'")
  }
  return name
}

/**
 * Splits the text at the "!" after its sheet name, if it starts with one; a name with spaces needs quotes ('My
 * Sheet'!A1). Returns undefined if any other "!" follows, as Excel rejects a sheet name at the end of a range
 * ("Sheet1!A1:Sheet1!B2") or one it cannot read.
 */
function splitAtSheetName(text: string): Maybe<ReferenceText> {
  const prefix = SHEET_NAME_PREFIX.exec(text)
  const writtenReference = prefix === null ? text : text.slice(prefix[0].length)
  if (writtenReference.includes('!')) {
    return undefined
  }
  if (prefix === null) {
    return {sheetName: undefined, reference: writtenReference, writtenReference}
  }
  return {sheetName: unquoteSheetName(prefix[1]), reference: trimLeadingSpacesAndLineFeeds(writtenReference), writtenReference}
}

export class IndirectPlugin extends FunctionPlugin implements FunctionPluginTypecheck<IndirectPlugin> {
  public static implementedFunctions: ImplementedFunctions = {
    'INDIRECT': {
      method: 'indirect',
      parameters: [
        {argumentType: FunctionArgumentType.STRING},
        {argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true, defaultValue: true},
      ],
      // Not volatile: a formula is recomputed through the edges to its selector and to the cell it read. Edits that
      // change what an address points to without changing a cell (structure, sheets) mark it dirty instead.
      isDependentOnSheetStructureChange: true,
      vectorizationForbidden: true,
    },
  }

  /**
   * Corresponds to INDIRECT(ref_text, [a1])
   *
   * Returns the value of the cell, or the range, whose address is given as text. Supports A1 addresses of single
   * cells, of ranges and of whole columns and rows, and names of named expressions that refer to a cell or range.
   * With a1 = FALSE, the text is an R1C1 reference to a cell, a range, or whole columns or rows, or a name. Any of them
   * may start with a sheet name; before a name, it picks the name defined for that sheet, else the workbook's.
   * Trailing spaces and line feeds in the text are ignored, as Excel does, and so are those after the sheet name
   * (except before whole rows) and around the ":" of a range of cells.
   *
   * @param ast
   * @param state
   */
  public indirect(ast: ProcedureAst, state: InterpreterState): InterpreterValue {
    return this.runFunction(ast.args, state, this.metadata('INDIRECT'), (text: string, a1: boolean): InterpreterValue => {
      const referenceText = splitAtSheetName(trimTrailingSpacesAndLineFeeds(text))
      if (referenceText === undefined) {
        return new CellError(ErrorType.REF, ErrorMessage.BadRef)
      }
      const sheet = referenceText.sheetName === undefined
        ? state.formulaAddress.sheet
        : this.dependencyGraph.sheetMapping.getSheetId(referenceText.sheetName)
      if (sheet === undefined) {
        return new CellError(ErrorType.REF, ErrorMessage.BadRef)
      }

      const range = (a1 ? this.a1Reference(referenceText, sheet) : this.r1c1Reference(referenceText, sheet, state.formulaAddress))
        ?? namedReference(this.dependencyGraph, referenceText.reference, sheet)
      return this.readReference(range, state)
    })
  }

  /**
   * Parses an A1 reference on the given sheet to a cell, a range of cells, or whole columns or rows: B2, B2:C3, B:C,
   * 2:3. Returns undefined if the text is not such a reference.
   */
  private a1Reference({reference, writtenReference}: ReferenceText, sheet: number): Maybe<SimpleCellRange> {
    // The text names no sheet any more, so the parsers below never resolve one.
    const resolveSheet = (sheetName: string) => this.dependencyGraph.sheetMapping.getSheetId(sheetName)
    const cells = trimAroundRangeOperator(reference, corner => simpleCellAddressFromString(resolveSheet, corner, sheet) !== undefined)

    const address = simpleCellAddressFromString(resolveSheet, cells, sheet)
    if (address !== undefined) {
      return simpleCellRange(address, address)
    }
    return simpleCellRangeFromString(resolveSheet, cells, sheet)
      ?? simpleColumnRangeFromString(resolveSheet, reference, sheet)
      ?? simpleRowRangeFromString(resolveSheet, writtenReference, sheet)
  }

  /**
   * Reads a reference given by its two corners: a cell if they are the same, otherwise a range. Whole columns and
   * rows have an infinite end row or column, as in {@link AbsoluteColumnRange} and {@link AbsoluteRowRange}.
   * Returns #REF! if there is no reference or it leaves the existing sheets or the sheet limits.
   *
   * If the caller uses the reference, not the values of its cells (see {@link InterpreterState.referenceExpected}),
   * returns it as a range, even for one cell, without reading its cells or recording them as dependencies: the
   * caller does not depend on their values, so a cell that refers back to the formula is no cycle.
   */
  private readReference(range: Maybe<SimpleCellRange>, state: InterpreterState): InterpreterValue {
    if (range === undefined || !this.dependencyGraph.sheetMapping.hasSheetWithId(range.start.sheet)) {
      return new CellError(ErrorType.REF, ErrorMessage.BadRef)
    }
    const normalized = sortedRange(range)
    if (normalized.start.col < 0 || normalized.start.row < 0 || normalized.exceedsSheetSizeLimits(this.config.maxColumns, this.config.maxRows)) {
      return new CellError(ErrorType.REF, ErrorMessage.BadRef)
    }
    if (state.referenceExpected) {
      return SimpleRangeValue.onlyRange(normalized, this.dependencyGraph)
    }
    if (range.start.row === range.end.row && range.start.col === range.end.col) {
      return this.readCell(range.start, state)
    }
    return this.readRange(normalized, state)
  }

  /**
   * Parses an R1C1 reference on the given sheet to a cell, a range of cells, or whole rows or columns: R2C3,
   * R[-1]C[2] (relative to the formula's cell), RC (the formula's own cell), R1C1:R2C2, R2, C[-1]:C2.
   * Returns undefined if the text is not such a reference.
   */
  private r1c1Reference({reference, writtenReference}: ReferenceText, sheet: number, formulaAddress: SimpleCellAddress): Maybe<SimpleCellRange> {
    const cells = parseCorners(
      trimAroundRangeOperator(reference, corner => R1C1_CELL.test(corner)),
      corner => r1c1CellAddress(corner, sheet, formulaAddress),
    )
    if (cells !== undefined) {
      return simpleCellRange(cells[0], cells[1])
    }
    const rows = parseCorners(writtenReference, corner => r1c1Index(R1C1_ROW, corner, formulaAddress.row))
    if (rows !== undefined) {
      return new AbsoluteRowRange(sheet, rows[0], rows[1])
    }
    const columns = parseCorners(reference, corner => r1c1Index(R1C1_COLUMN, corner, formulaAddress.col))
    return columns === undefined ? undefined : new AbsoluteColumnRange(sheet, columns[0], columns[1])
  }

  /**
   * Returns the range as a reference. Its cells are read lazily, when their values or its `range` are first used (SUM,
   * lookups, criteria, an operator, the whole formula), and the range is recorded as a runtime dependency of the
   * evaluated formula only then. Pending cells are requested and the evaluation is deferred. Its size and
   * `rangeWithoutReading`, which functions that use only the reference call (e.g., ROW and ROWS), record nothing.
   */
  private readRange(range: AbsoluteCellRange, state: InterpreterState): SimpleRangeValue {
    const pass = this.interpreter.evaluationPass
    const dependent = state.formulaVertex
    return SimpleRangeValue.onlyRangeWithReadHook(range, this.dependencyGraph, () => {
      if (pass === undefined || dependent === undefined || pass.dependent !== dependent) {
        return
      }
      const pending = pass.pendingVerticesOfRange(pass.recordRangeDependency(range))
      if (pending.length > 0) {
        pending.forEach(vertex => pass.requestPull(vertex))
        throw EVALUATION_DEFERRED
      }
    })
  }

  /**
   * Reads the value of a cell, recording it as a runtime dependency of the evaluated formula.
   * If the cell is a formula that is not current yet in the running pass, requests it and defers the evaluation:
   * the formula is retried once the cell is computed.
   */
  private readCell(address: SimpleCellAddress, state: InterpreterState): InterpreterValue {
    const pass = this.interpreter.evaluationPass

    if (pass === undefined || state.formulaVertex === undefined || pass.dependent !== state.formulaVertex) {
      return this.dependencyGraph.getCellValue(address)
    }

    const vertex = pass.recordDependency(address)

    if (vertex instanceof FormulaVertex) {
      if (pass.isPending(vertex)) {
        pass.requestPull(vertex)
        throw EVALUATION_DEFERRED
      }
      if (!vertex.isComputed()) {
        return new CellError(ErrorType.REF, ErrorMessage.BadRef)
      }
    }

    return this.dependencyGraph.getCellValue(address)
  }
}
