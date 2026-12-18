/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {AbsoluteCellRange, AbsoluteColumnRange, AbsoluteRowRange} from '../AbsoluteCellRange'
import {ErrorType, simpleCellAddress, SimpleCellAddress} from '../Cell'
import {Ast, CellAddress} from '../parser'
import {ColumnAddress} from '../parser/ColumnAddress'
import {RowAddress} from '../parser/RowAddress'
import {Transformer} from './Transformer'

export class MoveCellsTransformer extends Transformer {
  private dependentFormulaTransformer: DependentFormulaTransformer

  constructor(
    public readonly sourceRange: AbsoluteCellRange,
    public readonly toRight: number,
    public readonly toBottom: number,
    public readonly toSheet: number
  ) {
    super()
    this.dependentFormulaTransformer = new DependentFormulaTransformer(sourceRange, toRight, toBottom, toSheet)
  }

  public get sheet(): number {
    return this.sourceRange.sheet
  }

  public isIrreversible() {
    return true
  }

  public transformSingleAst(ast: Ast, address: SimpleCellAddress): [Ast, SimpleCellAddress] {
    if (this.sourceRange.addressInRange(address)) {
      const newAst = this.transformAst(ast, address)
      return [newAst, this.fixNodeAddress(address)]
    } else {
      return this.dependentFormulaTransformer.transformSingleAst(ast, address)
    }
  }

  protected fixNodeAddress(address: SimpleCellAddress): SimpleCellAddress {
    return simpleCellAddress(this.toSheet, address.col + this.toRight, address.row + this.toBottom)
  }

  /**
   * Does nothing: this transformation runs before the graph moves the cells, and `DependencyGraph.moveCells` moves the
   * addresses as it moves each cell.
   */
  protected moveRuntimeDependencyAddresses(): void {
  }

  protected transformCellAddress<T extends CellAddress>(dependencyAddress: T, formulaAddress: SimpleCellAddress): ErrorType.REF | false | T {
    return this.transformAddress(dependencyAddress, formulaAddress)
  }

  protected transformCellRange(start: CellAddress, end: CellAddress, formulaAddress: SimpleCellAddress): [CellAddress, CellAddress] | ErrorType.REF | false {
    return this.transformRange(start, end, formulaAddress)
  }

  protected transformColumnRange(start: ColumnAddress, end: ColumnAddress, formulaAddress: SimpleCellAddress): [ColumnAddress, ColumnAddress] | ErrorType.REF | false {
    return this.transformRange(start, end, formulaAddress)
  }

  protected transformRowRange(start: RowAddress, end: RowAddress, formulaAddress: SimpleCellAddress): [RowAddress, RowAddress] | ErrorType.REF | false {
    return this.transformRange(start, end, formulaAddress)
  }

  private transformAddress<T extends CellAddress | RowAddress | ColumnAddress>(dependencyAddress: T, formulaAddress: SimpleCellAddress): T {
    const sourceRange = this.sourceRange

    if (dependencyAddress instanceof CellAddress) {
      const absoluteDependencyAddress = dependencyAddress.toSimpleCellAddress(formulaAddress)
      if (sourceRange.addressInRange(absoluteDependencyAddress)) { // If dependency is internal, move only absolute dimensions
        return this.toTargetSheetIfNamed(dependencyAddress.shiftAbsoluteDimensions(this.toRight, this.toBottom) as T)
      }
    }

    return this.toSourceSheetIfUnnamed(dependencyAddress.shiftRelativeDimensions(-this.toRight, -this.toBottom) as T)
  }

  /**
   * For a reference to cells that move with the formula: a sheet name in it becomes the target sheet's, as the cells
   * are there now. A reference without a sheet name already means the formula's new sheet.
   */
  private toTargetSheetIfNamed<T extends CellAddress | RowAddress | ColumnAddress>(address: T): T {
    return address.sheet === undefined ? address : address.withSheet(this.toSheet) as T
  }

  /**
   * For a reference to cells that stay: when the formula moves to another sheet, a reference without a sheet name gets
   * the source sheet's name, so that it still reads the same cells.
   */
  private toSourceSheetIfUnnamed<T extends CellAddress | RowAddress | ColumnAddress>(address: T): T {
    return address.sheet === undefined && this.toSheet !== this.sourceRange.sheet ? address.withSheet(this.sourceRange.sheet) as T : address
  }

