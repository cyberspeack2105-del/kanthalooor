import type { Metadata } from 'next'
import { ManagerLoginForm } from '@/components/manager-auth-forms'

export const metadata: Metadata = {
  title: 'Manager Login',
  description: 'Sign in to your assigned farm management workspace.',
}

export default function ManagerLoginPage() {
  return <ManagerLoginForm />
}
