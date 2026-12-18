
import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { calculateWbStats } from "@/lib/wb/calculateStats";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST() {
  try {
    const user = await getAuthUser();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Необходима авторизация" },
        { status: 401 }
      );
    }
    const { data: reports, error } = await supabaseAdmin
      .from("wb_finance_reports")
      .select("id, report_id, date_from, report_data")
      .eq("user_id", user.id)
      .limit(1000);

    if (error) {
      return NextResponse.json(
        { success: false, error: "Не удалось получить сохранённые отчёты", details: error.message },
        { status: 500 }
      );
    }

    let recalculated = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const report of reports ?? []) {
      const data = report.report_data;

      if (!data || typeof data !== "object" || Array.isArray(data)) {
        skipped++;
        continue;
      }

      const reportData = data as Record<string, unknown>;
      const details = reportData.details;

      if (!Array.isArray(details)) {
        skipped++;
        continue;
      }
const validRows = details.filter(
  (rawRow): rawRow is Record<string, unknown> =>
    rawRow !== null &&
    typeof rawRow === "object" &&
    !Array.isArray(rawRow)
);

const stats = calculateWbStats(
  validRows as Parameters<typeof calculateWbStats>[0]
);

      const { error: updateError } = await supabaseAdmin
        .from("wb_finance_reports")
        .update({
          report_data: {
            ...reportData,
            stats,
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", report.id)
        .eq("user_id", user.id);

      if (updateError) {
        errors.push(`Отчёт ${report.report_id}: ${updateError.message}`);
        continue;
      }

      recalculated++;
    }

    return NextResponse.json({
      success: errors.length === 0,
      total: reports?.length ?? 0,
      recalculated,
      skipped,
      errors,
      message: "Пересчёт сохранённых отчётов завершён",
    });
  } catch (error) {
    console.error("WB recalculate error:", error);

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error
          ? error.message
          : "Внутренняя ошибка пересчёта",
      },
      { status: 500 }
    );
  }
}
