/* فيديو شرح منصة فيكارو الثقافية (عمودي 1080×1920) بتعليق صوتي سعودي.
   التعليق: public/ex/s1..s7.mp3 (edge-tts ar-SA-HamedNeural)، والمدد في explainer.json */
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import meta from "./explainer.json";
const C = { navy: "#030a24", gold: "#facc15", gold2: "#fde68a" };

/* خط محلي (متصفح الريندر ما يوصل لخطوط قوقل) */
const fontFamily = "TajawalLocal";
if (typeof document !== "undefined") {
  const st = document.createElement("style");
  st.textContent = ["700", "800"].map((w) => `@font-face{font-family:${fontFamily};font-weight:${w};src:url(${staticFile(`ex/Tajawal-${w}.ttf`)}) format("truetype")}`).join("");
  document.head.appendChild(st);
}

type Scene = { id: string; bg: string; square?: boolean; kicker: string; title: string; points: string[] };

const SCENES: Scene[] = [
  { id: "s1", bg: "ident", kicker: "أهلاً فيك في", title: "منصة فيكارو الثقافية", points: ["مسابقات ومعلومات عامة", "بطابع برامج المسابقات", "بث مباشر لكل جولة"] },
  { id: "s2", bg: "podium", kicker: "المواجهات", title: "الأسرع على الجرس يجاوب", points: ["أول واحد يضغط الجرس", "المقدم يحكم: صح أو غلط", "الغلط ينتقل للثاني"] },
  { id: "s3", bg: "decider", square: true, kicker: "كل مواجهة", title: "أربع فقرات", points: ["١  أسئلة بالجرس", "٢  عجلة الحروف", "٣  خمّن الكلمة", "٤  ضد وند"] },
  { id: "s4", bg: "screen", kicker: "البث المباشر", title: "استوديو وجمهور يتفاعل", points: ["مقدم وصوت حي", "إيموجي الجمهور", "توقّع الفائز", "ترتيب أفضل المتفرجين"] },
  { id: "s5", bg: "lobby", square: true, kicker: "البطولات", title: "بطولتك على كيفك", points: ["بطولات رسمية بمجموعات", "أدوار إقصائية", "بطولة خاصة تشاركها برمز"] },
  { id: "s6", bg: "wide", kicker: "المجلس", title: "غرفة صوتية وألعاب", points: ["لعبة السوم", "برا السالفة", "جلسات للاستراحات والجمعات"] },
  { id: "s7", bg: "winner", kicker: "جاهز؟", title: "الفوز للأسرع!", points: ["سجّل الحين", "وخلّك من النخبة"] },
];

const PAD = 0.7; // ثواني هدوء بعد كل مشهد
const LEAD = 0.25; // تأخير بداية الصوت

const Bg: React.FC<{ bg: string; square?: boolean; len: number }> = ({ bg, square, len }) => {
  const f = useCurrentFrame();
  const z = interpolate(f, [0, len], [1.04, 1.16]);
  const src = staticFile(`ex/bg_${bg}.jpg`);
  return (
    <AbsoluteFill style={{ background: C.navy }}>
      {square ? (
        <>
          <Img src={src} style={{ position: "absolute", top: 0, left: 0, width: 1080, height: 1080, objectFit: "cover", transform: `scale(${z})`, transformOrigin: "50% 40%" }} />
          <AbsoluteFill style={{ background: `linear-gradient(180deg, transparent 35%, ${C.navy} 62%)` }} />
        </>
      ) : (
        <>
          <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${z})` }} />
          <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(3,10,36,.35) 0%, rgba(3,10,36,.55) 40%, rgba(3,10,36,.92) 100%)` }} />
        </>
      )}
    </AbsoluteFill>
  );
};

const SceneView: React.FC<{ s: Scene; len: number; first?: boolean }> = ({ s, len, first }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fadeIn = interpolate(f, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const fadeOut = interpolate(f, [len - 10, len], [1, 0], { extrapolateLeft: "clamp" });
  const rise = (delay: number) => {
    const p = spring({ frame: f - delay, fps, config: { damping: 18, stiffness: 120 } });
    return { opacity: p, transform: `translateY(${(1 - p) * 60}px)` };
  };
  const step = Math.max(14, Math.floor(((len / fps - 3) * fps) / Math.max(1, s.points.length)));
  return (
    <AbsoluteFill style={{ opacity: fadeIn * fadeOut, direction: "rtl", fontFamily }}>
      <Bg bg={s.bg} square={s.square} len={len} />
      {first && <Img src={staticFile("logo.png")} style={{ position: "absolute", top: 150, left: 340, width: 400, height: 400, objectFit: "contain", borderRadius: 80, ...rise(4) }} />}
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", padding: "0 70px 190px" }}>
        <div style={{ ...rise(6), color: C.gold, fontSize: 48, fontWeight: 700, letterSpacing: 2, marginBottom: 14 }}>{s.kicker}</div>
        <div style={{ ...rise(12), color: "#fff", fontSize: 104, fontWeight: 800, lineHeight: 1.2, textAlign: "center", textShadow: "0 6px 30px rgba(0,0,0,.6)", marginBottom: 56 }}>{s.title}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20, width: "100%", alignItems: "center" }}>
          {s.points.map((p, i) => (
            <div key={p} style={{ ...rise(34 + i * step), minWidth: 640, padding: "22px 44px", borderRadius: 26, background: "rgba(11,22,56,.78)", border: `2px solid ${C.gold}55`, color: C.gold2, fontSize: 54, fontWeight: 700, textAlign: "center" }}>
              {p}
            </div>
          ))}
        </div>
      </AbsoluteFill>
      <div style={{ position: "absolute", bottom: 70, width: "100%", textAlign: "center", color: "#ffffffaa", fontSize: 34, fontWeight: 700 }}>masro7-league.pages.dev</div>
    </AbsoluteFill>
  );
};

export const explainerFrames = (fps: number) => meta.reduce((a, m) => a + Math.ceil((m.dur + PAD + LEAD) * fps), 0);

export const Explainer: React.FC = () => {
  const { fps } = useVideoConfig();
  let at = 0;
  return (
    <AbsoluteFill style={{ background: C.navy }}>
      {SCENES.map((s, i) => {
        const m = meta.find((x) => x.id === s.id)!;
        const len = Math.ceil((m.dur + PAD + LEAD) * fps);
        const from = at;
        at += len;
        return (
          <Sequence key={s.id} from={from} durationInFrames={len} name={s.id}>
            <SceneView s={s} len={len} first={i === 0} />
            <Sequence from={Math.round(LEAD * fps)}>
              <Audio src={staticFile(`ex/${s.id}.mp3`)} />
            </Sequence>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
