import { prisma } from "./prisma"

export type TrendPeriod = "1w" | "1m" | "6m" | "1y" | "all"

const TREND_PERIODS: readonly TrendPeriod[] = ["1w", "1m", "6m", "1y", "all"]

// The `trend` param of the dashboard. A missing or unknown value gets the range
// the chart shows by default.
export function parseTrendPeriod(param: unknown): TrendPeriod {
  return TREND_PERIODS.find((p) => p === param) ?? "6m"
}

export interface TrendPoint {
  label: string
  income: number
  expenses: number
}

const MONTHS     = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]
const SHORT_DAYS = ["Su","Mo","Tu","We","Th","Fr","Sa"]

// Transaction dates are calendar days stored as midnight UTC (see lib/utils.ts),
// so buckets are built and read in UTC. "Today" is the server's calendar day.
function monthKey(d: Date) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
}

export async function getTrendData(userId: string, period: TrendPeriod): Promise<TrendPoint[]> {
  const now = new Date()
  // Midnight UTC of today + offset days, or a later time on that day.
  const day = (offset: number, h = 0, m = 0, s = 0, ms = 0) =>
    new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offset, h, m, s, ms))

  // ── 1 Week: last 7 days, label = "Mo 12" style ───────────────────────────
  if (period === "1w") {
    const start = day(-6)
    const txns = await prisma.transaction.findMany({
      where: { userId, date: { gte: start } },
      select: { amount: true, type: true, date: true },
    })
    return Array.from({ length: 7 }, (_, i) => {
      const d = day(i - 6)
      const t = txns.filter((t) => {
        const dt = new Date(t.date)
        return dt.getUTCDate() === d.getUTCDate() && dt.getUTCMonth() === d.getUTCMonth() && dt.getUTCFullYear() === d.getUTCFullYear()
      })
      return {
        label: `${SHORT_DAYS[d.getUTCDay()]} ${d.getUTCDate()}`,
        income:   t.filter((t) => t.type === "INCOME").reduce((s, t) => s + t.amount, 0),
        expenses: t.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + t.amount, 0),
      }
    })
  }

  // ── 1 Month: last 4 weeks, label = "Wk 1" style ──────────────────────────
  if (period === "1m") {
    const start = day(-27)
    const txns = await prisma.transaction.findMany({
      where: { userId, date: { gte: start } },
      select: { amount: true, type: true, date: true },
    })
    return Array.from({ length: 4 }, (_, w) => {
      const wStart = day(w * 7 - 27)
      const wEnd   = day(w * 7 - 21, 23, 59, 59, 999)
      const t = txns.filter((t) => {
        const dt = new Date(t.date)
        return dt >= wStart && dt <= wEnd
      })
      return {
        label: `Wk${w + 1}`,
        income:   t.filter((t) => t.type === "INCOME").reduce((s, t) => s + t.amount, 0),
        expenses: t.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + t.amount, 0),
      }
    })
  }

  if (period === "6m") {
    return buildMonthly(userId, new Date(Date.UTC(now.getFullYear(), now.getMonth() - 5, 1)), 6)
  }
  if (period === "1y") {
    return buildMonthly(userId, new Date(Date.UTC(now.getFullYear(), now.getMonth() - 11, 1)), 12)
  }

  // All time
  const first = await prisma.transaction.findFirst({
    where: { userId },
    orderBy: { date: "asc" },
    select: { date: true },
  })
  if (!first) return []
  const firstDate = new Date(first.date)
  const firstMonth = new Date(Date.UTC(firstDate.getUTCFullYear(), firstDate.getUTCMonth(), 1))
  const months = (now.getFullYear() - firstMonth.getUTCFullYear()) * 12 + (now.getMonth() - firstMonth.getUTCMonth()) + 1
  return buildMonthly(userId, firstMonth, months)
}

async function buildMonthly(userId: string, start: Date, count: number): Promise<TrendPoint[]> {
  const txns = await prisma.transaction.findMany({
    where: { userId, date: { gte: start, lte: new Date() } },
    select: { amount: true, type: true, date: true },
  })

  const map = new Map<string, TrendPoint>()
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1))
    const key   = monthKey(d)
    const label = count > 13
      ? `${MONTHS[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`
      : MONTHS[d.getUTCMonth()]
    map.set(key, { label, income: 0, expenses: 0 })
  }
  for (const t of txns) {
    const key   = monthKey(new Date(t.date))
    const entry = map.get(key)
    if (entry) {
      if (t.type === "INCOME") entry.income += t.amount
      else entry.expenses += t.amount
    }
  }
  return [...map.values()]
}
