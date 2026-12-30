// Finding and pressing controls on behalf of a cursor that cannot click, or cannot aim finely.
import { dateDraft } from "./calibrate";

const CLICKABLE = "a[href],button,input:not([type=hidden]),select,textarea,summary,label,[contenteditable=true],[role=button],[role=link],[role=tab],[role=menuitem],[role=menuitemradio],[role=option],[role=switch],[role=radio],[role=checkbox]";
/** Areas that handle the cursor themselves (the aim test, the scroll strips). */
const OFF = "[data-neuro-off]";

export type TextField = HTMLInputElement | HTMLTextAreaElement | HTMLElement;
const NOT_TEXT = /^(checkbox|radio|button|submit|reset|file|range|color|image|hidden)$/;
export function textField(el: Element | null): TextField | null {
  if (el instanceof HTMLTextAreaElement) return el.disabled || el.readOnly ? null : el;
  if (el instanceof HTMLInputElement) return NOT_TEXT.test(el.type) || el.disabled || el.readOnly ? null : el;
  return el instanceof HTMLElement && el.isContentEditable ? el : null;
}

function control(el: Element | null): HTMLElement | null {
  if (!el || el.closest(OFF)) return null;
  const hit = el.closest<HTMLElement>(CLICKABLE);
  return !hit || hit.matches(":disabled,[aria-disabled=true]") ? null : hit;
}

/** The control under the point, else the closest one within `reach` pixels that is really visible there. */
export function findTarget(x: number, y: number, reach: number): HTMLElement | null {
  const under = document.elementFromPoint(x, y);
  if (!under || under.closest(OFF)) return null;
  const direct = control(under);
  if (direct || reach <= 0) return direct;
  for (const r of [reach / 3, (reach * 2) / 3, reach]) {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const near = control(document.elementFromPoint(x + r * Math.cos(a), y + r * Math.sin(a)));
      if (near) return near;
    }
  }
  return null;
}

function write(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  // The prototype setter, so React sees the change exactly as it sees typing.
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  if (!(el instanceof HTMLTextAreaElement)) el.dispatchEvent(new Event("change", { bubbles: true }));
}
export const chooseOption = (el: HTMLSelectElement, value: string) => write(el, value);

const drafts = new WeakMap<Element, string>();   // dates: the field itself only accepts a complete one
export const isDate = (el: Element) => el instanceof HTMLInputElement && el.type === "date";
export function fieldText(el: TextField): string {
  if (isDate(el)) return drafts.get(el) ?? (el as HTMLInputElement).value;
  return "value" in el ? String(el.value) : el.textContent ?? "";
}

/** Types `text` at the caret; null deletes one character back. */
export function typeInto(el: TextField, text: string | null) {
  if (isDate(el)) {
    const before = fieldText(el).replace(/\D/g, "");
    const draft = dateDraft(text === null ? before.slice(0, -1) : before + text);
    drafts.set(el, draft);
    write(el as HTMLInputElement, draft.length === 10 ? draft : "");
    return;
  }
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    el.focus();
    if (text === null) document.execCommand("delete"); else document.execCommand("insertText", false, text);
    return;
  }
  const v = el.value;
  // Email and number fields have no caret position to read: type at the end.
  let from = el.selectionStart ?? v.length, to = el.selectionEnd ?? v.length;
  if (text === null && from === to) from = Math.max(0, from - ([...v.slice(0, from)].at(-1)?.length ?? 0));
  const next = v.slice(0, from) + (text ?? "") + v.slice(to);
  if (text !== null && el.maxLength >= 0 && next.length > el.maxLength) return;
  write(el, next);
  to = from + (text?.length ?? 0);
  if (el.selectionStart !== null) el.setSelectionRange(to, to);
}

/** Presses a control as a click would. Lists of options go to `pick`: browsers only open their own list for a real click. */
export function press(el: HTMLElement, x: number, y: number, pick: (s: HTMLSelectElement) => void) {
  if (el instanceof HTMLSelectElement) { pick(el); return; }
  const field = textField(el);
  if (field) { field.focus(); return; }
  if (el instanceof HTMLInputElement && el.type === "range") {
    const r = el.getBoundingClientRect(), lo = Number(el.min || 0), hi = Number(el.max || 100);
    el.focus({ preventScroll: true });
    write(el, String(lo + Math.min(1, Math.max(0, (x - r.left) / r.width)) * (hi - lo)));
    return;
  }
  // A new tab needs a real click too; the same tab always works, and Back returns.
  if (el instanceof HTMLAnchorElement && el.target === "_blank" && !navigator.userActivation?.isActive) { location.assign(el.href); return; }
  if (!el.closest("[data-neuro-ui]")) el.focus({ preventScroll: true });
  const at = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, view: window };
  el.dispatchEvent(new PointerEvent("pointerdown", { ...at, pointerType: "mouse", isPrimary: true, buttons: 1 }));
  el.dispatchEvent(new MouseEvent("mousedown", { ...at, buttons: 1 }));
  el.dispatchEvent(new PointerEvent("pointerup", { ...at, pointerType: "mouse", isPrimary: true }));
  el.dispatchEvent(new MouseEvent("mouseup", at));
  el.click();
}

/** What the scroll strips move: the scrolling area the cursor was last over, else an open dialog's, else the page. */
export function scrollerAt(x: number, y: number): Element {
  const scrolls = (el: Element) => el.scrollHeight > el.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(el).overflowY);
  for (let el = document.elementFromPoint(x, y); el && el !== document.body && el !== document.documentElement; el = el.parentElement) if (scrolls(el)) return el;
  const dialog = [...document.querySelectorAll("[aria-modal=true]")].at(-1);
  const inside = dialog ? [dialog, ...dialog.querySelectorAll("*")].find(scrolls) : null;
  return inside ?? document.scrollingElement ?? document.documentElement;
}
