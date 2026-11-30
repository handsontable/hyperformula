/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {ArrayFormulaVertex, CellVertex, ScalarFormulaVertex, ParsingErrorVertex, ValueCellVertex} from './DependencyGraph'
import {FormulaVertex} from './DependencyGraph/FormulaVertex'
import {ErrorMessage} from './error-message'
import {
  EmptyValue,
  getFormatOfExtendedNumber,
  getTypeOfExtendedNumber,
  InterpreterValue,
  isExtendedNumber,
  NumberType,
} from './interpreter/InterpreterValue'
import {SimpleRangeValue} from './SimpleRangeValue'
import {Maybe} from './Maybe'
import {CellAddress} from './parser'
import {AddressWithSheet} from './parser/Address'

/**
 * Possible errors returned by our interpreter.
 */
export enum ErrorType {
  /** Division by zero. */
  DIV_BY_ZERO = 'DIV_BY_ZERO',

  /** Unknown function name. */
  NAME = 'NAME',
  VALUE = 'VALUE',
  NUM = 'NUM',
  NA = 'NA',

  /** Cyclic dependency. */
  CYCLE = 'CYCLE',

  /** Wrong address reference. */
  REF = 'REF',

  /** Array spill error. */
  SPILL = 'SPILL',

  /** Calculation error, e.g. an empty array result. */
  CALC = 'CALC',

  /** Invalid/missing licence error. */
  LIC = 'LIC',

  /** Generic error */
  ERROR = 'ERROR'
}

export type TranslatableErrorType = Exclude<ErrorType, ErrorType.LIC>

export enum CellType {
  FORMULA = 'FORMULA',
  VALUE = 'VALUE',
  ARRAY = 'ARRAY',
  EMPTY = 'EMPTY',
  ARRAYFORMULA = 'ARRAYFORMULA',
}

export const getCellType = (vertex: Maybe<CellVertex>, address: SimpleCellAddress): CellType => {
  if (vertex instanceof ArrayFormulaVertex) {
    if (vertex.isLeftCorner(address)) {
      return CellType.ARRAYFORMULA
    } else {
      return CellType.ARRAY
    }
  }
  if (vertex instanceof ScalarFormulaVertex || vertex instanceof ParsingErrorVertex) {
    return CellType.FORMULA
  }
  if (vertex instanceof ValueCellVertex) {
    return CellType.VALUE
  }

  return CellType.EMPTY
}

export enum CellValueNoNumber {
  EMPTY = 'EMPTY',
  NUMBER = 'NUMBER',
  STRING = 'STRING',
  BOOLEAN = 'BOOLEAN',
  ERROR = 'ERROR',
}

export enum CellValueJustNumber {
  NUMBER = 'NUMBER'
}

export type CellValueType = CellValueNoNumber | CellValueJustNumber
export const CellValueType = {...CellValueNoNumber, ...CellValueJustNumber}

export type CellValueDetailedType = CellValueNoNumber | NumberType
export const CellValueDetailedType = {...CellValueNoNumber, ...NumberType}

export const CellValueTypeOrd = (arg: CellValueType): number => {
  switch (arg) {
    case CellValueType.EMPTY:
      return 0
    case CellValueType.NUMBER:
      return 1
    case CellValueType.STRING:
      return 2
    case CellValueType.BOOLEAN:
      return 3
    case CellValueType.ERROR:
      return 4
  }
  throw new Error('Cell value not computed')
}

export const getCellValueType = (cellValue: InterpreterValue): CellValueType => {
  if (cellValue === EmptyValue) {
    return CellValueType.EMPTY
  }

  if (cellValue instanceof CellError || cellValue instanceof SimpleRangeValue) {
    return CellValueType.ERROR
  }

  if (typeof cellValue === 'string') {
    return CellValueType.STRING
  } else if (isExtendedNumber(cellValue)) {
    return CellValueType.NUMBER
  } else if (typeof cellValue === 'boolean') {
    return CellValueType.BOOLEAN
  }

  throw new Error('Cell value not computed')
}

export const getCellValueDetailedType = (cellValue: InterpreterValue): CellValueDetailedType => {
  if (isExtendedNumber(cellValue)) {
    return getTypeOfExtendedNumber(cellValue)
  } else {
    return getCellValueType(cellValue) as CellValueDetailedType
  }
}

export const getCellValueFormat = (cellValue: InterpreterValue): string | undefined => {
  if (isExtendedNumber(cellValue)) {
    return getFormatOfExtendedNumber(cellValue)
  } else {
    return undefined
  }
}

