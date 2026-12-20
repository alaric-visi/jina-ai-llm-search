import type { marked as MarkedNamespace } from 'marked';
import type DOMPurifyNamespace from 'dompurify';

declare global {
  interface Window {
    marked?: typeof MarkedNamespace;
    DOMPurify?: typeof DOMPurifyNamespace;
  }
}
