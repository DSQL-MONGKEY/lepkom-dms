import { createTransport } from 'nodemailer';
import { getEnv } from '@/lib/env';

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

async function sendMail(to: string, subject: string, text: string, html: string) {
  const env = getEnv();
  if (!env.SMTP_HOST) {
    console.warn(`[email] SMTP belum dikonfigurasi; email "${subject}" ke ${to} tidak dikirim.`);
    return false;
  }

  const transporter = createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: env.SMTP_USER
      ? {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS
        }
      : undefined
  });

  await transporter.sendMail({
    from: env.MAIL_FROM,
    to,
    subject,
    text,
    html
  });
  return true;
}

export async function sendInviteEmail(to: string, name: string, inviteUrl: string) {
  const subject = 'Undangan bergabung ke LepKom DMS';
  const text = `Halo ${name}, Anda diundang bergabung ke LepKom DMS. Atur password melalui tautan berikut: ${inviteUrl} (berlaku terbatas).`;
  const html = `<p>Halo ${escapeHtml(name)},</p><p>Anda diundang bergabung ke <strong>LepKom DMS</strong>.</p><p><a href="${escapeHtml(inviteUrl)}">Atur password akun Anda</a></p><p>Jika Anda tidak merasa diundang, abaikan email ini.</p>`;
  return sendMail(to, subject, text, html);
}

export async function sendPasswordResetEmail(to: string, name: string, resetUrl: string) {
  const subject = 'Atur ulang password LepKom DMS';
  const text = `Halo ${name}, gunakan tautan berikut untuk mengatur ulang password: ${resetUrl} (berlaku terbatas).`;
  const html = `<p>Halo ${escapeHtml(name)},</p><p>Kami menerima permintaan untuk mengatur ulang password akun Anda.</p><p><a href="${escapeHtml(resetUrl)}">Atur ulang password</a></p><p>Abaikan email ini bila Anda tidak memintanya.</p>`;
  return sendMail(to, subject, text, html);
}
