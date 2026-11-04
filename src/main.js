// Styles are linked from index.html (src/styles/index.css) so they apply before first paint.

import wedding from '../content/wedding.json';
import { resolveGuest, shouldPlayIntro, markIntroSeen, replayUrl } from './guest.js';
import { renderSite, startCountdown, ceremonyStart, longDate, rsvpOpen } from './site.js';
import { initRsvp } from './rsvp.js';
import { initReplySheet } from './replysheet.js';
import { initUploads } from './uploads.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let entrancesModule = null;
async function entrances() {
  if (reducedMotion) return;
  entrancesModule = await import('./entrances.js');
  entrancesModule.playEntrances();
}

async function boot() {
  const guest = resolveGuest();

  renderSite(wedding, guest);
  startCountdown(ceremonyStart(wedding));
  // The opening and the RSVP are part of every invitation now, named or not;
  // the RSVP still disappears from the wedding day on, when the site becomes
  // the day's programme.
  const rsvp = rsvpOpen(wedding);
  if (rsvp) {
    document.getElementById('rsvp').hidden = false;
    initReplySheet(); // listens for rsvp:sent, so it goes first
    initRsvp({ guest });
  }
  initUploads();

  const replay = document.getElementById('replay');
  replay.href = replayUrl();
  replay.hidden = false;

  if (!shouldPlayIntro()) {
    entrances();
    return;
  }

  // Drop replay=1 from the address bar so a refresh behaves like a normal visit.
  const url = new URL(location.href);
  if (url.searchParams.has('replay')) {
    url.searchParams.delete('replay');
    history.replaceState(null, '', url);
  }

  const { runIntro } = await import('./intro.js');
  runIntro({
    guest,
    names: wedding.couple.display || wedding.couple.names.join(' & '),
    initials: wedding.couple.names.map((n) => n[0]),
    date: longDate(wedding),
    reducedMotion,
    replyBody: rsvp ? document.getElementById('rsvp-body') : null,
    // The hero settles while the card is still lifting away; scroll positions
    // are re-measured once the page is unlocked.
    onLeave: () => { markIntroSeen(); entrances(); },
    onDone: () => entrancesModule?.refresh(),
  });
}

boot();
