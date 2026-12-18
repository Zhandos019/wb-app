
import "server-only";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type SubscriptionAccess = {
  allowed: boolean;
  dashboardAllowed: boolean;
  canImport: boolean;
  status: string | null;
  endsAt: string | null;
  monthStart: string | null;
  monthEnd: string | null;
  fullAccess: boolean;
  reason:
    | "active"
    | "limited"
    | "missing"
    | "expired"
    | "lookup_error";
};

type WbRow = {
  rrDate?: string;
  rr_dt?: string;
  saleDt?: string;
  sale_dt?: string;
  orderDt?: string;
  order_dt?: string;
  [key: string]: unknown;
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

function isValidMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

function isMonthInRange(
  month: string,
  monthStart: string | null,
  monthEnd: string | null
): boolean {
  if (!isValidMonth(month) || !monthStart || !monthEnd) {
    return false;
  }

  const firstDay = `${month}-01`;

  const lastDay = new Date(
    Date.UTC(
      Number(month.slice(0, 4)),
      Number(month.slice(5, 7)),
      0
    )
  )
    .toISOString()
    .slice(0, 10);

  return firstDay >= monthStart && lastDay <= monthEnd;
}

export async function getSubscriptionAccess(
  userId: number
): Promise<SubscriptionAccess> {
  const { data: user, error: userError } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (userError || !user) {
    console.error("User role lookup failed:", userError?.message);

    return {
      allowed: false,
      dashboardAllowed: false,
      canImport: false,
      status: null,
      endsAt: null,
      monthStart: null,
      monthEnd: null,
      fullAccess: false,
      reason: "lookup_error",
    };
  }

  if (user.role === "admin") {
    return {
      allowed: true,
      dashboardAllowed: true,
      canImport: true,
      status: "admin",
      endsAt: null,
      monthStart: null,
      monthEnd: null,
      fullAccess: true,
      reason: "active",
    };
  }
  const denied = (
    reason: SubscriptionAccess["reason"],
    status: string | null = null
  ): SubscriptionAccess => ({
    allowed: false,
    dashboardAllowed: false,
    canImport: false,
    status,
    endsAt: null,
    monthStart: null,
    monthEnd: null,
    fullAccess: false,
    reason,
  });

  try {
    const { data, error } = await supabaseAdmin
      .from("subscriptions")
      .select(
        "status, free_month_start, free_month_end, full_access, current_period_end"
      )
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      console.error("Subscription lookup failed:", error.message);
      return denied("lookup_error");
    }

    if (!data) {
      return denied("missing");
    }

    const status = data.status ?? null;
    const monthStart = data.free_month_start ?? null;
    const monthEnd = data.free_month_end ?? null;
    const periodEnd = data.current_period_end ?? null;

    const dashboardAllowed = true;

    // Платный доступ действует только до даты окончания.
    const paidActive =
      status === "active" &&
      data.full_access === true &&
      typeof periodEnd === "string" &&
      new Date(periodEnd).getTime() > Date.now();

    if (paidActive) {
      return {
        allowed: true,
        dashboardAllowed,
        canImport: true,
        status,
        endsAt: periodEnd,
        monthStart,
        monthEnd,
        fullAccess: true,
        reason: "active",
      };
    }

    // Бесплатный доступ к установленному диапазону месяцев.
    const freeActive =
      status === "trialing" &&
      typeof monthStart === "string" &&
      typeof monthEnd === "string" &&
      monthStart.length === 10 &&
      monthEnd.length === 10 &&
      monthStart <= monthEnd;

    if (freeActive) {
      return {
        allowed: true,
        dashboardAllowed,
        canImport: true,
        status,
        endsAt: monthEnd,
        monthStart,
        monthEnd,
        fullAccess: false,
        reason: "limited",
      };
    }

    return {
      allowed: false,
      dashboardAllowed,
      canImport: false,
      status,
      endsAt: periodEnd,
      monthStart,
      monthEnd,
      fullAccess: false,
      reason: "expired",
    };
  } catch (error) {
    console.error(
      "Subscription lookup failed:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return denied("lookup_error");
  }
}

export async function canAccessMonth(
  userId: number,
  month: string
): Promise<boolean> {
  if (!isValidMonth(month)) {
    return false;
  }
  const access = await getSubscriptionAccess(userId);

  if (access.status === "admin" && access.fullAccess) {
    return true;
  }
  // Сначала проверяем, есть ли уже сохранённые операции за этот месяц.
  const { data: reports, error } = await supabaseAdmin
    .from("wb_finance_reports")
    .select("date_from, report_data")
    .eq("user_id", userId)
    .eq("status", "completed");

  if (error) {
    console.error("Historical month lookup failed:", error.message);
    return false;
  }

  for (const report of reports ?? []) {
    const reportData = report.report_data;

    if (
      !reportData ||
      typeof reportData !== "object" ||
      Array.isArray(reportData)
    ) {
      continue;
    }

    const details = (reportData as Record<string, unknown>).details;

    if (!Array.isArray(details)) {
      continue;
    }

    for (const rawRow of details) {
      if (!rawRow || typeof rawRow !== "object") {
        continue;
      }

      if (getMonth(rawRow as WbRow, report.date_from) === month) {
        return true;
      }
    }
  }

  // Если данных за месяц ещё нет, проверяем действующий доступ.

  if (!access.allowed) {
    return false;
  }

  if (access.fullAccess) {
    return true;
  }

  return isMonthInRange(
    month,
    access.monthStart,
    access.monthEnd
  );
}
