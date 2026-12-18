import {HyperFormula} from '../src'
import {simpleCellAddress} from '../src/Cell'
import {TEST_LICENSE_KEY} from './_setupFiles/testLicenseKey'

describe('Array literal', () => {
  it('should not change the stored result of a spilled range it starts a row with', () => {
    const hf = HyperFormula.buildFromArray([
      ['=SEQUENCE(2)', 10, '=SUM({A1:A2,B1:B2})', '=SUMPRODUCT(A1:A2,A1:A2)'],
      [null, 20],
    ], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.getCellValue(simpleCellAddress(0, 2, 0))).toBe(33)
    expect(hf.getCellValue(simpleCellAddress(0, 3, 0))).toBe(5)

    hf.destroy()
  })

  it('should not grow the stored result of a spilled range when the literal is recalculated', () => {
    const hf = HyperFormula.buildFromArray([
      ['=SEQUENCE(2)', 10, '=SUM({A1:A2,B1:B2})+RAND()*0', '=SUMPRODUCT(A1:A2,A1:A2)'],
      [null, 20],
    ], {licenseKey: TEST_LICENSE_KEY})

    hf.setCellContents(simpleCellAddress(0, 1, 0), 11)
    hf.setCellContents(simpleCellAddress(0, 1, 0), 10)

    expect(hf.getCellValue(simpleCellAddress(0, 2, 0))).toBe(33)
    expect(hf.getCellValue(simpleCellAddress(0, 3, 0))).toBe(5)

    hf.destroy()
  })
})
