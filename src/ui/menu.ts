/** The full-screen list that replaces the menu on small windows. */
export class Menu {
  private readonly root = document.documentElement;
  private readonly button = document.querySelector<HTMLButtonElement>('.menu-button')!;
  private readonly header = document.querySelector<HTMLElement>('.top')!;
  /** Everything behind the list. It can not be reached while the list is open. */
  private readonly behind = document.querySelectorAll<HTMLElement>('main, .closing, .rail, .skip');

  constructor(private readonly onChange: (open: boolean) => void) {
    this.button.addEventListener('click', () => this.set(!this.open));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.open) {
        this.set(false);
        this.button.focus();
      }
    });
    // Links in the list and the name at the top close it. The jump itself is handled elsewhere.
    this.header.addEventListener('click', (event) => {
      if ((event.target as Element).closest('a')) this.set(false);
    });
    matchMedia('(min-width: 980px)').addEventListener('change', (event) => {
      if (event.matches) this.set(false);
    });
  }

  get open(): boolean {
    return this.root.classList.contains('menu-open');
  }

  set(open: boolean): void {
    if (open === this.open) return;
    this.root.classList.toggle('menu-open', open);
    this.button.setAttribute('aria-expanded', String(open));
    this.button.textContent = open ? 'Close' : 'Menu';
    for (const element of this.behind) element.inert = open;
    this.onChange(open);
  }
}
