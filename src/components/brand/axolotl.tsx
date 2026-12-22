import type { ReactNode } from "react";

export type Pose = "idle" | "wave" | "think" | "write" | "point" | "cheer" | "oops";

const LINE = "#0D4A35";
const SKIN = "#FBD5C9";
const GILL = "#E8705F";

/** End points of the three gills on the right side; the left side is mirrored. They rise with joy and drop with trouble. */
const GILLS: Record<"rest" | "up" | "down", [number, number, number][]> = {
  rest: [[66, -26, 84], [84, -6, 84], [102, 14, 84]],
  up: [[64, -42, 74], [82, -24, 86], [100, -4, 88]],
  down: [[70, 10, 82], [86, 22, 78], [100, 30, 70]],
};

const RIGHT_ARM: Record<Exclude<Pose, "write">, string> = {
  idle: "M128 142q12 0 15 11",
  wave: "M128 142q20 2 30 -16",
  think: "M127 148q20 -2 6 -24",
  point: "M128 140q20 -2 38 2M157 134l10 8l-11 7",
  cheer: "M127 142q18 -4 20 -28",
  oops: "M127 146q16 -2 22 -14l9 -1",
};

const MOUTH: Record<Pose, string> = {
  idle: "M78 98q22 20 44 0",
  wave: "M78 98q22 20 44 0",
  write: "M84 100q16 12 32 0",
  point: "M78 98q22 20 44 0",
  think: "M92 104q8 4 16 0",
  cheer: "M80 95h40q-3 23 -20 23t-20 -23Z",
  oops: "M86 107q14 -11 28 0",
};

/** The helper of the page. It has no name: "Simón Jobs Lite" is the page, not the axolotl. */
export function Axolotl({ pose = "idle", size = 48, className = "" }: { pose?: Pose; size?: number; className?: string }) {
  const gills = GILLS[pose === "cheer" ? "up" : pose === "oops" ? "down" : "rest"];
  const gillPath = gills.map(([y, dy, reach]) => `M152 ${y}Q170 ${y + dy * 0.4} ${100 + reach} ${y + dy}`).join("");
  const side = (mirrored: boolean): ReactNode => (
    <g transform={mirrored ? "translate(200 0) scale(-1 1)" : undefined}>
      <g className="mascot-gills" style={{ transformOrigin: "152px 86px" }}>
        <path d={gillPath} strokeWidth="17" />
        <path d={gillPath} stroke={GILL} strokeWidth="7" />
      </g>
    </g>
  );
  return (
    <svg
      className={`mascot mascot-${pose} ${className}`}
      viewBox="0 0 200 200"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke={LINE}
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {pose === "cheer" ? (
        <g className="mascot-confetti" stroke="none">
          <rect x="24" y="2" width="12" height="8" fill="#FFD23F" />
          <rect x="66" y="-6" width="8" height="12" fill={GILL} />
          <rect x="112" y="4" width="12" height="8" fill="#C6F24E" />
          <rect x="160" y="-4" width="8" height="12" fill="#FFD23F" />
        </g>
      ) : null}
      {side(true)}
      {side(false)}
      <path className="mascot-tail" d="M124 166q26 8 38 -6q6 22 -12 26q-18 4 -34 -8Z" fill="#F9C3B4" />
      <path d="M70 118h60q8 58 -30 60q-38 -2 -30 -60Z" fill={SKIN} />
      <path d={pose === "cheer" ? "M73 142q-18 -4 -20 -28" : "M74 148q-14 2 -18 14"} />
      <ellipse cx="100" cy="86" rx="60" ry="46" fill={SKIN} />
      <g className="mascot-arm" style={{ transformOrigin: "127px 146px" }}>
        {pose === "write" ? (
          <>
            <path d="M128 142q14 0 24 2" />
            <path d="M168 122L148 152" stroke="#FFD23F" strokeWidth="10" />
            <path d="M148 152l-4 6" strokeWidth="7" />
          </>
        ) : (
          <path d={RIGHT_ARM[pose]} />
        )}
      </g>
      {pose === "cheer" ? (
        <path className="mascot-eyes" d="M63 86q9 -13 18 0M119 86q9 -13 18 0" />
      ) : (
        <g className="mascot-eyes" fill={LINE} stroke="none">
          <circle cx={pose === "think" ? 76 : 72} cy={pose === "think" ? 77 : 82} r="6.5" />
          <circle cx={pose === "think" ? 132 : 128} cy={pose === "think" ? 77 : 82} r="6.5" />
        </g>
      )}
      <path d={MOUTH[pose]} fill={pose === "cheer" ? GILL : "none"} strokeWidth="5.5" />
      <g fill={GILL} opacity=".6" stroke="none">
        <ellipse cx="60" cy="99" rx="7" ry="5" />
        <ellipse cx="140" cy="99" rx="7" ry="5" />
      </g>
    </svg>
  );
}
