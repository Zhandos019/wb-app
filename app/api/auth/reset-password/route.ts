
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabaseServer";

type ResetPasswordBody = {
  password?: unknown;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ResetPasswordBody;
    const password =
      typeof body.password === "string" ? body.password : "";

    if (password.length < 8) {
      return NextResponse.json(
        {
          success: false,
          error: "Пароль должен содержать не менее 8 символов.",
        },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        {
          success: false,
          error: "Ссылка для восстановления недействительна или устарела. Запросите новое письмо.",
        },
        { status: 401 }
      );
    }

    const { error } = await supabase.auth.updateUser({
  password,
});

if (error) {
  console.error("Password update failed:", error.message);

  return NextResponse.json(
    {
      success: false,
      error: "Не удалось изменить пароль. Попробуйте запросить новую ссылку.",
    },
    { status: 400 }
  );
}

// Завершаем сессию восстановления после успешной смены пароля.
const { error: signOutError } = await supabase.auth.signOut();

if (signOutError) {
  console.error("Sign out after password update failed:", signOutError.message);
}

    return NextResponse.json({
      success: true,
      message: "Пароль успешно изменён.",
    });
  } catch (error) {
    console.error("Reset password failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Внутренняя ошибка сервера.",
      },
      { status: 500 }
    );
  }
}
