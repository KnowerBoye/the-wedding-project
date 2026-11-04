// The invitation is personalised by one link parameter:
//   ?i=<Name>  → a special invite, greeted by name ("Dear Ama,").
//   no ?i=     → a normal invite, greeted as "Dear Friend".
// Both get the same flow — the opening, the RSVP and the replay link. The name
// only changes the words, never which features show.

// The ?i= value as a display name: trimmed, single-spaced. Missing or empty → null,
// which the site reads as a normal "Dear Friend" invite.
function rawName() {
  const raw = new URLSearchParams(location.search).get('i');
  if (raw === null) return null;
  const name = raw.trim().replace(/\s+/g, ' ');
  return name || null;
}

export function resolveGuest() {
  const name = rawName();
  return { name: name ? name.slice(0, 80) : null, known: Boolean(name) };
}

// First-open bookkeeping, keyed by the invite name so a named guest and an
// unnamed visitor are each shown the opening once (unnamed visitors share the
// '_friend' key). Storage may be unavailable (private mode); then it plays every time.
const openedKey = () => `deeroy26:opened:${rawName() || '_friend'}`;

export function shouldPlayIntro() {
  if (new URLSearchParams(location.search).get('replay') === '1') return true;
  try { return !localStorage.getItem(openedKey()); } catch { return true; }
}

export function markIntroSeen() {
  try { localStorage.setItem(openedKey(), new Date().toISOString()); } catch { /* ignore */ }
}

// Link to watch the opening again: this same invite, with replay=1.
export function replayUrl() {
  const url = new URL(location.href);
  const name = rawName();
  if (name) url.searchParams.set('i', name); else url.searchParams.delete('i');
  url.searchParams.set('replay', '1');
  url.hash = '';
  return url.toString();
}
