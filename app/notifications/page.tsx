import type { Metadata } from 'next'
import { NotificationsPage } from '@/components/notifications-page'

export const metadata: Metadata = {
  title: 'Notifications',
  description: 'Farm account notifications.',
}

export default function NotificationsRoute() {
  return <NotificationsPage />
}
