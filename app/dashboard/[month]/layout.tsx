import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/auth";
import { canAccessMonth } from "@/lib/subscription";

export default async function MonthlyLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ month: string }>;
}) {
  const user = await getAuthUser();

  if (!user) {
    redirect("/login");
  }

  const { month } = await params;
  const allowed = await canAccessMonth(user.id, month);

  if (!allowed) {
    redirect("/dashboard");
  }

  return children;
}
