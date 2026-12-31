
import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { calculateWbStats } from "@/lib/wb/calculateStats";
export const runtime = "nodejs";

export const dynamic = "force-dynamic";

type WbRow = {
  rrDate?: string;
  rr_dt?: string;
  saleDt?: string;
  sale_dt?: string;
  orderDt?: string;
  order_dt?: string;
  [key: string]: unknown;
};

type MonthlyStats = {
  totalSales: number;
  orders: number;
  avgCheck: number;
  profit: number;
  storage: number;
  chart: { name: string; sales: number }[];
    articleStats: {
    name: string;
    salesCount: number;
    returnsCount: number;
    netCount: number;
  }[];
  reportIds: number[];
};

function getMonth(row: WbRow, fallbackDate: string): string {
  const rawDate =
    row.rrDate ??
    row.rr_dt ??
    row.saleDt ??
    row.sale_dt ??
    row.orderDt ??
    row.order_dt ??
    fallbackDate;

  const date = String(rawDate).slice(0, 10);

  return /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date.slice(0, 7)
    : fallbackDate.slice(0, 7);
}


export async function GET() {
  try {
    const user = await getAuthUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "РќРµРѕР±С…РѕРґРёРјР° Р°РІС‚РѕСЂРёР·Р°С†РёСЏ" },
        { status: 401 }
      );
    }

    const { data: reports, error } = await supabaseAdmin
      .from("wb_finance_reports")
      .select(
        "report_id, report_type, date_from, date_to, report_data, status"
      )
      .eq("user_id", user.id)
      .eq("status", "completed")
      .order("date_from", { ascending: true });

    if (error) {
      console.error("WB stats lookup failed:", error.message);

      return NextResponse.json(
        {
          success: false,
          error: "РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ СЃС‚Р°С‚РёСЃС‚РёРєСѓ Wildberries",
        },
        { status: 500 }
      );
    }

 const rowsByMonth = new Map<string, WbRow[]>();
const reportIdsByMonth = new Map<string, Set<number>>();
const accessibleReportIds = new Set<number>();
let reportsWithoutDetails = 0;

    for (const report of reports ?? []) {
      const reportData = report.report_data;

      if (
        !reportData ||
        typeof reportData !== "object" ||
        Array.isArray(reportData)
      ) {
        reportsWithoutDetails++;
        continue;
      }

      const details = (reportData as Record<string, unknown>).details;

      if (!Array.isArray(details)) {
        reportsWithoutDetails++;
        continue;
      }

      for (const rawRow of details) {
        if (!rawRow || typeof rawRow !== "object") continue;

        const row = rawRow as WbRow;
        const month = getMonth(row, report.date_from);

accessibleReportIds.add(Number(report.report_id));

        if (!rowsByMonth.has(month)) {
          rowsByMonth.set(month, []);
          reportIdsByMonth.set(month, new Set<number>());
        }

        rowsByMonth.get(month)!.push(row);
        reportIdsByMonth.get(month)!.add(Number(report.report_id));
      }
    }

    const months: Record<string, MonthlyStats> = {};

    for (const [month, rows] of rowsByMonth.entries()) {
      const stats = calculateWbStats(
        rows as Parameters<typeof calculateWbStats>[0]
      );

      months[month] = {
        ...stats,
        reportIds: [...(reportIdsByMonth.get(month) ?? [])],
      };
    }

    return NextResponse.json({
      success: true,
      reportsFound: accessibleReportIds.size,
      reportsWithoutDetails,
      months,
    });
  } catch (error) {
    console.error("WB stats API failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Р’РЅСѓС‚СЂРµРЅРЅСЏСЏ РѕС€РёР±РєР° Р·Р°РіСЂСѓР·РєРё СЃС‚Р°С‚РёСЃС‚РёРєРё WB",
      },
      { status: 500 }
    );
  }
}
