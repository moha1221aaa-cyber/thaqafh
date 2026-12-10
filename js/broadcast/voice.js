/* صوت البث (أجورا): قناة مستقلة عن الغرفة */
/* =====================================================================
   صوت البث (أجورا) — قناة مستقلة عن الغرفة الصوتية
   ===================================================================== */
let bcClient = null, bcJoined = false, bcJoinPromise = null;
let bcTrack = null, bcPubPromise = null, bcSelfMuted = false;
let bcMicFailAt = 0, bcMicErr = "", bcAudioErr = "";
let bcSyncBusy = false, bcSyncAgain = false;
let bcMyUid = null;
/* القناة: البث الخاص (بروفة المنظم) له قناة لحاله، فمحد يسمعه ولا يطلع في عدد المستمعين */
let bcJoinedCh = "";
/* 9 ديسمبر 2026: قناة لكل بث (كان كل البثوث على قناة وحدة، فمتسابق قاعد في بث معلّق ومايكه مفتوح يُسمع في البث الجديد).
   الاسم لازم يطابق LIVE_CH في functions/agora-token.js */
function bcChannelOf(id) {
    if (typeof bcIsReh === "function" && bcIsReh(id)) return "thaqafah_live_rehearsal";
    const k = String(id || "").replace(/^round_/, "").toLowerCase();
    return /^[a-z0-9]{1,24}$/.test(k) ? BC_CHANNEL + "_" + k : BC_CHANNEL;
}
function bcChannel() { return bcChannelOf(openLiveId); }
/* وقت جوابي بالصوت (VA.rec): أصوات البث كلها عندي تسكت، عشان إلغاء الصدى ما يقطّع كلامي (voice-answer.js).
   الحالة تنحسب من وجود التسجيل نفسه، و liveTick يعيدها كل 200ms، فما تعلق ساكتة أبد */
let bcQuiet = false;
function bcSetLocalQuiet() {
    const q = typeof VA !== "undefined" && !!VA.rec;
    if (q === bcQuiet) return;
    bcQuiet = q;
    bcApplyRemoteVolume();
}
/* الكتم بالدور من جهة السامع (8 ديسمبر 2026، شكوى "صوت المتسابق ينقطع عند دوره"):
   كان مايك المتسابق اللي مو دوره ينكتم من جواله (setMuted)، وأجورا يعتبره "وقف النشر" عند كل الأجهزة،
   فأول ما يرجع دوره كل جهاز يعيد الاشتراك في صوته (نص ثانية لثانية وأكثر على نت الجوال) وأول كلامه يضيع.
   الحين: مايكه يظل منشور، وكل جهاز يسمع يخلي صوته صفر (setVolume، محلي وفوري) وقت دور الثاني.
   والتسجيل (record.js) نفس الشي (u.__recG). bcGatedNum: رقم المتسابق اللي ما ينسمع الحين (0 = الكل ينسمع) */
function bcGatedNum(d) {
    /* بس في فقرة الأسئلة (بعد الجرس صاحب الجواب ينسمع لحاله). باقي الفقرات (الحروف وخمّن الكلمة وضد وند) الاثنين ينسمعون طبيعي (8 ديسمبر 2026، طلب محمد) */
    if (!d || (d.seg || 1) !== 1) return 0;
    const o = bcTurnOwner(d);
    return o ? (o === 1 ? 2 : 1) : 0;
}
/* حسابات الطرف اللي ما ينسمع الحين (الفريق كامل لو أتيام). المنظم ما ينكتم أبد حتى لو هو متسابق في التجربة */
function bcGatedUids(d) {
    const n = bcGatedNum(d), o = n ? bcCur(d) : null;
    return o ? bcSideUids(o, n).filter(u => u && u !== d.hostUid) : [];
}
function bcApplyRemoteVolume() {
    if (!bcClient) return;
    const d = openLiveId ? liveMatchesCache[openLiveId] : null;
    const gNums = d ? bcGatedUids(d).map(bcNumUid) : [];
    (bcClient.remoteUsers || []).forEach(u => {
        try {
            const gated = gNums.indexOf(u.uid) !== -1;
            const v = bcQuiet || speakerMuted || gated ? 0 : 100;
            if (u.audioTrack && u.__vol !== v) { u.audioTrack.setVolume(v); u.__vol = v; }
            if (u.__recG) u.__recG.gain.value = gated ? 0 : 1;
        } catch (e) {}
    });
}
let bcConnState = "", bcNetQ = 0, bcRejoinT = 0, bcRepub = false, bcRejoinN = 0;
/* نعيد بعد 1.5 ث، وكل مرة تفشل الضعف (لين 30 ث) */
function bcRejoinLater() {
    clearTimeout(bcRejoinT);
    const wait = Math.min(30000, 1500 * Math.pow(2, bcRejoinN++));
    bcRejoinT = setTimeout(() => { bcAudioErr = ""; bcSyncAudio(); }, wait);
}
function bcNetDiag(ev) { try { if (typeof bcDiagPush === "function") bcDiagPush("net", { at: bcNow(), ev: String(ev).slice(0, 40), q: bcNetQ }); } catch (e) {} }

