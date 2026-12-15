#!/usr/bin/env python3
"""صفحات سجال النخبة اللي يقراها قوقل (15 ديسمبر 2026، طلب محمد عشان أدسنس):
   - /matches/ و /matches/<المواجهة>: كل مواجهة انتهت في بث (النتيجة وفائز كل فقرة وأسئلة الجرس بإجاباتها).
   - /articles/ و /articles/<المقال>: المقالات من pages/articles/*.html.
   - sitemap.xml فيه كل الصفحات.

   الاستعمال: python3 tools/pages.py <مجلد النشر dist> [ملف حساب الخدمة]
   بدون حساب الخدمة: المقالات بس (المواجهات تحتاج liveSecrets اللي ما يقراها إلا المنظم).
   ينشغّل من thaqafah.yml في Feekaro-Web-Studio وقت كل نشر، فأي مواجهة جديدة تطلع مع النشر الجاي (والنشر اليومي)."""
import html, json, os, re, sys, glob
from datetime import datetime, timezone, timedelta

SITE = "https://sijal.feekaro.com"
NAME = "سجال النخبة"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RIYADH = timezone(timedelta(hours=3))
MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
SEGS = ["الحروف", "خمّن الكلمة", "ضد وند"]

esc = lambda s: html.escape(str(s if s is not None else ""), quote=True)


def ar_date(dt):
    dt = dt.astimezone(RIYADH)
    return f"{dt.day} {MONTHS[dt.month - 1]} {dt.year}"


def page(path, title, desc, body, extra_head="", crumbs=None):
    """قالب كل الصفحات: بدون جافاسكربت، وخفيف على الجوال"""
    nav = ""
    if crumbs:
        parts = [f'<a href="{esc(u)}">{esc(t)}</a>' for t, u in crumbs]
        sep = ' <span aria-hidden="true">‹</span> '
        nav = f'<nav class="pg-crumbs" aria-label="المسار">{sep.join(parts)}</nav>'
    return f"""<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{SITE}{esc(path)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="{NAME}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{SITE}{esc(path)}">
<meta property="og:image" content="{SITE}/logo.png">
<meta name="theme-color" content="#060a14">
<link rel="icon" href="/logo.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="/css/pages.css">
{extra_head}</head>
<body>
<header class="pg-top">
  <a class="pg-brand" href="/"><img src="/logo.png" alt="" width="34" height="34"><span>{NAME}</span></a>
  <nav class="pg-links"><a href="/articles/">المقالات</a><a href="/matches/">المواجهات</a></nav>
</header>
<main class="pg-main">
{nav}
{body}
</main>
<footer class="pg-foot">
  <a class="pg-cta" href="/">افتح المنصة وتابع البث المباشر</a>
  <p><a href="/articles/">المقالات</a> · <a href="/matches/">نتائج المواجهات</a> · <a href="/">المنصة</a></p>
  <p class="pg-copy">{NAME} · SIJAL ELITE © {datetime.now(RIYADH).year}</p>
</footer>
</body>
</html>
"""


