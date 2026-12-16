/* صفحات متداخلة داخل نافذة، مثل إعدادات التطبيقات الكبيرة (16 ديسمبر 2026، طلب محمد: "كل زر داخله إعداداته").
   النافذة فيها شريط (رجوع، العنوان، زر حفظ) وصفحة وحدة ظاهرة. كل صف يفتح صفحته، وزر الرجوع (وزر الجوال) يرجع صفحة وحدة.
   الاستخدام: spOpen(modalId, bodyId, render, start) و spGo(modalId, page, arg) و spBack(modalId) و spClose(modalId) و spRefresh(modalId).
   render(page, arg) يرجّع {title, html, act: {t, on}} */
const SPG = {};

function spOpen(modalId, bodyId, render, start, arg) {
    SPG[modalId] = { stack: [{ id: "root", sc: 0 }], render: render, bodyId: bodyId };
    spPaint(modalId, "");
    openModal(modalId);
    if (start && start !== "root") spGo(modalId, start, arg);
}
function spCur(modalId) { const s = SPG[modalId]; return s ? s.stack[s.stack.length - 1] : null; }
function spGo(modalId, page, arg) {
    const s = SPG[modalId];
    if (!s) return;
    const body = document.getElementById(s.bodyId);
    if (body) s.stack[s.stack.length - 1].sc = body.scrollTop;
    s.stack.push({ id: page, arg: arg, sc: 0 });
    try { history.pushState({ modalOpen: modalId, sp: s.stack.length - 1 }, ""); } catch (e) {}
    spPaint(modalId, "fwd");
}
function spBack(modalId) {
    const s = SPG[modalId];
    if (!s || s.stack.length <= 1) return spClose(modalId);
    const st = history.state || {};
    if (st.modalOpen === modalId && st.sp) { history.back(); return; }
    s.stack.pop();
    spPaint(modalId, "back");
}
/* يسكّر النافذة كاملة من أي صفحة (يرجع كل حالات السجل اللي انضافت) */
function spClose(modalId) {
    const s = SPG[modalId];
    const st = history.state || {};
    if (s && st.modalOpen === modalId) { history.go(-((st.sp | 0) + 1)); return; }
    goBackModal();
}
/* من popstate في app.js: لو الرجوع داخل نفس النافذة نرجع صفحة بس */
function spPopState(state) {
    if (!activeModalId || !SPG[activeModalId]) return false;
    const s = SPG[activeModalId];
    if (!state || state.modalOpen !== activeModalId) return false;
    const depth = (state.sp | 0) + 1;
    if (depth < s.stack.length) { s.stack.length = depth; spPaint(activeModalId, "back"); }
    return true;
}
function spRefresh(modalId) { if (activeModalId === modalId && SPG[modalId]) spPaint(modalId, "", true); }

function spPaint(modalId, dir, keep) {
    const s = SPG[modalId];
    const modal = document.getElementById(modalId);
    const body = s && document.getElementById(s.bodyId);
    if (!s || !modal || !body) return;
    const cur = s.stack[s.stack.length - 1];
    let out;
    try { out = s.render(cur.id, cur.arg) || {}; } catch (e) { console.error(e); out = { title: "", html: "" }; }
    if (out.redirect) { s.stack.pop(); return spPaint(modalId, "back"); }
    const root = s.stack.length <= 1;
    const bar = modal.querySelector(".sp-bar");
    if (bar) {
        bar.innerHTML = `<button type="button" class="sp-nav" onclick="spBack('${modalId}')" aria-label="${root ? "إغلاق" : "رجوع"}">${root ? ic("x") : ic("chevron-right")}</button>
<h3>${escapeHTML(out.title || "")}</h3>
<span class="sp-act">${out.act ? `<button type="button" onclick="${out.act.on}" ${out.act.off ? "disabled" : ""}>${escapeHTML(out.act.t)}</button>` : ""}</span>`;
    }
    const sc = keep ? body.scrollTop : (dir === "back" ? (cur.sc || 0) : 0);
    body.innerHTML = `<div class="sp-page${dir ? " sp-" + dir : ""}">${out.html || ""}</div>`;
    body.scrollTop = sc;
    modal.dataset.page = cur.id;
}

