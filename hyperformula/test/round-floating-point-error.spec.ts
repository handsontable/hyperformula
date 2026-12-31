import {HyperFormula, RawCellContent} from '../src'
import {ConfigParams} from '../src/ConfigParams'
import {TEST_LICENSE_KEY} from './_setupFiles/testLicenseKey'

/**
 * Returns the values of a row built from the given cells.
 *
 * @param {RawCellContent[]} cells - the content of the row
 * @param {Partial<ConfigParams>} config - the options that differ from the defaults
 */
function calculateRow(cells: RawCellContent[], config: Partial<ConfigParams> = {}) {
  return HyperFormula.buildFromArray([cells], {licenseKey: TEST_LICENSE_KEY, ...config}).getSheetValues(0)[0]
}

describe('ROUND', () => {
  it('rounds a computed half up when the division leaves it slightly too small', () => {
    expect(calculateRow(['=ROUND(21.9/0.2, 0)'])).toEqual([110])
  })

  it('rounds a cell according to the value the cell displays', () => {
    expect(calculateRow(['=21.9/0.2', '=ROUND(A1, 0)'])).toEqual([109.5, 110])
  })

  it('rounds a negative half away from zero', () => {
    expect(calculateRow(['=ROUND(-21.9/0.2, 0)'])).toEqual([-110])
  })

  it('rounds a half at a decimal place that has no exact binary form', () => {
    expect(calculateRow(['=ROUND(1.005, 2)'])).toEqual([1.01])
  })

  it('rounds down a number that is below a half within 15 significant digits', () => {
    expect(calculateRow(['=ROUND(109.499999999999, 0)'])).toEqual([109])
  })

  it('keeps the digits of a large number with a fraction', () => {
    expect(calculateRow(['=ROUND(1234567890123.45, 0)=1234567890123'])).toEqual([true])
  })

  it('keeps every digit of a whole number longer than 15 digits', () => {
    expect(calculateRow(['=ROUND(9007199254740991, 0)-9007199254740000'])).toEqual([991])
  })

  it('rounds to tens with a negative number of places', () => {
    expect(calculateRow(['=ROUND(1095, -1)'])).toEqual([1100])
  })

  it('uses every digit of a whole number longer than 15 digits with a negative number of places', () => {
    expect(calculateRow(['=ROUND(1234567890123449, -2)-1234567890123000', '=ROUND(-1234567890123449, -2)+1234567890123000'])).toEqual([400, -400])
  })

  it('uses the exact floating-point value when smartRounding is disabled', () => {
    expect(calculateRow(['=ROUND(21.9/0.2, 0)'], {smartRounding: false})).toEqual([109])
  })
})

describe('MROUND', () => {
  it('rounds a computed half up when the division leaves it slightly too small', () => {
    expect(calculateRow(['=MROUND(21.9/0.2, 1)'])).toEqual([110])
  })

  it('rounds a negative half away from zero', () => {
    expect(calculateRow(['=MROUND(-21.9/0.2, -1)'])).toEqual([-110])
  })

  it('rounds 6.05 down to a multiple of 0.1', () => {
    expect(calculateRow(['=MROUND(6.05, 0.1)'])).toEqual([6])
  })

  it('uses the exact floating-point value when smartRounding is disabled', () => {
    expect(calculateRow(['=MROUND(21.9/0.2, 1)'], {smartRounding: false})).toEqual([109])
  })
})