  private transformRange<T extends CellAddress | RowAddress | ColumnAddress>(start: T, end: T, formulaAddress: SimpleCellAddress): [T, T] {
    const sourceRange = this.sourceRange

    if (start instanceof CellAddress && end instanceof CellAddress) {
      const absoluteStart = start.toSimpleCellAddress(formulaAddress)
      const absoluteEnd = end.toSimpleCellAddress(formulaAddress)

      if (sourceRange.addressInRange(absoluteStart) && sourceRange.addressInRange(absoluteEnd)) {
        return [
          this.toTargetSheetIfNamed(start.shiftAbsoluteDimensions(this.toRight, this.toBottom) as T),
          this.toTargetSheetIfNamed(end.shiftAbsoluteDimensions(this.toRight, this.toBottom) as T)
        ]
      }
    }

    const newStart = start.shiftRelativeDimensions(-this.toRight, -this.toBottom) as T
    const newEnd = end.shiftRelativeDimensions(-this.toRight, -this.toBottom) as T

    if (this.isMovedRowOrColumnRange(start, end, formulaAddress)) {
      return [this.toTargetSheetIfNamed(newStart), this.toTargetSheetIfNamed(newEnd)]
    }

    return [this.toSourceSheetIfUnnamed(newStart), this.toSourceSheetIfUnnamed(newEnd)]
  }

  /**
   * Whether the dependency graph moves a row or column range to the target sheet with the formula: a row range when
   * whole rows that contain it move, a column range when whole columns that contain it move.
   */
  private isMovedRowOrColumnRange(start: CellAddress | RowAddress | ColumnAddress, end: CellAddress | RowAddress | ColumnAddress, formulaAddress: SimpleCellAddress): boolean {
    if (start instanceof CellAddress || end instanceof CellAddress) {
      return false
    }
    return movesWholeRowOrColumn(this.sourceRange, start, formulaAddress) && movesWholeRowOrColumn(this.sourceRange, end, formulaAddress)
  }
}

/**
 * Whether moving the source range moves a whole row or column with it: a row only when whole rows move, a column only
 * when whole columns move.
 */
function movesWholeRowOrColumn(sourceRange: AbsoluteCellRange, address: RowAddress | ColumnAddress, formulaAddress: SimpleCellAddress): boolean {
  if (address instanceof RowAddress) {
    return sourceRange instanceof AbsoluteRowRange && sourceRange.rowInRange(address.toSimpleRowAddress(formulaAddress))
  }
  return sourceRange instanceof AbsoluteColumnRange && sourceRange.columnInRange(address.toSimpleColumnAddress(formulaAddress))
}

export class DependentFormulaTransformer extends Transformer {
  constructor(
    public readonly sourceRange: AbsoluteCellRange,
    public readonly toRight: number,
    public readonly toBottom: number,
    public readonly toSheet: number
  ) {
    super()
  }

  public get sheet(): number {
    return this.sourceRange.sheet
  }

  public isIrreversible() {
    return true
  }

  protected fixNodeAddress(address: SimpleCellAddress): SimpleCellAddress {
    return address
  }

  protected transformCellAddress<T extends CellAddress | RowAddress | ColumnAddress>(dependencyAddress: T, formulaAddress: SimpleCellAddress): T | false {
    if (this.shouldMove(dependencyAddress, formulaAddress)) {
      const moved = dependencyAddress.moved(this.toSheet, this.toRight, this.toBottom) as T
      // A reference without a sheet name means the formula's own sheet: it names the target sheet if the cells left it.
      return moved.sheet === undefined && this.toSheet !== formulaAddress.sheet ? moved.withSheet(this.toSheet) as T : moved
    }
    return false
  }

  protected transformCellRange(start: CellAddress, end: CellAddress, formulaAddress: SimpleCellAddress): [CellAddress, CellAddress] | false {
    return this.transformRange(start, end, formulaAddress)
  }

  protected transformColumnRange(start: ColumnAddress, end: ColumnAddress, formulaAddress: SimpleCellAddress): [ColumnAddress, ColumnAddress] | ErrorType.REF | false {
    return this.transformRange(start, end, formulaAddress)
  }

  protected transformRowRange(start: RowAddress, end: RowAddress, formulaAddress: SimpleCellAddress): [RowAddress, RowAddress] | ErrorType.REF | false {
    return this.transformRange(start, end, formulaAddress)
  }

  private shouldMove(dependencyAddress: CellAddress | RowAddress | ColumnAddress, formulaAddress: SimpleCellAddress): boolean {
    if (dependencyAddress instanceof CellAddress) {
      return this.sourceRange.addressInRange(dependencyAddress.toSimpleCellAddress(formulaAddress))
    }
    return movesWholeRowOrColumn(this.sourceRange, dependencyAddress, formulaAddress)
  }

  private transformRange<T extends CellAddress | RowAddress | ColumnAddress>(start: T, end: T, formulaAddress: SimpleCellAddress): [T, T] | false {
    const newStart = this.transformCellAddress(start, formulaAddress)
    const newEnd = this.transformCellAddress(end, formulaAddress)

    if (newStart && newEnd) {
      return [newStart, newEnd]
    }

    return false
  }
}
