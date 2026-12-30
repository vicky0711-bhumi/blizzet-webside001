import React from 'react';

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'div',
  'span',
  'a',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td'
]);

const STRIP_CONTENT_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript']);

function isSafeHref(raw: string): boolean {
  const val = raw.trim();
  if (!val) return false;
  if (val.startsWith('/') && !val.startsWith('//')) return true;
  if (val.startsWith('#')) return true;
  try {
    const u = new URL(val);
    return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:';
  } catch {
    return false;
  }
}

/**
 * Strips dangerous tags/attributes from HTML while keeping safe formatting markup
 * for storage and the Shopify-style rich text editor.
 */
export function sanitizeRichHtml(input: string): string {
  if (!input) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return input
      .replace(/<(script|style|iframe|object|embed|noscript)[\s\S]*?<\/\1>/gi, '')
      .replace(/on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');
  }

  const doc = new DOMParser().parseFromString(input, 'text/html');

  const cleanNode = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        continue;
      }
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        const tag = el.tagName.toLowerCase();
        if (STRIP_CONTENT_TAGS.has(tag)) {
          el.remove();
          continue;
        }
        cleanNode(el);
        if (!ALLOWED_TAGS.has(tag)) {
          while (el.firstChild) {
            node.insertBefore(el.firstChild, el);
          }
          el.remove();
          continue;
        }
        const attrs = Array.from(el.attributes);
        for (const attr of attrs) {
          const name = attr.name.toLowerCase();
          if (tag === 'a' && name === 'href' && isSafeHref(attr.value)) {
            el.setAttribute('rel', 'noopener noreferrer');
            el.setAttribute('target', '_blank');
          } else if (tag === 'a' && (name === 'rel' || name === 'target')) {
            continue;
          } else {
            el.removeAttribute(attr.name);
          }
        }
      }
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML.trim();
}

export function looksLikeHtml(text: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(text || '');
}

export function stripHtmlToText(input: string): string {
  return (input || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function domNodeToReact(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (STRIP_CONTENT_TAGS.has(tag)) return null;

  const children = Array.from(el.childNodes).map((c, idx) =>
    domNodeToReact(c, `${key}-${idx}`)
  );

  if (!ALLOWED_TAGS.has(tag)) {
    return React.createElement(React.Fragment, { key }, ...children);
  }

  if (tag === 'br') return React.createElement('br', { key });
  if (tag === 'hr') {
    return React.createElement('hr', { key, className: 'my-3 border-stone-200' });
  }

  const classMap: Record<string, string> = {
    p: 'mb-2 last:mb-0',
    ul: 'list-disc pl-5 mb-2 space-y-1',
    ol: 'list-decimal pl-5 mb-2 space-y-1',
    h1: 'text-lg font-bold text-stone-900 mt-3 mb-1.5',
    h2: 'text-base font-bold text-stone-900 mt-3 mb-1.5',
    h3: 'text-sm font-bold text-stone-900 mt-2.5 mb-1',
    h4: 'text-sm font-semibold text-stone-900 mt-2 mb-1',
    blockquote: 'border-l-2 border-stone-300 pl-3 italic text-stone-600 my-2',
    a: 'text-orange-600 underline hover:text-orange-700',
    table: 'w-full border-collapse my-2 text-xs',
    th: 'border border-stone-200 bg-stone-50 px-2 py-1 text-left font-semibold',
    td: 'border border-stone-200 px-2 py-1'
  };

  const props: Record<string, unknown> = { key };
  if (classMap[tag]) props.className = classMap[tag];
  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    if (isSafeHref(href)) {
      props.href = href;
      props.target = '_blank';
      props.rel = 'noopener noreferrer';
    } else {
      return React.createElement('span', { key }, ...children);
    }
  }

  return React.createElement(tag, props, ...children);
}

/**
 * Safely renders HTML or plain-text product descriptions as pure React nodes
 * without dangerouslySetInnerHTML.
 */
export function renderSafeRichText(raw: string): React.ReactNode {
  if (!raw || !raw.trim()) return null;
  if (!looksLikeHtml(raw)) {
    return React.createElement(
      React.Fragment,
      null,
      raw.split(/\n+/).map((line, i) =>
        React.createElement('p', { key: i, className: 'mb-1.5 last:mb-0' }, line)
      )
    );
  }
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return React.createElement('p', null, stripHtmlToText(raw));
  }
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  return Array.from(doc.body.childNodes).map((n, idx) => domNodeToReact(n, `rt-${idx}`));
}
