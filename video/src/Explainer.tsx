/* فيديو شرح منصة فيكارو الثقافية (عمودي 1080×1920، سينمائي).
   - التعليق: public/ex/s1..s7.mp3 (ElevenLabs، من explainer-voice.yml في Feekaro-Web-Studio)، والمدد في explainer.json
   - اللقطات: public/ex/clips/*.mp4 تسجيل شاشة حقيقي للموقع (tests/harness/promo-rec.mjs) ببيانات عرض وهمية، ومددها في explainer-clips.json
   - الانتقالات: TransitionSeries بانتقال مخصص (تكبير وتمويه وومضة ذهبية) + whoosh
   الريندر: npx remotion render src/explainer-entry.tsx Explainer out.mp4 */
import { Video } from "@remotion/media";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import type { TransitionPresentationComponentProps } from "@remotion/transitions";
import { AbsoluteFill, Audio, Img, Easing, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import meta from "./explainer.json";
import clipDur from "./explainer-clips.json";

const C = { navy: "#030a24", gold: "#facc15", gold2: "#fde68a", blue: "#3b82f6" };
const FPS = 30;
const PAD = 0.7; // هدوء بعد كل مقطع صوت
const LEAD = 0.35; // تأخير بداية الصوت في المشهد
const T = 20; // طول الانتقال بالإطارات
const SITE = "thaqafah.pages.dev";

/* خط محلي (متصفح الريندر ما يوصل لخطوط قوقل) */
const fontFamily = "TajawalLocal";
if (typeof document !== "undefined" && !document.getElementById("tajawal-local")) {
  const st = document.createElement("style");
  st.id = "tajawal-local";
  st.textContent = ["700", "800"].map((w) => `@font-face{font-family:${fontFamily};font-weight:${w};src:url(${staticFile(`ex/Tajawal-${w}.ttf`)}) format("truetype")}`).join("");
  document.head.appendChild(st);
}

type Clip = { id: keyof typeof clipDur; from?: number; to?: number };
type Scene = { id: string; bg: string; kicker: string; title: string; clips: Clip[]; intro?: boolean; outro?: boolean };

const SCENES: Scene[] = [
  { id: "s1", bg: "ident", kicker: "أهلاً فيك في", title: "منصة فيكارو الثقافية", intro: true, clips: [{ id: "home", from: 0.4, to: 7.3 }] },
  { id: "s2", bg: "podium", kicker: "المواجهات", title: "الأسرع على الجرس يجاوب", clips: [{ id: "bc_q", from: 2.4, to: 12.6 }] },
  { id: "s3", bg: "decider", kicker: "كل مواجهة", title: "أربع فقرات", clips: [{ id: "bc_seg2", from: 0.4, to: 14.9 }] },
  { id: "s4", bg: "screen", kicker: "البث المباشر", title: "استوديو وجمهور يتفاعل", clips: [{ id: "bc_intro", from: 0.3, to: 5 }, { id: "bc_result", from: 0.3, to: 6.3 }] },
  { id: "s5", bg: "lobby", kicker: "البطولات", title: "مجموعات وأدوار إقصائية", clips: [{ id: "tour", from: 0.4, to: 12.1 }] },
  { id: "s6", bg: "wide", kicker: "المجلس", title: "غرفة صوتية وجلسات", clips: [{ id: "majlis", from: 0.5, to: 6.8 }] },
  { id: "s7", bg: "winner", kicker: "جاهز؟", title: "الفوز للأسرع!", outro: true, clips: [] },
];

const lenOf = (id: string) => Math.ceil(((meta.find((m) => m.id === id)?.dur ?? 5) + PAD + LEAD) * FPS);
const LENS = SCENES.map((s) => lenOf(s.id));
const STARTS = LENS.map((_, i) => LENS.slice(0, i).reduce((a, b) => a + b, 0) - i * T);
export const explainerFrames = () => LENS.reduce((a, b) => a + b, 0) - (SCENES.length - 1) * T;

/* ===== الخلفية: صورة الاستوديو مموّهة + أشعة ذهبية تدور + تعتيم الأطراف ===== */
const Backdrop: React.FC<{ bg: string; len: number }> = ({ bg, len }) => {
  const f = useCurrentFrame();
  const z = interpolate(f, [0, len], [1.15, 1.32]);
  const rot = interpolate(f, [0, len], [-8, 8]);
  return (
    <AbsoluteFill style={{ background: C.navy, overflow: "hidden" }}>
      <Img src={staticFile(`ex/bg_${bg}.jpg`)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `scale(${z})`, filter: "blur(10px) brightness(.5) saturate(1.3)" }} />
      <AbsoluteFill style={{ background: `conic-gradient(from ${rot}deg at 50% -10%, transparent 0deg, rgba(250,204,21,.16) 12deg, transparent 24deg, transparent 60deg, rgba(59,130,246,.14) 72deg, transparent 84deg, transparent 276deg, rgba(59,130,246,.14) 288deg, transparent 300deg, transparent 336deg, rgba(250,204,21,.16) 348deg, transparent 360deg)`, mixBlendMode: "screen" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 35%, rgba(2,6,23,.85) 100%)" }} />
    </AbsoluteFill>
  );
};

/* ===== العنوان: يكشف من الوسط بقناع + الخط الذهبي ===== */
const Title: React.FC<{ kicker: string; title: string; delay: number; top: number; big?: boolean }> = ({ kicker, title, delay, top, big }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: f - delay, fps, config: { damping: 200 }, durationInFrames: 22 });
  const q = spring({ frame: f - delay - 6, fps, config: { damping: 200 }, durationInFrames: 26 });
  return (
    <div style={{ position: "absolute", top, left: 0, right: 0, textAlign: "center", direction: "rtl", fontFamily }}>
      <div style={{ color: C.gold, fontSize: big ? 56 : 46, fontWeight: 700, letterSpacing: interpolate(p, [0, 1], [18, 2]), opacity: p }}>{kicker}</div>
      <div style={{ height: 6, width: interpolate(p, [0, 1], [0, 180]), margin: "14px auto 18px", borderRadius: 3, background: `linear-gradient(90deg, transparent, ${C.gold}, transparent)` }} />
      <div style={{ color: "#fff", fontSize: big ? 118 : 88, fontWeight: 800, lineHeight: 1.15, padding: "0 50px", textShadow: "0 8px 40px rgba(0,0,0,.7), 0 0 60px rgba(59,130,246,.35)", clipPath: `inset(0 ${interpolate(q, [0, 1], [50, 0])}% 0 ${interpolate(q, [0, 1], [50, 0])}%)`, transform: `scale(${interpolate(q, [0, 1], [1.08, 1])})` }}>{title}</div>
    </div>
  );
};

