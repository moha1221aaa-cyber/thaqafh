/* الفار (VAR) في البث (9 ديسمبر 2026، محمد: "سو للبث فار نقدر نراجع آخر الأحداث بسرعة").
   بعد بث 8 ديسمبر اللي راح نصه في خلاف "قالها قبل الوقت ولا بعده؟" و"قال حمد ولا حسن؟".
   - جهاز المنظم يحتفظ بآخر 40 ثانية من صوت البث (نفس الصوت اللي ينسجل: المايكات والمذيع والمؤثرات، record.js REC.tap)
     في ذاكرة دوّارة، ومعها الأحداث بوقتها من سجل التسجيل (REC.ev): الجرس، انتهاء الوقت، صح، غلط، استرايك، الحروف.
   - زر VAR عند المقدم ← لوحة فيها آخر 30 ث بعلاماتها: يضغط على أي مكان أو "آخر 10 ث" أو "قبل انتهاء الوقت" ويسمعها.
   - "للكل" (الافتراضي): الإعادة تنسمع عند الكل (مسار صوت ثاني من جهاز المنظم في أجورا، والـ SDK يخلطه مع مايكه)،
     وتطلع لهم شاشة VAR بالشريط والعلامات والمؤشر يمشي (d.var في وثيقة البث، المنظم بس يكتبها).
   - التسجيل الكامل للبث (record.js) يكمل زي ما هو، والإعادة نفسها تدخله. */
const VAR_KEEP_S = 40, VAR_WIN_S = 30;
const VAR = { sp: null, tap: null, rate: 0, step: 1, buf: null, n: 0, stamps: [], playing: false, src: null, out: null, dest: null, track: null,
    snap: null, all: true, slow: false, open: false, busy: false, endT: 0 };

/* ===== الذاكرة الدوّارة (جهاز المنظم وهو يسجّل) ===== */
function varEnsure() {
    const tap = typeof recTap === "function" ? recTap() : null;
    if (!tap) { if (VAR.sp) varDetach(); return; }
    if (VAR.tap === tap && VAR.sp) return;
    varDetach();
    try {
        const c = tap.context, sr = c.sampleRate, step = Math.max(1, Math.round(sr / 24000));
        const sp = c.createScriptProcessor(2048, 1, 1), mute = c.createGain();
        mute.gain.value = 0;
        tap.connect(sp); sp.connect(mute); mute.connect(c.destination);   /* لازم يوصل للسماعة عشان يشتغل في كروم، وصوته صفر */
        Object.assign(VAR, { sp, tap, step, rate: sr / step, buf: new Float32Array(Math.ceil(sr / step * VAR_KEEP_S)), n: 0, stamps: [], mute });
        sp.onaudioprocess = e => {
            if (VAR.playing) return;   /* الإعادة نفسها ما تدخل الذاكرة */
            const x = e.inputBuffer.getChannelData(0), b = VAR.buf, L = b.length, st = VAR.step;
            for (let i = 0; i + st <= x.length; i += st) {
                let s = 0; for (let j = 0; j < st; j++) s += x[i + j];
                b[VAR.n % L] = s / st; VAR.n++;
            }
            VAR.stamps.push([VAR.n, bcNow()]);
            if (VAR.stamps.length > 1200) VAR.stamps.splice(0, VAR.stamps.length - 1000);
        };
    } catch (e) { console.log("VAR:", e && e.message); varDetach(); }
}
function varDetach() {
    try { if (VAR.tap && VAR.sp) VAR.tap.disconnect(VAR.sp); } catch (e) {}
    try { if (VAR.sp) { VAR.sp.onaudioprocess = null; VAR.sp.disconnect(); } } catch (e) {}
    try { if (VAR.mute) VAR.mute.disconnect(); } catch (e) {}
    Object.assign(VAR, { sp: null, tap: null, mute: null, buf: null, n: 0, stamps: [] });
}
/* وقت البث (bcNow) لعيّنة رقمها i، والعكس (من بصمات كل دفعة) */
function varTimeOf(i) {
    const s = VAR.stamps; if (!s.length) return bcNow();
    let k = s.length - 1; while (k > 0 && s[k - 1][0] >= i) k--;
    return s[k][1] - (s[k][0] - i) / VAR.rate * 1000;
}

