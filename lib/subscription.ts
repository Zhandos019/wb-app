
import "server-only";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type SubscriptionAccess = {
  allowed: boolean;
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

export async function getSubscriptionAccess(
  userId: number
): Promise<SubscriptionAccess> {
  const denied = (
    reason: SubscriptionAccess["reason"],
    status: string | null = null
  ): SubscriptionAccess => ({
    allowed: false,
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
        "status, free_month_start, free_month_end, full_access"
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

    const monthStart = data.free_month_start;
    const monthEnd = data.free_month_end;
    const fullAccess = data.full_access === true;
    const status = data.status ?? null;

    if (fullAccess) {
      return {
        allowed: true,
        status,
        endsAt: null,
        monthStart: monthStart ?? null,
        monthEnd: monthEnd ?? null,
        fullAccess: true,
        reason: "active",
      };
    }
    
    if (status !== "trialing") {
      return denied("expired", status);
    }
    

    if (
      typeof monthStart !== "string" ||
      typeof monthEnd !== "string" ||
      monthStart.length !== 10 ||
      monthEnd.length !== 10 ||
      monthStart > monthEnd
    ) {
      return denied("expired", data.status ?? null);
    }

    return {
      allowed: true,
      status: data.status,
      endsAt: monthEnd,
      monthStart,
      monthEnd,
      fullAccess: false,
      reason: "limited",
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
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return false;
  }

  const access = await getSubscriptionAccess(userId);

  if (!access.allowed) {
    return false;
  }

  if (access.fullAccess) {
    return true;
  }

  const monthStart = `${month}-01`;
  const lastDay = new Date(
    Date.UTC(
      Number(month.slice(0, 4)),
      Number(month.slice(5, 7)),
      0
    )
  )
    .toISOString()
    .slice(0, 10);

  return (
    access.monthStart !== null &&
    access.monthEnd !== null &&
    monthStart >= access.monthStart &&
    lastDay <= access.monthEnd
  );
}
