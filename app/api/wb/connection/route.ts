
import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { encryptWbToken } from "@/lib/wbTokenCrypto";
import { getSubscriptionAccess } from "@/lib/subscription";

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

  const { data, error } = await supabaseAdmin
    .from("wb_connections")
    .select("status, token_last4, last_checked_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("WB connection lookup failed:", error.message);
    return NextResponse.json(
      { error: "Не удалось получить статус подключения" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    connected: data?.status === "connected",
    status: data?.status ?? "disconnected",
    tokenLast4: data?.token_last4 ?? null,
    lastCheckedAt: data?.last_checked_at ?? null,
  });
}

export async function POST(request: Request) {
  const user = await getAuthUser();

  if (!user) {
    return NextResponse.json(
      { error: "Необходимо войти в аккаунт" },
      { status: 401 }
    );
  }

  const subscription = await getSubscriptionAccess(user.id);

  if (!subscription.allowed) {
    return NextResponse.json(
      {
        error:
          "Доступ ограничен. Обратитесь к администратору для активации подписки.",
      },
      { status: 403 }
    );
  }

  let body: { token?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Некорректный формат запроса" },
      { status: 400 }
    );
  }

  if (
    typeof body.token !== "string" ||
    !body.token.trim() ||
    body.token.trim().length > 5000
  ) {
    return NextResponse.json(
      { error: "Введите корректный токен Wildberries" },
      { status: 400 }
    );
  }

  const token = body.token.trim();

  // Проверяем доступность токена.
  let pingResponse: Response;

  try {
    pingResponse = await fetch(
      "https://common-api.wildberries.ru/ping",
      {
        method: "GET",
        headers: { Authorization: token },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Не удалось связаться с Wildberries. Попробуйте позже." },
      { status: 502 }
    );
  }

  if (!pingResponse.ok) {
    if (
      pingResponse.status === 401 ||
      pingResponse.status === 403
    ) {
      return NextResponse.json(
        {
          error:
            "Wildberries отклонил токен. Проверьте его правильность и права доступа.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Wildberries не подтвердил токен. Попробуйте позже." },
      { status: 502 }
    );
  }

  // Получаем постоянный идентификатор магазина.
  let sellerInfoResponse: Response;

  try {
    sellerInfoResponse = await fetch(
      "https://common-api.wildberries.ru/api/v1/seller-info",
      {
        method: "GET",
        headers: { Authorization: token },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Не удалось получить информацию о магазине Wildberries. Попробуйте позже.",
      },
      { status: 502 }
    );
  }

  if (!sellerInfoResponse.ok) {
    console.error(
      "WB seller-info failed:",
      sellerInfoResponse.status
    );

    return NextResponse.json(
      {
        error:
          "Не удалось определить владельца магазина. Проверьте права токена.",
      },
      { status: 400 }
    );
  }

let sellerInfo: {
  sid?: unknown;
  name?: unknown;
  tradeMark?: unknown;
  country?: unknown;
};

  try {
    sellerInfo = await sellerInfoResponse.json();
console.log("WB seller-info response:", sellerInfo);
  } catch {
    return NextResponse.json(
      { error: "Wildberries вернул некорректные данные магазина." },
      { status: 502 }
    );
  }

  if (
    typeof sellerInfo.sid !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      sellerInfo.sid
    )
  ) {
    return NextResponse.json(
      {
        error:
          "Не удалось определить уникальный идентификатор магазина.",
      },
      { status: 502 }
    );
  }

  // Шифруем токен перед сохранением.
  let encrypted: ReturnType<typeof encryptWbToken>;

  try {
    encrypted = encryptWbToken(token);
  } catch (error) {
    console.error(
      "WB token encryption failed:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return NextResponse.json(
      { error: "Не удалось безопасно сохранить токен" },
      { status: 500 }
    );
  }

  // Атомарно закрепляем магазин и сохраняем токен.
  const { data: result, error } = await supabaseAdmin.rpc(
    "connect_wb_seller",
    {
      p_user_id: user.id,
      p_sid: sellerInfo.sid,
      p_token_encrypted: encrypted.encrypted,
      p_token_iv: encrypted.iv,
      p_token_auth_tag: encrypted.authTag,
      p_token_last4: token.slice(-4),
    }
  );

  if (error) {
    console.error("WB seller connection failed:", error.message);

    return NextResponse.json(
      { error: "Не удалось сохранить подключение Wildberries." },
      { status: 500 }
    );
  }

  if (result === "seller_taken") {
    return NextResponse.json(
      {
        error:
          "Этот магазин Wildberries уже привязан к другой учётной записи WB Analytics.",
      },
      { status: 409 }
    );
  }

  if (result === "seller_reserved") {
    return NextResponse.json(
      {
        error:
          "Этот магазин зарезервирован и не может быть подключён к другой учётной записи. Обратитесь в поддержку.",
      },
      { status: 409 }
    );
  }

  if (result === "user_has_other_seller") {
    return NextResponse.json(
      {
        error:
          "К вашей учётной записи WB Analytics уже привязан другой магазин Wildberries.",
      },
      { status: 409 }
    );
  }

  if (result !== "success") {
    console.error("Unexpected WB seller connection result:", result);

    return NextResponse.json(
      { error: "Не удалось подтвердить принадлежность магазина." },
      { status: 500 }
    );
  }
const { error: profileUpdateError } = await supabaseAdmin
  .from("wb_connections")
  .update({
    store_name:
      typeof sellerInfo.name === "string" ? sellerInfo.name : null,
    trade_mark:
      typeof sellerInfo.tradeMark === "string"
        ? sellerInfo.tradeMark
        : null,
    country:
      typeof sellerInfo.country === "string" ? sellerInfo.country : null,
    supplier_id: null,
  })
  .eq("user_id", user.id);

if (profileUpdateError) {
  console.error("WB profile data update failed:", profileUpdateError.message);
}
  return NextResponse.json({
    success: true,
    connected: true,
    tokenLast4: token.slice(-4),
    lastCheckedAt: new Date().toISOString(),
    message: "Токен проверен и сохранён.",
  });
}