/**
 * The propagated copy of each error, made once. Every read of a cell that holds an error goes through
 * `asPropagated`, and the evaluator reports a cell as changed when its new value is a different
 * object, so a fresh copy per read would report an unchanged error as a change. A `WeakMap` rather
 * than a field keeps the error's own properties, which equality checks compare, unchanged.
 */
const propagatedCopies = new WeakMap<CellError, CellError>()

/** The origin-locked copy of each error, made once, for the same reason as `propagatedCopies`. */
const originLockedCopies = new WeakMap<CellError, CellError>()

export class CellError {
  constructor(
    public readonly type: ErrorType,
    public readonly message?: string,
    public readonly root?: FormulaVertex,
    public readonly originFunction?: string,
    public readonly argumentIndex?: number,
    /** @internal */
    public readonly propagated: boolean = false,
    /** @internal */
    public readonly originAddress?: SimpleCellAddress,
    /** @internal */
    public readonly originAddressVersion?: number,
    /** @internal */
    public readonly originLocked: boolean = false,
  ) {
  }

  /**
   * Names the function or operator that produced this error.
   *
   * First occurrence wins, so an outer function that merely received the error back does not
   * claim it: `=SUM(SQRT(-1))` keeps `SQRT`. Two kinds of error never acquire an origin they did
   * not already have:
   * - a propagated error, one read out of another cell rather than produced here;
   * - an origin-locked error, one written into the formula itself (see {@link asOriginLocked}), so
   *   `=SUM(#N/A)`, `=#DIV/0!+1` and `=SUM(#REF!)` left by a removed column keep the origin they
   *   were built with, such as `literal` or `removed reference`, instead of naming `SUM` or `+`.
   *
   * @param {string} functionName - the function or operator helper that produced the error
   *
   * @internal
   */
  public withOrigin(functionName: string): CellError {
    if (this.propagated || this.originLocked || this.originFunction !== undefined) {
      return this
    }
    return new CellError(this.type, this.message, this.root, functionName, this.argumentIndex, this.propagated, this.originAddress, this.originAddressVersion, this.originLocked)
  }

  /**
   * Records which argument of the origin function was rejected. First occurrence wins, and a
   * propagated error never acquires one: the reading function's own argument slot is not the
   * offending argument.
   *
   * Also a no-op once `originFunction` is set, even for a non-propagated error: a nested call's
   * own error (e.g. `SQRT(-1)` inside `=DATE(1,1,SQRT(-1))`) stamps its origin before the outer
   * call's coercion loop ever sees it, and that loop's own argument slot is not the one that
   * actually produced the error — attaching an index here would pair someone else's origin with
   * this call's argument position, which is incoherent.
   *
   * @param {number} index - zero-based index of the offending argument
   *
   * @internal
   */
  public withArgumentIndex(index: number): CellError {
    if (this.propagated || this.originFunction !== undefined || this.argumentIndex !== undefined) {
      return this
    }
    return new CellError(this.type, this.message, this.root, this.originFunction, index, this.propagated, this.originAddress, this.originAddressVersion, this.originLocked)
  }

  /**
   * Marks this error as having all the origin it will ever have, so `withOrigin` leaves it alone.
   *
   * The interpreter applies it to the error an `ERROR` or `ERROR_WITH_RAW_INPUT` node evaluates
   * to: an error value typed into the formula, the `#REF!` a reference turns into once its row or
   * column is removed, or the error the parser puts in place of a reference it cannot resolve or
   * one beyond the sheet size limits. A reference to a removed sheet stays a reference and is not
   * such a node. No function or operator produced such an error, so the first one
   * that receives it must not claim it. Unlike `asPropagated`, it leaves the root vertex to be
   * attached as usual, so the error is still reported at the cell whose formula contains it.
   *
   * @internal
   */
  public asOriginLocked(): CellError {
    if (this.originLocked) {
      return this
    }
    let copy = originLockedCopies.get(this)
    if (copy === undefined) {
      copy = new CellError(this.type, this.message, this.root, this.originFunction, this.argumentIndex, this.propagated, this.originAddress, this.originAddressVersion, true)
      originLockedCopies.set(this, copy)
    }
    return copy
  }

  /**
   * Marks this error as read from another cell rather than produced by the current evaluation.
   *
   * This is what stops a cell from adopting an error it only read: `wrapperForRootVertex` in
   * `Interpreter.ts` does not attach the evaluating cell as the root of a propagated error, so the
   * reported address stays the one where the error actually appeared.
   *
   * @internal
   */
  public asPropagated(): CellError {
    if (this.propagated) {
      return this
    }
    let copy = propagatedCopies.get(this)
    if (copy === undefined) {
      copy = new CellError(this.type, this.message, this.root, this.originFunction, this.argumentIndex, true, this.originAddress, this.originAddressVersion, this.originLocked)
      propagatedCopies.set(this, copy)
    }
    return copy
  }

