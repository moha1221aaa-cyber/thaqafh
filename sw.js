/* Service Worker بسيط لموقع MASRO7 LEAGUE:
   - يخزن الصفحة الرئيسية والشعار مؤقتاً ليفتح الموقع بسرعة حتى مع نت ضعيف.
   - لا يخزن بيانات الدوري نفسها (النتائج، الشات، الغرفة)، فهذي دائماً تجي محدثة من الإنترنت.
   - رقم الإصدار CACHE_NAME: لازم يتغيّر مع كل تحديث كبير للموقع حتى يحمّل الأجهزة النسخة الجديدة. */
const CACHE_NAME = "thaqafah-shell-v31";
/* أصوات البث (audio/*.mp3) في مخزن لحالها، تنقرا منه أول (بدون نت)، وما ينمسح مع تحديث الموقع.
   لو تغيّر ملف صوت بنفس الاسم: غيّر الرقم هنا وفي AUDIO_CACHE حق cinema.js */
const AUDIO_CACHE = "thaqafah-audio-v1";
/* ملفات الموقع الأساسية (الشكل في css/ والكود في js/) */
const SHELL_FILES = ["/", "/index.html", "/logo.png", "/icon-192.png", "/manifest.json", "/css/main.css", "/css/room.css", "/css/design.css", "/css/som.css", "/css/bara.css", "/css/tournaments.css", "/css/spages.css", "/css/pubtn.css", "/css/home.css", "/css/dialogs.css", "/css/broadcast.css", "/css/segments.css", "/js/core.js", "/js/prefs.js", "/js/pwa.js", "/js/wake.js", "/js/dialogs.js", "/js/config.js", "/js/voice.js", "/js/app.js", "/js/notifications.js", "/js/users.js", "/js/league.js", "/js/knockout.js", "/js/tournaments.js", "/js/pubtn.js", "/js/home.js", "/js/majlis.js", "/js/spages.js", "/js/account.js", "/js/videos.js", "/js/room.js", "/js/room-tools.js", "/js/room-screen.js", "/js/som.js", "/js/bara.js", "/js/broadcast/engine.js", "/js/broadcast/presenter.js", "/js/broadcast/studio.js", "/js/broadcast/predict.js", "/js/broadcast/cinema.js", "/js/broadcast/tv.js", "/js/broadcast/show.js", "/js/broadcast/segments.js", "/js/broadcast/bots.js", "/js/broadcast/duel.js", "/js/sfx-catalog.js", "/js/sfx.js", "/js/broadcast/voice.js", "/js/broadcast/screen.js", "/js/broadcast/react.js", "/js/broadcast/record.js", "/js/broadcast/var.js", "/js/broadcast/amic.js", "/js/ai.js", "/js/mstats.js", "/js/menu.js", "/js/nav.js"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all(SHELL_FILES.map((f) => cache.add(f).catch(() => {}))))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== AUDIO_CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  /* لا نتدخل أبداً في اتصالات أجورا (الصوت المباشر) أو أي طلب لدالة الـ Token أو Firestore/الخارجية */
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/.netlify/") ||
    url.pathname.startsWith("/agora-token") ||
    url.pathname.startsWith("/tts") ||
    url.pathname.startsWith("/time") ||
    url.pathname.startsWith("/media/") ||
    req.headers.get("accept")?.includes("text/event-stream")
  ) {
    return;
  }

  /* الأصوات: من المخزن أول، ولو مو موجودة تنزل وتنحفظ (تشتغل بعدها بدون نت) */
  if (url.pathname.startsWith("/audio/") && url.pathname.endsWith(".mp3")) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then((cache) =>
        cache.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
          if (res.ok && res.status === 200) cache.put(req, res.clone()).catch(() => {});
          return res;
        }))
      )
    );
    return;
  }

  /* 16 ديسمبر 2026 (فتح أسرع): ملفات js و css اللي فيها ?v=<commit> ما تتغيّر أبد (كل نشر رقم جديد)،
     فتنقرا من الجوال أول بدون نت، وتنزل مرة وحدة بس */
  if (/\.(js|css)$/.test(url.pathname) && url.searchParams.has("v")) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req).then((res) => {
          if (res.ok && res.status === 200) cache.put(req, res.clone()).catch(() => {});
          return res;
        }))
      )
    );
    return;
  }
  /* الصفحة نفسها: من النت أول، ولو تأخر أكثر من 3 ث (نت ضعيف) تفتح النسخة المحفوظة على طول */
  if (req.mode === "navigate") {
    const net = fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    });
    event.respondWith(new Promise((resolve) => {
      let done = false;
      const fall = () => caches.match(req).then((c) => c || caches.match("/")).then((c) => { if (c && !done) { done = true; resolve(c); } });
      const t = setTimeout(fall, 3000);
      net.then((res) => { clearTimeout(t); if (!done) { done = true; resolve(res); } })
        .catch(() => { clearTimeout(t); caches.match(req).then((c) => c || caches.match("/index.html")).then((c) => { if (!done) { done = true; resolve(c || Response.error()); } }); });
    }));
    return;
  }
  /* شبكة أولاً مع رجوع للنسخة المخزنة عند انقطاع النت (يضمن تحديثات الدوري الفورية) */
  event.respondWith(
    fetch(req)
      .then((res) => {
        /* نخزّن الرد السليم بس، عشان صفحة خطأ (404 أو 500) ما تنحفظ وتطلع بدون نت */
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || (req.mode === "navigate" ? caches.match("/index.html") : undefined)))
  );
});

/* الضغط على الإشعار: يفتح الموقع (أو البث) ويرجع للتبويب المفتوح لو موجود */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.location.origin)) {
          return c.focus().then(() => (c.navigate && url !== c.url ? c.navigate(url) : c));
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
