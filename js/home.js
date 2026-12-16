/* الصفحة الرئيسية للكل (16 ديسمبر 2026، محمد: "الرئيسية كأنها خاصة بمنظم المنصة، خلها احترافية وعامة وفيها أشياء مهمة للكل")
   من فوق لتحت: الترحيب وأرقام المنصة (#homeHero)، البث المباشر (#liveMatchesBarHome)، مواجهتك الجاية وبطولاتك (#homeMine)،
   الموسم (#homeSeason)، بطولات تنتظر متسابقين (#homeOpen)، آخر النتائج والأبطال (#homeResults)، البطولة الرسمية (#homeOfficial)،
   وكيف تشارك (#homeHow) للضيف واللي ما شارك. البيانات من البطولات العامة (pbAll في pubtn.js) بدون قراءات زيادة. */
let hmT = 0;
function renderHomeSoon() { clearTimeout(hmT); hmT = setTimeout(renderHome, 80); }

function hmGoPublic(create) {
    if (typeof acGoTournaments === "function") return acGoTournaments(create);
    showTab(null, "tournaments");
}
function hmOpenOfficial() { showTab(null, "tournaments"); setTimeout(() => tnOpenOfficial("elite"), 60); }
/* أنا في البطولة: مسجّل فيها، أو اسمي مربوط بحسابي بعد القرعة، أو منظمها */
function hmIn(t, uid) { return !!uid && (t.ownerUid === uid || pbIn(t, uid) || Object.keys(t.uids || {}).some(n => t.uids[n] === uid)); }
function hmMyName(t, uid) { return Object.keys(t.uids || {}).find(n => t.uids[n] === uid) || ""; }

/* أقرب مواجهة لك في بطولة جارية (دوري بأقل جولة، أو إقصاء جاهز بطرفينه) */
function hmNextMatch(t, uid) {
    const me = hmMyName(t, uid);
    if (!me || t.phase !== "live") return null;
    const open = (t.matches || []).filter(m => (m.p1 === me || m.p2 === me) && (m.s1 === "" || m.s2 === "" || m.s1 == null || m.s2 == null));
    if (open.length) {
        const m = open.sort((a, b) => (Number(a.round) || 0) - (Number(b.round) || 0))[0];
        return { op: m.p1 === me ? m.p2 : m.p1, label: "الجولة " + m.round };
    }
    const ko = (t.ko || []).filter(k => !k.bye && k.a && k.b && (k.a === me || k.b === me) && (k.sa === "" || k.sa == null)).sort((a, b) => a.r - b.r)[0];
    if (ko) return { op: ko.a === me ? ko.b : ko.a, label: koRoundName((t.ko || []).filter(x => x.r === ko.r).length) };
    return null;
}

function hmStats() {
    const key = pbMonthNow(), m = pbMonth(key);
    return {
        live: pbAll.filter(t => t.phase === "live").length,
        open: pbAll.filter(t => t.phase === "reg").length,
        players: m.players.length,
        games: m.orgs.reduce((a, x) => a + (x.m || 0), 0)
    };
}

function hmHeroHTML() {
    const s = hmStats();
    const stat = (v, l) => `<span class="hm-stat"><b><bdi dir="ltr">${v}</bdi></b><small>${l}</small></span>`;
    const stats = `<div class="hm-stats">${stat(s.live, "بطولة جارية")}${stat(s.open, "تنتظر متسابقين")}${stat(s.players, "متسابق هالشهر")}${stat(s.games, "مواجهة هالشهر")}</div>`;
    if (!currentUser) return `
<section class="hm-hero">
<div class="hm-hero-t"><img src="media/brand/logo.svg" alt="" class="hm-logo"><div><h2>سجال النخبة</h2><p>المعرفة سجال، والنخبة تحسم</p></div></div>
<div class="hm-cta"><button type="button" class="hm-btn pri" onclick="showTab(null,'accountTab')">${ic("user-plus")} سجّل وابدأ</button><button type="button" class="hm-btn" onclick="hmGoPublic()">${ic("trophy")} تصفّح البطولات</button></div>
${stats}
</section>`;
    const name = (currentUserDocData && currentUserDocData.name) || currentUser.displayName || "";
    const my = pbMyMonth(currentUser.uid, pbMonthNow());
    const mine = pbAll.filter(t => t.phase !== "ended" && hmIn(t, currentUser.uid)).length;
    return `
<section class="hm-hero">
<div class="hm-hero-t"><img src="${safeSrc(pbAvatar(currentUser.uid, name))}" alt="" class="hm-av"><div><h2>أهلاً ${escapeHTML(String(name).split(" ")[0] || "")}</h2><p>${my.p.gp ? `فوزك هالشهر <bdi dir="ltr">${my.p.p}%</bdi>${my.p.rank ? ` · المركز <bdi dir="ltr">${my.p.rank}</bdi>` : ""}` : mine ? `عندك ${mine} ${mine === 1 ? "بطولة شغالة" : "بطولات شغالة"}` : "جاهز لسجال اليوم؟"}</p></div></div>
<div class="hm-cta"><button type="button" class="hm-btn pri" onclick="hmGoPublic()">${ic("trophy")} انضم لبطولة</button><button type="button" class="hm-btn" onclick="hmGoPublic(true)">${ic("plus")} نظّم بطولة</button></div>
${stats}
</section>`;
}

