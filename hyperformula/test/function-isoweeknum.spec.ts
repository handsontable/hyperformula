import {HyperFormula} from '../src'
import {TEST_LICENSE_KEY} from './_setupFiles/testLicenseKey'

describe('ISOWEEKNUM', () => {
  it('returns 1 for a late-December Monday that starts week 1 of the next year', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=ISOWEEKNUM(DATE(2024, 12, 30))', 0)).toBe(1)

    hf.destroy()
  })

  it('returns 1 for 31 December when it falls in week 1 of the next year', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=ISOWEEKNUM(DATE(2024, 12, 31))', 0)).toBe(1)

    hf.destroy()
  })

  it('returns 1 for 29 December when it falls in week 1 of the next year', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=ISOWEEKNUM(DATE(2025, 12, 29))', 0)).toBe(1)

    hf.destroy()
  })

  it('returns 52 for the last Sunday of a year with 52 weeks', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=ISOWEEKNUM(DATE(2024, 12, 29))', 0)).toBe(52)

    hf.destroy()
  })

  it('returns 53 for 31 December of a year with 53 weeks', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=ISOWEEKNUM(DATE(2026, 12, 31))', 0)).toBe(53)

    hf.destroy()
  })

  it('returns 53 for an early-January date in the last week of the previous year', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=ISOWEEKNUM(DATE(2027, 1, 1))', 0)).toBe(53)

    hf.destroy()
  })

  it('returns 52 for an early-January date in week 52 of the previous year', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=ISOWEEKNUM(DATE(2023, 1, 1))', 0)).toBe(52)

    hf.destroy()
  })

  it('returns 1 for 1 January when it falls in week 1', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=ISOWEEKNUM(DATE(2025, 1, 1))', 0)).toBe(1)

    hf.destroy()
  })

  it('returns 1 for a late-December date in week 1 of the next year with leapYear1900', () => {
    const hf = HyperFormula.buildFromArray([[]], {leapYear1900: true, licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=ISOWEEKNUM(DATE(2024, 12, 30))', 0)).toBe(1)

    hf.destroy()
  })
})

describe('WEEKNUM with return type 21', () => {
  it('returns 1 for a late-December date in week 1 of the next year', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=WEEKNUM(DATE(2024, 12, 31), 21)', 0)).toBe(1)

    hf.destroy()
  })

  it('returns 53 for 31 December when it falls in week 53', () => {
    const hf = HyperFormula.buildFromArray([[]], {licenseKey: TEST_LICENSE_KEY})

    expect(hf.calculateFormula('=WEEKNUM(DATE(2020, 12, 31), 21)', 0)).toBe(53)

    hf.destroy()
  })
})
