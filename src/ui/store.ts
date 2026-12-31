/** A small observable store. Views call `watch` with what they depend on and redraw themselves when
    `update` changes it, so no action has to remember which views to refresh. */
type Deps = () => unknown[];
const watchers: { deps: Deps; run: () => void; last: unknown[] }[] = [];
let notifying = false;
let changedMeanwhile = false;

const changed = (a: unknown[], b: unknown[]): boolean => a.some((value, i) => !Object.is(value, b[i]));

/** Runs now, and again whenever one of the values `deps` returns is replaced. */
export function watch(deps: Deps, run: () => void): void {
  watchers.push({ deps, run, last: deps() });
  run();
}

/** Tells every watcher whose values changed. Changes made by a watcher are picked up by the same loop. */
export function notify(): void {
  changedMeanwhile = true;
  if (notifying) return;
  notifying = true;
  try {
    while (changedMeanwhile) {
      changedMeanwhile = false;
      for (const watcher of watchers) {
        const next = watcher.deps();
        if (!changed(next, watcher.last)) continue;
        watcher.last = next;
        watcher.run();
      }
    }
  } finally {
    notifying = false;
  }
}

/** Remembers the last answer until one of its inputs is replaced. */
export function memo<T>(deps: Deps, compute: () => T): () => T {
  let last: { deps: unknown[]; value: T } | null = null;
  return () => {
    const next = deps();
    if (!last || changed(next, last.deps)) last = { deps: next, value: compute() };
    return last.value;
  };
}
