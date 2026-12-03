import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

// A time zone west of UTC, where reading a midnight-UTC date in local time
// moves it back one day.
process.env.TZ = "America/Lima"

const findMany = vi.fn()
vi.mock("@/lib/prisma", () => ({ prisma: { transaction: { findMany: (...args: unknown[]) => findMany(...args) } } }))

import { getTrendData, parseTrendPeriod } from "@/lib/trendData"

describe("getTrendData", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 15, 12, 0, 0)) // Sunday 15 Mar 2026, noon
    findMany.mockResolvedValue([
      { amount: 100, type: "INCOME", date: new Date(Date.UTC(2026, 2, 1)) },
      { amount: 40, type: "EXPENSE", date: new Date(Date.UTC(2026, 1, 28)) },
      { amount: 7, type: "EXPENSE", date: new Date(Date.UTC(2026, 2, 15)) },
    ])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("puts a transaction dated the 1st in that month", async () => {
    const points = await getTrendData("u1", "6m")
    expect(points.map((p) => p.label)).toEqual(["Oct", "Nov", "Dec", "Jan", "Feb", "Mar"])
    expect(points[4]).toEqual({ label: "Feb", income: 0, expenses: 40 })
    expect(points[5]).toEqual({ label: "Mar", income: 100, expenses: 7 })
  })

  it("puts a transaction dated today in today's bucket", async () => {
    const points = await getTrendData("u1", "1w")
    expect(points).toHaveLength(7)
    expect(points[6]).toEqual({ label: "Su 15", income: 0, expenses: 7 })
    expect(points[5].expenses).toBe(0)
  })
})

describe("parseTrendPeriod", () => {
  it("accepts the periods the chart offers", () => {
    for (const p of ["1w", "1m", "6m", "1y", "all"]) {
      expect(parseTrendPeriod(p)).toBe(p)
    }
  })

  it("falls back to 6m for a missing or unknown param", () => {
    for (const bad of [undefined, "", "1d", "ALL", "abc", ["1y"]]) {
      expect(parseTrendPeriod(bad)).toBe("6m")
    }
  })
})
