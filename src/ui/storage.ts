/** Saved preferences. Storage can be blocked or full, so every access may quietly fail. */
const PREFIX = 'llm-search:';
const KEY = `${PREFIX}jinaKey`;

function attempt<T>(run: () => T): T | null {
  try {
    return run();
  } catch {
    return null;
  }
}

export const readSetting = (name: string): string | null => attempt(() => localStorage.getItem(PREFIX + name));

/** Null or '' removes the setting, which is how defaults are stored. */
export function writeSetting(name: string, value: string | null): void {
  attempt(() => (value ? localStorage.setItem(PREFIX + name, value) : localStorage.removeItem(PREFIX + name)));
}

/** Flags are stored only while they differ from their default. */
export const readFlag = (name: string, byDefault: boolean): boolean => (readSetting(name) ?? String(byDefault)) === 'true';
export const writeFlag = (name: string, on: boolean, byDefault: boolean): void => writeSetting(name, on === byDefault ? null : String(on));

export function clearSettings(): void {
  attempt(() => Object.keys(localStorage).filter((name) => name.startsWith(PREFIX)).forEach((name) => localStorage.removeItem(name)));
}

// --- The API key: this tab only, unless the user asks to be remembered -------------------------------
export const readKey = (): string => attempt(() => sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY)) ?? '';

export const isKeyRemembered = (): boolean => attempt(() => localStorage.getItem(KEY)) !== null;

export function writeKey(key: string, remember: boolean): void {
  attempt(() => { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); });
  if (key) attempt(() => (remember ? localStorage : sessionStorage).setItem(KEY, key));
}

/** Earlier versions saved whatever was typed, under another name, without checking it with Jina. */
export function dropUncheckedKey(): void {
  attempt(() => { sessionStorage.removeItem(`${PREFIX}apiKey`); localStorage.removeItem(`${PREFIX}apiKey`); });
}