/* ===== الأحداث من سجل التسجيل ===== */
function varName(st, n) {
    const o = st && st.order && st.order[st.cur];
    return (o && (n === 1 ? o.p1 : o.p2)) || (n === 1 ? "الأول" : "الثاني");
}
/* علامات من t0 لين t1 (وقت البث): [{t, k, n}] */
function varMarks(t0, t1) {
    if (typeof REC === "undefined" || !REC.ev || !REC.ev.length) return [];
    const st = {}, out = [], base = REC.t0;
    let due = null;   /* آخر وقت مفتوح: {t, n} */
    const push = (t, k, n) => { if (t >= t0 && t <= t1) out.push({ t, k, n }); };
    const flushDue = upto => { if (due && due.t <= upto) { push(due.t, "time", "انتهى وقت " + due.n); due = null; } };
    REC.ev.forEach(e => {
        const t = base + e[0], p = e[1];
        if (!p || p._rx) return;
        flushDue(t);
        const prev = { phase: st.phase, answerer: st.answerer, lastAnswer: JSON.stringify(st.lastAnswer || null), sg: st.sg || null, passed: st.passed };
        Object.assign(st, p); (e[2] || []).forEach(k => { delete st[k]; });
        if (st.scene !== "playing") { due = null; return; }
        if (st.phase === "answer" && (prev.phase !== "answer" || prev.answerer !== st.answerer)) {
            if (!st.passed || prev.phase !== "answer") push(t, "buzz", "جرس " + varName(st, st.answerer));
            else push(t, "turn", "الدور لـ " + varName(st, st.answerer));
        }
        const la = st.lastAnswer;
        if (la && la.by && JSON.stringify(la) !== prev.lastAnswer && !la.timeout) push(t, la.correct ? "ok" : "bad", (la.correct ? "صح " : "غلط ") + varName(st, la.by));
        const sg = st.sg, ps = prev.sg;
        if ((st.seg || 1) > 1 && sg && ps && sg.st === "play") {
            const g = sg.gs || [], pg = ps.gs || [];
            if (g.length > pg.length) {
                const x = g[g.length - 1] || {}, nm = varName(st, x.p);
                if (x.x) push(t, "bad", "استرايك " + nm);
                else if (typeof x.n === "number") push(t, x.n ? "ok" : "bad", nm + ": " + (x.n ? x.n + (x.n === 1 ? " حرف" : " حروف") : "ولا حرف"));
                else push(t, "ok", "صح " + nm);
            } else if ((sg.cnt || 0) > (ps.cnt || 0)) push(t, "ok", "صح " + varName(st, ps.turn));
            else if (sg.turn !== ps.turn) push(t, "turn", "الدور لـ " + varName(st, sg.turn));
        }
        if (sg && ps && ps.st === "play" && sg.st !== "play") push(t, "end", "نهاية الجولة");
        /* الوقت اللي يخلص بعد هالحدث لو ما صار شي قبله */
        if (st.phase === "answer" && (st.seg || 1) <= 1 && st.deadline) due = { t: Number(st.deadline), n: varName(st, st.answerer) };
        else if ((st.seg || 1) > 1 && sg && sg.st === "play" && sg.tEnd) due = { t: Number(sg.tEnd), n: varName(st, sg.turn) };
        else due = null;
    });
    flushDue(t1);
    return out;
}
/* تأخير وصول صوت المتسابقين لجهاز المنظم (أجورا): عشان علامة "انتهى الوقت" تطلع بنفس مكانها في الصوت المسموع */
function varLagMs() {
    try {
        if (typeof bcClient === "undefined" || !bcClient || !bcClient.getRemoteAudioStats) return 0;
        const v = Object.values(bcClient.getRemoteAudioStats() || {}).map(s => Number(s && s.end2EndDelay) || 0).filter(x => x > 0 && x < 3000);
        return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0;
    } catch (e) { return 0; }
}

