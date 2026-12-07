let domPurifyPromise: Promise<(typeof import('dompurify'))['default']> | null =
  null;

function loadDOMPurify() {
  domPurifyPromise ??= import('dompurify').then((mod) => mod.default ?? mod);
  return domPurifyPromise;
}

const ALLOWED_ELEMENTS = [
  'p',
  'b',
  'i',
  'strong',
  'em',
  'br',
  'span',
  'ul',
  'ol',
  'li',
];
const ALLOWED_ATTRS = ['class', 'dir'];

export async function safeSetHTML(el: HTMLElement, html: string): Promise<void> {
  const anyProto = Element.prototype as unknown as {
    setHTML?: (
      input: string,
      opts?: { sanitizer?: { elements: string[]; attributes: string[] } },
    ) => void;
  };
  if (typeof anyProto.setHTML === 'function') {
    (el as unknown as {
      setHTML: (
        input: string,
        opts: { sanitizer: { elements: string[]; attributes: string[] } },
      ) => void;
    }).setHTML(html, {
      sanitizer: { elements: ALLOWED_ELEMENTS, attributes: ALLOWED_ATTRS },
    });
    return;
  }

  const DOMPurify = await loadDOMPurify();
  el.innerHTML = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [...ALLOWED_ELEMENTS, '#text'],
    ALLOWED_ATTR: ALLOWED_ATTRS,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
  });
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
