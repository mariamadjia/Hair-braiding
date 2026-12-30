export type Application = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  yearsOfExperience: string;
  specialties: string;
  availability: string;
  portfolio: string;
};

const escapeHtml = (input: string) =>
  input.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character] || character);

const row = (label: string, content: string, link?: string) => {
  const shown = link ? `<a href="${escapeHtml(link)}" style="color:#1f5a92">${escapeHtml(content)}</a>` : escapeHtml(content);
  return `<tr><td style="padding:5px 16px 5px 0;width:90px;color:#575757;vertical-align:top">${label}</td><td style="padding:5px 0;vertical-align:top;word-break:break-word">${shown}</td></tr>`;
};
const table = (rows: string[]) => `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:15px;line-height:22px">${rows.join('')}</table>`;

/** The email the salon gets when a braider applies. */
export function applicationEmail(application: Application, photoCount: number) {
  const { firstName, email, phone, yearsOfExperience, availability, specialties, portfolio } = application;
  const fullName = `${firstName} ${application.lastName}`;
  const photos = photoCount ? `${photoCount} work photo${photoCount === 1 ? '' : 's'} attached.` : 'No work photos were sent.';
  const closing = `${photos} Reply to this email to answer ${firstName}.`;

  return {
    subject: `New braider: ${fullName}, ${yearsOfExperience.toLowerCase()}, ${availability.toLowerCase()}`,
    text: [
      fullName,
      'wants to braid at your salon.',
      '',
      `Experience: ${yearsOfExperience}`,
      `Available: ${availability}`,
      `Specialties: ${specialties}`,
      ...(portfolio ? [`Portfolio: ${portfolio}`] : []),
      '',
      `Phone: ${phone}`,
      `Email: ${email}`,
      '',
      closing,
    ].join('\n'),
    html: `<div style="max-width:480px;margin:0 auto;padding:20px;font-family:Arial,Helvetica,sans-serif;color:#191919">
  <h1 style="margin:0;font-size:22px;line-height:28px;font-weight:bold">${escapeHtml(fullName)}</h1>
  <p style="margin:2px 0 16px;font-size:15px;line-height:22px;color:#575757">wants to braid at your salon.</p>
  ${table([
    row('Experience', yearsOfExperience),
    row('Available', availability),
    row('Specialties', specialties),
    // Only web addresses become links.
    ...(portfolio ? [row('Portfolio', portfolio, /^https?:\/\//i.test(portfolio) ? portfolio : undefined)] : []),
  ])}
  <div style="margin:14px 0;border-top:1px solid #e5e5e5;font-size:0;line-height:0">&nbsp;</div>
  ${table([
    row('Phone', phone, `tel:${phone.replace(/[^+\d]/g, '')}`),
    row('Email', email, `mailto:${email}`),
  ])}
  <p style="margin:18px 0 0;font-size:13px;line-height:20px;color:#575757">${escapeHtml(closing)}</p>
</div>`,
  };
}