  /**
   * Records the address an otherwise rootless error appeared at, and the moment it was recorded.
   *
   * For vertices that hold a static error rather than computing one (a parse error, or an error
   * value the user typed), there is no `FormulaVertex` to serve as a lazily-resolved `root`, so
   * the address has to be recorded on the value itself. A recorded address is a snapshot and does
   * go stale: the cell that read it caches this instance, and a later row or column change that
   * merely shifts that cell does not recompute it. The `version` is what makes the snapshot
   * repairable — it names the point in `LazilyTransformingAstService`'s history the address was
   * true at, so `Exporter` can replay the intervening transformations over it and report where the
   * origin sits now. See {@link LazilyTransformingAstService.applyTransformationsToAddress}.
   *
   * @param {SimpleCellAddress} address - the address the error was read from
   * @param {number} version - the transformation version that address was current at
   *
   * @internal
   */
  public withOriginAddress(address: SimpleCellAddress, version: number): CellError {
    if (this.originAddress !== undefined) {
      return this
    }
    return new CellError(this.type, this.message, this.root, this.originFunction, this.argumentIndex, this.propagated, address, version, this.originLocked)
  }

  /**
   * Replaces the recorded origin address with the same origin expressed at a later transformation
   * version. Used before old transformations are discarded, so that a cached copy of a static
   * error can still be moved by the transformations that follow.
   *
   * @param {SimpleCellAddress} address - the origin address as it is at `version`
   * @param {number} version - the transformation version that address is current at
   * @internal
   */
  public withRebasedOriginAddress(address: SimpleCellAddress, version: number): CellError {
    return new CellError(this.type, this.message, this.root, this.originFunction, this.argumentIndex, this.propagated, address, version, this.originLocked)
  }

  /**
   * Returns a CellError with a given message.
   * @param {string} detailedMessage - message to be displayed
   */
  public static parsingError(detailedMessage?: string): CellError {
    return new CellError(ErrorType.ERROR, `${ErrorMessage.ParseError}${detailedMessage ? ' ' + detailedMessage : ''}`)
  }

  public attachRootVertex(vertex: FormulaVertex): CellError {
    if (this.root === undefined) {
      return new CellError(this.type, this.message, vertex, this.originFunction, this.argumentIndex, this.propagated, this.originAddress, this.originAddressVersion, this.originLocked)
    } else {
      return this
    }
  }
}

export interface SimpleRowAddress {
  row: number,
  sheet: number,
}

export const simpleRowAddress = (sheet: number, row: number): SimpleRowAddress => ({sheet, row})

export const invalidSimpleRowAddress = (address: SimpleRowAddress): boolean => (address.row < 0)

export interface SimpleColumnAddress {
  col: number,
  sheet: number,
}

export const simpleColumnAddress = (sheet: number, col: number): SimpleColumnAddress => ({sheet, col})

export const invalidSimpleColumnAddress = (address: SimpleColumnAddress): boolean => (address.col < 0)

export interface SimpleCellAddress {
  col: number,
  row: number,
  sheet: number,
}

export const simpleCellAddress = (sheet: number, col: number, row: number): SimpleCellAddress => ({sheet, col, row})

/**
 * Checks if the column or row id is negative.
 */
export const isColOrRowInvalid = (address: SimpleCellAddress): boolean => (address.col < 0 || address.row < 0)

export const movedSimpleCellAddress = (address: SimpleCellAddress, toSheet: number, toRight: number, toBottom: number): SimpleCellAddress => {
  return simpleCellAddress(toSheet, address.col + toRight, address.row + toBottom)
}

export const addressKey = (address: SimpleCellAddress) => `${address.sheet},${address.row},${address.col}`

/**
 * Checks if the object is a simple cell address.
 */
export function isSimpleCellAddress(obj: unknown): obj is SimpleCellAddress {
  return obj
    && (typeof obj === 'object' || typeof obj === 'function')
    && typeof (obj as SimpleCellAddress)?.sheet === 'number'
    && typeof (obj as SimpleCellAddress)?.col === 'number'
    && typeof (obj as SimpleCellAddress)?.row === 'number'
}

export const absoluteSheetReference = (address: AddressWithSheet, baseAddress: SimpleCellAddress): number => {
  return address.sheet ?? baseAddress.sheet
}

export const equalSimpleCellAddress = (left: SimpleCellAddress, right: SimpleCellAddress) => {
  return left.sheet === right.sheet && left.col === right.col && left.row === right.row
}

export interface SheetCellAddress {
  col: number,
  row: number,
}

export interface CellRange {
  start: CellAddress,
  end: CellAddress,
}
