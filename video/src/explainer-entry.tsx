import { Composition, registerRoot } from "remotion";
import { Explainer, explainerFrames } from "./Explainer";

/* مدخل مستقل لفيديو الشرح (بدون خطوط قوقل): npx remotion render src/explainer-entry.ts Explainer out.mp4 */
registerRoot(() => <Composition id="Explainer" component={Explainer} durationInFrames={explainerFrames(30)} fps={30} width={1080} height={1920} />);
