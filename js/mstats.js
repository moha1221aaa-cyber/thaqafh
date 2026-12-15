/* إحصائيات المواجهة (15 ديسمبر 2026، طلب محمد: "نتائج وإحصائيات المواجهة داخل المواجهة تقدر تضغط عليها"):
   زر «تفاصيل المواجهة» في بطاقة كل مواجهة انتهت في البطولة الرئيسية يفتح #mstatsModal:
   النتيجة، نقاط كل فقرة، أسرع ضغطة جرس، وأسئلة الجرس بإجاباتها ومين جاوب.
   المصدر league/mstats {k: {<getMatchId>: {...}}} يكتبه جهاز المنظم بعد كل مواجهة في البث (engine.js bcApplyResults). */
let MSTATS = null, MSTATS_AT = 0;

async function mstatsLoad(force) {
    if (!force && MSTATS && Date.now() - MSTATS_AT < 30000) return MSTATS;
    if (typeof firebaseDB === "undefined" || !firebaseDB) return MSTATS || {};
    try {
        const s = await firebaseDB.collection("league").doc("mstats").get();
        MSTATS = (s.exists && s.data().k) || {};
        MSTATS_AT = Date.now();
    } catch (e) { MSTATS = MSTATS || {}; }
    return MSTATS;
}

function mstatsBtnHTML() {
    return `${ic("chart")} تفاصيل المواجهة`;
}

async function openMatchStats(m, ctx) {
    const body = document.getElementById("mstatsBody");
    if (!body) return;
    const p1 = m.p1.name, p2 = m.p2.name;
    document.getElementById("mstatsTitle").textContent = `${p1} ضد ${p2}`;
    body.innerHTML = `<div class="ms-load">${ic("hourglass")}</div>`;
    openModal("mstatsModal");
    const all = await mstatsLoad();
    let st = all[getMatchId(m)];
    const trialNow = typeof leagueTrial !== "undefined" && !!leagueTrial;
    if (st && (!!st.trial !== trialNow || st.p1 !== p1 || st.p2 !== p2)) st = null;
    body.innerHTML = mstatsHTML(m, st, (ctx && ctx.links) || {});
    body.scrollTop = 0;
}

function mstatsHTML(m, st, links) {
    const p1 = m.p1.name, p2 = m.p2.name;
    const s1 = Number(m.s1) || 0, s2 = Number(m.s2) || 0;
    const av = n => safeSrc(getPlayerAvatar(n, links).url);
    const res = s1 > s2 ? `الفوز لـ ${escapeHTML(p1)}` : (s2 > s1 ? `الفوز لـ ${escapeHTML(p2)}` : "تعادل");
    const date = st && st.at ? new Date(st.at).toLocaleDateString("ar-SA-u-nu-latn", { day: "numeric", month: "long", year: "numeric" }) : "";
    let h = `
<div class="ms-head">
<div class="ms-p ${s1 > s2 ? "win" : ""}"><img src="${av(p1)}" alt=""><b>${escapeHTML(p1)}</b></div>
<div class="ms-sc"><span>${s1}</span><i>-</i><span>${s2}</span></div>
<div class="ms-p ${s2 > s1 ? "win" : ""}"><img src="${av(p2)}" alt=""><b>${escapeHTML(p2)}</b></div>
</div>
<div class="ms-res">${res}</div>
<div class="ms-meta">${escapeHTML(typeof roundLabel === "function" ? roundLabel(m.round) : "الجولة " + m.round)}${date ? " · " + date : ""}</div>`;
    if (!st) return h + `<div class="ms-empty">النتيجة انسجلت بدون بث، فما فيه إحصائيات لهالمواجهة.</div>`;

    const row = (a, label, b, hi) => `<div class="ms-row"><b class="${hi === 1 ? "hi" : ""}">${a}</b><span>${label}</span><b class="${hi === 2 ? "hi" : ""}">${b}</b></div>`;
    const cmp = (a, b) => a > b ? 1 : (b > a ? 2 : 0);
    const pt = st.pt || null;
    let rows = row(s1, pt ? "مجموع النقاط" : "إجابات صحيحة", s2, cmp(s1, s2));
    if (pt) {
        const seg = [["q", "فقرة الأسئلة"], ["g2", "فقرة الحروف"], ["g3", "خمّن الكلمة"], ["g4", "ضد وند"]];
        seg.forEach(([k, label]) => {
            const v = pt[k];
            if (Array.isArray(v)) rows += row(v[0] || 0, label, v[1] || 0, cmp(v[0] || 0, v[1] || 0));
        });
    }
    const fb = st.fb || [0, 0];
    const sec = x => x > 0 ? (Math.round(x / 100) / 10) + " ث" : "—";
    const fast = fb[0] && (!fb[1] || fb[0] <= fb[1]) ? 1 : (fb[1] ? 2 : 0);
    rows += row(sec(fb[0]), "أسرع ضغطة جرس", sec(fb[1]), fast);
    const qa = Array.isArray(st.qa) ? st.qa : [];
    const right = n => qa.filter(q => q.w === n).length;
    if (qa.length) rows += row(right(1), "أجاب صح في الجرس", right(2), cmp(right(1), right(2)));
    h += `<div class="ms-sec"><h4>${ic("chart")} الإحصائيات</h4><div class="ms-rows"><div class="ms-row ms-names"><span>${escapeHTML(p1)}</span><span></span><span>${escapeHTML(p2)}</span></div>${rows}</div></div>`;

    if (qa.length) {
        h += `<div class="ms-sec"><h4>${ic("book")} أسئلة الجرس</h4><ol class="ms-qs">${qa.map((q, i) => {
            const who = q.w === 1 ? p1 : (q.w === 2 ? p2 : "");
            return `<li><p class="q">${escapeHTML(q.t)}${q.x > 1 ? ` <span class="ms-x2">بنقطتين</span>` : ""}</p>
<p class="a">${q.a ? `<span>الإجابة:</span> ${escapeHTML(q.a)}` : ""}</p>
<p class="w ${who ? "" : "none"}">${who ? `${ic("check-circle")} جاوبها ${escapeHTML(who)}` : "ما أحد جاوبها"}</p></li>`;
        }).join("")}</ol></div>`;
    }
    return h;
}
