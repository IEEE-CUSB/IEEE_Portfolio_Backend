import {
  escapeHtml,
  formatRichHtmlMessage,
} from './recruitment-email.template';

export function buildRegistrationResultHtml(p: {
  name: string;
  kind: 'event' | 'workshop';
  title: string;
  decision: 'accepted' | 'rejected';
  message?: string;
}) {
  const ok = p.decision === 'accepted';
  const headline = ok
    ? `You're in! Registration accepted`
    : `Update on your registration`;
  const body = ok
    ? `Your registration for the ${p.kind} <strong>${escapeHtml(p.title)}</strong> was accepted.`
    : `Thank you for your interest in the ${p.kind} <strong>${escapeHtml(p.title)}</strong>. Unfortunately we can't offer you a spot this time.`;
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto">
    <img src="cid:ieee_logo" alt="IEEE CUSB" style="height:48px"/>
    <h2>${headline}</h2><p>Hi ${escapeHtml(p.name)},</p><p>${body}</p>
    ${p.message ? formatRichHtmlMessage(p.message, '#00629b') : ''}
  </div>`;
}
