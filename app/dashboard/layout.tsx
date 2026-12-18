import { OwnerDashboardShell } from '@/components/owner-dashboard-shell'

export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <OwnerDashboardShell>{children}</OwnerDashboardShell>
}
