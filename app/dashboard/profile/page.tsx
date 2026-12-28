"use client";

import { useEffect, useState } from "react";

type ProfileData = {
  user: {
    id: number;
    email: string;
    createdAt: string;
  };
  wildberries: {
    connected: boolean;
    status: string;
    storeName: string | null;
    tradeMark: string | null;
    country: string | null;
    supplierId: string | null;
    sellerSid: string | null;
    lastCheckedAt: string | null;
  };
  subscription: {
    status: string;
    tariff: string;
    periodStart: string | null;
    periodEnd: string | null;
    fullAccess: boolean;
  };
};

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 border-b border-slate-100 py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="break-all text-sm font-semibold text-slate-900 sm:text-right">
        {value}
      </span>
    </div>
  );
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadProfile() {
      try {
        const response = await fetch("/api/profile", {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Не удалось загрузить профиль");
        }

        setProfile(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Произошла ошибка при загрузке профиля"
        );
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-sm text-slate-500">Загрузка профиля...</div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        {error || "Не удалось загрузить профиль"}
      </div>
    );
  }

  const wb = profile.wildberries;
  const subscription = profile.subscription;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Профиль
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Информация о вашем аккаунте и подключённом магазине
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-2">
          <h2 className="text-lg font-semibold text-slate-900">
            Аккаунт WB Analytics
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Данные вашей учётной записи
          </p>
        </div>

        <InfoRow label="Email" value={profile.user.email} />
        <InfoRow label="ID пользователя" value={String(profile.user.id)} />
        <InfoRow
          label="Дата регистрации"
          value={formatDate(profile.user.createdAt)}
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Магазин Wildberries
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Информация получена автоматически через API Wildberries
            </p>
          </div>

          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
              wb.connected
                ? "bg-emerald-50 text-emerald-700"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {wb.connected ? "Подключён" : "Не подключён"}
          </span>
        </div>

        <InfoRow
          label="Название продавца"
          value={wb.storeName || "Не указано"}
        />
        <InfoRow
          label="Торговая марка"
          value={wb.tradeMark || "Не указана"}
        />
        <InfoRow label="Страна" value={wb.country?.toUpperCase() || "—"} />
        <InfoRow
          label="SID магазина"
          value={wb.sellerSid || "Пока не получен от Wildberries"}
        />
        <InfoRow
          label="Последняя проверка"
          value={
            wb.lastCheckedAt
              ? new Date(wb.lastCheckedAt).toLocaleString("ru-RU")
              : "—"
          }
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-2">
          <h2 className="text-lg font-semibold text-slate-900">Подписка</h2>
          <p className="mt-1 text-sm text-slate-500">
            Информация о тарифе и сроке доступа
          </p>
        </div>

        <InfoRow label="Тариф" value={subscription.tariff} />
        <InfoRow label="Статус" value={subscription.status} />
        <InfoRow
          label="Начало действия"
          value={formatDate(subscription.periodStart)}
        />
        <InfoRow
          label="Окончание действия"
          value={formatDate(subscription.periodEnd)}
        />
      </section>
    </div>
  );
}