/* أجورا يبي رقم، فنحوّل حساب Firebase لرقم ثابت عشان نعرف مين يتكلم */
function bcNumUid(uid) {
    if (!uid) return 0;
    let h = 2166136261;
    for (let i = 0; i < uid.length; i++) { h ^= uid.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 2000000000) + 1;
}

/* تسخين مسبق: أول ما فيه بث شغال أو مجدول نحمّل مكتبة الصوت ونجيب الـ token قبل ما أحد يفتح الشاشة
   (كانت تتحمّل وقت الفتح: مكتبة 1MB ثم token ثم دخول، فالبث يتأخر والمايك أكثر) */
let bcWarmed = false;
function bcPrewarm(id) {
    if (window.BC_REPLAY) return;
    if (!bcWarmed) { bcWarmed = true; try { loadAgora().catch(() => { bcWarmed = false; }); } catch (e) { bcWarmed = false; } }
    if (!id) id = Object.keys(liveMatchesCache || {}).find(k => k !== "__replay" && isLiveActive(liveMatchesCache[k]));
    if (id) { try { fetchAgoraToken(bcChannelOf(id)).catch(() => {}); } catch (e) {} }   /* التوكن مخزّن 20 دقيقة لكل قناة، فالتكرار ما يطلب السيرفر */
}

