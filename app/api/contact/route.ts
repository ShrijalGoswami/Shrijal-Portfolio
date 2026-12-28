import { Resend } from 'resend';
import resume from '@/data/resume.json';

// Contact form → Resend. The API key stays on the server; the browser only
// ever talks to this route.
//
// Env:
//   RESEND_API_KEY      required in production (added by the Vercel Resend integration)
//   CONTACT_TO_EMAIL    optional, defaults to the email in data/resume.json
//   CONTACT_FROM_EMAIL  optional, defaults to Resend's shared test sender. That
//                       sender can only deliver to the Resend account's own email,
//                       so set this once a domain is verified in Resend.

const TO = process.env.CONTACT_TO_EMAIL || resume._EDIT_ME_FIRST.EMAIL;
const FROM = process.env.CONTACT_FROM_EMAIL || 'Portfolio Contact <onboarding@resend.dev>';

const LIMITS = { name: 100, email: 200, message: 5000 };

// Best-effort per-IP throttle. Fluid Compute reuses instances, so this catches
// repeat bursts, but it is per instance, not global.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 3;
const hits = new Map<string, number[]>();

function rateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

function fail(status: number, error: string) {
  return Response.json({ ok: false, error }, { status });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail(400, 'Invalid request.');
  }

  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const name = str(body.name);
  const email = str(body.email);
  const message = str(body.message);

  // Honeypot: bots fill the hidden field. Pretend success, send nothing.
  if (str(body.company)) return Response.json({ ok: true });

  if (!name || !email || !message) {
    return fail(400, 'Please fill in your name, email, and a message.');
  }
  if (!validEmail(email)) return fail(400, 'That email address doesn’t look right.');
  if (name.length > LIMITS.name || email.length > LIMITS.email || message.length > LIMITS.message) {
    return fail(400, 'That message is a bit long. Please trim it down.');
  }

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return fail(429, 'Too many messages in a row. Please wait a minute.');

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV !== 'production') {
      console.log('[contact] RESEND_API_KEY not set; preview only:', { name, email, message });
      return Response.json({ ok: true, preview: true });
    }
    console.error('[contact] RESEND_API_KEY is not set.');
    return fail(503, 'The form isn’t connected right now.');
  }

  const time = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const resend = new Resend(apiKey);

  const { error } = await resend.emails.send({
    from: FROM,
    to: [TO],
    replyTo: email,
    subject: `New note from ${name}`,
    text: `${message}\n\n— ${name} <${email}>\nSent ${time} IST from the portfolio contact form.`,
    html: `
      <div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#1d1d1f">
        <p style="white-space:pre-wrap;margin:0 0 20px">${escapeHtml(message)}</p>
        <p style="margin:0;color:#555">— ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p>
        <p style="margin:4px 0 0;color:#888;font-size:13px">Sent ${time} IST from the portfolio contact form. Hit reply to answer them directly.</p>
      </div>`,
  });

  if (error) {
    console.error('[contact] Resend error:', error);
    return fail(502, 'Couldn’t send right now.');
  }

  return Response.json({ ok: true });
}
