/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {AbsoluteCellRange, SimpleCellRange} from '../AbsoluteCellRange'
import {ArraySize} from '../ArraySize'
import {ArrayValue, ErroredArray, CellArray, NotComputedArray} from '../ArrayValue'
import {CellError, equalSimpleCellAddress, ErrorType, SimpleCellAddress} from '../Cell'
import {RawCellContent} from '../CellContentParser'
import {ErrorMessage} from '../error-message'
import {EmptyValue, getRawValue, InternalScalarValue, InterpreterValue} from '../interpreter/InterpreterValue'
import {LazilyTransformingAstService} from '../LazilyTransformingAstService'
import {Maybe} from '../Maybe'
import {Ast} from '../parser'
import {ColumnsSpan, RowsSpan} from '../Span'
import {CellVertex} from './CellVertex'
import {RangeVertex} from './RangeVertex'

/**
 * A dependency discovered while evaluating a formula (e.g., the target of INDIRECT), as opposed to one collected
 * from the formula's AST.
 */
export interface RuntimeDependency {
  /**
   * Address of the cell read by the formula, kept current through structural changes while its vertex is in the graph
   * (except for a cell in removed rows or columns, which the formula reads again), or the range it read, whose vertex
   * holds the current range.
   */
  address: SimpleCellAddress | SimpleCellRange,
  /** Vertex that was read: a cell, or the range vertex of a range. The graph has an edge from it to the formula vertex. */
  vertex: CellVertex | RangeVertex,
}

/**
 * Abstract base class for vertices that contain formulas in the dependency graph.
 *
 * Stores formula AST, cell address, and version for lazy transformation support.
 * Has two concrete implementations: {@link ScalarFormulaVertex} for single-cell formulas
 * and {@link ArrayFormulaVertex} for array formulas that span multiple cells.
 */
export abstract class FormulaVertex extends CellVertex {
  /**
   * Dependencies recorded during the last evaluation of the formula. Undefined for formulas that have none.
   */
  public runtimeDependencies?: RuntimeDependency[]

  protected constructor(
    protected formula: Ast,
    protected cellAddress: SimpleCellAddress,
    public version: number
  ) {
    super()
  }

  public get width(): number {
    return 1
  }

  public get height(): number {
    return 1
  }

  static fromAst(formula: Ast, address: SimpleCellAddress, size: ArraySize, version: number) {
    if (size.isScalar()) {
      return new ScalarFormulaVertex(formula, address, version)
    } else {
      return new ArrayFormulaVertex(formula, address, size, version)
    }
  }

  /**
   * Returns formula stored in this vertex
   */
  public getFormula(updatingService: LazilyTransformingAstService): Ast {
    this.ensureRecentData(updatingService)
    return this.formula
  }

  public ensureRecentData(updatingService: LazilyTransformingAstService) {
    if (this.version != updatingService.version()) {
      const [newAst, newAddress, newVersion] = updatingService.applyTransformations(this.formula, this.cellAddress, this.version)
      this.formula = newAst
      this.cellAddress = newAddress
      this.version = newVersion
    }
  }

  /**
   * Returns address of the cell associated with vertex
   */
  public getAddress(updatingService: LazilyTransformingAstService): SimpleCellAddress {
    this.ensureRecentData(updatingService)
    return this.cellAddress
  }

  /**
   * Sets computed cell value stored in this vertex
   */
  public abstract setCellValue(cellValue: InterpreterValue): InterpreterValue

  /**
   * Returns cell value stored in vertex
   */
  public abstract getCellValue(): InterpreterValue

  public abstract valueOrUndef(): Maybe<InterpreterValue>

  public abstract isComputed(): boolean

  /**
   * Points runtime dependencies on oldVertex to newVertex, when a cell vertex is replaced by another one, or a range
   * vertex is merged into an equal one after rows or columns are removed.
   */
  public replaceRuntimeDependencyVertex(oldVertex: CellVertex | RangeVertex, newVertex: CellVertex | RangeVertex): void {
    if (this.runtimeDependencies === undefined) {
      return
    }
    for (const dependency of this.runtimeDependencies) {
      if (dependency.vertex === oldVertex) {
        dependency.vertex = newVertex
      }
    }
  }
}

/**
 * Represents a formula vertex that produces an array result spanning multiple cells.
 *
 * Array formulas are transformed eagerly (unlike scalar formulas) and store their
 * computed values in a {@link CellArray} structure.
 */
export class ArrayFormulaVertex extends FormulaVertex {
  array: CellArray

  constructor(formula: Ast, cellAddress: SimpleCellAddress, size: ArraySize, version: number = 0) {
    super(formula, cellAddress, version)
    if (size.isRef) {
      this.array = new ErroredArray(new CellError(ErrorType.REF, ErrorMessage.NoSpaceForArrayResult), ArraySize.error())
    } else {
      this.array = new NotComputedArray(size)
    }
  }

  get width(): number {
    return this.array.width()
  }

  get height(): number {
    return this.array.height()
  }

  get sheet(): number {
    return this.cellAddress.sheet
  }

  get leftCorner(): SimpleCellAddress {
    return this.cellAddress
  }

