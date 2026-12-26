// State shared by the city and station zones (same origin), plus the zone transition.
// Each zone is its own page, so leaving one frees its renderer, audio, listeners and loop.
const KEY = 'bhashaverse.session';
const DEFAULTS = {
  player: 'guest', language: 'en', difficulty: 'beginner', quality: null, sensitivity: 1,
  master: 0.8, ambient: 0.6, thirdPerson: false, reducedMotion: false, zone: 'city', cityReturn: null,
};
export const ZONES = { city: '/', station: '/station/' };

export function load() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEFAULTS }; }
}
export function save(patch) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...patch })); } catch { /* storage blocked: keep playing */ }
}

let leaving = false;
export async function goToZone(zone, label) {
  if (leaving || !(zone in ZONES)) return;
  leaving = true;
  const cover = document.createElement('div');
  cover.id = 'zone-cover';
  cover.setAttribute('role', 'status');
  cover.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;background:#10151c;color:#fff;font:600 22px system-ui,sans-serif';
  cover.textContent = label;
  document.body.append(cover);
  try {
    const res = await fetch(ZONES[zone], { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    save({ zone });
    location.assign(ZONES[zone]);
  } catch {
    cover.textContent = 'Could not load this area. Staying here.';
    setTimeout(() => { cover.remove(); leaving = false; }, 2500);
  }
}
// the browser may restore this page from its back/forward cache with the cover still up
addEventListener('pageshow', (ev) => { if (ev.persisted) location.reload(); });
