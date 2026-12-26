/** Small helpers for writing HTML from the content file at build time. */

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => ENTITIES[c]!);

/** `$ command` line above a heading. */
export const prompt = (command: string): string =>
  `<p class="cmd"><span class="g">$</span> ${esc(command)}</p>`;

/** One block per line, so the scramble effect can run line by line. */
export const lines = (parts: readonly string[]): string =>
  parts.map((part) => `<span class="ln">${esc(part)}</span>`).join(' ');

/** A link that leaves the site. */
export const external = (url: string, label: string, className = ''): string =>
  `<a${className ? ` class="${className}"` : ''} href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;

export const windowBar = (title: string): string =>
  `<div class="bar" aria-hidden="true"><i></i><i></i><i></i><span>${esc(title)}</span></div>`;

export const withoutScheme = (url: string): string => url.replace(/^https?:\/\//, '').replace(/\/$/, '');
