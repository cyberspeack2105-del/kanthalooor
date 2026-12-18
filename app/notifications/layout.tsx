import { OwnerDashboardShell } from '@/components/owner-dashboard-shell'

export default function NotificationsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <OwnerDashboardShell>{children}</OwnerDashboardShell>
}
