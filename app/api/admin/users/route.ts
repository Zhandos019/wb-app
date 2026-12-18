
import { NextResponse } from "next/server";
import { getAdminUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

export async function GET() {
  const admin = await getAdminUser();

  if (!admin) {
    return NextResponse.json(
      { error: "Доступ запрещён" },
      { status: 403 }
    );
  }

  const { data: users, error: usersError } = await supabaseAdmin
    .from("users")
.select("id, email, role, created_at")
.eq("role", "user")
.order("id", { ascending: true });

  if (usersError) {
    return NextResponse.json(
      { error: "Не удалось получить пользователей" },
      { status: 500 }
    );
  }

  const { data: subscriptions, error: subscriptionsError } =
    await supabaseAdmin
      .from("subscriptions")
      .select(
        "user_id, status, trial_started_at, trial_ends_at, current_period_start, current_period_end, free_month_start, free_month_end, full_access"
      );

  if (subscriptionsError) {
    return NextResponse.json(
      { error: "Не удалось получить подписки" },
      { status: 500 }
    );
  }

  const result = (users ?? []).map((user) => ({
    ...user,
    subscription:
      subscriptions?.find(
        (subscription) => subscription.user_id === user.id
      ) ?? null,
  }));

  return NextResponse.json({ users: result });
}
