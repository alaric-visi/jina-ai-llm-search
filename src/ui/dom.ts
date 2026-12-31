/** Small helpers for finding and building elements. */

/** Looks an element up by id and checks its type, so a mismatch with index.html fails at start-up. */
export function byId<T extends Element = HTMLElement>(id: string, type?: abstract new () => T): T {
  const node = document.getElementById(id);
  if (!node || !(node instanceof (type ?? HTMLElement))) throw new Error(`index.html has no matching #${id}`);
  return node as unknown as T;
}

type Child = Node | string | number | null | undefined | false | Child[];
type Props = {
  class?: string;
  data?: Record<string, string>;
  /** CSS properties, custom ones included. */
  css?: Record<string, string>;
  on?: { [E in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[E]) => void };
  [attribute: string]: unknown;
};

/** Builds an element. Text children are always inserted as text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  const { class: className, data, css, on, ...attributes } = props ?? {};
  if (className) node.className = className;
  Object.assign(node.dataset, data);
  Object.entries(css ?? {}).forEach(([name, value]) => node.style.setProperty(name, value));
  Object.entries(on ?? {}).forEach(([type, listener]) => node.addEventListener(type, listener as EventListener));
  Object.entries(attributes).forEach(([name, value]) => {
    if (value !== null && value !== undefined && value !== false) node.setAttribute(name, value === true ? '' : String(value));
  });
  append(node, children);
  return node;
}

function append(parent: Node, children: Child[]): void {
  children.forEach((child) => {
    if (Array.isArray(child)) append(parent, child);
    else if (child !== null && child !== undefined && child !== false) parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  });
}

export const button = (label: Child, onClick: (event: MouseEvent) => void, props: Props = {}): HTMLButtonElement => (
  el('button', { type: 'button', class: 'btn btn-xs', ...props, on: { click: onClick } }, label));

export const outLink = (href: string, label: string, props: Props = {}): HTMLAnchorElement => (
  el('a', { href, target: '_blank', rel: 'noopener noreferrer', ...props }, label));

/** Swaps in new content; whatever had focus gets it back if its `data-focus` key is still there. */
export function replaceKeepingFocus(container: HTMLElement, ...nodes: Node[]): void {
  const active = document.activeElement;
  const key = active instanceof HTMLElement && container.contains(active) ? active.dataset.focus : undefined;
  container.replaceChildren(...nodes);
  if (key) [...container.querySelectorAll<HTMLElement>('[data-focus]')].find((node) => node.dataset.focus === key)?.focus();
}

/** Marks which button of a group is pressed, by the value in its data attribute. */
export function setPressed(buttons: Iterable<HTMLElement>, attribute: string, value: string): void {
  for (const node of buttons) node.setAttribute('aria-pressed', String(node.dataset[attribute] === value));
}

/** Updates a field without disturbing one that's being typed in. */
export function syncField(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  if (document.activeElement !== field && field.value !== value) field.value = value;
}

export function debounce(run: () => void, ms: number): (() => void) & { flush(): boolean; cancel(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const schedule = () => {
    cancel();
    timer = setTimeout(() => { timer = undefined; run(); }, ms);
  };
  /** Runs now if a call was waiting; says whether one was. */
  const flush = () => {
    if (timer === undefined) return false;
    cancel();
    run();
    return true;
  };
  return Object.assign(schedule, { flush, cancel });
}
