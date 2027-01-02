import { Composition } from "remotion";
import { Film, FPS, SECONDS } from "./Film";

// One film, three shapes, so the lettering stays readable at every width.
// Sizes are CSS pixels; render.mjs scales them up for sharp screens.
export const Root = () => (
  <>
    <Composition id="wide" component={Film} width={1280} height={432} fps={FPS} durationInFrames={FPS * SECONDS} />
    <Composition id="medium" component={Film} width={820} height={432} fps={FPS} durationInFrames={FPS * SECONDS} />
    <Composition id="phone" component={Film} width={390} height={440} fps={FPS} durationInFrames={FPS * SECONDS} />
  </>
);
