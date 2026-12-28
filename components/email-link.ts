import type { MouseEvent } from 'react';
import resume from '@/data/resume.json';

const { EMAIL } = resume._EDIT_ME_FIRST;

export const MAILTO = `mailto:${EMAIL}`;

const GMAIL_COMPOSE = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(EMAIL)}`;

/**
 * Click handler for the Email buttons. On a desktop with no working mail app a
 * mailto: link silently does nothing, so open a Gmail draft in a new tab there.
 * Phones and tablets keep the plain mailto:, which opens their mail app.
 */
export function openEmail(e: MouseEvent<HTMLAnchorElement>) {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  e.preventDefault();
  window.open(GMAIL_COMPOSE, '_blank', 'noopener,noreferrer');
}
