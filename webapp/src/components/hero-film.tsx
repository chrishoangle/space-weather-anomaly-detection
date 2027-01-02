"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play } from "lucide-react";

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/film`;
const WIDE = "(min-width: 64rem)";
const MEDIUM = "(min-width: 40rem)";

/** null while the static page has not been taken over by the browser yet. */
function useMedia(query: string): boolean | null {
  const subscribe = useCallback((notify: () => void) => {
    const list = matchMedia(query);
    list.addEventListener("change", notify);
    return () => list.removeEventListener("change", notify);
  }, [query]);
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => null);
}

/**
 * The film in /film, over a still of its first frame. The still is the whole
 * story for anyone with reduced motion on, without JavaScript, or still
 * loading. The film opens on the same picture, so the swap cannot be seen.
 */
export function HeroFilm({ alt, children }: { alt: string; children: React.ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const [asked, setAsked] = useState(false);
  const [playing, setPlaying] = useState(false);
  const wide = useMedia(WIDE);
  const medium = useMedia(MEDIUM);
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const src = still === false || asked ? `${BASE}/${wide ? "wide" : medium ? "medium" : "phone"}.mp4` : undefined;

  const toggle = () => {
    if (!src) setAsked(true); // autoPlay starts it once it has a source
    else if (playing) video.current?.pause();
    else void video.current?.play();
  };

  return (
    <figure>
      <div className="relative aspect-[390/440] sm:aspect-[820/432] lg:aspect-[1280/432]">
        <picture>
          <source media={WIDE} srcSet={`${BASE}/wide.webp`} />
          <source media={MEDIUM} srcSet={`${BASE}/medium.webp`} />
          <img src={`${BASE}/phone.webp`} alt={alt} className="absolute inset-0 size-full" />
        </picture>
        <video
          ref={video} src={src} autoPlay muted loop playsInline aria-hidden tabIndex={-1} data-testid="hero-film"
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          className="absolute inset-0 size-full"
        />
      </div>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-10 gap-y-2 px-4 pb-4 sm:px-6">
        <figcaption className="max-w-2xl text-sm text-muted-foreground">{children}</figcaption>
        {still !== null && (
          <button
            type="button" onClick={toggle}
            className="inline-flex min-h-11 items-center gap-2 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            {playing ? "Pause film" : "Play film"}
          </button>
        )}
      </div>
    </figure>
  );
}
