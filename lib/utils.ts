export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount)
}

const DAY_MS = 24 * 60 * 60 * 1000

// A transaction date is a calendar day stored as midnight UTC (that is what the
// "YYYY-MM-DD" value of <input type="date"> becomes on the server). The day is
// therefore read in UTC, so it does not shift for viewers west of UTC, and then
// compared with the viewer's own calendar day for the relative labels.
export function formatDate(date: Date | string): string {
  const d = new Date(date)
  const today = new Date()

  const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const diffDays = Math.round((todayDay - day) / DAY_MS)

  if (diffDays === 0) return "Today"
  if (diffDays === 1) return "Yesterday"
  if (diffDays > 1 && diffDays < 7) return `${diffDays} days ago`

  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d)
}

export function formatMonth(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
  }).format(date)
}

const MONTH_PARAM = /^\d{4}-(0[1-9]|1[0-2])$/

// True only for a "YYYY-MM" string with a real month number.
export function isValidMonthParam(param: unknown): param is string {
  return typeof param === "string" && MONTH_PARAM.test(param)
}

// First and last instant of a month, in UTC to match how transaction dates are
// stored. A missing or malformed param (it comes straight from the URL) falls
// back to the current month instead of producing an Invalid Date.
export function getMonthRange(monthParam?: string | null): { start: Date; end: Date } {
  let year: number
  let monthIndex: number
  if (isValidMonthParam(monthParam)) {
    const [y, m] = monthParam.split("-").map(Number)
    year = y
    monthIndex = m - 1
  } else {
    const now = new Date()
    year = now.getFullYear()
    monthIndex = now.getMonth()
  }
  const start = new Date(Date.UTC(year, monthIndex, 1))
  const end = new Date(Date.UTC(year, monthIndex + 1, 0, 23, 59, 59, 999))
  return { start, end }
}

// The `year` param of the yearly overview. Only a four-digit year from 2000 to
// next year (UTC) is accepted; anything else falls back to the current UTC year
// instead of producing an Invalid Date.
export function parseYearParam(param: unknown): number {
  const currentYear = new Date().getUTCFullYear()
  if (typeof param !== "string" || !/^\d{4}$/.test(param)) return currentYear
  const year = Number(param)
  return year >= 2000 && year <= currentYear + 1 ? year : currentYear
}

// Quote a text value for a CSV file. Embedded quotes are doubled, and a value
// that a spreadsheet would run as a formula (leading =, +, -, @, tab or CR)
// gets a leading apostrophe so it is kept as text.
export function toCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}