/* ===== لقطة: آخر 30 ث مجمّدة (البث يكمل وراها) ===== */
function varTake() {
    if (!VAR.buf || VAR.n < VAR.rate) return null;
    const L = VAR.buf.length, len = Math.min(VAR.n, Math.round(VAR.rate * VAR_WIN_S), L), i0 = VAR.n - len;
    const pcm = new Float32Array(len);
    for (let i = 0; i < len; i++) pcm[i] = VAR.buf[(i0 + i) % L];
    const t0 = varTimeOf(i0), t1 = varTimeOf(VAR.n), lag = varLagMs();
    /* العلامات بوقت البث، والصوت المسموع متأخر بـ lag: نحرّكها عشان تطابق الصوت */
    const marks = varMarks(t0 - lag, t1 - lag).map(m => Object.assign({}, m, { t: m.t + lag }));
    let peak = 0; for (let i = 0; i < len; i++) { const a = Math.abs(pcm[i]); if (a > peak) peak = a; }
    const bars = [], nb = 90, per = Math.floor(len / nb) || 1;
    for (let b = 0; b < nb; b++) { let m = 0; for (let i = b * per; i < Math.min(len, (b + 1) * per); i++) { const a = Math.abs(pcm[i]); if (a > m) m = a; } bars.push(peak ? m / peak : 0); }
    return { pcm, rate: VAR.rate, t0, t1, dur: (t1 - t0), marks, bars, lag };
}

/* ===== لوحة المنظم ===== */
function varOpen() {
    if (!isAdmin) return;
    varEnsure();
    const s = varTake();
    if (!s) { roomToast("الفار يحتاج كم ثانية من بداية البث", "alert"); return; }
    VAR.snap = s; VAR.open = true;
    varPanelPaint();
}
function varClose() { varStop(); VAR.open = false; VAR.snap = null; const p = document.getElementById("varPanel"); if (p) p.remove(); }
function varRefresh() { varStop(); const s = varTake(); if (s) { VAR.snap = s; varPanelPaint(); } }
function varPct(s, t) { return Math.max(0, Math.min(100, (t - s.t0) / s.dur * 100)); }
const VAR_KIND_IC = { buzz: "bell", time: "alarm", ok: "check-circle", bad: "x-circle", turn: "undo", end: "square" };
function varBarHTML(s, marks, cls) {
    return `<div class="var-bar ${cls || ""}">
<div class="var-wave">${(s.bars || []).map(h => `<i style="height:${Math.max(6, Math.round(h * 100))}%"></i>`).join("")}</div>
${marks.map(m => `<span class="var-mk k-${m.k}" style="--p:${varPct(s, m.t).toFixed(2)}%" title="${escapeHTML(m.n)}"></span>`).join("")}
<span class="var-cur" id="${cls === "pub" ? "varCurPub" : "varCur"}" style="--p:0%"></span>
</div>`;
}
function varPanelPaint() {
    const s = VAR.snap, scr = document.getElementById("liveScreen");
    if (!s || !scr) return;
    let p = document.getElementById("varPanel");
    if (!p) { p = document.createElement("div"); p.id = "varPanel"; p.className = "var-panel"; scr.appendChild(p); }
    const back = sec => `<button class="bc-ghost" onclick="varPlayFrom(${s.dur - sec * 1000})">آخر ${sec} ث</button>`;
    const times = s.marks.filter(m => m.k === "time");
    const lastTime = times[times.length - 1];
    p.innerHTML = `
<div class="var-head"><b class="var-logo">VAR</b><span>آخر ${Math.round(s.dur / 1000)} ثانية</span>
<button class="var-x" onclick="varClose()" aria-label="سكّر">${ic("x")}</button></div>
<div class="var-tap" onpointerdown="varTapBar(event)">${varBarHTML(s, s.marks)}</div>
<div class="var-list">${s.marks.slice(-8).reverse().map(m => `<button class="var-ev k-${m.k}" onclick="varPlayFrom(${Math.max(0, m.t - s.t0 - 4000)})">${ic(VAR_KIND_IC[m.k] || "dot")}<span>${escapeHTML(m.n)}</span><small>-${Math.max(0, Math.round((s.t1 - m.t) / 1000))} ث</small></button>`).join("") || `<div class="var-none">ما فيه أحداث في آخر ${Math.round(s.dur / 1000)} ث</div>`}</div>
<div class="var-row">
${lastTime ? `<button class="bc-go" onclick="varPlayFrom(${Math.max(0, lastTime.t - s.t0 - 5000)})">${ic("alarm")} قبل انتهاء الوقت بـ 5 ث</button>` : ""}
${back(10)}${back(20)}
<button class="bc-ghost" id="varStopBtn" onclick="varStop()" ${VAR.playing ? "" : "hidden"}>${ic("square")} وقّف</button>
</div>
<div class="var-row var-opts">
<button class="var-tg ${VAR.all ? "on" : ""}" onclick="varOpt('all')" aria-pressed="${VAR.all}">${ic(VAR.all ? "users" : "user")} ${VAR.all ? "يسمعونها الكل" : "أنا بس"}</button>
<button class="var-tg ${VAR.slow ? "on" : ""}" onclick="varOpt('slow')" aria-pressed="${VAR.slow}">${ic("hourglass")} أبطأ</button>
<button class="lv-link" onclick="varRefresh()">${ic("undo")} آخر لقطة</button>
</div>`;
}
function varOpt(k) { VAR[k] = !VAR[k]; varPanelPaint(); }
function varTapBar(ev) {
    const s = VAR.snap, bar = ev.currentTarget.querySelector(".var-bar");
    if (!s || !bar) return;
    const r = bar.getBoundingClientRect();
    let f = (ev.clientX - r.left) / r.width;
    if (getComputedStyle(bar).direction === "rtl") f = 1 - f;   /* الشريط من اليمين لليسار زي الوقت بالعربي */
    varPlayFrom(Math.max(0, Math.min(1, f)) * s.dur);
}

