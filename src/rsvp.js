import { firestore, hasFirestore, warmUp } from './firebase.js';
import { ownerId, store, withTimeout } from './identity.js';

const $ = (id) => document.getElementById(id);

// Message shown once a reply lands, keyed by the attendance choice.
const DONE = {
  yes: 'Thank you! We’re so glad you’ll be with us on the day.',
  no: 'Thank you for letting us know. You’ll be missed, and we’re grateful for your kind wishes.',
  zoom: 'Wonderful — we’ll be glad to have you join us over Zoom.',
};

export function initRsvp({ guest } = {}) {
  if (!hasFirestore) {
    $('rsvp-soon').hidden = false;
    return;
  }

  const form = $('rsvp-form');
  const status = $('rsvp-status');
  const button = $('rsvp-submit');
  const choice = $('rsvp-attending');
  const radios = [...form.elements.attending];
  const docId = ownerId();
  const sentKey = `deeroy26:rsvp:${docId}`;
  const sent = store.get(sentKey);

  form.hidden = false;
  // Prefill: what this browser sent before. Always editable.
  if (sent?.attending) radios.forEach((r) => { r.checked = r.value === sent.attending; });
  if (sent) document.dispatchEvent(new CustomEvent('rsvp:sent', { detail: sent }));
  if (sent) { setStatus('done', 'We have your RSVP. You can change it below.'); button.textContent = 'Update RSVP'; }
  radios.forEach((r) => r.addEventListener('change', () => choice.removeAttribute('aria-invalid')));

  form.addEventListener('focusin', () => warmUp('firestore'), { once: true });

  function setStatus(kind, text) {
    status.dataset.kind = kind;
    status.textContent = text;
  }

  let busy = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return; // double-submit guard

    const picked = radios.find((r) => r.checked);
    if (!picked) {
      choice.setAttribute('aria-invalid', 'true');
      radios[0].focus();
      return setStatus('error', 'Please let us know whether you can attend.');
    }
    const attending = picked.value; // 'yes' | 'no' | 'zoom'

    busy = true;
    form.setAttribute('aria-busy', 'true');
    button.disabled = true;
    setStatus('loading', 'Sending…');

    try {
      const { db, fs } = await withTimeout(firestore(), 20000);
      const ref = fs.doc(db, 'rsvps', docId);
      const data = { attending, updatedAt: fs.serverTimestamp() };
      // createdAt is set once; the rules reject changing it. Try the likely
      // path first and fall back to the other if the document state differs.
      const create = () => fs.setDoc(ref, { ...data, createdAt: fs.serverTimestamp() });
      const update = () => fs.updateDoc(ref, data);
      const [first, second] = store.get(sentKey) ? [update, create] : [create, update];
      try {
        await withTimeout(first(), 20000);
      } catch (err) {
        if (err.code !== 'permission-denied' && err.code !== 'not-found') throw err;
        await withTimeout(second(), 20000);
      }
      store.set(sentKey, { attending, at: new Date().toISOString() });
      // `fresh` marks a just-sent reply (create or update), so the invitation
      // can enter the celebration on its own; the load-time dispatch omits it.
      document.dispatchEvent(new CustomEvent('rsvp:sent', { detail: { attending, fresh: true } }));
      setStatus('done', DONE[attending] || DONE.yes);
      button.textContent = 'Update RSVP';
    } catch (err) {
      console.error('RSVP failed', err);
      const offline = err.code === 'unavailable' || err.code === 'timeout' || !navigator.onLine;
      setStatus('error', offline
        ? 'We couldn’t reach the server. Check your connection and try again. Nothing was saved.'
        : 'Sorry, your RSVP didn’t go through. Please try again. Nothing was saved.');
    } finally {
      busy = false;
      form.removeAttribute('aria-busy');
      button.disabled = false;
    }
  });
}