async function bcJoin() {
    if (!bcJoined) { try { fetchAgoraToken(bcChannel()).catch(() => {}); } catch (e) {} }   /* الـ token يجي وقت ما المكتبة تتحمّل */
    await loadAgora();
    if (!bcClient) {
        bcClient = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
        bcClient.on("user-published", async (user, mediaType) => {
            if (mediaType !== "audio") return;
            try {
                await bcClient.subscribe(user, "audio");
                if (user.audioTrack) { user.__vol = null; bcApplyRemoteVolume(); user.audioTrack.play(); }
                bcAudioErr = "";
            } catch (e) { console.error("بث: تعذر استقبال الصوت", e); bcAudioErr = "تعذّر استقبال الصوت"; }
            liveLastSig = ""; renderLiveScreen();
        });
        bcClient.on("user-unpublished", (user, mediaType) => {
            if (mediaType === "audio" && user.audioTrack) user.audioTrack.stop();
        });
        const renew = async () => {
            try { await bcClient.renewToken(await fetchAgoraToken(bcJoinedCh || bcChannel())); } catch (e) { console.error("بث: فشل تجديد Token", e); }
        };
        bcClient.on("token-privilege-will-expire", renew);
        /* انقطع الاتصال نهائياً (تغيّر النت من واي فاي لبيانات، أو التوكن خلص): كان bcJoined يبقى true فالصوت يسكت لين يحدّث الصفحة.
           الحين نرجع ندخل لحالنا (أجورا يعيد الاتصال بنفسه في RECONNECTING، وهذا بس للانقطاع الكامل) */
        const rejoin = why => {
            bcNetDiag("rejoin:" + why);
            if (/BANNED/.test(why)) { bcAudioErr = "تعذّر الاتصال بصوت البث"; return; }   /* سبب دائم: ما نعيد */
            bcJoined = false;
            if (bcTrack) bcRepub = true;   /* نفس المايك ينعاد نشره (ما نقفله، عشان لو المتسابق يسجّل جوابه ما ينقطع) */
            bcAudioErr = "انقطع صوت البث، نرجع نوصله...";
            bcRejoinLater();
        };
        bcClient.on("token-privilege-did-expire", () => rejoin("token"));
        bcClient.on("connection-state-change", (cur, prev, reason) => {
            bcConnState = cur;
            if (cur === "CONNECTED") bcRejoinN = 0;
            /* بس لو كان متصل وانقطع (مو join فشل من أوله) */
            if (cur === "DISCONNECTED" && reason && reason !== "LEAVE" && (prev === "CONNECTED" || prev === "RECONNECTING")) rejoin(reason);
            else if (cur === "RECONNECTING") bcNetDiag("reconnecting");
            if (openLiveId) { liveLastSig = ""; renderLiveScreen(); }
        });
        /* جودة النت (0 ما يعرف، 1 ممتاز ... 6 مقطوع): تطلع للمتسابق والمنظم تحذير لو النت ضعيف */
        bcClient.on("network-quality", q => { bcNetQ = Math.max(q.uplinkNetworkQuality || 0, q.downlinkNetworkQuality || 0); });
    }
    if (bcJoined) return;
    if (!bcJoinPromise) {
        bcJoinPromise = (async () => {
            const ch = bcChannel();
            const token = await fetchAgoraToken(ch);
            const wanted = currentUser ? bcNumUid(currentUser.uid) : null;
            try {
                bcMyUid = await bcClient.join(AGORA_APP_ID, ch, token, wanted);
            } catch (e) {
                /* نفس الحساب فاتح البث من جهازين: ندخل برقم عشوائي */
                if (wanted && String(e && (e.code || e.message)).indexOf("UID_CONFLICT") !== -1) bcMyUid = await bcClient.join(AGORA_APP_ID, ch, token, null);
                else throw e;
            }
            bcJoined = true;
            bcJoinedCh = ch;
            bcAudioErr = "";
        })().catch(e => { bcAudioErr = "تعذّر الاتصال بصوت البث: " + (e.message || e.code || e); throw e; })
            .finally(() => { bcJoinPromise = null; });
    }
    await bcJoinPromise;
}

async function bcPublish() {
    if (bcTrack) return;
    if (!bcPubPromise) {
        bcPubPromise = (async () => {
            /* speech_standard: مخصص للكلام وأثبت على النت الضعيف من الافتراضي (مخصص للموسيقى).
               التوكن وفتح المايك (إذن + جهاز) مع بعض بدل ورا بعض */
            const [, track] = await Promise.all([
                agoraUpgradeToken(bcClient, bcJoinedCh || bcChannel()),
                AgoraRTC.createMicrophoneAudioTrack({ AEC: true, ANS: true, AGC: true, encoderConfig: "speech_standard" })
            ]);
            /* المايك انقطع من الجهاز (مكالمة، تطبيق ثاني أخذه): نعيد فتحه لحالنا بدل ما يبقى المتسابق بدون صوت */
            try { track.on("track-ended", () => { if (bcTrack === track) { bcTrack = null; try { bcClient.unpublish([track]); } catch (e) {} try { track.close(); } catch (e) {} bcMicFailAt = 0; bcSyncAudio(); } }); } catch (e) {}
            /* ينتشر مكتوم لو مو وقت الكلام (bcApplyMute يفتحه بلحظة بدون أي اتصال) */
            track.__m = bcSelfMuted || bcPolicyMuted;
            if (track.__m) await track.setMuted(true).catch(() => {});
            try { await bcClient.publish([track]); } catch (e) { track.close(); throw e; }
            bcTrack = track;
            bcMicErr = "";
        })().finally(() => { bcPubPromise = null; });
    }
    await bcPubPromise;
}

async function bcUnpublish() {
    if (!bcTrack) return;
    const t = bcTrack; bcTrack = null; bcRepub = false;
    try { await bcClient.unpublish([t]); } catch (e) {}
    t.close();
    bcSelfMuted = false;
}

async function bcLeave() {
    await bcUnpublish();
    if (bcClient && bcJoined) { try { await bcClient.leave(); } catch (e) {} }
    bcJoined = false; bcRepub = false; bcJoinedCh = "";
    bcMyUid = null;
}

