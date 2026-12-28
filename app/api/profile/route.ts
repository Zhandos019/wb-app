import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthUser();

  if (!user) {
    return NextResponse.json(
      { error: "Необходимо войти в аккаунт" },
      { status: 401 }
    );
  }

  if (user.role === "admin") {
    return NextResponse.json(
      { error: "Профиль доступен только обычным пользователям" },
      { status: 403 }
    );
  }

  const [
    { data: userData, error: userError },
    { data: wbData, error: wbError },
    { data: subscription, error: subscriptionError },
  ] = await Promise.all([
    supabaseAdmin
      .from("users")
      .select("id, email, created_at")
      .eq("id", user.id)
      .maybeSingle(),

    supabaseAdmin
      .from("wb_connections")
      .select("status, store_name, trade_mark, country, supplier_id, seller_sid, last_checked_at")
      .eq("user_id", user.id)
      .maybeSingle(),

    supabaseAdmin
      .from("subscriptions")
      .select("status, current_period_start, current_period_end, free_month_start, free_month_end, full_access")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (userError || !userData) {
    console.error("Profile user lookup failed:", userError?.message);
    return NextResponse.json(
      { error: "Не удалось загрузить профиль пользователя" },
      { status: 500 }
    );
  }

  if (wbError || subscriptionError) {
    console.error("Profile data lookup failed:", {
      wbError: wbError?.message,
      subscriptionError: subscriptionError?.message,
    });

    return NextResponse.json(
      { error: "Не удалось загрузить данные профиля" },
      { status: 500 }
    );
  }

  let tariff = "Нет активного тарифа";
  let periodStart: string | null = null;
  let periodEnd: string | null = null;

  if (subscription) {
    if (subscription.status === "active" && subscription.full_access === true) {
      tariff = "Платная подписка";
      periodStart = subscription.current_period_start;
      periodEnd = subscription.current_period_end;
    } else if (subscription.status === "trialing") {
      tariff = "Бесплатный доступ";
      periodStart = subscription.free_month_start;
      periodEnd = subscription.free_month_end;
    } else if (subscription.status === "expired") {
      tariff = "Подписка завершена";
      periodStart = subscription.current_period_start;
      periodEnd = subscription.current_period_end;
    }
  }

  return NextResponse.json({
    user: {
      id: userData.id,
      email: userData.email,
      createdAt: userData.created_at,
    },
    wildberries: {
      connected: wbData?.status === "connected",
      status: wbData?.status ?? "disconnected",
      storeName: wbData?.store_name ?? null,
      tradeMark: wbData?.trade_mark ?? null,
      country: wbData?.country ?? null,
      supplierId: wbData?.supplier_id ?? null,
      sellerSid: wbData?.seller_sid ?? null,
      lastCheckedAt: wbData?.last_checked_at ?? null,
    },
    subscription: {
      status: subscription?.status ?? "missing",
      tariff,
      periodStart,
      periodEnd,
      fullAccess: subscription?.full_access ?? false,
    },
  });
}
