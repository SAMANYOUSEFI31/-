/**
 * Text the user typed that is still sitting in a field on screen (ADR-050).
 *
 * Every automatic reload asks this first, so a form is protected without having to remember to
 * register itself. A field whose own code already keeps a draft and reports its dirty state
 * (formDrafts.ts) opts out with `data-draft-kept`; otherwise a saved note would count forever.
 */
type TextElement = HTMLInputElement | HTMLTextAreaElement;

/** The field's text when the user first entered it. */
const before = new Map<TextElement, string>();
/** A search box holds a question, not work: losing it costs nothing, so it never holds an update. */
const NOT_TEXT = new Set(['search', 'checkbox', 'radio', 'button', 'submit', 'range', 'file', 'color', 'hidden']);

function asTextElement(target: EventTarget | null): TextElement | null {
  const el = target as TextElement | null;
  if (!el || (el.tagName !== 'TEXTAREA' && el.tagName !== 'INPUT')) return null;
  if (el.tagName === 'INPUT' && NOT_TEXT.has(el.type)) return null;
  return el.dataset?.draftKept === undefined ? el : null;
}

export function rememberField(target: EventTarget | null): void {
  const el = asTextElement(target);
  if (el && !before.has(el)) before.set(el, el.value);
}

export function hasTypedText(): boolean {
  for (const [el, value] of before) {
    if (!el.isConnected) before.delete(el);
    // Emptying a field that had text is a change too.
    else if (el.value.trim() !== value.trim()) return true;
  }
  return false;
}

export function installTypedTextTracking(doc: Document = document): void {
  doc.addEventListener('focusin', (e) => rememberField(e.target), true);
}