/* شارة البداية شغالة (أول CINE_IDENT_MS من فقرة الترحيب): المايكات تنتظرها عشان صوتها ما يتداخل مع الشارة (طلب محمد 23 أكتوبر 2026) */
function bcIdentOn(d) { return !!d && d.scene === "talk" && bcNow() < (Number(d.sceneAt) || 0) + CINE_IDENT_MS + 300; }
/* 26 أكتوبر 2026 (شكوى "صوت المتسابق ما ينسمع خصوصاً لما تبدأ المواجهة"): كان المايك يتقفل ويتسكّر مع كل انتقال
   (نهاية المواجهة، الشارة)، ويرجع ينفتح من الصفر أول ما تبدأ: إذن المايك، توكن جديد، نشر، والطرف الثاني يشترك من جديد،
   وفي الآيفون فتح المايك يغيّر جلسة الصوت. كل هذا 1-3 ث وأحياناً يفشل، بالضبط لحظة الترحيب.
   الحين: المايك ينفتح وينتشر مرة وحدة (المنظم طول البث، والمتسابق من صفحة مواجهته لين نتيجتها) ويتكتم ويتفتح بس (setMuted). */
function bcMicRole(d) {
    if (!currentUser || !d || d.status !== "live") return false;
    if (amBcHost(d)) return true;
    if (bcAmicMine(d)) return true;
    return BC_MATCH_SCENES.indexOf(d.scene) !== -1 && !!bcCur(d) && !!myLiveNum(d);
}
/* ===== مايك للحضور (10 ديسمبر 2026، طلب محمد): المقدم يعطي أي واحد من الحاضرين المسجلين مايك يتكلم حتى لو مو متسابق =====
   d.amic = {uid: الاسم} (المنظم بس يكتبه)، وبالكثير BC_AMIC_MAX. المايك ينفتح له في أي مشهد والبث شغال (بعد الشارة) */
const BC_AMIC_MAX = 4;
function bcAmicList(d) {
    const m = d && d.amic && typeof d.amic === "object" ? d.amic : {};
    return Object.keys(m).slice(0, BC_AMIC_MAX).map(uid => ({ uid, name: String(m[uid] || "ضيف").slice(0, 30) }));
}
function bcAmicMine(d) { return !!(currentUser && d && d.status === "live" && d.amic && d.amic[currentUser.uid]); }
let bcPolicyMuted = true;   /* مكتوم لأنه مو وقت الكلام (الشارة، الافتتاح، صفحة المتسابقين، النتيجة) */
function bcApplyMute() {
    if (!bcTrack) return;
    const m = bcSelfMuted || bcPolicyMuted;
    if (bcTrack.__m === m) return;
    bcTrack.__m = m;
    bcTrack.setMuted(m).catch(() => { bcTrack && (bcTrack.__m = null); });
}
function bcMicOpen() { return !!bcTrack && !bcSelfMuted && !bcPolicyMuted; }
/* هل لازم مايكي يكون مفتوح (مو مكتوم) الحين؟ المنظم والمتسابقين وقت الترحيب والمواجهة، بعد الشارة */
function bcShouldPublish(d) {
    /* المايك يفتح بس وقت اللعب: من بداية المواجهة (العد التنازلي والأسئلة)، ويتقفل أول ما تنتهي */
    if (bcAmicMine(d) && !bcIdentOn(d)) return true;   /* ضيف المايك: أي مشهد */
    if (!currentUser || !d || d.status !== "live" || !(d.scene === "talk" || d.scene === "countdown" || d.scene === "playing") || !bcCur(d)) return false;
    if (bcIdentOn(d)) return false;
    if (amBcHost(d)) return true;
    if (bcAmicMine(d)) return true;
    /* الكتم بالدور (طلب محمد 1 ديسمبر 2026) صار من جهة السامع (bcGatedNum)، والمايك نفسه يظل مفتوح طول المواجهة */
    return !!myLiveNum(d);
}
/* مين عليه الدور الحين (1 أو 2) أو 0 لو الكل يتكلم: الجواب بعد الجرس، ودور المتسابق في الفقرات 2 و 3 و 4 */
function bcTurnOwner(d) {
    if (!d || d.scene !== "playing") return 0;
    if (!d.seg || d.seg === 1) return d.phase === "answer" && (d.answerer === 1 || d.answerer === 2) ? d.answerer : 0;
    return d.sg && d.sg.st === "play" && (d.sg.turn === 1 || d.sg.turn === 2) ? d.sg.turn : 0;
}

