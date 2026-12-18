
import { NextRequest, NextResponse } from "next/server";
import { getAdminUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

const ALLOWED_MONTHS = [1, 3, 6, 12];

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const originalDay = result.getUTCDate();

  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);

  const lastDay = new Date(
    Date.UTC(
      result.getUTCFullYear(),
      result.getUTCMonth() + 1,
      0
    )
  ).getUTCDate();

  result.setUTCDate(Math.min(originalDay, lastDay));
  return result;
}

export async function POST(request: NextRequest) {
  const admin = await getAdminUser();

  if (!admin) {
    return NextResponse.json(
      { error: "Доступ запрещён" },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);

  const userId = Number(body?.userId);
  const months = Number(body?.months);

  if (
    !Number.isSafeInteger(userId) ||
    userId <= 0 ||
    !ALLOWED_MONTHS.includes(months)
  ) {
    return NextResponse.json(
      { error: "Некорректный пользователь или тариф" },
      { status: 400 }
    );
  }

  const { data: targetUser, error: userError } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("id", userId)
    .maybeSingle();

  if (userError || !targetUser) {
    return NextResponse.json(
      { error: "Пользователь не найден" },
      { status: 404 }
    );
  }

  const { data: subscription, error: subscriptionError } =
    await supabaseAdmin
      .from("subscriptions")
      .select("status, current_period_start, current_period_end")
      .eq("user_id", userId)
      .maybeSingle();

  if (subscriptionError) {
    return NextResponse.json(
      { error: "Не удалось получить подписку" },
      { status: 500 }
    );
  }

  const now = new Date();
  const currentEnd = subscription?.current_period_end
    ? new Date(subscription.current_period_end)
    : null;

  const isActive =
    subscription?.status === "active" &&
    currentEnd !== null &&
    !Number.isNaN(currentEnd.getTime()) &&
    currentEnd.getTime() > now.getTime();

  const periodStart =
    isActive && subscription?.current_period_start
      ? new Date(subscription.current_period_start)
      : now;

  const periodBase = isActive && currentEnd ? currentEnd : now;
  const periodEnd = addMonths(periodBase, months);

  const subscriptionData = {
    status: "active",
    current_period_start: periodStart.toISOString(),
    current_period_end: periodEnd.toISOString(),
    full_access: true,
    updated_at: now.toISOString(),
  };

  const { error: saveError } = subscription
    ? await supabaseAdmin
        .from("subscriptions")
        .update(subscriptionData)
        .eq("user_id", userId)
    : await supabaseAdmin
        .from("subscriptions")
        .insert({
          ...subscriptionData,
          user_id: userId,
        });

  if (saveError) {
    return NextResponse.json(
      { error: "Не удалось активировать подписку" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    userId,
    months,
    currentPeriodStart: periodStart.toISOString(),
    currentPeriodEnd: periodEnd.toISOString(),
    message: `Доступ активирован на ${months} мес.`,
  });
}
