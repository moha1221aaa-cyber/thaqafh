/* ===== مايك للحضور (10 ديسمبر 2026، طلب محمد) =====
   المقدم يعطي أي واحد من الحاضرين (المسجلين) مايك يتكلم في البث حتى لو مو متسابق، ويسحبه متى ما بغى.
   القائمة: الحاضرين في قناة أجورا حق البث (bcClient.remoteUsers)، ورقم كل حساب bcNumUid(uid) فنعرف اسمه من cachedUsersData.
   الضيف بدون حساب يطلع بس ما ينعطى مايك (توكنه استماع بس). الحالة d.amic = {uid: الاسم} في وثيقة البث (المنظم بس يكتبها).
   المايك نفسه في voice.js (bcAmicMine ← bcMicRole و bcShouldPublish)، والشريط تحت المقدم في screen.js (bcAmicHTML) */
let AMIC = { open: false, t: 0 };
function amicPresent() {
    const d = liveMatchesCache[openLiveId];
    if (!d || !bcClient) return { known: [], guests: 0 };
    const map = {};
    Object.keys(cachedUsersData || {}).forEach(uid => { map[bcNumUid(uid)] = uid; });
    const o = bcCur(d), busy = new Set([d.hostUid].concat(o ? bcSideUids(o, 1).concat(bcSideUids(o, 2)) : []));
    const known = [];
    let guests = 0;
    (bcClient.remoteUsers || []).forEach(u => {
        const uid = map[u.uid];
        if (!uid) { guests++; return; }
        if (busy.has(uid)) return;
        known.push({ uid, name: bcUserName(uid), on: !!(d.amic && d.amic[uid]) });
    });
    known.sort((a, b) => (b.on - a.on) || a.name.localeCompare(b.name, "ar"));
    return { known, guests };
}
function amicOpen() {
    if (!bcHostCtl() || window.BC_REPLAY) return;
    AMIC.open = true;
    amicPaint();
    clearInterval(AMIC.t);
    AMIC.t = setInterval(() => { if (!AMIC.open || !document.getElementById("amicPanel")) return amicClose(); amicPaint(); }, 2000);
}
function amicClose() {
    AMIC.open = false; clearInterval(AMIC.t);
    const p = document.getElementById("amicPanel"); if (p) p.remove();
}
function amicPaint() {
    const scr = document.getElementById("liveScreen"), d = liveMatchesCache[openLiveId];
    if (!scr || !d) return;
    let p = document.getElementById("amicPanel");
    if (!p) { p = document.createElement("div"); p.id = "amicPanel"; p.className = "amic-panel"; scr.appendChild(p); }
    const { known, guests } = amicPresent();
    const n = bcAmicList(d).length;
    const rows = known.map(x => `<div class="amic-p ${x.on ? "on" : ""}"><img src="${safeSrc(getPlayerAvatar(x.name).url)}" alt=""><b>${escapeHTML(x.name)}</b>`
        + (x.on ? `<button class="bc-ghost" onclick="amicSet(${jsArg(x.uid)}, '')">${ic("mic-off")} اسحب المايك</button>`
            : `<button class="bc-go" ${n >= BC_AMIC_MAX ? "disabled" : ""} onclick="amicSet(${jsArg(x.uid)}, ${jsArg(x.name)})">${ic("mic")} أعطه المايك</button>`) + `</div>`).join("");
    const h = `<div class="amic-head">${ic("mic")}<b>مايك للحضور</b><span>${n} / ${BC_AMIC_MAX}</span><button class="var-x" onclick="amicClose()" aria-label="سكّر">${ic("x")}</button></div>
<div class="amic-list">${rows || `<div class="lv-muted">ما فيه حاضرين مسجلين غير المتسابقين</div>`}</div>
${guests ? `<div class="amic-g">${guests} حاضر بدون حساب (ما ينعطون مايك)</div>` : ""}`;
    if (p.__h !== h) { p.innerHTML = h; p.__h = h; }
}
/* name فاضي = سحب المايك */
function amicSet(uid, name) {
    if (!bcHostCtl() || !openLiveId || !uid) return;
    return liveTx(openLiveId, x => {
        if (x.status !== "live") return null;
        const m = Object.assign({}, x.amic || {});
        if (name) { if (m[uid]) return null; if (Object.keys(m).length >= BC_AMIC_MAX) return null; m[uid] = String(name).slice(0, 30); }
        else { if (!m[uid]) return null; delete m[uid]; }
        return { amic: m };
    }).then(u => {
        if (u && typeof roomToast === "function") roomToast(name ? `عطيت ${name} المايك` : "انسحب المايك", name ? "mic" : "mic-off");
        if (AMIC.open) amicPaint();
    }).catch(e => roomToast("ما انحفظ: " + (e && e.message), "alert"));
}
