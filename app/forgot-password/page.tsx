import type { Metadata } from 'next'
import { ForgotPasswordForm } from '@/components/forgot-password-form'

export const metadata: Metadata = {
  title: 'Forgot Password',
  description: 'Request password reset assistance for your farmer account.',
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />
}
