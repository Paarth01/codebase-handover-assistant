// The Ask view script, bundled to media/ask.js (04 section 3.13.3; FR-41, NFR-20, SEC-15). The page is a constant template
// from the extension; this script adds elements with createElement and sets every repository or model string with
// textContent, so no such string is ever parsed as markup. It posts only the messages of protocol.ts, and names a citation
// by its ref, never by a path (FR-42).
import type { AnswerView, ToWebview } from '../extension/protocol';

declare function acquireVsCodeApi(): { postMessage(m: unknown): void; getState(): unknown; setState(s: unknown): void };
const host = acquireVsCodeApi();

interface Saved { requestId: string; view: AnswerView }

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = byId<HTMLFormElement>('ask-form');
const question = byId<HTMLInputElement>('question');
const cancel = byId<HTMLButtonElement>('cancel');
const indexState = byId('index-state');
const status = byId('status');
const error = byId('error');
const result = byId('result');

/** The one way this script makes an element: text only. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}

/** A citation or lead: a real button (Tab, Enter, Space), which posts its ref (O10). */
function opener(label: string, className: string, ref: string): HTMLButtonElement {
  const b = el('button', label, className);
  b.type = 'button';
  b.dataset.ref = ref; // a re-posted answer gives focus back to the same citation
  b.addEventListener('click', () => host.postMessage({ type: 'open', ref }));
  return b;
}

function render(v: AnswerView): void {
  const parts: HTMLElement[] = [];
  if (v.refusal) {
    parts.push(el('h2', 'No verified answer'), el('p', v.refusal.message));
    if (v.refusal.leads.length > 0) {
      const leads = el('ul');
      for (const lead of v.refusal.leads) {
        const li = el('li');
        li.append(opener(lead.label, 'lead', lead.ref), el('span', ' unverified lead', 'verdict'));
        leads.append(li);
      }
      parts.push(el('h3', 'Unverified leads (retrieved files, not checked)'), leads);
    }
  } else {
    parts.push(el('h2', `Answer at commit ${v.sha}`));
    const claims = el('ol');
    for (const c of v.claims) {
      const li = el('li');
      const cites = el('ul');
      for (const x of c.citations) {
        const cite = el('li');
        cite.append(opener(x.label, 'cite', x.ref), el('span', ` ${x.verdict}`, 'verdict'));
        if (x.freshness) cite.append(el('span', ` · ${x.freshness}`, 'verdict')); // FR-31 in words (NFR-20)
        cite.append(el('pre', x.excerpt.join('\n')));
        cites.append(cite);
      }
      li.append(el('p', c.text, 'claim'), cites);
      claims.append(li);
    }
    parts.push(claims);
    if (v.unsupported.length > 0) {
      const removed = el('ul');
      for (const u of v.unsupported) {
        const li = el('li');
        li.append(el('span', u.text, 'claim'), el('span', ` (${u.reasons.join(', ')})`, 'verdict'));
        removed.append(li);
      }
      parts.push(el('h3', 'Unsupported claims (removed by the validator)'), removed);
    }
  }
  if (v.recheck) parts.push(el('p', v.recheck, 'notice'));
  parts.push(el('p', v.notice, 'notice'));
  result.replaceChildren(...parts);
}

// The extension decides which request is current: it aborts a replaced request and drops its result, and forgets a
// cancelled one. This view only ignores the requests it replaced or cancelled itself.
let current: string | undefined;
const dropped = new Set<string>();
let n = 0;
let shownQa: number | undefined; // the answer rendered: a recheck re-posts it (CHA-88), which is no new answer (NFR-20)

function settle(requestId: string): void {
  if (requestId !== current) return;
  current = undefined;
  cancel.disabled = true;
}

form.addEventListener('submit', (e) => {
  e.preventDefault(); // Enter in the box submits natively
  if (question.value.trim() === '') return;
  if (current) { // superseded: cancelled as the Cancel button does, so an answer that beat this message unbinds its citations
    host.postMessage({ type: 'cancel', requestId: current });
    dropped.add(current);
  }
  current = `r${Date.now().toString(36)}-${n++}`;
  host.postMessage({ type: 'ask', requestId: current, question: question.value });
  cancel.disabled = false;
  error.textContent = '';
  status.textContent = 'Asking…';
});

cancel.addEventListener('click', () => {
  if (!current) return;
  host.postMessage({ type: 'cancel', requestId: current });
  dropped.add(current);
  settle(current);
  status.textContent = 'Cancelled.';
  question.focus();
});

window.addEventListener('message', (event: MessageEvent<ToWebview>) => {
  const m = event.data;
  switch (m.type) {
    case 'state':
      indexState.textContent = `${m.index} Model provider: ${m.provider}${m.cloudBlocked ? ', blocked by cha.blockCloudProviders' : ''}.`;
      return;
    case 'pending':
      if (dropped.has(m.requestId)) return;
      current = m.requestId;
      cancel.disabled = false;
      error.textContent = '';
      status.textContent = 'Asking…';
      return;
    case 'answer': {
      if (dropped.has(m.requestId)) return;
      const again = m.requestId !== current && m.view.qaId === shownQa; // a re-post of the shown answer, not the reply asked for
      settle(m.requestId);
      error.textContent = '';
      // A recheck re-posts the shown answer (CHA-88): a keyboard user keeps the citation they were on, and the status line
      // announces the recheck, or says the labels are gone, never a new answer (NFR-20).
      const focused = result.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.ref : undefined;
      render(m.view);
      shownQa = m.view.qaId;
      if (focused) Array.from(result.querySelectorAll('button')).find((b) => b.dataset.ref === focused)?.focus();
      host.setState({ requestId: m.requestId, view: m.view } satisfies Saved);
      const unsupported = m.view.unsupported.length;
      const line = m.view.refusal ? (again ? status.textContent ?? '' : m.view.refusal.message)
        : m.view.recheck ?? (again ? `Citations as verified at commit ${m.view.sha.slice(0, 7)}.`
          : `Answer ready: ${m.view.claims.length} claims, ${unsupported} unsupported.`);
      if (status.textContent !== line) status.textContent = line; // the same line set again could be announced again
      return;
    }
    case 'error':
      if (dropped.has(m.requestId)) return;
      settle(m.requestId);
      shownQa = undefined;
      result.replaceChildren();
      host.setState(null); // A9: a restart must not bring back the answer this error replaced
      status.textContent = '';
      error.textContent = `Error: ${m.message}`;
      return;
    case 'requestSnapshot': {
      const tagCounts: Record<string, number> = {};
      document.body.querySelectorAll('*').forEach((e) => {
        const tag = e.tagName.toLowerCase();
        tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
      });
      host.postMessage({
        type: 'snapshot', text: (document.body.textContent ?? '').slice(0, 200_000), tagCounts,
        tabindexes: Array.from(document.querySelectorAll<HTMLElement>('[tabindex]'), (e) => e.tabIndex),
      });
      return;
    }
  }
});

// A restart shows the last answer kept by setState (A9); `ready` asks the extension for the state and its latest result.
const saved = host.getState() as Saved | null | undefined;
if (saved?.view) {
  render(saved.view);
  shownQa = saved.view.qaId;
}
host.postMessage({ type: 'ready' });