function bcSyncAudio() {
    if (window.BC_REPLAY) return;
    if (bcSyncBusy) { bcSyncAgain = true; return; }
    bcSyncBusy = true;
    (async () => {
        do {
            bcSyncAgain = false;
            const d = openLiveId ? liveMatchesCache[openLiveId] : null;
            const listen = !!(d && d.status === "live");
            try {
                if (!listen) { if (bcJoined || bcTrack) await bcLeave(); continue; }
                if (bcJoined && bcJoinedCh && bcJoinedCh !== bcChannel()) await bcLeave();   /* انتقل لبث ثاني (كل بث له قناة) */
                await bcJoin();
                if (bcRepub && bcTrack) {
                    bcRepub = false;
                    try { await bcClient.unpublish([bcTrack]); } catch (e) {}   /* لو أجورا للحين يحسبه منشور من الجلسة اللي انقطعت */
                    try { await agoraUpgradeToken(bcClient, bcJoinedCh || bcChannel()); await bcClient.publish([bcTrack]); bcNetDiag("republished"); }
                    catch (e) { bcRepub = true; bcNetDiag("republish-failed"); bcRejoinLater(); }   /* المايك يظل مفتوح (التسجيل ما ينقطع) ونحاول بعدين */
                }
                const role = bcMicRole(d), want = bcShouldPublish(d);
                const wasMuted = bcPolicyMuted;
                bcPolicyMuted = !want;
                bcApplyMute();
                if (bcTrack && wasMuted !== bcPolicyMuted && !bcSelfMuted) roomToast(want ? "مايكك مفتوح في البث، الكل يسمعك الحين" : "تقفل مايكك في البث", want ? "mic" : "mic-off");
                if (role && !bcTrack && bcNow() - bcMicFailAt > 10000) {
                    try { await bcPublish(); if (want && !bcSelfMuted) roomToast("مايكك مفتوح في البث، الكل يسمعك الحين", "mic"); }
                    catch (e) {
                        bcMicFailAt = bcNow();
                        bcMicErr = e && e.code === "PERMISSION_DENIED" ? "ارفض المتصفح إذن المايك، فعّله من إعدادات المتصفح" : ("تعذّر فتح المايك: " + (e.message || e.code || e));
                    }
                } else if (!role && bcTrack) {
                    await bcUnpublish();
                }
            } catch (e) { console.error("بث:", e); }
        } while (bcSyncAgain);
    })().finally(() => {
        bcSyncBusy = false;
        liveLastSig = "";
        renderLiveScreen();
    });
}

function bcToggleSelfMute() {
    if (!bcTrack) { bcMicFailAt = 0; bcMicErr = ""; bcSyncAudio(); return; }
    bcSelfMuted = !bcSelfMuted;
    bcApplyMute();
    liveLastSig = ""; renderLiveScreen();
}

/* المتصفح حجب صوت البث (أجورا قالت autoplay-failed): زر كبير ثابت فوق أي مشهد، ضغطة وحدة تشغّل الكل */
function bcShowAudioUnlock() {
    if (!openLiveId || document.getElementById("bcUnlock")) return;
    const b = document.createElement("button");
    b.id = "bcUnlock"; b.className = "bc-unlock";
    b.innerHTML = ic("volume-x") + " الصوت موقف من المتصفح · اضغط هنا عشان تسمع";
    b.onclick = bcUnlockAudio;
    document.body.appendChild(b);
}
function bcUnlockAudio() {
    const b = document.getElementById("bcUnlock"); if (b) b.remove();
    try { liveCtx(); if (liveAudioCtx.state === "suspended") liveAudioCtx.resume(); } catch (e) {}
    if (bcClient) bcClient.remoteUsers.forEach(u => { try { if (u.audioTrack) { u.audioTrack.stop(); u.audioTrack.play(); } } catch (e) {} });
    try { if (typeof enableRoomAudio === "function" && agoraAudioBlocked) enableRoomAudio(); } catch (e) {}
}

