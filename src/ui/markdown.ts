/** Page content as safe HTML. Nothing in it loads anything: images become labelled links. */
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { isHttpUrl } from '../core/urls';
import { el, outLink } from './dom';

const FORBID_TAGS = ['style', 'form', 'button', 'textarea', 'select', 'video', 'audio', 'source', 'picture', 'track', 'svg'];
const FORBID_ATTR = ['style', 'srcset', 'id', 'class', 'background'];

function imagePlaceholder(image: HTMLImageElement): HTMLElement {
  const src = image.getAttribute('src');
  const alt = image.alt.trim();
  const label = alt ? `Image: ${alt}` : 'Image';
  return isHttpUrl(src) && !image.closest('a')
    ? outLink(src, label, { class: 'image-link', title: 'Opens the image in a new tab. It is not loaded on this page.' })
    : el('span', { class: 'image-link' }, label);
}

export function renderMarkdown(markdown: string): DocumentFragment {
  const html = marked.parse(markdown, { gfm: true, breaks: true, async: false });
  const fragment = DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true, FORBID_TAGS, FORBID_ATTR }) as unknown as DocumentFragment;
  fragment.querySelectorAll('img').forEach((image) => image.replaceWith(imagePlaceholder(image)));
  fragment.querySelectorAll('a[href]').forEach((link) => {
    if (isHttpUrl(link.getAttribute('href'))) Object.assign(link, { target: '_blank', rel: 'noopener noreferrer' });
    else link.removeAttribute('href'); // relative and in-page links would point at this app
  });
  return fragment;
}
