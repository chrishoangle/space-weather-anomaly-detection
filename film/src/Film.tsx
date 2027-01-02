import "@fontsource-variable/archivo/wdth.css";
import { useState } from "react";
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import { HOURS, SECONDS, at, baseline, field, forest, storm, stormFrom, stormTo } from "./timeline";

export { SECONDS };
export const FPS = 60;

// The same values as the tokens in webapp/src/app/globals.css.
const C = { ground: "#0e0e0d", strip: "#181715", band: "#2b2925", ghost: "#33302b", silver: "#d8d3c7", ink: "#f1ede5", muted: "#a8a296", amber: "#f0a040" };
const FONT = "'Archivo Variable'";
const TOP = 33; // nT, just above the month's 31.5 nT maximum

const day = (h: number) => `${new Date((storm.t[0] + Math.min(HOURS - 1, Math.floor(h)) * 3600) * 1000).getUTCDate()} Mar`;

export const Film = () => {
  const [handle] = useState(() => delayRender("font"));
  useState(() => document.fonts.load(`500 15px ${FONT}`).then((f) => {
    if (!f.length) throw new Error("Archivo did not load");
    continueRender(handle);
  }));
  const { width: W, height: H } = useVideoConfig();
  const { hour, fade } = at(useCurrentFrame() / FPS);

  const phone = W < 600;
  const edge = phone ? 20 : 24;
  const trace = phone ? 250 : 226;
  const strip = phone ? 36 : 34;
  const x = (h: number) => (h / HOURS) * W;
  const y = (v: number) => trace - (v / TOP) * trace;

  const shown = Math.min(HOURS - 1, Math.floor(hour));
  const part = Math.min(1, hour - shown);
  const tip = shown < HOURS - 1 ? field[shown] + (field[shown + 1] - field[shown]) * part : field[shown];
  const line = (to: number) => field.slice(0, to).map((v, h) => `${h ? "L" : "M"}${x(h)} ${y(v)}`).join("");
  const running = hour < HOURS;
  const rows = [
    { name: "3σ baseline", colour: C.silver, ...baseline },
    { name: "Isolation Forest", colour: C.amber, ...forest },
  ].map((r, i) => {
    const label = trace + 26 + i * (strip + 34);
    return { ...r, label, top: label + 10 };
  });
  const bottom = rows[1].top + strip;
  const axis = bottom + 24;
  const text = { fontFamily: `${FONT}, Helvetica, Arial, sans-serif`, fontSize: 15, fontWeight: 500, style: { fontVariantNumeric: "tabular-nums" } } as const;
  // The date rides under the line. The fixed dates show only once it stops.
  const dateAt = Math.min(W - edge - 26, Math.max(edge + 26, x(hour)));

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ background: C.ground, display: "block" }}>
      <path d={line(HOURS)} fill="none" stroke={C.ghost} strokeWidth={1.5} strokeLinejoin="round" />
      {rows.map((r) => <rect key={r.name} y={r.top} width={W} height={strip} fill={C.strip} />)}

      <g opacity={fade}>
        {[{ y: 0, height: trace }, ...rows.map((r) => ({ y: r.top, height: strip }))].map((b) => (
          <rect key={b.y} {...b} x={x(stormFrom)} width={Math.max(0, x(Math.min(hour, stormTo)) - x(stormFrom))} fill={C.band} />
        ))}
        <path d={`${line(shown + 1)}${running ? `L${x(hour)} ${y(tip)}` : ""}`} fill="none" stroke={C.silver} strokeWidth={1.75} strokeLinejoin="round" />
        {rows.map((r) => r.runs.filter(([a]) => a < hour).map(([a, b]) => (
          <rect key={`${r.name}${a}`} x={x(a)} y={r.top} width={x(Math.min(b, hour)) - x(a)} height={strip} fill={r.colour} />
        )))}
      </g>

      {rows.map((r) => {
        const n = r.count(hour);
        return (
          <g key={r.name} {...text}>
            <text x={edge} y={r.label} fill={C.ink}>{r.name}</text>
            <text x={W - edge} y={r.label} fill={C.muted} textAnchor="end" opacity={fade}>
              {n.all} {phone ? "hours" : `hours flagged, ${n.inStorm} in the storm`}
            </text>
          </g>
        );
      })}

      {running ? (
        <>
          <line x1={x(hour)} x2={x(hour)} y1={0} y2={bottom} stroke={C.ink} strokeWidth={1} />
          <circle cx={x(hour)} cy={y(tip)} r={4} fill={C.ink} />
          <text {...text} x={dateAt} y={axis} fill={C.ink} textAnchor="middle">{day(hour)}</text>
        </>
      ) : (
        <g {...text} fill={C.muted} opacity={fade}>
          <text x={edge} y={axis}>1 Mar{phone ? "" : " 2015"}</text>
          <text x={x((stormFrom + stormTo) / 2)} y={axis} textAnchor="middle">{phone ? "17 Mar" : "17 Mar, the storm"}</text>
          <text x={W - edge} y={axis} textAnchor="end">31 Mar{phone ? " 2015" : ""}</text>
        </g>
      )}
    </svg>
  );
};
