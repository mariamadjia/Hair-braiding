import { NextRequest, NextResponse } from 'next/server';
import nodemailer, { type Transporter } from 'nodemailer';
import { API_BASE_URL } from '@/lib/config/api';
import { detectPhotoType } from '@/lib/utils/photo-type';
import { applicationEmail } from '@/lib/application-email';

export const runtime = 'nodejs';
// The backend can need most of a minute to wake up.
export const maxDuration = 60;

const MAX_FILES = 3;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
const SAVE_TIMEOUT_MS = 50_000;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

declare global {
  // eslint-disable-next-line no-var
  var applicationTransporter: Transporter | undefined;
}

function transporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !port || !user || !pass) throw new Error('Application email delivery is not configured.');
  if (!globalThis.applicationTransporter) {
    globalThis.applicationTransporter = nodemailer.createTransport({
      host,
      port,
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user, pass },
    });
  }
  return globalThis.applicationTransporter;
}

const value = (form: FormData, key: string, max = 300) =>
  String(form.get(key) || '').trim().slice(0, max);

type Photo = { filename: string; content: Buffer; contentType: string; contentDisposition: 'attachment' };

/** Saves the application where the admin Inbox reads it from. */
async function saveToInbox(application: Record<string, string>, photos: Photo[], visitorAddress: string | null) {
  const form = new FormData();
  Object.entries(application).forEach(([key, content]) => form.append(key, content));
  photos.forEach((photo) => form.append('photos', new Blob([new Uint8Array(photo.content)], { type: photo.contentType }), photo.filename));
  const response = await fetch(`${API_BASE_URL}/api/braider-applications`, {
    method: 'POST',
    body: form,
    // The backend limits how often each visitor can send, so it needs the visitor's address instead of this server's.
    headers: visitorAddress ? { 'X-Forwarded-For': visitorAddress } : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The backend answered ${response.status}.`);
}

const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    if (value(form, 'website')) return NextResponse.json({ success: true });

    const application = {
      firstName: value(form, 'firstName', 80),
      lastName: value(form, 'lastName', 80),
      email: value(form, 'email', 160),
      phone: value(form, 'phone', 30),
      yearsOfExperience: value(form, 'yearsOfExperience', 40),
      specialties: value(form, 'specialties', 300),
      availability: value(form, 'availability', 80),
      portfolio: value(form, 'portfolio', 300),
    };

    if (!application.firstName || !application.lastName || !application.email || !application.phone || !application.yearsOfExperience || !application.specialties || !application.availability) {
      return NextResponse.json({ error: 'Please complete every required field.' }, { status: 400 });
    }
    if (!validEmail(application.email)) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }

    const photos = form.getAll('photos').filter((item): item is File => item instanceof File && item.size > 0);
    if (photos.length > MAX_FILES) return NextResponse.json({ error: `Upload no more than ${MAX_FILES} photos.` }, { status: 400 });
    if (photos.some((photo) => !ACCEPTED_TYPES.has(photo.type))) return NextResponse.json({ error: 'Use JPG, PNG, or WebP photos only.' }, { status: 400 });
    if (photos.some((photo) => photo.size > MAX_FILE_BYTES)) return NextResponse.json({ error: 'Each photo must be 2 MB or smaller.' }, { status: 400 });
    if (photos.reduce((total, photo) => total + photo.size, 0) > MAX_TOTAL_BYTES) return NextResponse.json({ error: 'All photos together must be 4 MB or smaller.' }, { status: 400 });

    const attachments: Photo[] = [];
    for (const [index, photo] of photos.entries()) {
      const content = Buffer.from(await photo.arrayBuffer());
      const actual = detectPhotoType(content);
      if (!actual) return NextResponse.json({ error: 'One of these files is not a real photo. Use JPG, PNG, or WebP photos only.' }, { status: 400 });
      const name = photo.name.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      attachments.push({
        filename: `portfolio-${index + 1}-${name}${actual.extension}`,
        content,
        contentType: actual.contentType,
        contentDisposition: 'attachment',
      });
    }

    const fullName = `${application.firstName} ${application.lastName}`;
    const recipient = process.env.APPLICATION_RECIPIENT_EMAIL || process.env.CONTACT_RECIPIENT_EMAIL || 'adjiashairbraiding@gmail.com';
    const fromAddress = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER;
    const sendEmail = async () => transporter().sendMail({
      from: { name: 'AH Braiding Careers', address: fromAddress! },
      replyTo: { name: fullName, address: application.email },
      to: recipient,
      ...applicationEmail(application, attachments.length),
      attachments,
    });

    // One working copy is enough: asking for another try would send the other copy twice.
    const [saved, emailed] = await Promise.allSettled([
      saveToInbox(application, attachments, request.headers.get('x-forwarded-for')?.split(',')[0].trim() || null),
      sendEmail(),
    ]);
    if (saved.status === 'rejected') console.error('Braider application was not saved to the Inbox:', saved.reason);
    if (emailed.status === 'rejected') console.error('Braider application was not emailed:', emailed.reason);
    if (saved.status === 'rejected' && emailed.status === 'rejected') throw emailed.reason;

    return NextResponse.json({ success: true, message: 'Application delivered.', photosDelivered: attachments.length });
  } catch (error) {
    console.error('Failed to deliver braider application:', error);
    return NextResponse.json(
      { error: process.env.NODE_ENV === 'production' ? 'Your application could not be delivered. Please try again later.' : error instanceof Error ? error.message : 'Application delivery failed.' },
      { status: 500 },
    );
  }
}
