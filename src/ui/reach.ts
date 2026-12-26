import { contactForm, person } from '../content';

/** What the visitor leaves. The script in google/contact-form.gs turns it into an email to me. */
type Contact = { email: string } | { whatsapp: string };

/** Understands the one field. Says what is wrong when it is neither an email address nor a full phone number. */
export const readContact = (text: string): Contact | 'invalid' | 'noCode' => {
  const plain = text.trim();
  if (plain.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(plain) ? { email: plain } : 'invalid';
  const number = plain
    // Arabic digits
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) & 15))
    // Spaces, brackets, dashes, and the invisible marks that come along with a copied number
    .replace(/\(0\)|[\s()./\u2010-\u2015\u200e\u200f\u202a-\u202e\u2066-\u2069-]/g, '');
  const digits = /^(?:\+|00)([1-9]\d{7,14})$/.exec(number)?.[1];
  if (digits) return { whatsapp: `+${digits}` };
  return /^\d{6,15}$/.test(number) ? 'noCode' : 'invalid';
};

/** "Want me to reach you?" on the contact page. */
export class Reach {
  private readonly form = document.getElementById('reach') as HTMLFormElement;
  private readonly input = document.getElementById('reach-input') as HTMLInputElement;
  private readonly note = document.getElementById('reach-note')!;
  private sending = false;

  constructor() {
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.submit();
    });
    // Whatever the last answer was, it is out of date once the visitor types again.
    this.input.addEventListener('input', () => {
      if (!this.sending) this.say('', contactForm.hint);
    });
  }

  private say(state: '' | 'wrong' | 'failed' | 'done', ...parts: (string | Node)[]): void {
    this.note.replaceChildren(...parts);
    this.note.dataset.state = state;
    this.input.setAttribute('aria-invalid', String(state === 'wrong'));
  }

  /** Nothing was sent. The link has the message ready, for visitors with an email app. Everybody else can read the address. */
  private askForMail(why: string, address: string): void {
    const { subject, text } = contactForm.mail;
    const link = document.createElement('a');
    link.href = `mailto:${person.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${text} ${address}`)}`;
    link.textContent = person.email;
    this.say('failed', `${why} `, link);
  }

  private async submit(): Promise<void> {
    if (this.sending) return;
    const contact = readContact(this.input.value);
    if (typeof contact === 'string') {
      this.say('wrong', contactForm[contact]);
      this.input.focus();
      return;
    }

    const address = 'email' in contact ? contact.email : contact.whatsapp;
    if (!contactForm.endpoint) return this.askForMail(contactForm.notConnected, address);

    this.sending = true;
    this.say('', contactForm.sending);
    try {
      // People never see this field, so whoever fills it in is a robot.
      const trap = String(new FormData(this.form).get('_gotcha'));
      const answer = await fetch(contactForm.endpoint, {
        method: 'POST',
        // The same format as a plain HTML form. With any other the browser asks for permission first, and Google does not answer that.
        body: new URLSearchParams({ ...contact, _gotcha: trap }),
        signal: AbortSignal.timeout(15_000),
      });
      // When the script breaks, Google sends an error page, and mostly with status 200. That is no JSON, so it ends up below as well.
      const { ok } = (await answer.json()) as { ok?: boolean };
      if (!ok) throw new Error('The script did not take the message.');
      this.form.reset();
      this.say('done', contactForm.sent);
    } catch {
      this.askForMail(contactForm.failed, address);
    } finally {
      this.sending = false;
    }
  }
}
