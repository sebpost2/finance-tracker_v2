import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { formatCurrency, formatDate, getMonthRange, isValidMonthParam, parseYearParam, toCsvCell } from "@/lib/utils"

describe("formatCurrency", () => {
  it("formats positive amounts as USD", () => {
    expect(formatCurrency(1234.56)).toBe("$1,234.56")
  })

  it("formats zero correctly", () => {
    expect(formatCurrency(0)).toBe("$0.00")
  })

  it("formats negative amounts", () => {
    expect(formatCurrency(-500)).toBe("-$500.00")
  })
})

// Transaction dates are stored as midnight UTC of the chosen calendar day,
// so the fixtures below are built with Date.UTC.
describe("formatDate — relative dates", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 15, 12, 0, 0)) // viewer's clock: 15 Mar 2026, noon
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("returns 'Today' for today", () => {
    expect(formatDate(new Date(Date.UTC(2026, 2, 15)))).toBe("Today")
  })

  it("returns 'Yesterday' for yesterday", () => {
    expect(formatDate(new Date(Date.UTC(2026, 2, 14)))).toBe("Yesterday")
  })

  it("returns 'X days ago' for recent dates", () => {
    expect(formatDate(new Date(Date.UTC(2026, 2, 12)))).toBe("3 days ago")
    expect(formatDate(new Date(Date.UTC(2026, 2, 9)))).toBe("6 days ago")
  })

  it("returns full date from 7 days ago onwards", () => {
    expect(formatDate(new Date(Date.UTC(2026, 2, 8)))).toBe("Mar 8, 2026")
  })

  it("returns full date for old dates", () => {
    expect(formatDate(new Date(Date.UTC(2020, 0, 1)))).toBe("Jan 1, 2020")
  })

  it("returns full date for future dates", () => {
    expect(formatDate(new Date(Date.UTC(2026, 2, 20)))).toBe("Mar 20, 2026")
  })

  it("accepts ISO strings", () => {
    expect(formatDate("2026-03-14T00:00:00.000Z")).toBe("Yesterday")
  })

  it("keeps the stored day late in the viewer's evening", () => {
    vi.setSystemTime(new Date(2026, 2, 15, 23, 30, 0))
    expect(formatDate(new Date(Date.UTC(2026, 2, 15)))).toBe("Today")
  })
})

describe("isValidMonthParam", () => {
  it("accepts YYYY-MM", () => {
    expect(isValidMonthParam("2026-03")).toBe(true)
    expect(isValidMonthParam("2026-12")).toBe(true)
  })

  it("rejects anything else", () => {
    expect(isValidMonthParam("2026-13")).toBe(false)
    expect(isValidMonthParam("2026-00")).toBe(false)
    expect(isValidMonthParam("2026-3")).toBe(false)
    expect(isValidMonthParam("abc")).toBe(false)
    expect(isValidMonthParam("")).toBe(false)
    expect(isValidMonthParam(null)).toBe(false)
    expect(isValidMonthParam(undefined)).toBe(false)
    expect(isValidMonthParam(["2026-03"])).toBe(false)
  })
})

describe("getMonthRange", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 15, 12, 0, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("returns the correct month for a given param", () => {
    const { start, end } = getMonthRange("2026-03")
    expect(start.toISOString()).toBe("2026-03-01T00:00:00.000Z")
    expect(end.toISOString()).toBe("2026-03-31T23:59:59.999Z")
  })

  it("start is always day 1", () => {
    const { start } = getMonthRange("2026-07")
    expect(start.getUTCDate()).toBe(1)
    expect(start.getUTCMonth()).toBe(6)
  })

  it("ends on the last day of the month, including leap years and December", () => {
    expect(getMonthRange("2024-02").end.toISOString()).toBe("2024-02-29T23:59:59.999Z")
    expect(getMonthRange("2026-02").end.toISOString()).toBe("2026-02-28T23:59:59.999Z")
    expect(getMonthRange("2026-12").end.toISOString()).toBe("2026-12-31T23:59:59.999Z")
  })

  it("defaults to current month when no param", () => {
    const { start, end } = getMonthRange()
    expect(start.toISOString()).toBe("2026-03-01T00:00:00.000Z")
    expect(end.toISOString()).toBe("2026-03-31T23:59:59.999Z")
  })

  it("falls back to current month for malformed params", () => {
    const fallback = getMonthRange()
    for (const bad of ["abc", "2026-13", "2026-00", "2026-3", "", "2026-03-01"]) {
      expect(getMonthRange(bad)).toEqual(fallback)
    }
    expect(getMonthRange(null)).toEqual(fallback)
  })
})

describe("toCsvCell", () => {
  it("wraps values in quotes", () => {
    expect(toCsvCell("Rent")).toBe('"Rent"')
    expect(toCsvCell("a,b")).toBe('"a,b"')
  })

  it("doubles embedded quotes", () => {
    expect(toCsvCell('say "hi"')).toBe('"say ""hi"""')
  })

  it("neutralises values a spreadsheet would run as a formula", () => {
    expect(toCsvCell("=SUM(A1:A9)")).toBe("\"'=SUM(A1:A9)\"")
    expect(toCsvCell("+1")).toBe("\"'+1\"")
    expect(toCsvCell("-1")).toBe("\"'-1\"")
    expect(toCsvCell("@cmd")).toBe("\"'@cmd\"")
  })

  it("leaves those characters alone when they are not leading", () => {
    expect(toCsvCell("a=b")).toBe('"a=b"')
  })
})

describe("parseYearParam", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // 31 Dec 2026 23:30 in Lima is already 2027 in UTC.
    vi.setSystemTime(new Date(Date.UTC(2027, 0, 1, 4, 30)))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("accepts a year from 2000 to next year", () => {
    expect(parseYearParam("2000")).toBe(2000)
    expect(parseYearParam("2026")).toBe(2026)
    expect(parseYearParam("2028")).toBe(2028)
  })

  it("falls back to the current UTC year for a missing, malformed or out-of-range param", () => {
    for (const bad of [undefined, null, "", "abc", "99999", "-1", "1999", "2029", "2026abc", "2026.5", " 2026", ["2026"]]) {
      expect(parseYearParam(bad)).toBe(2027)
    }
  })
})
