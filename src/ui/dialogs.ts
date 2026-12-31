/** Native dialogs, which trap focus, close on Escape and give focus back by themselves. */
import { byId } from './dom';

export const isDialogOpen = (): boolean => document.querySelector('dialog[open]') !== null;

/** Opens from `openerId`; closes from any [data-close] inside it and from a click on the backdrop. */
export function initDialog(id: string, openerId: string, onOpen?: () => void): HTMLDialogElement {
  const dialog = byId(id, HTMLDialogElement);
  byId(openerId).addEventListener('click', () => {
    dialog.showModal();
    onOpen?.();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || (event.target as Element).closest('[data-close]')) dialog.close();
  });
  return dialog;
}

/** A destructive button that asks for a second click within four seconds. */
export function confirmOnSecondClick(button: HTMLButtonElement, prompt: string, run: () => void): void {
  const label = button.textContent;
  let armed: ReturnType<typeof setTimeout> | undefined;
  const setArmed = (on: boolean) => {
    clearTimeout(armed);
    armed = on ? setTimeout(() => setArmed(false), 4000) : undefined;
    button.textContent = on ? prompt : label;
    button.classList.toggle('is-danger', on);
  };
  button.addEventListener('click', () => {
    const confirmed = armed !== undefined;
    setArmed(!confirmed);
    if (confirmed) run();
  });
}
