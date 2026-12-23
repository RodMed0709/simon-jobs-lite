export type Pose = "idle" | "wave" | "think" | "write" | "point" | "cheer" | "oops";

const LINE = "#0D4A35";
const WOOD = "#FFD23F";
const ERASER = "#F3A48C";

const RIGHT_ARM: Record<Pose, string> = {
  idle: "M132 104q20 2 22 20",
  wave: "M132 104q20 0 26 -22",
  think: "M132 116q24 2 -8 -4",
  write: "M132 104q18 4 24 -8",
  point: "M132 104q18 -2 36 0M159 95l10 9l-10 9",
  cheer: "M132 100q20 -6 24 -32",
  oops: "M132 106q16 0 22 -14l10 -2",
};

const LEFT_ARM: Partial<Record<Pose, string>> = {
  cheer: "M68 100q-20 -6 -24 -32",
  wave: "M68 104q-22 4 -26 -14",
  oops: "M68 106q-16 0 -22 -14l-10 -2",
};

const MOUTH: Partial<Record<Pose, string>> = {
  think: "M95 108q6 3 10 0",
  cheer: "M89 103h22q-2 14 -11 14t-11 -14Z",
  oops: "M92 110q8 -8 16 0",
};

/** The helper of the page. It has no name: "Simón Jobs Lite" is the page, not the pencil. */
export function Pencil({ pose = "idle", size = 48, className = "" }: { pose?: Pose; size?: number; className?: string }) {
  const openEyes = pose === "think" || pose === "oops";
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
          <rect x="24" y="12" width="12" height="8" fill={ERASER} />
          <rect x="48" y="-4" width="8" height="12" fill="#4FA06F" />
          <rect x="146" y="-2" width="12" height="8" fill="#C6F24E" />
          <rect x="170" y="20" width="8" height="12" fill={ERASER} />
        </g>
      ) : null}
      {pose === "write" ? <path className="mascot-line" d="M26 194q12 -9 22 0t22 0t22 0" strokeWidth="5" pathLength="1" /> : null}
      <g className="mascot-body">
        <path d={LEFT_ARM[pose] ?? "M68 104q-20 2 -22 20"} />
        <path className="mascot-arm" d={RIGHT_ARM[pose]} />
        <path d="M68 142h64l-32 48Z" fill="#F8E3C4" />
        <path d="M88 172h24l-12 18Z" fill={LINE} />
        <path d="M68 52h64v90q-8 8 -16 0q-8 8 -16 0q-8 8 -16 0q-8 8 -16 0Z" fill={WOOD} />
        <path d="M68 46v-12q0 -20 32 -20q32 0 32 20v12Z" fill={ERASER} />
        <path d="M64 40h72v16h-72Z" fill="#DCE6E0" />
        <g className="mascot-eyes">
          {openEyes ? (
            <g fill={LINE} stroke="none">
              <circle cx={pose === "think" ? 90 : 86} cy={pose === "think" ? 86 : 90} r="5.5" />
              <circle cx={pose === "think" ? 118 : 114} cy={pose === "think" ? 86 : 90} r="5.5" />
            </g>
          ) : (
            <path d="M79 95q7 -10 14 0M107 95q7 -10 14 0" strokeWidth="5.5" />
          )}
        </g>
        <path d={MOUTH[pose] ?? "M92 105q8 10 16 0"} fill={pose === "cheer" ? "#E8705F" : "none"} strokeWidth="5.5" />
        <g fill={ERASER} stroke="none">
          <ellipse cx="77" cy="106" rx="5" ry="4" />
          <ellipse cx="123" cy="106" rx="5" ry="4" />
        </g>
        {pose === "think" ? <path d="M132 116q14 4 -14 2" /> : null}
      </g>
    </svg>
  );
}
