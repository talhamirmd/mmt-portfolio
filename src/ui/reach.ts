import { contactForm, person } from '../content';

/** What the visitor leaves. These are the lines of the email that I get, with a link that opens the chat. */
type Contact = { email: string } | { whatsapp: string; chat: string };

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
  if (digits) return { whatsapp: `+${digits}`, chat: `https://wa.me/${digits}` };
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
      // Holds only the hidden field so far. People never see it, so whoever fills it in is a robot.
      const body = new FormData(this.form);
      body.set('subject', `${contactForm.subject} ${address}`);
      for (const [name, value] of Object.entries(contact)) body.set(name, value);
      const answer = await fetch(contactForm.endpoint, {
        method: 'POST',
        body,
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
      if (!answer.ok) throw new Error(`The form service answered ${answer.status}.`);
      this.form.reset();
      this.say('done', contactForm.sent);
    } catch {
      this.askForMail(contactForm.failed, address);
    } finally {
      this.sending = false;
    }
  }
}
