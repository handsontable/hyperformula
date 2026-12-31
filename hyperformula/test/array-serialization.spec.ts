import {HyperFormula} from '../src'
import {simpleCellAddress} from '../src/Cell'
import {TEST_LICENSE_KEY} from './_setupFiles/testLicenseKey'

const config = {licenseKey: TEST_LICENSE_KEY}

describe('Serialization of array formulas', () => {
  it('returns null for a cell filled by a horizontal spill', () => {
    const hf = HyperFormula.buildFromArray([['={1,2}']], config)

    expect(hf.getCellSerialized(simpleCellAddress(0, 1, 0))).toBeNull()
  })

  it('returns null for a cell filled by a vertical spill', () => {
    const hf = HyperFormula.buildFromArray([['={1;2}']], config)

    expect(hf.getCellSerialized(simpleCellAddress(0, 0, 1))).toBeNull()
  })

  it('returns null for a spill cell that holds an error', () => {
    const hf = HyperFormula.buildFromArray([['=ARRAYFORMULA(1/C1:D1)', null, 1, 0]], config)

    expect(hf.getCellSerialized(simpleCellAddress(0, 1, 0))).toBeNull()
  })

  it('returns the formula for the cell that holds the array formula', () => {
    const hf = HyperFormula.buildFromArray([['={1,2}']], config)

    expect(hf.getCellSerialized(simpleCellAddress(0, 0, 0))).toBe('={1,2}')
  })

  it('keeps the value that blocks a spill', () => {
    const hf = HyperFormula.buildFromArray([['={1,2}', 'blocker']], config)

    expect(hf.getSheetSerialized(0)).toEqual([['={1,2}', 'blocker']])
  })

  it('leaves spilled values out of a serialized sheet', () => {
    const hf = HyperFormula.buildFromArray([['={1,2;3,4}', null, 'x']], config)

    expect(hf.getSheetSerialized(0)).toEqual([['={1,2;3,4}', null, 'x']])
  })

  it('leaves spilled values out of a serialized range', () => {
    const hf = HyperFormula.buildFromArray([['={1,2}']], config)

    expect(hf.getRangeSerialized({start: simpleCellAddress(0, 0, 0), end: simpleCellAddress(0, 1, 0)}))
      .toEqual([['={1,2}', null]])
  })

  it('restores a spilled result from the serialized sheets', () => {
    const source = HyperFormula.buildFromArray([['={1,2;3,4}']], config)

    const restored = HyperFormula.buildFromSheets(source.getAllSheetsSerialized(), config)

    expect(restored.getSheetValues(0)).toEqual([[1, 2], [3, 4]])
  })
})

describe('Array formulas after an engine rebuild', () => {
  it('keeps a horizontal spill after rebuildAndRecalculate()', () => {
    const hf = HyperFormula.buildFromArray([['={1,2}', null]], config)

    hf.rebuildAndRecalculate()

    expect(hf.getSheetValues(0)).toEqual([[1, 2]])
  })

  it('keeps a vertical spill after rebuildAndRecalculate()', () => {
    const hf = HyperFormula.buildFromArray([['={1;2}']], config)

    hf.rebuildAndRecalculate()

    expect(hf.getSheetValues(0)).toEqual([[1], [2]])
  })

  it('keeps a spill computed from other cells after updateConfig()', () => {
    const hf = HyperFormula.buildFromArray([[1, 2, 3], ['=ARRAYFORMULA(A1:C1*10)']], config)

    hf.updateConfig({maxRows: 1000})

    expect(hf.getSheetValues(0)).toEqual([[1, 2, 3], [10, 20, 30]])
  })

  it('recalculates a spill when its source changes after a rebuild', () => {
    const hf = HyperFormula.buildFromArray([[1, 2], ['=TRANSPOSE(A1:B1)']], config)
    hf.rebuildAndRecalculate()

    hf.setCellContents(simpleCellAddress(0, 1, 0), 5)

    expect(hf.getCellValue(simpleCellAddress(0, 0, 2))).toBe(5)
  })
})

describe('Filling from a spilled range', () => {
  it('fills the target with the spilled value', () => {
    const hf = HyperFormula.buildFromArray([['={1,2}']], config)
    const spillCell = simpleCellAddress(0, 1, 0)
    const target = simpleCellAddress(0, 1, 3)

    expect(hf.getFillRangeData({start: spillCell, end: spillCell}, {start: target, end: target})).toEqual([[2]])
  })
})