function hmMineHTML() {
    if (!currentUser) return "";
    const uid = currentUser.uid;
    const act = pbAll.filter(t => t.phase !== "ended" && hmIn(t, uid));
    if (!act.length) return "";
    const nexts = [];
    act.forEach(t => {
        const nx = hmNextMatch(t, uid);
        if (nx) nexts.push({ t, nx, live: pbBcLive(t) });
    });
    const nextHTML = nexts.slice(0, 2).map(({ t, nx, live }) => `
<button type="button" class="hm-next${live ? " on" : ""}" style="--c:${pbColor(t)}" onclick="${live ? `openLiveScreen(${jsArg(bcPubId(t.id))})` : `pbOpen(${jsArg(t.id)})`}">
<span class="hm-next-k">${live ? `<i class="dot"></i> البث مباشر` : "مواجهتك الجاية"}</span>
<span class="hm-next-m"><img src="${safeSrc(pbAvatar(uid, hmMyName(t, uid)))}" alt=""><b>أنت</b><em>ضد</em><b>${escapeHTML(nx.op)}</b><img src="${safeSrc(pbAvatar((t.uids || {})[nx.op], nx.op))}" alt=""></span>
<span class="hm-next-s">${escapeHTML(t.emoji)} ${escapeHTML(t.name)} · ${escapeHTML(nx.label)}</span>
</button>`).join("");
    return `<section class="hm-sec">
<div class="hm-h"><h3>${ic("flag")} بطولاتي</h3><button type="button" onclick="hmGoPublic()">الكل${ic("chevron-left")}</button></div>
${nextHTML}
<div class="pb-list">${act.slice(0, 3).map(pbRowHTML).join("")}</div>
</section>`;
}

function hmOpenHTML() {
    const uid = currentUser ? currentUser.uid : "";
    const list = pbAll.filter(t => t.phase === "reg" && t.entries.length < t.max && !hmIn(t, uid))
        .sort((a, b) => (b.entries.length / b.max) - (a.entries.length / a.max) || b.created - a.created).slice(0, 8);
    if (!list.length) {
        if (!pbLoaded) return "";
        return `<section class="hm-sec"><div class="hm-h"><h3>${ic("users")} بطولات تنتظر متسابقين</h3></div>
<button type="button" class="hm-empty" onclick="${uid ? "hmGoPublic(true)" : "showTab(null,'accountTab')"}">${ic("plus")}<span><b>ما فيه بطولة مفتوحة الحين</b><small>${uid ? "نظّم أول وحدة وخل ربعك يسجلون" : "سجّل ونظّم أول بطولة"}</small></span>${ic("chevron-left")}</button></section>`;
    }
    return `<section class="hm-sec">
<div class="hm-h"><h3>${ic("users")} بطولات تنتظر متسابقين</h3><button type="button" onclick="hmGoPublic()">الكل${ic("chevron-left")}</button></div>
<div class="hm-scroll">${list.map(t => {
        const n = t.entries.length, left = t.max - n;
        return `<button type="button" class="hm-card" style="--c:${pbColor(t)}" onclick="pbOpen(${jsArg(t.id)})">
<span class="hm-card-e">${escapeHTML(t.emoji)}</span>
<b>${escapeHTML(t.name)}</b>
<small>${PB_FMT[t.fmt]} · ${escapeHTML(t.ownerName || "-")}</small>
${t.prize ? `<span class="hm-prize">${ic("gift")} ${escapeHTML(t.prize)}</span>` : ""}
<span class="pb-prog"><i style="width:${Math.round(n * 100 / (t.max || 1))}%"></i></span>
<span class="hm-card-f"><span><bdi dir="ltr">${n}/${t.max}</bdi> · ${left === 1 ? "باقي مكان" : `باقي ${left}`}</span><em>سجّل</em></span>
</button>`;
    }).join("")}</div>
</section>`;
}

