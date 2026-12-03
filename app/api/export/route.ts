import { NextRequest, NextResponse } from "next/server"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { getMonthRange, isValidMonthParam, toCsvCell } from "@/lib/utils"

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Only a well-formed YYYY-MM reaches the query and the response header below.
  const monthParam = req.nextUrl.searchParams.get("month")
  const month = isValidMonthParam(monthParam) ? monthParam : undefined
  const { start, end } = getMonthRange(month)

  const transactions = await prisma.transaction.findMany({
    where: { userId: session.userId, date: { gte: start, lte: end } },
    include: { category: true },
    orderBy: { date: "desc" },
  })

  const header = "Date,Description,Category,Type,Amount\n"
  const rows = transactions
    .map((t) => {
      const date = new Date(t.date).toISOString().split("T")[0]
      const desc = toCsvCell(t.description)
      const cat = t.category ? toCsvCell(t.category.name) : ""
      const amount = t.type === "EXPENSE" ? -t.amount : t.amount
      return `${date},${desc},${cat},${t.type},${amount.toFixed(2)}`
    })
    .join("\n")

  return new NextResponse(header + rows, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="transactions-${month ?? "current"}.csv"`,
    },
  })
}