  setCellValue(value: InterpreterValue): InterpreterValue {
    if (value instanceof CellError) {
      this.setErrorValue(value)
      return value
    }
    const array = ArrayValue.fromInterpreterValue(value)
    if (array.width() > this.array.width() || array.height() > this.array.height()) {
      // The reserved area is fixed once the formula is evaluated, and spills are not resized on updates.
      const error = new CellError(ErrorType.SPILL, ErrorMessage.NoSpaceForArrayResult)
      this.setErrorValue(error)
      return error
    }
    array.resize(this.array.size)
    this.array = array
    return value
  }

  getCellValue(): InterpreterValue {
    if (this.array instanceof NotComputedArray) {
      throw Error('Array not computed yet.')
    }
    return this.array.simpleRangeValue()
  }

  public valueOrUndef(): Maybe<InterpreterValue> {
    if (this.array instanceof NotComputedArray) {
      return undefined
    }
    return this.array.simpleRangeValue()
  }

  getArrayCellValue(address: SimpleCellAddress): InternalScalarValue {
    const col = address.col - this.cellAddress.col
    const row = address.row - this.cellAddress.row

    try {
      return this.array.get(col, row)
    } catch (e) {
      return new CellError(ErrorType.REF, ErrorMessage.OutsideArrayResult)
    }
  }

  getArrayCellRawValue(address: SimpleCellAddress): Maybe<RawCellContent> {
    const val = this.getArrayCellValue(address)
    if (val instanceof CellError || val === EmptyValue) {
      return undefined
    } else {
      return getRawValue(val)
    }
  }

  setArrayCellValue(address: SimpleCellAddress, value: number): void {
    const col = address.col - this.cellAddress.col
    const row = address.row - this.cellAddress.row
    if (this.array instanceof ArrayValue) {
      this.array.set(col, row, value)
    }
  }

  setNoSpace(): InterpreterValue {
    this.array = new ErroredArray(new CellError(ErrorType.SPILL, ErrorMessage.NoSpaceForArrayResult), ArraySize.error())
    return this.getCellValue()
  }

  getRange(): AbsoluteCellRange {
    return AbsoluteCellRange.spanFrom(this.cellAddress, this.width, this.height)
  }

  getRangeOrUndef(): Maybe<AbsoluteCellRange> {
    return AbsoluteCellRange.spanFromOrUndef(this.cellAddress, this.width, this.height)
  }

  setAddress(address: SimpleCellAddress) {
    this.cellAddress = address
  }

  setFormula(newFormula: Ast) {
    this.formula = newFormula
  }

  spansThroughSheetRows(sheet: number, startRow: number, endRow: number = startRow): boolean {
    return (this.cellAddress.sheet === sheet) &&
      (this.cellAddress.row <= endRow) &&
      (startRow < this.cellAddress.row + this.height)
  }

  spansThroughSheetColumn(sheet: number, col: number, columnEnd: number = col): boolean {
    return (this.cellAddress.sheet === sheet) &&
      (this.cellAddress.col <= columnEnd) &&
      (col < this.cellAddress.col + this.width)
  }

  isComputed() {
    return (!(this.array instanceof NotComputedArray))
  }

  columnsFromArray() {
    return ColumnsSpan.fromNumberOfColumns(this.cellAddress.sheet, this.cellAddress.col, this.width)
  }

  rowsFromArray() {
    return RowsSpan.fromNumberOfRows(this.cellAddress.sheet, this.cellAddress.row, this.height)
  }

  /**
   * No-op as array vertices are transformed eagerly.
   */
  ensureRecentData(_updatingService: LazilyTransformingAstService) {
  }

  isLeftCorner(address: SimpleCellAddress): boolean {
    return equalSimpleCellAddress(this.cellAddress, address)
  }

  /**
   * Replaces every error in the stored result with `transform(error)`, leaving other values as
   * they are.
   */
  public mapStoredErrors(transform: (error: CellError) => CellError): void {
    if (this.array instanceof ErroredArray) {
      this.array = new ErroredArray(transform(this.array.get(0, 0)), this.array.size)
    } else if (this.array instanceof ArrayValue) {
      for (const row of this.array.raw()) {
        for (let col = 0; col < row.length; col++) {
          const value = row[col]
          if (value instanceof CellError) {
            row[col] = transform(value)
          }
        }
      }
    }
  }

  private setErrorValue(error: CellError) {
    this.array = new ErroredArray(error, this.array.size)
  }
}

/**
 * Represents a formula vertex that produces a single scalar value.
 *
 * Unlike {@link ArrayFormulaVertex}, scalar formulas are transformed lazily
 * and cache their computed value for retrieval.
 */
export class ScalarFormulaVertex extends FormulaVertex {
  /** Most recently computed value of this formula. */
  private cachedCellValue?: InterpreterValue

  constructor(
    /** Formula in AST format */
    formula: Ast,
    /** Address which this vertex represents */
    address: SimpleCellAddress,
    version: number,
  ) {
    super(formula, address, version)
  }

  public valueOrUndef(): Maybe<InterpreterValue> {
    return this.cachedCellValue
  }

  /**
   * Sets computed cell value stored in this vertex
   */
  public setCellValue(cellValue: InterpreterValue): InterpreterValue {
    this.cachedCellValue = cellValue
    return this.cachedCellValue
  }

  /**
   * Returns cell value stored in vertex
   */
  public getCellValue(): InterpreterValue {
    if (this.cachedCellValue !== undefined) {
      return this.cachedCellValue
    } else {
      throw Error('Value of the formula cell is not computed.')
    }
  }

  public isComputed() {
    return (this.cachedCellValue !== undefined)
  }
}
