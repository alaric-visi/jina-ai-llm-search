/** Find in results. Matches are painted with the CSS Custom Highlight API, so the page is never edited. */
import { byId, debounce } from './dom';
import { output, state } from './state';
import { watch } from './store';

const MAX_MATCHES = 1000;
const field = byId('find-input', HTMLInputElement);
const count = byId('find-count');
const scroller = byId('results');
const steps = [byId('btn-find-previous', HTMLButtonElement), byId('btn-find-next', HTMLButtonElement)] as const;

let matches: Range[] = [];
let current = 0;

function findIn(root: Element, wanted: string, found: Range[]): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue!.toLowerCase();
    for (let at = text.indexOf(wanted); at !== -1; at = text.indexOf(wanted, at + wanted.length)) {
      if (found.length >= MAX_MATCHES || at + wanted.length > node.nodeValue!.length) return;
      const range = new Range();
      range.setStart(node, at);
      range.setEnd(node, at + wanted.length);
      found.push(range);
    }
  }
}

function paint(): void {
  if (typeof Highlight === 'undefined') return; // older browsers still count and step through matches
  const active = matches[current];
  CSS.highlights.set('find', new Highlight(...matches));
  CSS.highlights.set('find-current', active ? new Highlight(active) : new Highlight());
}

function render(): void {
  const total = matches.length;
  if (!field.value.trim()) count.textContent = '';
  else count.textContent = total ? `${current + 1} of ${total}${total === MAX_MATCHES ? '+' : ''}` : 'None';
  steps.forEach((button) => { button.disabled = total < 2; });
  paint();
}

function refresh(): void {
  const wanted = field.value.trim().toLowerCase();
  matches = [];
  if (wanted && state.result) document.querySelectorAll(`#${state.tab}-view [data-find]`).forEach((root) => findIn(root, wanted, matches));
  current = Math.min(current, Math.max(0, matches.length - 1));
  render();
}

function goTo(index: number): void {
  if (!matches.length) return;
  current = (index + matches.length) % matches.length;
  const match = matches[current]!;
  const details = match.startContainer.parentElement!.closest('details');
  if (details) details.open = true;
  // The match itself, since all of Output is a single element.
  scroller.scrollTop += match.getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight / 2;
  render();
}

const search = debounce(() => {
  current = 0;
  refresh();
  goTo(0);
}, 150);

export function focusFind(): void {
  field.focus();
  field.select();
}

export function initFind(): void {
  field.addEventListener('input', search);
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!search.flush()) goTo(current + (event.shiftKey ? -1 : 1));
    } else if (event.key === 'Escape') {
      event.preventDefault();
      field.value = '';
      search();
      search.flush();
    }
  });
  steps[0].addEventListener('click', () => goTo(current - 1));
  steps[1].addEventListener('click', () => goTo(current + 1));
  // After the views have redrawn, since matches point into what they drew.
  watch(() => [state.result, state.cleanup, state.tab, output()], refresh);
}
