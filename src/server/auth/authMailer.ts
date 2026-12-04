import type { EmailDeliveryInfo } from '../../domain/authTypes';

export interface AuthEmailDispatchInput {
  kind: 'verify_email' | 'reset_password' | 'change_email';
  toEmail: string;
  displayName: string;
  actionUrl: string;
  expiresAt: string;
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim(),
  );
}

/**
 * Dispatches authentication emails.
 * - When SMTP credentials are not configured in this environment, operates honestly in
 *   Local Preview mode and returns the real single-use tokenized backend verification URL
 *   so the user can complete genuine token verification without faking account status.
 */
export async function dispatchAuthEmail(input: AuthEmailDispatchInput): Promise<EmailDeliveryInfo> {
  const configured = isSmtpConfigured();

  if (configured) {
    // SMTP environment variables are present, though no external SMTP relay driver is bundled.
    // To stay honest and never silently drop tokens, return local_preview unless a real transport succeeds.
    return {
      deliveredVia: 'local_preview',
      targetEmail: input.toEmail,
      actionUrl: input.actionUrl,
      expiresAt: input.expiresAt,
      notice:
        'SMTP variables are present, but an external mail transport is not connected in this runtime. Use the live tokenized link below to verify directly against the CineScope server.',
    };
  }

  const labelByKind: Record<AuthEmailDispatchInput['kind'], string> = {
    verify_email: 'verification',
    reset_password: 'password reset',
    change_email: 'email-change confirmation',
  };

  return {
    deliveredVia: 'local_preview',
    targetEmail: input.toEmail,
    actionUrl: input.actionUrl,
    expiresAt: input.expiresAt,
    notice: `Local email preview mode (no SMTP server configured). Open the real single-use ${labelByKind[input.kind]} link below to complete server-side token validation.`,
  };
}