/* ===== التشغيل ===== */
async function varPlayFrom(ms) {
    const s = VAR.snap;
    if (!s || VAR.busy) return;
    VAR.busy = true;
    try {
        varStop(true);
        const c = VAR.tap ? VAR.tap.context : cineGraph().c;
        if (c.state !== "running") await c.resume().catch(() => {});
        const ab = c.createBuffer(1, s.pcm.length, s.rate);
        ab.copyToChannel(s.pcm, 0);
        const src = c.createBufferSource(), g = c.createGain();
        src.buffer = ab; src.playbackRate.value = VAR.slow ? 0.75 : 1;
        g.gain.value = 1;
        src.connect(g); g.connect(c.destination);
        if (VAR.tap) g.connect(VAR.tap);   /* تدخل تسجيل البث الكامل */
        const off = Math.max(0, Math.min(s.dur - 300, ms)), rate = src.playbackRate.value;
        const realMs = (s.dur - off) / rate;
        if (VAR.all) await varPublish(c, g);
        VAR.playing = true; VAR.src = src; VAR.out = g;
        const at = bcNow() + 150;
        VAR.play = { off, rate, at, realMs };
        src.onended = () => { if (VAR.src === src) varStop(); };
        src.start(c.currentTime + 0.15, off / 1000);
        if (VAR.all) varShowAll(s, off, rate, at, realMs);
        varPanelPaint();
    } catch (e) { console.log("VAR play:", e); roomToast("الفار ما اشتغل: " + (e && e.message || ""), "alert"); varStop(); }
    finally { VAR.busy = false; }
}
function varStop(keep) {
    const was = VAR.playing;
    if (VAR.src) { try { VAR.src.onended = null; VAR.src.stop(); } catch (e) {} }
    try { if (VAR.out) VAR.out.disconnect(); } catch (e) {}
    VAR.src = null; VAR.out = null; VAR.playing = false; VAR.play = null;
    if (!keep) varUnpublish();
    if (was && !keep && openLiveId && liveMatchesCache[openLiveId] && liveMatchesCache[openLiveId].var) {
        liveTx(openLiveId, d => (d.var ? { var: null } : null), true).catch(() => {});
    }
    if (VAR.open && !keep) varPanelPaint();
}
/* مسار صوت ثاني من جهاز المنظم في أجورا: كل الأجهزة تسمع الإعادة مخلوطة مع مايكه */
async function varPublish(c, g) {
    try {
        if (typeof bcClient === "undefined" || !bcClient || typeof AgoraRTC === "undefined" || !bcJoined) return;
        if (!VAR.dest || VAR.dest.context !== c) VAR.dest = c.createMediaStreamDestination();
        g.connect(VAR.dest);
        if (!VAR.track) {
            VAR.track = AgoraRTC.createCustomAudioTrack({ mediaStreamTrack: VAR.dest.stream.getAudioTracks()[0], encoderConfig: "music_standard" });
            await bcClient.publish([VAR.track]);
        }
    } catch (e) { console.log("VAR publish:", e && e.message); try { if (VAR.track) VAR.track.close(); } catch (x) {} VAR.track = null; }
}
function varUnpublish() {
    const t = VAR.track; VAR.track = null;
    if (!t) return;
    try { if (bcClient) bcClient.unpublish([t]).catch(() => {}); } catch (e) {}
    try { t.close(); } catch (e) {}
}
/* شاشة VAR عند الكل: المنظم بس يكتب d.var */
function varShowAll(s, off, rate, at, realMs) {
    const id = openLiveId;
    if (!id) return;
    const span = s.dur - off;
    const mk = s.marks.filter(m => m.t - s.t0 >= off).slice(-10).map(m => ({ p: Math.round((m.t - s.t0 - off) / span * 1000) / 10, k: m.k, n: String(m.n).slice(0, 40) }));
    const bars = (s.bars || []).slice(Math.floor(off / s.dur * s.bars.length)).map(h => Math.round(h * 9));
    liveTx(id, () => ({ var: { at: Math.round(at), ms: Math.round(realMs), mk, w: bars.join("") } }), true).catch(() => {});
}

