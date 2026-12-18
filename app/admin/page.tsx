
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Subscription = {
  status: string;
  trial_ends_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  free_month_start: string | null;
  free_month_end: string | null;
  full_access: boolean;
};

type AdminUser = {
  id: number;
  email: string;
  role: string;
  created_at: string;
  subscription: Subscription | null;
};

const tariffs = [1, 3, 6, 12];

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function AdminPage() {
  const router = useRouter();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [activating, setActivating] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/users");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Не удалось загрузить пользователей");
      }

      setUsers(data.users ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Ошибка загрузки"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function activate(userId: number, months: number) {
    const confirmed = window.confirm(
      `Активировать пользователю ID ${userId} доступ на ${months} мес.?`
    );

    if (!confirmed) return;

    setActivating(`${userId}-${months}`);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/admin/subscriptions/activate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ userId, months }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Не удалось активировать доступ");
      }

      setMessage(
        `Доступ пользователя ID ${userId} активирован на ${months} мес. До ${formatDate(data.currentPeriodEnd)}`
      );

      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Ошибка активации"
      );
    } finally {
      setActivating(null);
    }
  }
  async function handleLogout() {
  try {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Не удалось выйти");
    }

    router.replace("/login");
    router.refresh();
  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Ошибка выхода из аккаунта"
    );
  }
}

  return (
    <main className="min-h-screen bg-gray-950 px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-blue-400">WB Analytics</p>
            <h1 className="mt-1 text-3xl font-bold">
              Панель администратора
            </h1>
            <p className="mt-2 text-sm text-gray-400">
              Управление пользователями и платными подписками
            </p>
          </div>

          <div className="flex gap-2">
  <button
    onClick={() => void loadUsers()}
    disabled={loading}
    className="rounded-lg border border-gray-700 px-4 py-2 text-sm hover:bg-gray-800 disabled:opacity-50"
  >
    {loading ? "Загрузка..." : "Обновить"}
  </button>

  <button
    onClick={() => void handleLogout()}
    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium hover:bg-red-500"
  >
    Выйти
  </button>
</div>
        </div>

        {message && (
          <div className="mb-5 rounded-lg border border-green-800 bg-green-950 p-4 text-sm text-green-300">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-lg border border-red-800 bg-red-950 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
  <div className="rounded-xl border border-gray-800 bg-gray-900 p-5">
    <p className="text-sm text-gray-400">Всего пользователей</p>
    <p className="mt-2 text-3xl font-bold">{users.length}</p>
  </div>

  <div className="rounded-xl border border-gray-800 bg-gray-900 p-5">
    <p className="text-sm text-gray-400">Активные платные подписки</p>
    <p className="mt-2 text-3xl font-bold">
      {users.filter(
        (user) =>
          user.subscription?.status === "active" &&
          user.subscription.full_access &&
          !!user.subscription.current_period_end &&
          new Date(user.subscription.current_period_end).getTime() >
            Date.now()
      ).length}
    </p>
  </div>
</div>

        <div className="overflow-hidden rounded-xl border border-gray-800 bg-gray-900">
          <div className="border-b border-gray-800 px-5 py-4">
            <h2 className="font-semibold">Пользователи и подписки</h2>
          </div>

          {loading ? (
            <p className="p-6 text-gray-400">Загрузка пользователей...</p>
          ) : users.length === 0 ? (
            <p className="p-6 text-gray-400">Пользователи не найдены.</p>
          ) : (
            <div className="divide-y divide-gray-800">
              {users.map((user) => {
                const sub = user.subscription;

                return (
                  <section key={user.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{user.email}</h3>
                          <span className="rounded-md bg-gray-800 px-2 py-1 text-xs text-gray-300">
                            ID: {user.id}
                          </span>
                          <span className="rounded-md bg-blue-950 px-2 py-1 text-xs text-blue-300">
                            {user.role}
                          </span>
                        </div>

                        <p className="mt-2 text-sm text-gray-400">
                          Регистрация: {formatDate(user.created_at)}
                        </p>

                        <div className="mt-3 space-y-1 text-sm text-gray-300">
                          <p>
                            Статус:{" "}
                            <span className="font-medium">
                              {sub?.status ?? "Нет подписки"}
                            </span>
                          </p>
                          <p>
                            Полный доступ: {sub?.full_access ? "Да" : "Нет"}
                          </p>
                          <p>
                            Начало платного периода:{" "}
                            {formatDate(sub?.current_period_start)}
                          </p>
                          <p>
                            Окончание платного периода:{" "}
                            {formatDate(sub?.current_period_end)}
                          </p>
                          <p>
                            Бесплатный период:{" "}
                            {formatDate(sub?.free_month_start)} —{" "}
                            {formatDate(sub?.free_month_end)}
                          </p>
                        </div>
                      </div>

                      <div className="min-w-56">
                        <p className="mb-3 text-sm font-medium text-gray-300">
                          Активировать тариф
                        </p>

                        <div className="grid grid-cols-2 gap-2">
                          {tariffs.map((months) => {
                            const key = `${user.id}-${months}`;

                            return (
                              <button
                                key={months}
                                onClick={() => void activate(user.id, months)}
                                disabled={activating !== null}
                                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {activating === key
                                  ? "Активация..."
                                  : `${months} мес.`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
