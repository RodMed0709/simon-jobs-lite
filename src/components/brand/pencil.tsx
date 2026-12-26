export type Pose = "idle" | "wave" | "think" | "write" | "point" | "cheer" | "oops";

const INK = "#0B3527";
const WOOD = "#FFD23F";
const SHINE = "#FFE68F";
const SHADE = "#F0B41F";
const ERASER = "#F3A48C";
const GLOVE = "#FFFFFF";
/** Arms and legs are one line of ink. Over dark green the styles turn them light. */
const LIMB = `var(--mascot-limb, ${INK})`;

type Shape = "open" | "fist" | "point";
/** The arm as a hose, and the glove at its end: where the wrist is, how far it turns and its shape. */
type Arm = { hose: string; at: [x: number, y: number]; turn: number; hand: Shape };

/** Drawn for the right side. The left one is the same in a mirror. */
const ARMS = {
  down: { hose: "M138 98C160 96 166 112 159 128", at: [158, 130], turn: 172, hand: "fist" },
  hip: { hose: "M138 98C174 94 172 126 150 127", at: [148, 127], turn: -88, hand: "fist" },
  wave: { hose: "M138 98C156 112 172 94 163 72", at: [162, 69], turn: 10, hand: "open" },
  chin: { hose: "M138 100C172 102 172 138 142 132", at: [139, 130], turn: -28, hand: "point" },
  point: { hose: "M138 98C142 112 150 108 156 103", at: [158, 102], turn: 84, hand: "point" },
  up: { hose: "M138 96C160 94 168 76 162 58", at: [161, 55], turn: 10, hand: "open" },
  shrug: { hose: "M138 102C146 122 164 118 164 102", at: [164, 99], turn: 38, hand: "open" },
  swing: { hose: "M138 98C152 100 164 94 164 82", at: [164, 79], turn: 16, hand: "fist" },
} satisfies Record<string, Arm>;

const POSES: Record<Pose, { right: Arm; left: Arm; look: [x: number, y: number] }> = {
  idle: { right: ARMS.down, left: ARMS.hip, look: [0, 1] },
  wave: { right: ARMS.wave, left: ARMS.hip, look: [1, 0] },
  think: { right: ARMS.chin, left: ARMS.hip, look: [-2, -7] },
  write: { right: ARMS.swing, left: ARMS.swing, look: [0, 3] },
  point: { right: ARMS.point, left: ARMS.hip, look: [3, 1] },
  cheer: { right: ARMS.up, left: ARMS.up, look: [0, 0] },
  oops: { right: ARMS.shrug, left: ARMS.shrug, look: [0, 0] },
};

/** Every finger is a round line, so the outline of the whole glove comes out in one piece. */
const HANDS: Record<Shape, { palm: string; fingers: string }> = {
  open: { palm: "M0 -12v-3", fingers: "M-5 -17L-13 -28M0 -18L1 -33M6 -16L15 -26M6 -10L18 -11" },
  fist: { palm: "M0 -11v-3", fingers: "M-7 -18v-2M0 -20v-2M7 -18v-2M6 -9L14 -13" },
  point: { palm: "M0 -11v-3", fingers: "M-5 -16V-35M3 -20v-1M9 -15v-1M-6 -9L-13 -13" },
};

const MIRROR = "translate(200 0) scale(-1 1)";

function Limb({ arm: { hose, at, turn, hand }, line, small }: { arm: Arm; line: number; small: boolean }) {
  const { palm, fingers } = HANDS[hand];
  const edge = line * 1.7;
  return (
    <>
      <path d={hose} stroke={LIMB} strokeWidth={line + 1} />
      <g transform={`translate(${at[0]} ${at[1]}) rotate(${turn}) scale(${small ? 1.12 : 1})`}>
        <path d={palm} strokeWidth={18 + edge} />
        <path d={fingers} strokeWidth={9 + edge} />
        <path d={palm} stroke={GLOVE} strokeWidth={18} />
        <path d={fingers} stroke={GLOVE} strokeWidth={9} />
        {small ? null : <path d="M-3.5 -10v-5M3.5 -10v-5" strokeWidth="2.6" />}
        <path d="M-6 0H6" strokeWidth={6 + edge} />
        <path d="M-6 0H6" stroke={GLOVE} strokeWidth={6} />
      </g>
    </>
  );
}

/** One leg and its shoe, for the right side. Writing, the feet are in the air: the point is what touches the paper. */
function Leg({ kick, line }: { kick: boolean; line: number }) {
  return (
    <>
      <path d={kick ? "M114 138C122 132 138 132 148 140" : "M116 138C128 150 122 164 124 180"} stroke={LIMB} strokeWidth={line + 1} />
      <path
        transform={kick ? "translate(149 141) rotate(-52)" : "translate(124 181)"}
        d="M-5 10q-6 0 -6 -6q0 -12 11 -12q8 0 10 6q17 -2 18 8q0 4 -4 4Z"
        fill={ERASER}
      />
    </>
  );
}

