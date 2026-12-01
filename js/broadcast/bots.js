/* أصوات المتسابقين الوهميين في البث الخاص (بروفة المنظم): يتكلمون ويتفاعلون مع الجرس والفقرات والنقاط والنتيجة.
   - يشتغل على جهاز المنظم بس (هو اللي يشغّل البوتات)، وما يطلع للمشاهدين لأن البث الخاص ما فيه مشاهدين
   - صوتين مختلفين عن المذيع (tts.js، v=1 و v=2). جمل ثابتة قصيرة فكل جملة تتولّد مرة وحدة وتنحفظ في الكاش
   - ما يتكلمون فوق المذيع ولا فوق بعض: طابور قصير، وأي جملة تعدّت 6 ث تنرمى
   - كتم المنظم لمتسابق (d.mm) يسكّت صوته */
const BC_BOT_LINES = {
    buzz: ["أنا!", "جاهز!", "أعرفها!", "هذي لي!", "سبقتكم!"],
    answer: ["جوابي أظنه صح", "خلني أجاوب بثقة", "هذا اللي عندي", "أنا متأكد منها", "جوابي جاهز"],
    win: ["يلا! ما شاء الله", "ضربة معلم!", "قلتها لكم!", "نقطة جديدة!", "هذي الحركات"],
    lose: ["يا شين الغلط", "كان جوابي قريب", "ما توقعتها كذا", "المرة الجاية", "آه ضاعت"],
    cheer: ["أحسنت", "ممتاز يا بطل", "نقطة تستاهلها", "ما قصّرت"],
    seg: ["يلا نبدأ الفقرة", "هذي فقرتي!", "جاهزين للتحدي", "الحين نشوف"],
    turn: ["دوري، خلني أفكر", "طيب أنا أبدأ", "خذوا هذي", "عندي فكرة"],
    resWin: ["الحمد لله، فزت!", "مواجهة حلوة، شكراً للجميع", "هذا الفوز لكم يا جماعة"],
    resLose: ["مبروك للفايز", "كانت مواجهة قوية", "المرة الجاية لي"]
};
const BC_BOT_V = { 1: "1", 2: "2" };
const bcBotBuf = {};          /* "v|النص" ← Promise<AudioBuffer> */
const BC_BOT_ST = { key: "", prev: null, q: [], src: null, doneRes: "" };

function bcBotPick(kind) { const a = BC_BOT_LINES[kind] || []; return a[Math.floor(Math.random() * a.length)] || ""; }

function bcBotLoad(text, v) {
    const k = v + "|" + text;
    if (!bcBotBuf[k]) {
        bcBotBuf[k] = authHeaders().then(h => fetch("/tts?t=" + encodeURIComponent(text) + "&v=" + v, { headers: h }))
            .then(r => {
                if (!r.ok || (r.headers.get("Content-Type") || "").indexOf("audio") === -1) throw new Error("tts " + r.status);
                return r.arrayBuffer();
            })
            .then(ab => new Promise((res, rej) => liveCtx().decodeAudioData(ab, res, rej)))
            .catch(e => { delete bcBotBuf[k]; throw e; });
    }
    return bcBotBuf[k];
}

/* يحط جملة في الطابور: n رقم المتسابق (1 أو 2)، after: بعد كم ملي ثانية */
function bcBotSay(n, kind, after) {
    const text = bcBotPick(kind);
    if (!text || !BC_BOT_V[n]) return;
    const at = bcNow() + (after || 0);
    BC_BOT_ST.q.push({ n, text, at });
    if (BC_BOT_ST.q.length > 3) BC_BOT_ST.q.shift();
    bcBotLoad(text, BC_BOT_V[n]).catch(() => {});   /* نحمّلها من الحين عشان تطلع بوقتها */
}

function bcBotPlayNext(d) {
    const S = BC_BOT_ST, now = bcNow();
    S.q = S.q.filter(x => now - x.at < 6000);
    if (!S.q.length || S.src || bcSpeechSrc || !bcVoiceOn || window.BC_REPLAY) return;
    const x = S.q[0];
    if (x.at > now) return;
    S.q.shift();
    const o = bcCur(d);
    if (o && bcHostMuted(d, x.n === 1 ? o.uid1 : o.uid2)) return;
    bcBotLoad(x.text, BC_BOT_V[x.n]).then(buf => {
        if (S.src || bcSpeechSrc || openLiveId !== BC_REH) return;
        const c = liveCtx();
        try { if (c.state === "suspended") c.resume(); } catch (e) {}
        const src = c.createBufferSource(), g = c.createGain(); g.gain.value = 1;
        src.buffer = buf; src.connect(g); g.connect(c.destination);
        if (typeof recTap === "function") { const tp = recTap(); if (tp) g.connect(tp); }
        S.src = src;
        src.onended = () => { if (S.src === src) S.src = null; };
        src.start();
    }).catch(() => {});
}

/* تفاعلهم: يقارن الحالة الحالية بالسابقة ويحط جمل في الطابور */
function bcBotVoiceTick(d) {
    if (openLiveId !== BC_REH || !d || d.status !== "live" || !isAdmin || window.BC_REPLAY) return;
    const S = BC_BOT_ST, o = bcCur(d);
    if (!o) return;
    const sg = d.sg || {};
    const cur = {
        key: "r" + d.cur, seg: d.seg || 1, s1: d.s1 || 0, s2: d.s2 || 0, scene: d.scene,
        ans: d.scene === "playing" && d.phase === "answer" ? (d.answerer || 0) + ":" + (d.ansAt || 0) : "",
        turn: d.scene === "playing" && d.seg > 1 && sg.turn ? sg.turn + ":" + (sg.cnt || 0) + ":" + (d.seg || 0) : ""
    };
    const p = S.prev;
    if (!p || p.key !== cur.key) { S.prev = cur; S.doneRes = ""; S.q = []; return; }
    const other = n => n === 1 ? 2 : 1;
    /* ضغط الجرس: يصرخ وبعدها جوابه */
    if (cur.ans && cur.ans !== p.ans) {
        const n = d.answerer;
        if (n === 1 || n === 2) { bcBotSay(n, "buzz", 150); bcBotSay(n, "answer", 1700); }
    }
    /* نقطة: اللي سجّلها يفرح، وأحياناً الثاني يعلّق */
    [1, 2].forEach(n => {
        if (cur["s" + n] > p["s" + n]) {
            bcBotSay(n, "win", 600);
            if (Math.random() < 0.5) bcBotSay(other(n), Math.random() < 0.5 ? "lose" : "cheer", 2600);
        }
    });
    /* بداية فقرة */
    if (cur.seg !== p.seg && cur.seg > 1 && d.scene === "playing") bcBotSay(Math.random() < 0.5 ? 1 : 2, "seg", 2200);
    /* دور متسابق في فقرة الحروف أو خمّن الكلمة */
    if (cur.turn && cur.turn !== p.turn && (d.seg === 2 || d.seg === 3) && Math.random() < 0.7) bcBotSay(sg.turn, "turn", 400);
    /* نتيجة المواجهة */
    if (d.scene === "result" && p.scene !== "result" && S.doneRes !== cur.key) {
        S.doneRes = cur.key;
        if (cur.s1 !== cur.s2) {
            const w = cur.s1 > cur.s2 ? 1 : 2;
            bcBotSay(w, "resWin", 1200);
            bcBotSay(other(w), "resLose", 5200);
        }
    }
    S.prev = cur;
    bcBotPlayNext(d);
}