function hmResultsHTML() {
    const rows = [];
    pbAll.forEach(t => {
        if (t.phase === "reg") return;
        (t.matches || []).forEach(m => { if (m.t && m.s1 !== "" && m.s1 != null) rows.push({ at: m.t, t, a: m.p1, b: m.p2, sa: m.s1, sb: m.s2, w: Number(m.s1) > Number(m.s2) ? m.p1 : Number(m.s2) > Number(m.s1) ? m.p2 : "" }); });
        (t.ko || []).forEach(k => { if (k.t && !k.bye && k.sa !== "" && k.sa != null) rows.push({ at: k.t, t, a: k.a, b: k.b, sa: k.sa, sb: k.sb, w: koWinner(k) }); });
        if (t.phase === "ended" && t.champ && t.champ.n) rows.push({ at: t.ended || t.at, t, champ: t.champ });
    });
    if (!rows.length) return "";
    rows.sort((x, y) => y.at - x.at);
    return `<section class="hm-sec">
<div class="hm-h"><h3>${ic("chart")} آخر النتائج</h3></div>
<div class="hm-res">${rows.slice(0, 6).map(r => r.champ ? `
<button type="button" class="hm-r champ" onclick="pbOpen(${jsArg(r.t.id)})"><span class="hm-r-ic">${ic("crown")}</span><span class="hm-r-b"><b>${escapeHTML(r.champ.n)} بطل ${escapeHTML(r.t.name)}</b><small>${escapeHTML(r.t.emoji)} ${PB_FMT[r.t.fmt]}</small></span></button>` : `
<button type="button" class="hm-r" onclick="pbOpen(${jsArg(r.t.id)})">
<span class="hm-r-p${r.w === r.a ? " w" : ""}">${escapeHTML(r.a)}</span>
<span class="hm-r-s"><bdi dir="ltr">${escapeHTML(String(r.sb))} - ${escapeHTML(String(r.sa))}</bdi></span>
<span class="hm-r-p${r.w === r.b ? " w" : ""}">${escapeHTML(r.b)}</span>
<small class="hm-r-t">${escapeHTML(r.t.emoji)} ${escapeHTML(r.t.name)}</small>
</button>`).join("")}</div>
</section>`;
}

function hmHowHTML() {
    if (currentUser && pbAll.some(t => hmIn(t, currentUser.uid))) return "";
    const st = (n, i, t, s) => `<div class="hm-step"><span class="hm-step-n">${n}</span>${ic(i)}<b>${t}</b><small>${s}</small></div>`;
    return `<section class="hm-sec">
<div class="hm-h"><h3>${ic("zap")} كيف تشارك</h3></div>
<div class="hm-steps">
${st(1, "users", "انضم أو نظّم", "سجّل في بطولة مفتوحة، أو سوّ بطولتك وادعُ ربعك")}
${st(2, "mic", "العب في البث", "المواجهات في بث صوتي مباشر بأربع فقرات")}
${st(3, "trophy", "تصدّر الموسم", "كل شهر ترتيب جديد بنسبة فوزك")}
</div>
</section>`;
}

function renderHome() {
    if (typeof pbListen === "function") pbListen();
    const put = (id, html) => { const el = document.getElementById(id); if (el && el.__h !== html) { el.innerHTML = html; el.__h = html; } };
    put("homeHero", hmHeroHTML());
    put("homeMine", hmMineHTML());
    put("homeOpen", hmOpenHTML());
    put("homeResults", hmResultsHTML());
    put("homeHow", hmHowHTML());
    const off = document.getElementById("homeOfficial");
    if (off) off.style.display = typeof players !== "undefined" && players.length >= 2 ? "" : "none";
}
