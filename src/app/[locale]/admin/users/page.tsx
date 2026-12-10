import { setRequestLocale } from "next-intl/server";
import { UsersTable } from "@/components/admin/UsersTable";
import { getViewer } from "@/server/backend";

export default async function AdminUsers({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const { user } = await getViewer();
  return <UsersTable me={user!.id} />;
}
