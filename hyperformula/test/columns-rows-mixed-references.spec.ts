import {HyperFormula} from '../src'
import {SimpleCellAddress, simpleCellAddress} from '../src/Cell'
import {TEST_LICENSE_KEY} from './_setupFiles/testLicenseKey'

const adr = (stringAddress: string, sheet: number = 0): SimpleCellAddress => {
  const result = /^(\$([A-Za-z0-9_]+)\.)?(\$?)([A-Za-z]+)(\$?)([0-9]+)$/.exec(stringAddress)!
  const row = Number(result[6]) - 1
  return simpleCellAddress(sheet, colNumber(result[4]), row)
}

const colNumber = (input: string): number => {
  if (input.length === 1) {
    return input.toUpperCase().charCodeAt(0) - 65
  } else {
    return input.split('').reduce((currentColumn, nextLetter) => {
      return currentColumn * 26 + (nextLetter.toUpperCase().charCodeAt(0) - 64)
    }, 0) - 1
  }
}

describe('COLUMNS and ROWS with mixed absolute and relative references', () => {
  it('COLUMNS handles the reported =COLUMNS($E1:F1) case in F1', () => {
    const hf = HyperFormula.buildFromArray([
      [null, null, null, null, null, '=COLUMNS($E1:F1)'],
    ], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.getCellValue(adr('F1'))).toBe(2)

    hf.destroy()
  })

  it('ROWS handles the symmetric =ROWS(A$5:A6) case in A6', () => {
    const hf = HyperFormula.buildFromArray([
      [],
      [],
      [],
      [],
      [],
      ['=ROWS(A$5:A6)'],
    ], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.getCellValue(adr('A6'))).toBe(2)

    hf.destroy()
  })

  it('COLUMNS resolves mixed, absolute, relative, and reversed cell ranges', () => {
    const hf = HyperFormula.buildFromArray([
      ['=COLUMNS($E1:F1)', '=COLUMNS(E1:$F1)', '=COLUMNS($E1:$F1)', '=COLUMNS(E1:F1)'],
      ['=COLUMNS(F1:$E1)', '=COLUMNS($F1:E1)', '=COLUMNS($F1:$E1)', '=COLUMNS(F1:E1)'],
      ['=COLUMNS($A1:A1)', '=COLUMNS(A1:$A1)', '=COLUMNS($A1:D1)', '=COLUMNS(D1:$A1)'],
    ], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.getCellValue(adr('A1'))).toBe(2)
    expect(hf.getCellValue(adr('B1'))).toBe(2)
    expect(hf.getCellValue(adr('C1'))).toBe(2)
    expect(hf.getCellValue(adr('D1'))).toBe(2)

    expect(hf.getCellValue(adr('A2'))).toBe(2)
    expect(hf.getCellValue(adr('B2'))).toBe(2)
    expect(hf.getCellValue(adr('C2'))).toBe(2)
    expect(hf.getCellValue(adr('D2'))).toBe(2)

    expect(hf.getCellValue(adr('A3'))).toBe(1)
    expect(hf.getCellValue(adr('B3'))).toBe(1)
    expect(hf.getCellValue(adr('C3'))).toBe(4)
    expect(hf.getCellValue(adr('D3'))).toBe(4)

    hf.destroy()
  })

  it('ROWS resolves mixed, absolute, relative, and reversed cell ranges', () => {
    const hf = HyperFormula.buildFromArray([
      ['=ROWS(A$5:A6)', '=ROWS(A5:A$6)', '=ROWS(A$5:A$6)', '=ROWS(A5:A6)'],
      ['=ROWS(A6:A$5)', '=ROWS(A$6:A5)', '=ROWS(A$6:A$5)', '=ROWS(A6:A5)'],
      ['=ROWS(A$1:A1)', '=ROWS(A1:A$1)', '=ROWS(A$1:A4)', '=ROWS(A4:A$1)'],
    ], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.getCellValue(adr('A1'))).toBe(2)
    expect(hf.getCellValue(adr('B1'))).toBe(2)
    expect(hf.getCellValue(adr('C1'))).toBe(2)
    expect(hf.getCellValue(adr('D1'))).toBe(2)

    expect(hf.getCellValue(adr('A2'))).toBe(2)
    expect(hf.getCellValue(adr('B2'))).toBe(2)
    expect(hf.getCellValue(adr('C2'))).toBe(2)
    expect(hf.getCellValue(adr('D2'))).toBe(2)

    expect(hf.getCellValue(adr('A3'))).toBe(1)
    expect(hf.getCellValue(adr('B3'))).toBe(1)
    expect(hf.getCellValue(adr('C3'))).toBe(4)
    expect(hf.getCellValue(adr('D3'))).toBe(4)

    hf.destroy()
  })

  it('COLUMNS and ROWS resolve whole-column and whole-row ranges with mixed references', () => {
    const hf = HyperFormula.buildFromArray([
      [null, null, null, null, null, '=COLUMNS($E:F)'],
      ['=COLUMNS(F:$E)', '=COLUMNS($E:$F)', '=COLUMNS(1:3)', '=ROWS(A:C)'],
      ['=ROWS($1:3)', '=ROWS(3:$1)', '=ROWS($1:$3)'],
    ], {licenseKey: TEST_LICENSE_KEY, maxColumns: 40, maxRows: 100})

    expect(hf.getCellValue(adr('F1'))).toBe(2)
    expect(hf.getCellValue(adr('A2'))).toBe(2)
    expect(hf.getCellValue(adr('B2'))).toBe(2)
    expect(hf.getCellValue(adr('C2'))).toBe(40)
    expect(hf.getCellValue(adr('D2'))).toBe(100)

    expect(hf.getCellValue(adr('A3'))).toBe(3)
    expect(hf.getCellValue(adr('B3'))).toBe(3)
    expect(hf.getCellValue(adr('C3'))).toBe(3)

    hf.destroy()
  })
})
