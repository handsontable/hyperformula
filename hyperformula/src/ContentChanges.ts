/**
 * @license
 * Copyright (c) Handsoncode sp. z o.o. All rights reserved.
 */

import {addressKey, CellError, SimpleCellAddress} from './Cell'
import {InterpreterValue} from './interpreter/InterpreterValue'
import {SimpleRangeValue} from './SimpleRangeValue'

export interface CellValueChange {
  address: SimpleCellAddress,
  value: InterpreterValue,
  oldValue?: InterpreterValue,
}

export interface ChangeExporter<T> {
  exportChange: (arg: CellValueChange) => T | T[],
}

export type ChangeList = CellValueChange[]

export class ContentChanges {
  private changes: Map<string, CellValueChange> = new Map()

  public static empty() {
    return new ContentChanges()
  }

  public addAll(other: ContentChanges): ContentChanges {
    for (const change of other.changes.values()) {
      this.add(change.address, change)
    }
    return this
  }

  public addChange(newValue: InterpreterValue, address: SimpleCellAddress, oldValue?: InterpreterValue): void {
    this.addInterpreterValue(newValue, address, oldValue)
  }

  public exportChanges<T>(exporter: ChangeExporter<T>): T[] {
    let ret: T[] = []
    this.changes.forEach((e) => {
      const change = exporter.exportChange(e)
      if (Array.isArray(change)) {
        ret = ret.concat(change)
      } else {
        ret.push(change)
      }
    })
    return ret
  }

  public getChanges(): ChangeList {
    return Array.from(this.changes.values())
  }

  public isEmpty(): boolean {
    return this.changes.size === 0
  }

  /**
   * Replaces each error value in the list with the result of `fn`.
   *
   * @param {function} fn - maps an error to the error the change should carry instead
   */
  public mapErrorValues(fn: (error: CellError) => CellError): void {
    for (const change of this.changes.values()) {
      if (change.value instanceof CellError) {
        change.value = fn(change.value)
      }
    }
  }

  private add(address: SimpleCellAddress, change: CellValueChange) {
    const value = change.value
    if (value instanceof SimpleRangeValue) {
      for (const cellAddress of value.effectiveAddressesFromData(address)) {
        this.changes.delete(addressKey(cellAddress))
      }
    }
    this.changes.set(addressKey(address), change)
  }

  private addInterpreterValue(value: InterpreterValue, address: SimpleCellAddress, oldValue?: InterpreterValue) {
    this.add(address, {
      address,
      value,
      oldValue
    })
  }
}
