
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabaseServer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next");

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=confirmation_failed", requestUrl.origin)
    );
  }

  const supabase = await createSupabaseServerClient();

  const { error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    console.error("Auth callback exchange failed:", exchangeError.message);

    return NextResponse.redirect(
      new URL("/login?error=confirmation_failed", requestUrl.origin)
    );
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user || !user.email) {
    return NextResponse.redirect(
      new URL("/login?error=confirmation_failed", requestUrl.origin)
    );
  }

  // Восстановление пароля: сессия уже создана, направляем на форму смены пароля.
  if (next === "/reset-password") {
    return NextResponse.redirect(
      new URL("/reset-password", requestUrl.origin)
    );
  }

  // Подтверждение регистрации: сохраняем прежнюю логику привязки аккаунта.
  if (!user.email_confirmed_at) {
    return NextResponse.redirect(
      new URL("/login?error=confirmation_failed", requestUrl.origin)
    );
  }

  const { error: linkError } = await supabaseAdmin.rpc(
    "link_confirmed_auth_user",
    {
      p_auth_user_id: user.id,
      p_email: user.email,
    }
  );

  if (linkError) {
    console.error("Account linking failed:", linkError.message);

    return NextResponse.redirect(
      new URL("/login?error=account_link_failed", requestUrl.origin)
    );
  }

  return NextResponse.redirect(
    new URL("/login?confirmed=1", requestUrl.origin)
  );
}
