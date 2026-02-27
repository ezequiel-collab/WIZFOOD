import { log } from "./index";

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

interface SendResult {
  sent: boolean;
  provider?: string;
  error?: string;
  fallbackHtml?: string;
}

export function buildInviteEmail(params: {
  clientName?: string;
  nutritionistName: string;
  inviteLink: string;
}): { subject: string; html: string } {
  const { clientName, nutritionistName, inviteLink } = params;
  const greeting = clientName ? `Hola ${clientName}` : 'Hola';

  return {
    subject: `${nutritionistName} te invita a Wizfood`,
    html: `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #1a1d23; color: #e2e8f0; padding: 32px; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-block; width: 48px; height: 48px; background: #4ade80; border-radius: 12px; line-height: 48px; font-size: 24px; font-weight: bold; color: white;">W</div>
        </div>
        <h2 style="text-align: center; color: #f1f5f9; margin-bottom: 8px;">${greeting},</h2>
        <p style="text-align: center; color: #94a3b8; font-size: 15px; line-height: 1.6;">
          <strong style="color: #4ade80;">${nutritionistName}</strong> te invita a usar Wizfood para gestionar tu nutrición de forma personalizada.
        </p>
        <div style="text-align: center; margin: 32px 0;">
          <a href="${inviteLink}" style="display: inline-block; background: #4ade80; color: #0a0c0f; padding: 14px 32px; border-radius: 12px; text-decoration: none; font-weight: 600; font-size: 16px;">
            Crear mi cuenta
          </a>
        </div>
        <p style="text-align: center; color: #64748b; font-size: 13px;">
          O copiá este link en tu navegador:<br/>
          <a href="${inviteLink}" style="color: #4ade80; word-break: break-all;">${inviteLink}</a>
        </p>
        <hr style="border: none; border-top: 1px solid #2d3748; margin: 24px 0;" />
        <p style="text-align: center; color: #475569; font-size: 12px;">
          Este email fue enviado por Wizfood en nombre de ${nutritionistName}.
        </p>
      </div>
    `,
  };
}

export function buildResetEmail(params: {
  userName?: string;
  resetLink: string;
}): { subject: string; html: string } {
  const { userName, resetLink } = params;
  const greeting = userName ? `Hola ${userName}` : 'Hola';

  return {
    subject: 'Restablecer tu contraseña - Wizfood',
    html: `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #1a1d23; color: #e2e8f0; padding: 32px; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-block; width: 48px; height: 48px; background: #4ade80; border-radius: 12px; line-height: 48px; font-size: 24px; font-weight: bold; color: white;">W</div>
        </div>
        <h2 style="text-align: center; color: #f1f5f9; margin-bottom: 8px;">${greeting},</h2>
        <p style="text-align: center; color: #94a3b8; font-size: 15px; line-height: 1.6;">
          Recibimos una solicitud para restablecer tu contraseña en Wizfood.
        </p>
        <div style="text-align: center; margin: 32px 0;">
          <a href="${resetLink}" style="display: inline-block; background: #4ade80; color: #0a0c0f; padding: 14px 32px; border-radius: 12px; text-decoration: none; font-weight: 600; font-size: 16px;">
            Restablecer contraseña
          </a>
        </div>
        <p style="text-align: center; color: #64748b; font-size: 13px;">
          Este enlace expira en 30 minutos.<br/>
          Si no solicitaste este cambio, ignorá este email.
        </p>
        <hr style="border: none; border-top: 1px solid #2d3748; margin: 24px 0;" />
        <p style="text-align: center; color: #475569; font-size: 12px;">
          Wizfood — Tu nutrición, tu control.
        </p>
      </div>
    `,
  };
}

export async function sendEmail(options: EmailOptions): Promise<SendResult> {
  const resendKey = process.env.RESEND_API_KEY;

  if (resendKey) {
    try {
      const { Resend } = await import('resend');
      const resend = new Resend(resendKey);
      const fromAddress = process.env.RESEND_FROM || 'Wizfood <onboarding@resend.dev>';
      const result = await resend.emails.send({
        from: fromAddress,
        to: options.to,
        subject: options.subject,
        html: options.html,
      });
      if (result.error) {
        log(`Resend error: ${JSON.stringify(result.error)}`, "email");
        return { sent: false, provider: 'resend', error: result.error.message, fallbackHtml: options.html };
      }
      log(`Email sent via Resend to ${options.to} (id: ${result.data?.id})`, "email");
      return { sent: true, provider: 'resend' };
    } catch (err: any) {
      log(`Resend exception: ${err.message}`, "email");
      return { sent: false, provider: 'resend', error: err.message, fallbackHtml: options.html };
    }
  }

  log(`No email provider configured. Email to ${options.to} not sent.`, "email");
  return {
    sent: false,
    error: 'No hay proveedor de email configurado (RESEND_API_KEY).',
    fallbackHtml: options.html,
  };
}