/* ===== الجوال: إطار بحافة ذهبية، يدخل من تحت بميلان ثلاثي الأبعاد ويطفو ===== */
const PW = 620, PH = Math.round((620 * 1688) / 780);
const Phone: React.FC<{ clips: Clip[]; enter: number; avail: number; top: number }> = ({ clips, enter, avail, top }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: f - enter, fps, config: { damping: 16, stiffness: 90, mass: 0.9 } });
  const t = (f - enter) / fps;
  const rx = interpolate(p, [0, 1], [38, 4]) + Math.sin(t * 0.9) * 1.5;
  const ry = Math.sin(t * 0.6) * 5;
  const y = interpolate(p, [0, 1], [900, 0]) + Math.sin(t * 1.1) * 10;
  /* كل لقطة تاخذ نصيبها من الوقت، والسرعة تتعدل عشان تخلص مع المشهد (بين 0.6 و 1.6) */
  const lens = clips.map((c) => (c.to ?? clipDur[c.id]) - (c.from ?? 0));
  const total = lens.reduce((a, b) => a + b, 0);
  const rate = Math.min(1.6, Math.max(0.6, total / (avail / fps)));
  let at = 0;
  return (
    <div style={{ position: "absolute", left: (1080 - PW) / 2, top, width: PW, height: PH, perspective: 2200 }}>
      <div style={{ position: "absolute", inset: -60, borderRadius: 140, background: "radial-gradient(ellipse, rgba(59,130,246,.45), transparent 70%)", opacity: p, transform: `translateY(${y}px)` }} />
      <div style={{ position: "absolute", inset: 0, transform: `translateY(${y}px) rotateX(${rx}deg) rotateY(${ry}deg)`, transformStyle: "preserve-3d", borderRadius: 78, padding: 16, background: "linear-gradient(145deg, #1e293b, #020617 45%, #111827)", boxShadow: `0 0 0 3px ${C.gold}66, 0 40px 120px rgba(0,0,0,.8), 0 0 80px rgba(250,204,21,.18)` }}>
        <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 64, overflow: "hidden", background: "#000" }}>
          {clips.map((c, i) => {
            const fr = Math.round((lens[i] / rate) * fps);
            const from = Math.round(enter + at);
            at += fr;
            const local = f - from;
            const fade = clips.length > 1 && i > 0 ? interpolate(local, [0, 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
            return (
              <Sequence key={c.id} from={from} durationInFrames={i === clips.length - 1 ? undefined : fr + 10} layout="none">
                <Video src={staticFile(`ex/clips/${c.id}.mp4`)} trimBefore={Math.round((c.from ?? 0) * fps)} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: fade }} />
              </Sequence>
            );
          })}
          <div style={{ position: "absolute", inset: 0, background: `linear-gradient(115deg, transparent 40%, rgba(255,255,255,.10) ${interpolate(t, [0, 6], [30, 90], { extrapolateRight: "clamp" })}%, transparent 75%)`, pointerEvents: "none" }} />
        </div>
      </div>
    </div>
  );
};