/* أي ضغطة على شاشة البث تشغّل الصوت لو المتصفح حجبه */
document.addEventListener("click", () => {
    try { if (liveAudioCtx && liveAudioCtx.state === "suspended") liveAudioCtx.resume(); } catch (e) {}
    if (!bcClient || !openLiveId) return;
    bcClient.remoteUsers.forEach(u => { try { if (u.audioTrack && !u.audioTrack.isPlaying) u.audioTrack.play(); } catch (e) {} });
}, true);

/* المتكلمين على الهواء: المنظم + متسابقي المواجهة الحالية */
function bcSpeakers(d) {
    const list = [];
    if (d.hostUid) list.push({ uid: d.hostUid, name: d.hostName || "المنظم", av: d.hostAv || getPlayerAvatar(d.hostName || "م").url, role: "المنظم" });
    const o = bcCur(d);
    if (o && (d.scene === "talk" || d.scene === "countdown" || d.scene === "playing")) {
        [1, 2].forEach(n => {
            const team = Array.isArray(o["t" + n]) && o["t" + n].length;
            bcSideUids(o, n).forEach(uid => {
                if (!uid || uid === d.hostUid) return;
                const i = team ? o["t" + n].indexOf(uid) : -1, nm = i >= 0 && o["tn" + n] ? o["tn" + n][i] : "";
                list.push({ uid: uid, name: nm || (n === 1 ? o.p1 : o.p2), av: nm ? getPlayerAvatar(nm).url : bcAv(o, n), role: team ? "فريق " + (n === 1 ? o.p1 : o.p2) : "متسابق" });
            });
        });
    }
    bcAmicList(d).forEach(a => { if (a.uid !== d.hostUid) list.push({ uid: a.uid, name: a.name, av: getPlayerAvatar(a.name).url, role: "ضيف" }); });
    return list;
}

/* حالة مايك شخص معيّن: مفتوح؟ ومستوى صوته */
function bcMicLevel(uid) {
    /* الفريق: "uid1,uid2,..." ← أعلى صوت فيهم */
    if (String(uid || "").indexOf(",") !== -1) {
        let best = { on: false, lvl: 0 };
        String(uid).split(",").forEach(u => { const m = bcMicLevel(u); if (m.on && (!best.on || m.lvl > best.lvl)) best = m; });
        return best;
    }
    const num = bcNumUid(uid);
    const d = liveMatchesCache[openLiveId], gated = !!d && !!uid && bcGatedUids(d).indexOf(uid) !== -1;
    if (currentUser && uid === currentUser.uid) {
        if (!bcMicOpen() || gated) return { on: false, lvl: 0 };
        return { on: true, lvl: bcTrack.getVolumeLevel() };
    }
    if (!bcClient) return { on: false, lvl: 0 };
    const u = bcClient.remoteUsers.find(x => x.uid === num);
    if (!u || !u.hasAudio || gated) return { on: false, lvl: 0 };
    return { on: true, lvl: u.audioTrack ? u.audioTrack.getVolumeLevel() : 0 };
}

function bcTickMics() {
    const d = liveMatchesCache[openLiveId];
    if (!d) return;
    document.querySelectorAll("[data-bcuid]").forEach(el => {
        const st = bcMicLevel(el.dataset.bcuid);
        const talk = st.on && st.lvl > 0.04;
        el.classList.toggle("on", st.on);
        el.classList.toggle("talk", talk);
        const s = el.querySelector(".bc-st");
        if (s) {
            const txt = !st.on ? "المايك مقفل" : (talk ? "يتكلم..." : "المايك مفتوح");
            if (s.textContent !== txt) s.textContent = txt;
        }
    });
    const ls = document.getElementById("bcListeners");
    if (ls) {
        const n = bcJoined && bcClient ? bcClient.remoteUsers.length + 1 : 0;
        const t = n ? String(n) : "…";
        if (ls.textContent !== t) {
            const prev = parseInt(ls.textContent, 10);
            ls.textContent = t;
            if (typeof bcFitTop === "function") bcFitTop();
            if (n && prev && n !== prev) {
                bcRestartAnim(ls, "bump");
                const f = document.createElement("span");
                f.className = "st-delta " + (n > prev ? "up" : "down");
                f.textContent = (n > prev ? "+" : "") + (n - prev);
                ls.parentNode.appendChild(f);
                setTimeout(() => f.remove(), 1600);
            }
        }
    }
}
