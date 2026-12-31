/** Opening and closing the studio. A key is the only thing that opens it. */
import { withoutLoading } from '../core/sources';
import { state, update } from './state';
import { writeKey } from './storage';

/** Only call this with a key Jina has accepted. */
export function unlock(key: string, remember: boolean): void {
  writeKey(key, remember);
  update({ jinaKey: key, managingKey: false, gateMessage: '' });
}

/** Forgets the key, which closes the studio and stops everything in flight. */
export function lock(message = ''): void {
  writeKey('', false);
  state.request?.controller.abort();
  state.pageFetches?.controller.abort();
  update({
    jinaKey: '', managingKey: false, gateMessage: message, request: null, pageFetches: null, error: null,
    result: state.result && withoutLoading(state.result),
  });
}