function Eye({ x, look, line, small, wide }: { x: number; look: [number, number]; line: number; small: boolean; wide: boolean }) {
  const [rx, ry] = small ? [13, 19] : [12.5, 18];
  return (
    <>
      <ellipse cx={x} cy="77" rx={rx} ry={ry} fill="#FFFFFF" strokeWidth={line * 0.75} />
      {/* A pie with a slice missing */}
      <path transform={`translate(${x + look[0]} ${80 + look[1]}) scale(${wide ? 0.62 : 1})`} d="M-1 1L2 -11A7.5 11.5 0 1 0 7.5 -2Z" fill={INK} stroke="none" />
    </>
  );
}

function Mouth({ pose, line }: { pose: Pose; line: number }) {
  const thin = line * 0.75;
  if (pose === "cheer" || pose === "wave") {
    return (
      <>
        <path d="M82 102q18 6 36 0q-1 21 -18 21t-18 -21Z" fill="#7C2A1E" strokeWidth={thin} />
        <path d="M90 117q10 -9 20 0q-4 5 -10 5t-10 -5Z" fill={ERASER} stroke="none" />
      </>
    );
  }
  if (pose === "write") {
    return (
      <>
        <path d="M105 109q1 11 7 9t2 -12Z" fill={ERASER} strokeWidth={thin * 0.8} />
        <path d="M86 107q15 7 32 -3" strokeWidth={thin} />
      </>
    );
  }
  if (pose === "think") return <path d="M88 111q7 -5 15 -1" strokeWidth={thin} />;
  if (pose === "oops") return <path d="M84 113q5 -9 10.500 -2t10.500 0t11 1" strokeWidth={thin} />;
  return <path d="M80 103q20 19 40 0M77 105q2 -4 6 -4M123 105q-2 -4 -6 -4" strokeWidth={thin} />;
}

/** The helper of the page. It has no name: "Simón Jobs Lite" is the page, not the pencil. */
export function Pencil({ pose = "idle", size = 48, className = "" }: { pose?: Pose; size?: number; className?: string }) {
  // At the size of a line of text the same drawing gets thicker lines and loses what would turn into dirt.
  const small = size <= 60;
  const line = small ? 8 : 6;
  const { right, left, look } = POSES[pose];
  const kick = pose === "write";
  return (
    <svg
      className={`mascot mascot-${pose} ${className}`}
      viewBox="0 0 200 200"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke={INK}
      strokeWidth={line}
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
      {kick ? <path className="mascot-line" d="M26 194q12 -9 22 0t22 0t22 0" strokeWidth="5" pathLength="1" /> : null}
      <g className="mascot-body">
        {/* Writing, the whole pencil comes down until its point is on the paper */}
        <g transform={kick ? "translate(0 24)" : undefined}>
          <g className="mascot-legs">
            <Leg kick={kick} line={line} />
            <g transform={MIRROR}><Leg kick={kick} line={line} /></g>
          </g>
          <g className="mascot-top">
            <path d="M64 126L95 163q5 6 10 0L136 126Z" fill="#F8E3C4" />
            <path d="M87 153q6 5 13 0t13 0L105 163q-5 6 -10 0Z" fill={INK} />
            <path d="M62 50Q58 90 63 127q9 11 18.500 0q9.500 11 18.500 0q9 11 18.500 0q9.500 11 18.500 0Q142 90 138 50Z" fill={WOOD} />
            {small ? null : (
              <g stroke="none">
                <path d="M67 56Q64 90 68 124q3 3 6 1Q71 90 73 56Z" fill={SHINE} />
                <path d="M133 56Q137 90 133 125q-6 4 -10 -1Q128 90 126 56Z" fill={SHADE} />
              </g>
            )}
            <path d="M65 34Q60 8 96 7Q138 4 135 34Z" fill={ERASER} />
            {small ? null : <path d="M76 24q3 -8 14 -9" stroke="#FCD9CC" strokeWidth="5" />}
            <path d="M60 33q40 -7 80 0q3 9 0 19q-40 -7 -80 0q-3 -10 0 -19Z" fill="#DCE6E0" />
            {small ? null : <path d="M76 36v7M92 34.500v7M108 34.500v7M124 36v7" strokeWidth="3" />}
            <g className="mascot-eyes">
              {pose === "cheer" ? (
                <path d="M76 84q10 -20 20 0M104 84q10 -20 20 0" strokeWidth={line} />
              ) : (
                <>
                  <Eye x={87} look={look} line={line} small={small} wide={pose === "oops"} />
                  <Eye x={113} look={look} line={line} small={small} wide={pose === "oops"} />
                </>
              )}
            </g>
            <Mouth pose={pose} line={line} />
            {pose === "oops" ? <path d="M152 44q-10 14 0 17q10 -3 0 -17Z" fill="#BFEBD2" strokeWidth={line * 0.7} /> : null}
            <g transform={MIRROR}><Limb arm={left} line={line} small={small} /></g>
            <g className="mascot-arm"><Limb arm={right} line={line} small={small} /></g>
          </g>
        </g>
      </g>
    </svg>
  );
}
