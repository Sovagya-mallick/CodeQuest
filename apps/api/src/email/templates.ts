// Plain transactional emails. User-provided text (the name) is HTML-escaped.
import type { EmailMessage } from './email.service.js';

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

function layout(name: string, intro: string, buttonLabel: string, url: string, outro: string) {
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#1c1917;max-width:480px;margin:auto;padding:24px">
<p style="font-size:32px;margin:0">🦊</p>
<p>Hi ${escapeHtml(name)},</p>
<p>${intro}</p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#c2410c;color:#fff;padding:10px 18px;border-radius:12px;text-decoration:none;font-weight:600">${buttonLabel}</a></p>
<p style="color:#57534e;font-size:14px">${outro}</p>
<p style="color:#57534e;font-size:14px">Pip and the CodeQuest team</p>
</body></html>`;
  const text = `Hi ${name},\n\n${intro}\n\n${buttonLabel}: ${url}\n\n${outro}\n\nPip and the CodeQuest team`;
  return { html, text };
}

export function verifyEmailMessage(to: string, name: string, url: string): EmailMessage {
  return {
    to,
    subject: 'Confirm your email for CodeQuest',
    ...layout(
      name,
      'Welcome to CodeQuest! Please confirm your email address so you can recover your account if you ever forget your password.',
      'Confirm email',
      url,
      'This link expires in 24 hours. If you did not sign up, you can ignore this email.',
    ),
  };
}

export function resetPasswordMessage(to: string, name: string, url: string): EmailMessage {
  return {
    to,
    subject: 'Reset your CodeQuest password',
    ...layout(
      name,
      'Someone (hopefully you) asked to reset your CodeQuest password.',
      'Choose a new password',
      url,
      'This link expires in 1 hour and works once. If you did not ask for this, you can ignore this email; your password stays the same.',
    ),
  };
}
