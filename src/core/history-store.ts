/** Saved results in this browser's IndexedDB. Every call rejects if the browser doesn't allow it. */
import { expiredIds, UNPINNED_LIMIT, type HistoryEntry } from './history';

const DATABASE = 'llm-search';
const STORE = 'history';

let database: Promise<IDBDatabase> | null = null;

function open(version?: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, version);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const db = request.result;
      if (db.objectStoreNames.contains(STORE)) return resolve(db);
      // Left without its store by an interrupted first run: a higher version runs the upgrade again.
      db.close();
      open(db.version + 1).then(resolve, reject);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('History is open in another tab'));
  });
}

/** Runs one transaction and resolves, once it has committed, with the result of the request `run` returns. */
async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  database ??= open();
  const db = await database;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = run(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const loadEntries = async (): Promise<HistoryEntry[]> => (
  await transact('readonly', (store) => store.getAll() as IDBRequest<HistoryEntry[]>)) ?? [];

export const deleteEntries = (ids: readonly string[]): Promise<unknown> => transact('readwrite', (store) => ids.forEach((id) => store.delete(id)));

export const clearEntries = (): Promise<unknown> => transact('readwrite', (store) => store.clear());

/** Saves an entry, then drops the oldest unpinned ones past the limit. */
export async function saveEntry(entry: HistoryEntry): Promise<void> {
  await transact('readwrite', (store) => store.put(entry));
  // Counting first avoids reading back every saved page when there is nothing to drop.
  const count = await transact('readonly', (store) => store.count()) ?? 0;
  if (count <= UNPINNED_LIMIT) return;
  const expired = expiredIds(await loadEntries());
  if (expired.length) await deleteEntries(expired);
}
