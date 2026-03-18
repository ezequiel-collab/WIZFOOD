import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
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

let _transporter: Transporter | null = null;
let _transporterError: string | null = null;

function getSmtpTransporter(): Transporter | null {
  if (_transporter) return _transporter;
  if (_transporterError) return null;

  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    _transporterError = "Faltan variables SMTP (SMTP_HOST, SMTP_USER, SMTP_PASS).";
    return null;
  }

  try {
    _transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    log(`SMTP transporter created: ${host}:${port} (user: ${user})`, "email");
    return _transporter;
  } catch (err: any) {
    _transporterError = `Error al crear transporter SMTP: ${err.message}`;
    log(_transporterError, "email");
    return null;
  }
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
  const transporter = getSmtpTransporter();

  if (transporter) {
    const rawFrom = process.env.SMTP_FROM || process.env.SMTP_USER || "";
    const from = rawFrom.includes("<") ? rawFrom : `Wizfood <${rawFrom}>`;
    try {
      const info = await transporter.sendMail({
        from,
        to: options.to,
        subject: options.subject,
        html: options.html,
      });
      log(`Email sent via SMTP to ${options.to} (messageId: ${info.messageId})`, "email");
      return { sent: true, provider: "smtp" };
    } catch (err: any) {
      const msg = err.message || "Error desconocido de SMTP";
      log(`SMTP send error to ${options.to}: ${msg}`, "email");

      if (
        msg.includes("ECONNREFUSED") ||
        msg.includes("ENOTFOUND") ||
        msg.includes("ETIMEDOUT")
      ) {
        _transporter = null;
        _transporterError = null;
      }

      return {
        sent: false,
        provider: "smtp",
        error: `Error SMTP: ${msg}`,
        fallbackHtml: options.html,
      };
    }
  }

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const { Resend } = await import("resend");
      const resend = new Resend(resendKey);
      const fromAddress =
        process.env.RESEND_FROM || "Wizfood <onboarding@resend.dev>";
      const result = await resend.emails.send({
        from: fromAddress,
        to: options.to,
        subject: options.subject,
        html: options.html,
      });
      if (result.error) {
        log(`Resend error: ${JSON.stringify(result.error)}`, "email");
        return {
          sent: false,
          provider: "resend",
          error: result.error.message,
          fallbackHtml: options.html,
        };
      }
      log(
        `Email sent via Resend to ${options.to} (id: ${result.data?.id})`,
        "email"
      );
      return { sent: true, provider: "resend" };
    } catch (err: any) {
      log(`Resend exception: ${err.message}`, "email");
      return {
        sent: false,
        provider: "resend",
        error: err.message,
        fallbackHtml: options.html,
      };
    }
  }

  const configError =
    _transporterError ||
    "No hay proveedor de email configurado (SMTP_HOST/SMTP_USER/SMTP_PASS o RESEND_API_KEY).";
  log(`${configError} Email to ${options.to} not sent.`, "email");
  return {
    sent: false,
    error: configError,
    fallbackHtml: options.html,
  };
}

export async function verifySmtpConnection(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const transporter = getSmtpTransporter();
  if (!transporter) {
    return {
      ok: false,
      error:
        _transporterError ||
        "SMTP no configurado (faltan SMTP_HOST, SMTP_USER, SMTP_PASS).",
    };
  }
  try {
    await transporter.verify();
    log("SMTP connection verified successfully.", "email");
    return { ok: true };
  } catch (err: any) {
    const msg = err.message || "Error de verificación SMTP";
    log(`SMTP verify failed: ${msg}`, "email");
    _transporter = null;
    _transporterError = null;
    return { ok: false, error: msg };
  }
}
