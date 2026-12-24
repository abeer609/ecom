import { AdminNav } from "@/components/admin/admin-nav";
import { AdminUsers } from "@/components/admin/admin-users";

export default function AdminUsersPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-10">
      <AdminNav />
      <AdminUsers />
    </main>
  );
}
