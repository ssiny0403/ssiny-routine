/* 씬잉글리쉬 루틴 — 서비스워커
   역할 두 가지: (1) 오프라인에서도 앱이 열리게 캐시, (2) 점심·저녁 알림 발송 */

const CACHE = 'ssiny-routine-v1';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.registration.periodicSync && self.registration.periodicSync
        .register('routine-check', { minInterval: 60 * 60 * 1000 }).catch(() => {}))
      .then(() => self.clients.claim())
  );
});

/* 페이지는 항상 최신을 먼저 시도하고, 끊겼을 때만 캐시로 떨어진다.
   나머지 파일은 캐시 우선 — 아이콘·매니페스트는 잘 바뀌지 않는다. */
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});

/* ---- 작은 IndexedDB 저장소 (localStorage는 서비스워커에서 못 읽는다) ---- */
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('ssiny-routine', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function kvGet(k) {
  const d = await db();
  return new Promise((res, rej) => {
    const q = d.transaction('kv', 'readonly').objectStore('kv').get(k);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
async function kvSet(k, v) {
  const d = await db();
  return new Promise((res, rej) => {
    const q = d.transaction('kv', 'readwrite').objectStore('kv').put(v, k);
    q.onsuccess = () => res();
    q.onerror = () => rej(q.error);
  });
}

/* ---- 알림 판단 ---- */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function minutesOf(hhmm) {
  const [h, m] = String(hhmm || '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
}

/* snap은 앱이 열릴 때마다 페이지가 보내주는 현재 상태 사본이다.
   앱을 오늘 한 번도 안 열었다면 snap.dateKey가 어제라서, 그때는 전부 미완으로 본다. */
function compose(snap, slot, now) {
  const fresh = snap.dateKey === ymd(now);
  const items = (fresh ? snap.pending : snap.allDaily).slice();
  if (!(fresh && snap.writingDone)) items.push('오늘의 글');
  if (!items.length) return null;
  return {
    title: slot === 'lunch' ? '오전 루틴 점검' : '하루 마무리 전에',
    body: `${items.length}개 남았습니다 — ${items.join(', ')}`,
  };
}

async function runCheck() {
  const snap = await kvGet('snap');
  if (!snap || !snap.notify) return;
  const now = new Date();
  const today = ymd(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const fired = (await kvGet('fired')) || {};
  let changed = false;

  for (const slot of ['lunch', 'evening']) {
    const at = minutesOf(snap[slot]);
    if (at === null) continue;
    // 예정 시각부터 3시간 안에만 울린다. 그보다 늦으면 그냥 넘긴다.
    if (nowMin < at || nowMin > at + 180) continue;
    const stamp = `${today}|${slot}`;
    if (fired[stamp]) continue;
    const note = compose(snap, slot, now);
    fired[stamp] = 1;
    changed = true;
    if (note) {
      await self.registration.showNotification(note.title, {
        body: note.body,
        icon: './icon-192.png',
        badge: './icon-192.png',
        tag: `routine-${slot}`,
        renotify: true,
        requireInteraction: slot === 'evening',
        data: { url: './' },
      });
    }
  }
  // 오래된 발송 기록은 지운다
  for (const k of Object.keys(fired)) if (k.slice(0, 10) < today) delete fired[k];
  if (changed || Object.keys(fired).length) await kvSet('fired', fired);
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'routine-check') e.waitUntil(runCheck());
});
self.addEventListener('sync', (e) => {
  if (e.tag === 'routine-check') e.waitUntil(runCheck());
});

self.addEventListener('message', (e) => {
  const msg = e.data || {};
  if (msg.type === 'snap') e.waitUntil(kvSet('snap', msg.snap).then(runCheck).catch(() => {}));
  if (msg.type === 'check') e.waitUntil(runCheck());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./');
    })
  );
});