def write(dist, rel, text):
    p = os.path.join(dist, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(text)


# ===================== المقالات =====================
def load_articles():
    out = []
    for f in sorted(glob.glob(os.path.join(ROOT, "pages", "articles", "*.html"))):
        raw = open(f, encoding="utf-8").read()
        m = re.match(r"\s*<!--meta\s*(\{.*?\})\s*-->\s*", raw, re.S)
        if not m:
            raise SystemExit(f"{f}: ناقص سطر meta في أوله")
        meta = json.loads(m.group(1))
        meta["slug"] = os.path.splitext(os.path.basename(f))[0]
        meta["body"] = raw[m.end():]
        meta["words"] = len(re.sub(r"<[^>]+>", " ", meta["body"]).split())
        out.append(meta)
    out.sort(key=lambda a: (a["date"], a.get("order", 0)), reverse=True)
    return out


def build_articles(dist, arts):
    urls = []
    for a in arts:
        dt = datetime.fromisoformat(a["date"]).replace(tzinfo=RIYADH)
        path = f"/articles/{a['slug']}"
        ld = {"@context": "https://schema.org", "@type": "Article", "headline": a["title"], "description": a["desc"],
              "datePublished": a["date"], "inLanguage": "ar", "mainEntityOfPage": SITE + path, "image": SITE + "/logo.png",
              "author": {"@type": "Organization", "name": NAME, "url": SITE},
              "publisher": {"@type": "Organization", "name": NAME, "logo": {"@type": "ImageObject", "url": SITE + "/logo.png"}}}
        body = f"""<article class="pg-art">
<h1>{esc(a['title'])}</h1>
<p class="pg-meta">{ar_date(dt)} · قراءة {max(1, round(a['words'] / 200))} دقائق</p>
{a['body']}
</article>
<aside class="pg-more"><h2>اقرأ أيضاً</h2><ul>{''.join(f'<li><a href="/articles/{esc(b["slug"])}">{esc(b["title"])}</a></li>' for b in arts if b is not a)}</ul></aside>"""
        write(dist, f"articles/{a['slug']}.html", page(path, f"{a['title']} | {NAME}", a["desc"], body,
              f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n',
              [("الرئيسية", "/"), ("المقالات", "/articles/")]))
        urls.append(path)
    items = "".join(f"""<li class="pg-card"><a href="/articles/{esc(a['slug'])}"><h2>{esc(a['title'])}</h2><p>{esc(a['desc'])}</p></a></li>""" for a in arts)
    write(dist, "articles/index.html", page("/articles/", f"المقالات | {NAME}",
          "مقالات سجال النخبة عن المسابقات الثقافية: الاستعداد لمسابقات الجرس، وكتابة الأسئلة، وأسئلة وألغاز بإجاباتها.",
          f'<h1>المقالات</h1><p class="pg-lead">عن المسابقات الثقافية وطريقة اللعب، وأسئلة بإجاباتها تتدرّب عليها.</p><ul class="pg-list">{items}</ul>',
          crumbs=[("الرئيسية", "/")]))
    return ["/articles/"] + urls


# ===================== المواجهات =====================
def fs_value(v):
    if "stringValue" in v: return v["stringValue"]
    if "integerValue" in v: return int(v["integerValue"])
    if "doubleValue" in v: return v["doubleValue"]
    if "booleanValue" in v: return v["booleanValue"]
    if "nullValue" in v: return None
    if "timestampValue" in v: return v["timestampValue"]
    if "mapValue" in v: return {k: fs_value(x) for k, x in v["mapValue"].get("fields", {}).items()}
    if "arrayValue" in v: return [fs_value(x) for x in v["arrayValue"].get("values", [])]
    return None


def fs_doc(d):
    return {k: fs_value(v) for k, v in d.get("fields", {}).items()}


def load_matches(sa_path):
    import requests
    from google.oauth2 import service_account
    from google.auth.transport.requests import Request
    info = json.loads(open(sa_path).read().strip(), strict=False)
    cred = service_account.Credentials.from_service_account_info(info, scopes=["https://www.googleapis.com/auth/datastore"])
    cred.refresh(Request())
    H = {"Authorization": "Bearer " + cred.token}
    base = f"https://firestore.googleapis.com/v1/projects/{info['project_id']}/databases/(default)/documents"
    docs, tok = [], ""
    while True:
        r = requests.get(f"{base}/room/main/liveMatches", headers=H, params={"pageSize": 300, "pageToken": tok}, timeout=30)
        r.raise_for_status()
        j = r.json()
        docs += j.get("documents", [])
        tok = j.get("nextPageToken")
        if not tok:
            break
    out = []
    for raw in docs:
        bid = raw["name"].rsplit("/", 1)[1]
        d = fs_doc(raw)
        order = d.get("order") or []
        done = [i for i, o in enumerate(order) if isinstance(o, dict) and o.get("state") == "done"]
        if not done:
            continue
        plan, answers = [], {}
        r = requests.get(f"{base}/liveSecrets/{bid}", headers=H, timeout=30)
        if r.ok:
            s = fs_doc(r.json())
            answers = s.get("answers") or {}
            try:
                plan = json.loads(s.get("plan") or "[]")
            except ValueError:
                plan = []
        ms = [x for x in (d.get("endedAt"), d.get("startedAt"), d.get("sceneAt")) if isinstance(x, (int, float)) and x > 0]
        when = datetime.fromtimestamp(ms[0] / 1000, timezone.utc) if ms else datetime.fromisoformat(raw["updateTime"].replace("Z", "+00:00"))
        for i in done:
            o = order[i]
            qs = []
            if i < len(plan) and isinstance(plan[i], dict):
                for q in plan[i].get("qs") or []:
                    t = (q or {}).get("text")
                    if t and answers.get(t):
                        qs.append((t, answers[t]))
            out.append({"bid": bid, "i": i, "d": d, "o": o, "when": when, "qs": qs})
    return out


def round_label(d, o):
    if d.get("mini"): return "المسابقة التجريبية المصغرة"
    if d.get("trial"): return "المسابقة التجريبية"
    r = o.get("round", d.get("round"))
    return f"الجولة {r}" if isinstance(r, int) or str(r).isdigit() else str(r or "")


def slug_of(m):
    b = re.sub(r"[^a-z0-9]+", "-", m["bid"].replace("round_", "").lower()).strip("-") or "b"
    return f"{b}-{m['i'] + 1}"


def build_matches(dist, matches):
    matches.sort(key=lambda m: (m["when"], m["i"]), reverse=True)
    urls, rows = [], []
    for m in matches:
        o, d = m["o"], m["d"]
        p1, p2 = o.get("p1") or "؟", o.get("p2") or "؟"
        s1, s2 = int(o.get("s1") or 0), int(o.get("s2") or 0)
        res = f"فوز {p1}" if s1 > s2 else f"فوز {p2}" if s2 > s1 else "تعادل"
        rl, date = round_label(d, o), ar_date(m["when"])
        slug = slug_of(m)
        path = f"/matches/{slug}"
        title = f"{p1} ضد {p2}: {s1} - {s2}"
        segs = ""
        sw = o.get("sw")
        if isinstance(sw, list) and any(x is not None for x in sw):
            li = "".join(f"<li><b>{SEGS[k]}:</b> {esc('تعادل' if w == 0 else p1 if w == 1 else p2)}</li>" for k, w in enumerate(sw[:3]) if w is not None)
            segs = f'<section><h2>فائز كل فقرة</h2><ul class="pg-segs">{li}</ul></section>'
        qhtml = ""
        if m["qs"]:
            last = len(m["qs"]) - 1
            x2 = ' <span class="pg-x2">بنقطتين</span>'
            li = "".join(f'<li><p class="q">{esc(t)}{x2 if k == last and d.get("seg") else ""}</p><p class="a"><span>الإجابة:</span> {esc(a)}</p></li>' for k, (t, a) in enumerate(m["qs"]))
            qhtml = f'<section><h2>أسئلة الجرس وإجاباتها</h2><ol class="pg-qs">{li}</ol></section>'
        body = f"""<article class="pg-match">
<p class="pg-meta">{esc(rl)} · {date}</p>
<h1>{esc(p1)} ضد {esc(p2)}</h1>
<div class="pg-score" aria-label="النتيجة"><div><b>{esc(p1)}</b><span>{s1}</span></div><i>-</i><div><b>{esc(p2)}</b><span>{s2}</span></div></div>
<p class="pg-res">{esc(res)}</p>
{segs}
{qhtml}
<section class="pg-note"><h2>عن المواجهة</h2><p>المواجهة في {NAME} أربع فقرات: أسئلة بالجرس (آخر سؤال بنقطتين)، ثم الحروف، ثم خمّن الكلمة، ثم ضد وند. والمقدم هو اللي يحكم في كل جواب على الهواء.</p></section>
</article>"""
        desc = f"نتيجة مواجهة {p1} ضد {p2} في {rl} من {NAME}: {s1} - {s2}، مع أسئلة الجرس وإجاباتها."
        write(dist, f"matches/{slug}.html", page(path, f"{title} | {NAME}", desc, body, crumbs=[("الرئيسية", "/"), ("المواجهات", "/matches/")]))
        urls.append(path)
        rows.append(f'<li class="pg-card"><a href="{path}"><h2>{esc(p1)} <span class="pg-sc">{s1} - {s2}</span> {esc(p2)}</h2><p>{esc(rl)} · {date} · {len(m["qs"])} أسئلة بإجاباتها</p></a></li>')
    empty = '<p class="pg-lead">للحين ما فيه مواجهات انتهت. تابع البث المباشر من المنصة.</p>' if not rows else ""
    write(dist, "matches/index.html", page("/matches/", f"نتائج المواجهات | {NAME}",
          f"نتائج كل مواجهات {NAME} اللي انلعبت في البث المباشر، مع أسئلة الجرس وإجاباتها.",
          f'<h1>نتائج المواجهات</h1><p class="pg-lead">كل مواجهة انتهت في البث: النتيجة وفائز كل فقرة وأسئلة الجرس بإجاباتها.</p>{empty}<ul class="pg-list">{"".join(rows)}</ul>',
          crumbs=[("الرئيسية", "/")]))
    return ["/matches/"] + urls


def main():
    if len(sys.argv) < 2:
        raise SystemExit("usage: pages.py <dist> [sa.json]")
    dist = sys.argv[1]
    sa = sys.argv[2] if len(sys.argv) > 2 and os.path.exists(sys.argv[2]) else ""
    arts = load_articles()
    urls = ["/"] + build_articles(dist, arts)
    n = 0
    if sa:
        try:
            ms = load_matches(sa)
            n = len(ms)
            urls += build_matches(dist, ms)
        except Exception as e:   # المقالات تنشر حتى لو القاعدة ما ردت
            print("pages: matches FAILED:", type(e).__name__, str(e)[:200])
            urls += build_matches(dist, [])
    else:
        urls += build_matches(dist, [])
    today = datetime.now(RIYADH).date().isoformat()
    sm = "".join(f"  <url><loc>{SITE}{u}</loc><lastmod>{today}</lastmod></url>\n" for u in urls)
    write(dist, "sitemap.xml", f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{sm}</urlset>\n')
    print(f"pages: articles {len(arts)} ({', '.join(str(a['words']) for a in arts)} words), matches {n}, sitemap {len(urls)} urls")


if __name__ == "__main__":
    main()
