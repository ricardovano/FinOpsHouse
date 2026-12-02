import { Sidebar } from "@/components/sidebar";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, household } = await requireUser();

  return (
    <div className="min-h-screen">
      <Sidebar
        user={{
          name: user.name,
          email: user.email,
          role: user.role,
          color: user.color,
        }}
        householdName={household.name}
      />
      <div className="lg:pl-64">
        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