/* ===== الشعار مع وهج ===== */
const Logo: React.FC<{ size: number; x: number; y: number; o?: number; glow?: number }> = ({ size, x, y, o = 1, glow = 1 }) => (
  <div style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, opacity: o }}>
    <div style={{ position: "absolute", inset: -size * 0.5, borderRadius: "50%", background: `radial-gradient(circle, rgba(250,204,21,${0.35 * glow}), rgba(59,130,246,${0.25 * glow}) 40%, transparent 70%)` }} />
    <Img src={staticFile("logo.png")} style={{ position: "relative", width: size, height: size, borderRadius: size * 0.2, boxShadow: `0 0 0 4px ${C.gold}88, 0 20px 80px rgba(0,0,0,.6)` }} />
  </div>
);

const SceneView: React.FC<{ s: Scene; len: number }> = ({ s, len }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (s.intro) {
    /* الشعار يطلع بالوسط بضربة، وبعدها يصعد ويصغر والجوال يدخل */
    const pop = spring({ frame: f - 4, fps, config: { damping: 11, stiffness: 120 } });
    const up = spring({ frame: f - 2.4 * fps, fps, config: { damping: 200 }, durationInFrames: 28 });
    const size = interpolate(up, [0, 1], [460, 150]) * interpolate(pop, [0, 1], [0.3, 1]);
    const flash = interpolate(f, [2, 8, 30], [0, 0.9, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    return (
      <AbsoluteFill>
        <Backdrop bg={s.bg} len={len} />
        <Logo size={size} x={540} y={interpolate(up, [0, 1], [800, 110])} o={Math.min(1, pop * 1.5)} glow={1 - up * 0.5} />
        <Title kicker={s.kicker} title={s.title} delay={up > 0 ? 2.5 * fps : 0.9 * fps} top={interpolate(up, [0, 1], [1130, 205])} big={up < 0.5} />
        {f > 2.4 * fps && <Phone clips={s.clips} enter={Math.round(2.6 * fps)} avail={len - 2.6 * fps} top={470} />}
        <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 42%, #fff8dc, rgba(250,204,21,.6) 30%, transparent 65%)", opacity: flash }} />
      </AbsoluteFill>
    );
  }
  if (s.outro) {
    const pop = spring({ frame: f - 3, fps, config: { damping: 10, stiffness: 110 } });
    const cta = spring({ frame: f - 1.4 * fps, fps, config: { damping: 14 } });
    const pulse = 1 + Math.sin(f / 6) * 0.03 * cta;
    return (
      <AbsoluteFill>
        <Backdrop bg={s.bg} len={len} />
        <Confetti />
        <Logo size={interpolate(pop, [0, 1], [200, 380])} x={540} y={560} o={Math.min(1, pop * 1.4)} />
        <Title kicker={s.kicker} title={s.title} delay={10} top={880} big />
        <div style={{ position: "absolute", top: 1320, left: 0, right: 0, display: "flex", justifyContent: "center", direction: "rtl", fontFamily }}>
          <div style={{ transform: `scale(${interpolate(cta, [0, 1], [0.6, 1]) * pulse})`, opacity: cta, padding: "30px 64px", borderRadius: 999, background: `linear-gradient(135deg, ${C.gold}, #f59e0b)`, color: "#111827", fontSize: 58, fontWeight: 800, boxShadow: "0 20px 60px rgba(250,204,21,.45)" }}>سجّل الحين مجاناً</div>
        </div>
        <div style={{ position: "absolute", top: 1490, left: 0, right: 0, textAlign: "center", color: "#fff", fontFamily, fontSize: 52, fontWeight: 700, letterSpacing: 2, opacity: cta }}>{SITE}</div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill>
      <Backdrop bg={s.bg} len={len} />
      <Title kicker={s.kicker} title={s.title} delay={6} top={150} />
      <Phone clips={s.clips} enter={8} avail={len - 8} top={470} />
    </AbsoluteFill>
  );
};

/* قصاصات ذهبية للنهاية (ثابتة لكل إطار: موقعها من رقمها) */
const Confetti: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: 46 }, (_, i) => {
        const r = (k: number) => ((Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1 + 1) % 1;
        const y = ((r(1) * 1920 + f * (6 + r(2) * 8)) % 2100) - 120;
        const x = r(3) * 1080 + Math.sin((f + i * 9) / 14) * 30;
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: 14 + r(4) * 12, height: 8 + r(5) * 8, background: i % 3 ? C.gold : "#fff", opacity: 0.85, transform: `rotate(${f * (3 + r(6) * 6) + i * 40}deg)`, borderRadius: 2 }} />;
      })}
    </AbsoluteFill>
  );
};