/* ===== شاشة VAR للمشاهدين (وللمنظم): ينادى كل 200ms من liveTick ===== */
function varTick(d) {
    if (isAdmin && !window.BC_REPLAY) varEnsure();
    const scr = document.getElementById("liveScreen");
    const v = d && d.status === "live" && d.var;
    const now = bcNow();
    const on = !!(v && scr && now >= v.at - 500 && now <= v.at + v.ms + 600);
    let el = document.getElementById("varShow");
    if (!on) { if (el) el.remove(); if (scr) scr.classList.remove("var-on"); }
    else {
        const sig = v.at + ":" + v.ms;
        if (!el || el.dataset.sig !== sig) {
            if (!el) { el = document.createElement("div"); el.id = "varShow"; el.className = "var-show"; scr.appendChild(el); }
            el.dataset.sig = sig;
            const w = String(v.w || "");
            el.innerHTML = `<div class="var-head"><b class="var-logo">VAR</b><span>إعادة</span></div>
<div class="var-bar pub"><div class="var-wave">${w.split("").map(h => `<i style="height:${Math.max(6, Number(h) / 9 * 100)}%"></i>`).join("")}</div>
${(v.mk || []).map(m => `<span class="var-mk k-${escapeHTML(m.k)}" style="--p:${Number(m.p) || 0}%"></span>`).join("")}<span class="var-cur" style="--p:0%"></span></div>
<div class="var-now"></div>`;
            scr.classList.add("var-on");
            if (typeof cinePlay === "function" && now - v.at < 1500) cinePlay("whoosh", 0.5);
        }
        const p = Math.max(0, Math.min(1, (now - v.at) / v.ms)) * 100;
        const cur = el.querySelector(".var-cur"); if (cur) cur.style.setProperty("--p", p.toFixed(1) + "%");
        /* آخر علامة عدّاها المؤشر تطلع مكتوبة */
        const past = (v.mk || []).filter(m => m.p <= p + 0.5);
        const lab = past.length ? past[past.length - 1] : null, nowEl = el.querySelector(".var-now");
        const txt = lab ? lab.n : "";
        if (nowEl && nowEl.textContent !== txt) { nowEl.textContent = txt; nowEl.className = "var-now" + (lab ? " k-" + lab.k : ""); }
    }
    /* مؤشر لوحة المنظم */
    if (VAR.open && VAR.playing && VAR.play && VAR.snap) {
        const P = VAR.play, s = VAR.snap, pos = P.off + Math.max(0, now - P.at) * P.rate;
        const c = document.getElementById("varCur"); if (c) c.style.setProperty("--p", Math.min(100, pos / s.dur * 100).toFixed(1) + "%");
        const sb = document.getElementById("varStopBtn"); if (sb) sb.hidden = false;
    }
    if (VAR.open && (!d || d.status !== "live" || !isAdmin)) varClose();
}
