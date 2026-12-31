
import type { DashboardStats } from "@/lib/excel/types";

type WbOperation = {
  vendorCode?: string;
  vendor_code?: string;
  supplier_oper_name?: string;
  sellerOperName?: string;
  forPay?: number | string;
  for_pay?: number | string;
  deliveryService?: number | string;
  delivery_service?: number | string;
  penalty?: number | string;
  paidStorage?: number | string;
  paid_storage?: number | string;
  deduction?: number | string;
  paidAcceptance?: number | string;
  paid_acceptance?: number | string;
  [key: string]: unknown;
};

function toNumber(value: unknown): number {
  const parsed = Number(
    String(value ?? "0").replace(/\s/g, "").replace(",", ".")
  );

  return Number.isFinite(parsed) ? parsed : 0;
}

function getOperation(row: WbOperation): string {
  return String(
    row.supplier_oper_name ?? row.sellerOperName ?? ""
  )
    .trim()
    .toLowerCase();
}

function getArticle(row: WbOperation): string {
  return String(row.vendorCode ?? row.vendor_code ?? "").trim();
}

function getValue(
  row: WbOperation,
  camelCase: string,
  snakeCase?: string
): number {
  return toNumber(
    row[camelCase] ?? (snakeCase ? row[snakeCase] : undefined)
  );
}

export function calculateWbStats(
  rows: WbOperation[]
): DashboardStats {
  const articles = new Map<
    string,
    {
      sales: number;
      salesCount: number;
      returnsCount: number;
    }
  >();

  let totalSales = 0;
  let orders = 0;
  let storage = 0;

  for (const row of rows) {
    const operation = getOperation(row);

    if (operation.includes("возмещение издержек")) {
      continue;
    }

    const forPay = getValue(row, "forPay", "for_pay");
    const deliveryService = getValue(
      row,
      "deliveryService",
      "delivery_service"
    );
    const penalty = getValue(row, "penalty");
    const paidStorage = getValue(row, "paidStorage", "paid_storage");
    const deduction = getValue(row, "deduction");
    const paidAcceptance = getValue(
      row,
      "paidAcceptance",
      "paid_acceptance"
    );

    const rowAmount =
      forPay -
      deliveryService -
      penalty -
      paidStorage -
      deduction -
      paidAcceptance;

    totalSales += rowAmount;

    if (operation === "продажа") {
      orders += 1;
    }

    if (operation.includes("хранение")) {
      storage += Math.abs(paidStorage);
    }

    const article = getArticle(row);

    if (article) {
      const current = articles.get(article) ?? {
        sales: 0,
        salesCount: 0,
        returnsCount: 0,
      };

      current.sales += rowAmount;

      if (operation === "продажа") {
        current.salesCount += 1;
      }

      if (operation === "возврат") {
        current.returnsCount += 1;
      }

      articles.set(article, current);
    }
  }

  // Денежный график сохраняет прежнюю фильтрацию и сортировку.
  const chart = [...articles.entries()]
    .filter(([name, item]) => name !== "Без артикула" && item.sales !== 0)
    .sort((a, b) => b[1].sales - a[1].sales)
    .map(([name, item]) => ({
      name,
      sales: item.sales,
    }));

  // Количество продаж и возвратов рассчитывается отдельно.
  const articleStats = [...articles.entries()]
    .filter(
      ([name, item]) =>
        name !== "Без артикула" &&
        (item.salesCount > 0 || item.returnsCount > 0)
    )
    .sort((a, b) => b[1].salesCount - a[1].salesCount)
    .map(([name, item]) => ({
      name,
      salesCount: item.salesCount,
      returnsCount: item.returnsCount,
      netCount: item.salesCount - item.returnsCount,
    }));

  return {
    totalSales,
    orders,
    avgCheck: orders > 0 ? totalSales / orders : 0,
    profit: totalSales,
    chart,
    articleStats,
    storage: -storage,
  };
}