/* ===== الانتقال: المشهد الطالع يكبر ويتموّه، والداخل يصغر من فوق، وومضة ذهبية بالنص ===== */
const Cine: React.FC<TransitionPresentationComponentProps<Record<string, never>>> = ({ children, presentationDirection, presentationProgress: p }) => {
  if (presentationDirection === "exiting") {
    return <AbsoluteFill style={{ transform: `scale(${1 + p * 0.35})`, filter: `blur(${p * 18}px) brightness(${1 + p})`, opacity: 1 - p * 0.6 }}>{children}</AbsoluteFill>;
  }
  const flash = Math.max(0, 1 - Math.abs(p - 0.45) / 0.3);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${1.25 - p * 0.25})`, filter: `blur(${(1 - p) * 14}px)`, opacity: Math.min(1, p * 1.6) }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 45%, rgba(255,248,220,.95), rgba(250,204,21,.55) 35%, transparent 70%)", opacity: flash * 0.85, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};
const cine = () => ({ component: Cine, props: {} as Record<string, never> });

/* أشرطة سينما خفيفة فوق وتحت (تفتح في البداية وتقفل في النهاية) */
const Bars: React.FC = () => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const h = interpolate(f, [0, 24, durationInFrames - 30, durationInFrames], [960, 54, 54, 960], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: h, background: "#000" }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: h, background: "#000" }} />
    </>
  );
};

export const Explainer: React.FC = () => {
  const total = explainerFrames();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <TransitionSeries>
        {SCENES.flatMap((s, i) => {
          const seq = (
            <TransitionSeries.Sequence key={s.id} name={s.id} durationInFrames={LENS[i]}>
              <SceneView s={s} len={LENS[i]} />
            </TransitionSeries.Sequence>
          );
          return i === 0 ? [seq] : [<TransitionSeries.Transition key={"t" + i} presentation={cine()} timing={linearTiming({ durationInFrames: T, easing: Easing.inOut(Easing.cubic) })} />, seq];
        })}
      </TransitionSeries>
      <Bars />
      {/* الصوت: التعليق بمكانه من بداية كل مشهد، وwhoosh مع كل انتقال، والموسيقى خفيفة تحت */}
      {SCENES.map((s, i) => (
        <Sequence key={"v" + s.id} from={STARTS[i] + Math.round(LEAD * FPS) + (i > 0 ? Math.round(T / 2) : 0)} layout="none">
          <Audio src={staticFile(`ex/${s.id}.mp3`)} />
        </Sequence>
      ))}
      {STARTS.slice(1).map((st, i) => (
        <Sequence key={"w" + i} from={st - 4} layout="none">
          <Audio src={staticFile("ex/sfx/whoosh.mp3")} volume={0.55} />
        </Sequence>
      ))}
      <Sequence from={0} layout="none"><Audio src={staticFile("ex/sfx/braam.mp3")} volume={0.5} /></Sequence>
      <Sequence from={STARTS[6]} layout="none"><Audio src={staticFile("ex/sfx/big_win.mp3")} volume={0.35} /></Sequence>
      <Audio src={staticFile("ex/sfx/lobby.mp3")} loop volume={(fr) => interpolate(fr, [0, 45, total - 60, total], [0, 0.1, 0.1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
    </AbsoluteFill>
  );
};