/* ===== قطع الواجهة ===== */
function spSec(rows, head, foot, cls) {
    return `<section class="sp-sec ${cls || ""}">${head ? `<h5>${head}</h5>` : ""}<div class="sp-group">${rows}</div>${foot ? `<p class="sp-foot">${foot}</p>` : ""}</section>`;
}
/* صف: {ic, tone, t, sub, val, go (يفتح صفحة)، on (أمر)، right (عنصر يسار)، danger، center، off، lead (بدل الأيقونة)} */
function spRow(o) {
    const lead = o.lead != null ? o.lead : (o.ic ? `<span class="sp-ic t-${o.tone || "blue"}">${ic(o.ic)}</span>` : "");
    const right = o.right != null ? o.right : `${o.val != null && o.val !== "" ? `<span class="sp-val">${o.val}</span>` : ""}${o.on && !o.center && !o.danger ? `<span class="sp-chev">${ic("chevron-right")}</span>` : ""}`;
    const inner = `${lead}<span class="sp-b"><b>${o.t}</b>${o.sub ? `<small>${o.sub}</small>` : ""}</span>${right}`;
    const cls = `sp-row${o.danger ? " danger" : ""}${o.center ? " center" : ""}${o.off ? " off" : ""}${o.cls ? " " + o.cls : ""}`;
    return o.on && !o.off ? `<button type="button" class="${cls}" onclick="${o.on}"${o.id ? ` id="${o.id}"` : ""}>${inner}</button>` : `<div class="${cls}"${o.id ? ` id="${o.id}"` : ""}>${inner}</div>`;
}
function spSwitch(on, action, label, off) {
    return `<button type="button" class="sp-sw ${on ? "on" : ""}" role="switch" aria-checked="${!!on}" aria-label="${escapeHTML(label || "")}" onclick="event.stopPropagation();${action}" ${off ? "disabled" : ""}><i></i></button>`;
}
/* صف اختيار بعلامة صح (قوائم الاختيار) */
function spPick(t, on, action, lead, sub, off) {
    return spRow({ t: t, sub: sub, lead: lead || "", on: off ? "" : action, off: off, cls: "pick" + (on ? " sel" : ""),
        right: `<span class="sp-check">${on ? ic("check") : ""}</span>` });
}
/* حقل نص: {id, label, value, max, area, type, ph, dir, mode} */
function spField(o) {
    const v = o.value == null ? "" : String(o.value);
    const cnt = o.max ? `<span class="sp-cnt" dir="ltr" id="${o.id}Cnt">${v.length} / ${o.max}</span>` : "";
    const on = o.max ? ` oninput="document.getElementById('${o.id}Cnt').textContent=this.value.length+' / ${o.max}'"` : "";
    const attrs = `id="${o.id}" ${o.max ? `maxlength="${o.max}"` : ""} placeholder="${escapeHTML(o.ph || "")}" ${o.dir ? `dir="${o.dir}"` : ""} ${o.mode ? `inputmode="${o.mode}"` : ""} autocomplete="${o.ac || "off"}"${on}`;
    const input = o.area ? `<textarea ${attrs} rows="${o.rows || 3}">${escapeHTML(v)}</textarea>` : `<input type="${o.type || "text"}" ${attrs} value="${escapeHTML(v)}">`;
    return `<label class="sp-field">${o.label ? `<span class="sp-flbl">${o.label}${cnt}</span>` : ""}${input}</label>`;
}
function spButton(t, action, kind, icn) {
    return `<button type="button" class="sp-btn ${kind || ""}" onclick="${action}">${icn ? ic(icn) : ""}${t}</button>`;
}
function spVal(id) { const el = document.getElementById(id); return el ? el.value : ""; }
