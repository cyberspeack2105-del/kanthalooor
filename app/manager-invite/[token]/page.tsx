import { notFound } from 'next/navigation'
import { ManagerInviteForm } from '@/components/manager-auth-forms'

export default async function ManagerInvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[a-f\d]{64}$/i.test(token)) notFound()
  return <ManagerInviteForm token={token} />
}
