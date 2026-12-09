import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function POST(request: NextRequest) {
  const pendingCookies: {
    name: string;
    value: string;
    options?: any;
  }[] = [];

  function jsonResponse(body: unknown, status = 200) {
    const response = NextResponse.json(body, { status });

    for (const cookie of pendingCookies) {
      response.cookies.set(
        cookie.name,
        cookie.value,
        cookie.options
      );
    }

    return response;
  }

  try {
    const body = await request.json();

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(
        {
          success: false,
          error: "Введите корректный email.",
        },
        400
      );
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !publishableKey) {
      throw new Error("Supabase environment variables are missing.");
    }

    const supabase = createServerClient(
      supabaseUrl,
      publishableKey,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            pendingCookies.push(...cookiesToSet);
          },
        },
      }
    );

    const origin = new URL(request.url).origin;

    const { error } = await supabase.auth.resetPasswordForEmail(
      email,
      {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      }
    );

    if (error) {
      console.error("Password recovery error:", error.message);

      return jsonResponse(
        {
          success: false,
          error: "Не удалось отправить письмо. Попробуйте позже.",
        },
        500
      );
    }

    return jsonResponse({
      success: true,
      message:
        "Если аккаунт с таким email существует, письмо для восстановления отправлено.",
    });
  } catch (error) {
    console.error("Forgot password failed:", error);

    return jsonResponse(
      {
        success: false,
        error: "Внутренняя ошибка сервера.",
      },
      500
    );
  }
}