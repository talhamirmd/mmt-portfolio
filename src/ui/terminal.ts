import { eggs, navigation, person, site, skills } from '../content';

type Line = HTMLElement;

const line = (className = '', ...parts: (string | Node)[]): Line => {
  const p = document.createElement('p');
  p.className = className;
  p.append(...parts);
  return p;
};

const link = (href: string, label: string): HTMLAnchorElement => {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = label;
  if (!href.startsWith('mailto:')) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return a;
};

/** Two columns: a name, and what belongs to it. */
const table = (className: string, rows: { name: string; items: string }[]): HTMLElement => {
  const list = document.createElement('dl');
  list.className = className;
  for (const { name, items } of rows) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = name;
    dd.textContent = items;
    row.append(dt, dd);
    list.append(row);
  }
  return list;
};

const HELP = [
  { name: 'about', items: 'who I am' },
  { name: 'education', items: 'where I studied' },
  { name: 'experience', items: 'my career so far' },
  { name: 'skills', items: 'tools I work with' },
  { name: 'projects', items: 'things I built' },
  { name: 'certificates', items: 'what I passed' },
  { name: 'contact', items: 'how to reach me' },
  { name: 'resume', items: 'open my resume' },
  { name: 'clear', items: 'empty this window' },
];

/**
 * The terminal in the skills section. Whatever the visitor types is only ever
 * added as plain text, never as HTML.
 */
export class Terminal {
  private readonly body = document.getElementById('term-body')!;
  private readonly out = document.getElementById('term-out')!;
  private readonly form = document.getElementById('term-form') as HTMLFormElement;
  private readonly input = document.getElementById('term-input') as HTMLInputElement;
  private readonly history: string[] = [];
  private recall = 0;
  private draft = '';

  constructor(private readonly openSection: (id: string) => void) {
    this.out.setAttribute('role', 'log');
    this.out.setAttribute('aria-label', 'Terminal output');
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      const text = this.input.value.trim();
      this.input.value = '';
      this.run(text);
    });
    this.input.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      this.browse(event.key === 'ArrowUp' ? -1 : 1);
    });
    // A click anywhere in the window starts typing, unless it selects text or follows a link.
    this.body.addEventListener('click', (event) => {
      if ((event.target as Element).closest('a, input') || !getSelection()?.isCollapsed) return;
      if (matchMedia('(pointer: fine)').matches) this.input.focus({ preventScroll: true });
    });
  }

  /** The arrow keys bring back earlier commands. */
  private browse(step: number): void {
    if (this.recall === this.history.length) this.draft = this.input.value;
    this.recall = Math.min(this.history.length, Math.max(0, this.recall + step));
    this.input.value = this.history[this.recall] ?? this.draft;
    this.input.setSelectionRange(this.input.value.length, this.input.value.length);
  }

  private print(...lines: Line[]): void {
    this.out.append(...lines);
    while (this.out.childElementCount > 120) this.out.firstElementChild!.remove();
    this.body.scrollTop = this.body.scrollHeight;
  }

  private run(text: string): void {
    if (text && this.history.at(-1) !== text) this.history.push(text);
    this.recall = this.history.length;
    this.draft = '';

    const prompt = document.createElement('span');
    prompt.className = 'g';
    prompt.textContent = '$';
    this.print(line('term-line term-gap', prompt, ` ${text}`));
    if (!text) return;

    const command = text.toLowerCase().replace(/\s+/g, ' ');
    if (command === 'clear') return this.out.replaceChildren();
    if (command === 'help') return this.print(table('groups commands', HELP));
    if (command === skills.command || command === 'skills') return this.print(table('groups', skills.groups));
    if (navigation.some((n) => n.id === command)) {
      this.print(line('d', `Opening ${command}...`));
      return this.openSection(command);
    }
    if (command === 'resume') {
      this.print(line('', 'Opening ', link(site.resume, site.resume), ' in a new tab.'));
      window.open(site.resume, '_blank', 'noopener,noreferrer');
      return;
    }
    if (command === eggs.hire.command) {
      return this.print(
        line('g', eggs.hire.reply),
        line('', link(`mailto:${person.email}`, person.email)),
        line('', link(person.linkedin, person.linkedinLabel)),
      );
    }
    if (command.startsWith('sudo')) return this.print(line('', 'Nice try. That one needs a different command.'));
    this.print(line('', `I don’t know "${text}" yet. Type help to see what works.`));
  }
}
