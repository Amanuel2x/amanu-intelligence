import React from "react";
import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, Composition, Easing, Sequence, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { STEP } from "./beat";
import { Sound } from "./Sound";
import martian from "../node_modules/@fontsource-variable/martian-mono/files/martian-mono-latin-standard-normal.woff2";
import schibsted from "../node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2";

loadFont({ family: "Martian", url: martian, format: "woff2", weight: "100 800", stretch: "75% 112.5%" });
loadFont({ family: "Schibsted", url: schibsted, format: "woff2", weight: "400 900" });

/** The console's tokens (console-src/design-tokens.json). Two accents. Red only reports the error. */
const C = {
  bg: "#0c0c0c", surface: "#141414", raised: "#1c1c1c", line: "#262626", strong: "#3a3a3a",
  text: "#ededed", muted: "#a1a1a1", faint: "#848484", amber: "#f0a63a", steel: "#8aa4c8", danger: "#e5484d",
};
const mono: React.CSSProperties = { fontFamily: "Martian", fontStretch: "80%", whiteSpace: "pre" };
const L = 160, W = 1600; // the margin and measure every shot hangs from
const HAIR = 2; // one console hairline at film scale

/* ---------- motion ---------- */
const useBeat = () => useCurrentFrame() / STEP;
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const INOUT = Easing.bezier(0.65, 0, 0.35, 1);
const IN = Easing.in(Easing.quad);
/** Eased 0→1 progress between two frames. */
const p = (f: number, a: number, b: number, easing = OUT) =>
  interpolate(f, [a, b], [0, 1], { easing, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
const mix = (t: number, a: number, b: number) => a + (b - a) * t;

/** The one entrance everything uses: rise and settle. `out` sends it away. */
const Rise: React.FC<{ at: number; out?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ at, out, style, children }) => {
  const f = useBeat();
  const a = p(f, at, at + 26);
  const b = out === undefined ? 0 : p(f, out, out + 10, IN);
  return <div style={{ ...style, opacity: a * (1 - b), transform: `translateY(${(1 - a) * 28 - b * 14}px)` }}>{children}</div>;
};
/** A Rise placed on the page. */
const At: React.FC<{ x?: number; y: number; at: number; out?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ x = L, y, style, ...rest }) => (
  <Rise {...rest} style={{ position: "absolute", left: x, top: y, whiteSpace: "pre", ...style }} />
);
/** A hairline that draws in from the left. */
const Hair: React.FC<{ x?: number; y: number; w?: number; at: number; color?: string; h?: number }> = ({ x = L, y, w = W, at, color = C.strong, h = HAIR }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w * p(useBeat(), at, at + 34, INOUT), height: h, background: color }} />
);

const big = (size: number, color = C.text): React.CSSProperties => ({ ...mono, fontWeight: 600, fontSize: size, lineHeight: 1.15, letterSpacing: "-0.035em", color });
const code = (size: number, color = C.text): React.CSSProperties => ({ ...mono, fontWeight: 400, fontSize: size, lineHeight: 1.4, letterSpacing: "-0.01em", color });
const small = (size: number, color = C.muted): React.CSSProperties => ({ fontFamily: "Schibsted", whiteSpace: "pre", fontWeight: 450, fontSize: size, lineHeight: 1.3, color });
const amber = { color: C.amber };
const box: React.CSSProperties = { position: "absolute", boxSizing: "border-box", background: C.surface, border: `${HAIR}px solid ${C.strong}` };

const Scene: React.FC<{ hold?: boolean; children: React.ReactNode }> = ({ hold, children }) => {
  const f = useBeat();
  const d = useVideoConfig().durationInFrames / STEP;
  return <AbsoluteFill style={{ opacity: hold ? 1 : 1 - p(f, d - 10, d - 1, IN) }}>{children}</AbsoluteFill>;
};

const typed = (text: string, f: number, a: number, b: number) => text.slice(0, Math.round(interpolate(f, [a, b], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })));
const Caret: React.FC<{ size: number; solid?: boolean }> = ({ size, solid }) => (
  <span style={{ display: "inline-block", width: size * 0.5, height: size, marginLeft: size * 0.14, verticalAlign: "-0.14em", background: C.amber, opacity: solid || useBeat() % 30 < 17 ? 1 : 0 }} />
);

/* ---------- icons: one 24 unit grid, square joins, drawn on like the hairlines ---------- */
const ICONS = {
  chat: ["M3 4H21V16H11L6 20.5V16H3Z", "M7.5 8.5H16.5", "M7.5 12H13"],
  code: ["M8 6L2 12L8 18", "M16 6L22 12L16 18", "M14 4L10 20"],
  note: ["M5 2.5H14.5L19 7V21.5H5Z", "M14.5 2.5V7H19", "M8.5 12H15.5", "M8.5 16H13"],
  clock: ["M12 3A9 9 0 1 1 11.99 3Z", "M12 7V12L15.5 14"],
  book: ["M12 6.5C10 4.7 6.5 4 2.5 4.5V18.5C6.5 18 10 18.7 12 20.5C14 18.7 17.5 18 21.5 18.5V4.5C17.5 4 14 4.7 12 6.5Z", "M12 6.5V20.5"],
  layers: ["M12 2.5L21.5 7.5L12 12.5L2.5 7.5Z", "M2.5 12L12 17L21.5 12", "M2.5 16.5L12 21.5L21.5 16.5"],
  search: ["M10.5 3.5A7 7 0 1 1 10.49 3.5Z", "M15.6 15.6L21.5 21.5"],
  bolt: ["M13.5 2L4 14H11L10 22L20 9.5H12.8Z"],
  coin: ["M12 2.5A9.5 9.5 0 1 1 11.99 2.5Z", "M15.5 8.5H10.8A1.75 1.75 0 0 0 10.8 12H13.2A1.75 1.75 0 0 1 13.2 15.5H8.5", "M12 6V8.5", "M12 15.5V18"],
  open: ["M4.5 11H19.5V21.5H4.5Z", "M8 11V7A4 4 0 0 1 15.7 5.5", "M12 15V17.5"],
  cube: ["M12 2.5L20.5 7.2V16.8L12 21.5L3.5 16.8V7.2Z", "M3.5 7.2L12 12L20.5 7.2", "M12 12V21.5"],
  star: ["M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4Z"],
  alert: ["M12 3L22 20.5H2Z", "M12 10V14.5", "M12 16.8V18"],
  chip: ["M6 6H18V18H6Z", "M9.5 9.5H14.5V14.5H9.5Z", "M9 2.5V6", "M15 2.5V6", "M9 18V21.5", "M15 18V21.5", "M2.5 9H6", "M2.5 15H6", "M18 9H21.5", "M18 15H21.5"],
  term: ["M2.5 4H21.5V20H2.5Z", "M6.5 9L9.5 12L6.5 15", "M12 15H17"],
  pull: ["M6 3.5A2.5 2.5 0 1 1 5.99 3.5Z", "M6 15.5A2.5 2.5 0 1 1 5.99 15.5Z", "M18 15.5A2.5 2.5 0 1 1 17.99 15.5Z", "M6 8.5V15.5", "M18 15.5V9A3 3 0 0 0 15 6H11.5", "M14 3.5L11.5 6L14 8.5"],
};
const Icon: React.FC<{ name: keyof typeof ICONS; size: number; at?: number; color?: string; weight?: number }> = ({ name, size, at = -99, color = C.text, weight = 3.5 }) => {
  const f = useBeat();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: "block", flex: "none", overflow: "visible" }} fill="none" stroke={color} strokeWidth={(weight * 24) / size} strokeLinejoin="miter" strokeLinecap="butt">
      {ICONS[name].map((d, i) => {
        const t = p(f, at + i * 3, at + i * 3 + 24, INOUT);
        return t > 0 && <path key={d} d={d} pathLength={1} strokeDasharray={t < 1 ? `${t} 2` : undefined} />;
      })}
    </svg>
  );
};

/* ---------- 1. cold open: the same question, five times ---------- */
const ASKED = [6, 22, 35, 45, 53];
const ColdOpen: React.FC = () => {
  const f = useBeat();
  const dim = 1 - 0.6 * p(f, 74, 98, INOUT);
  return (
    <Scene>
      <AbsoluteFill style={{ opacity: dim }}>
        {ASKED.map((at, i) => (
          <Rise key={at} at={at} style={{ ...box, left: L + i * 60, top: 110 + i * 108, width: W - 240, height: 92, padding: "0 32px", display: "flex", alignItems: "center", gap: 28 }}>
            <Icon name="chat" size={44} at={at} color={i === 4 ? C.amber : C.steel} />
            <span style={small(40, C.text)}>What’s in your agent setup?</span>
            <span style={{ ...code(32, i === 4 ? C.amber : C.faint), marginLeft: "auto" }}>{i + 1}</span>
          </Rise>
        ))}
      </AbsoluteFill>
      <At y={745} at={70} style={big(71)}>People keep asking how I ship so much.</At>
      <At y={860} at={150} style={big(71, C.amber)}>Here’s what I use.</At>
    </Scene>
  );
};

/* ---------- 2. title ---------- */
const Title: React.FC = () => (
  <Scene>
    <At y={225} at={8} style={big(142)}>Amanu Intelligence</At>
    <Hair y={450} at={20} />
    <At x={L - 6} y={505} at={64} style={{ ...big(196, C.amber), letterSpacing: "-0.055em" }}>One index</At>
    <At y={745} at={72} style={big(74)}>for your whole project.</At>
    <At x={1160} y={945} at={90} style={{ ...small(40), width: 600, textAlign: "right" }}>Built for Claude Code</At>
  </Scene>
);

/* ---------- 3. the index ---------- */
const SOURCES = [
  ["code", "Code", "worker.js"], ["note", "Notes", "docs/adr/"], ["clock", "Past sessions", ".sessions/"], ["book", "Saved research", "research.md"],
] as const;
const Index: React.FC = () => {
  const f = useBeat();
  const BOX = 720, IX = 1180, TOP = 280, STEP_Y = 152, MID = 566;
  const lit = p(f, 106, 124);
  return (
    <Scene>
      <At y={110} at={6} out={98} style={big(84)}>Everything you know.</At>
      <At y={110} at={112} style={big(84, C.amber)}>One local index.</At>
      <svg width={1920} height={1080} style={{ position: "absolute" }} fill="none">
        {SOURCES.map(([icon], i) => {
          const y = TOP + i * STEP_Y + 58, d = `M${L + BOX} ${y}H1030V${MID}H${IX}`, len = 1030 - L - BOX + Math.abs(MID - y) + IX - 1030;
          const t = p(f, 72 + i * 5, 104 + i * 5, INOUT);
          return t > 0 && (
            <g key={icon}>
              <path d={d} pathLength={1} stroke={C.strong} strokeWidth={3} strokeDasharray={`${t} 2`} />
              {f > 108 && f < 214 && [0, 1, 2].map((k) => {
                const q = ((f - 108 + i * 7 + k * 15) / 45) % 1;
                return <path key={k} d={d} stroke={i % 2 ? C.amber : C.steel} strokeWidth={9} strokeDasharray={`14 ${len * 2}`} strokeDashoffset={-q * (len - 14)} opacity={p(f, 108, 120)} />;
              })}
            </g>
          );
        })}
      </svg>
      {SOURCES.map(([icon, name, sample], i) => (
        <Rise key={name} at={14 + i * 14} style={{ ...box, left: L, top: TOP + i * STEP_Y, width: BOX, height: 116, padding: "0 36px", display: "flex", alignItems: "center", gap: 32 }}>
          <Icon name={icon} size={56} at={18 + i * 14} color={i % 2 ? C.amber : C.steel} />
          <span style={big(40)}>{name}</span>
          <span style={{ ...code(28, C.faint), marginLeft: "auto" }}>{sample}</span>
        </Rise>
      ))}
      <Rise at={84} style={{ ...box, left: IX, top: 336, width: L + W - IX, height: 460, borderColor: lit > 0.5 ? C.amber : C.strong, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 44 }}>
        <Icon name="layers" size={220} at={88} color={C.amber} weight={6} />
        <span style={big(44)}>Your index</span>
      </Rise>
      <At y={930} at={136} style={small(46, C.text)}>It stays on your machine.</At>
    </Scene>
  );
};

/* ---------- 4. recall (question, paths and lines are recall's real answer on this repo) ---------- */
const ASK = "where do we claim the daily cap";
const HITS = [
  ["code", "persistent/sentry-agent/worker.js:57", "export async function claim(kv, issueId, today, cap)"],
  ["code", "persistent/sentry-agent/worker.test.mjs:1", "production only, one run per issue, daily cap"],
  ["note", "persistent/sentry-agent/README.md:12", "Once per issue, production only, under a daily cap."],
];
const TILES = 123, FOUND = 86; // files recall has indexed in this repo
const Recall: React.FC = () => {
  const f = useBeat();
  const CUT = 150;
  const sweep = interpolate(f, [CUT + 14, CUT + 52], [-4, 30], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), hit = p(f, CUT + 60, CUT + 76);
  return (
    <Scene>
      <At y={100} at={4} out={CUT - 10} style={big(116)}>Ask.</At>
      <At x={500} y={100} at={33} out={CUT - 10} style={big(116, C.muted)}>Don’t grep.</At>
      <Rise at={14} out={CUT - 10} style={{ ...box, left: L, top: 310, width: W, height: 116, padding: "0 40px", display: "flex", alignItems: "center", ...code(44) }}>
        <span style={{ marginRight: 28 }}><Icon name="search" size={46} at={18} color={C.amber} /></span>{typed(ASK, f, 28, 62)}<Caret size={42} solid={f < 64} />
      </Rise>
      {HITS.map(([kind, at, text], i) => (
        <Rise key={at} at={72 + i * 8} out={CUT - 10} style={{ position: "absolute", left: L, top: 470 + i * 158, width: W, height: 150, boxSizing: "border-box", borderBottom: `${HAIR}px solid ${C.line}` }}>
          <div style={{ position: "absolute", left: 40, top: 46 }}><Icon name={kind === "code" ? "code" : "note"} size={52} at={74 + i * 8} color={kind === "code" ? C.steel : C.amber} /></div>
          <div style={{ position: "absolute", left: 130, top: 24, ...code(34) }}>{at}</div>
          <div style={{ position: "absolute", left: 130, top: 80, ...small(34) }}>{text}</div>
        </Rise>
      ))}

      <At y={968} at={100} out={CUT - 10} style={small(42, C.text)}>Claude gets back the few lines it needs.</At>
      <At y={110} at={CUT} style={big(84)}>No more grepping the whole repo</At>
      <At y={220} at={CUT + 58} style={big(84, C.amber)}>to find one function.</At>
      {f > CUT && Array.from({ length: TILES }, (_, i) => {
        const col = i % 25, near = Math.max(0, 1 - Math.abs(col - sweep) / 3.5), it = i === FOUND;
        const seen = p(f, CUT + 2 + col * 0.5, CUT + 16 + col * 0.5);
        const color = it && hit > 0 ? C.amber : near > 0.15 ? C.steel : C.strong;
        return (
          <svg key={i} width={46} height={56} viewBox="0 0 46 56" style={{ position: "absolute", left: L + col * 64.75, top: 400 + Math.floor(i / 25) * 82, opacity: seen * (it ? 1 : 1 - 0.55 * hit), transform: it ? `scale(${1 + 0.25 * hit})` : undefined, overflow: "visible" }}>
            <path d="M2 2H30L44 16V54H2Z" fill={it && hit > 0 ? C.amber : near > 0.15 ? "#1d2430" : C.surface} stroke={color} strokeWidth={2.5} />
            <path d="M30 2V16H44M11 28H35M11 38H27" fill="none" stroke={it && hit > 0 ? C.bg : color} strokeWidth={2.5} />
          </svg>
        );
      })}
      <At y={880} at={CUT + 66} style={code(44)}>worker.js:57</At>
      <At y={885} at={CUT + 72} style={{ ...small(42), width: W, textAlign: "right" }}>123 files indexed. One answer.</At>
    </Scene>
  );
};

/* ---------- 5. SWE-bench (bench/results/swe-partial.jsonl, version 1.8.0, tasks in the order they ran) ---------- */
const SOLVED = "01110110011001011111111011101111111111111111111110";
const Swe: React.FC = () => {
  const f = useBeat();
  const at = (i: number) => 34 + i * 1.35;
  const count = [...SOLVED].filter((v, i) => v === "1" && f >= at(i) + 4).length;
  return (
    <Scene>
      <At y={110} at={6} style={big(84)}>SWE-bench Verified.</At>
      <At y={222} at={14} style={small(46)}>Real GitHub issues from Django and SymPy</At>
      {[...SOLVED].map((v, i) => {
        const t = p(f, at(i), at(i) + 14), ok = v === "1";
        return (
          <svg key={i} width={72} height={72} viewBox="0 0 72 72" style={{ position: "absolute", left: L + (i % 10) * 88, top: 350 + Math.floor(i / 10) * 88, opacity: p(f, 18 + (i % 10), 32 + (i % 10)), overflow: "visible" }}>
            <rect x={1.5} y={1.5} width={69} height={69} fill={C.surface} stroke={C.strong} strokeWidth={3} />
            {ok && t > 0 && <rect x={36 - 36 * t} y={36 - 36 * t} width={72 * t} height={72 * t} fill={C.amber} />}
            {ok && t > 0.3 && <path d="M20 37L31 48L53 25" fill="none" stroke={C.bg} strokeWidth={7} pathLength={1} strokeDasharray={`${p(t, 0.3, 1, Easing.linear)} 2`} />}
          </svg>
        );
      })}
      <At x={1120} y={325} at={30} style={{ ...big(250, C.amber), letterSpacing: "-0.06em" }}>{count}</At>
      <At x={1120} y={608} at={36} style={big(54)}>out of 50 solved</At>
      <Hair x={1120} y={712} w={640} at={124} />
      <At x={1120} y={736} at={128} style={{ ...small(40), width: 640, display: "flex", justifyContent: "space-between" }}><span>Claude Code, no plugin</span><span style={code(40)}>41</span></At>
      <At y={845} at={150} style={big(66)}>Toe to toe with plain Claude.</At>
      <At y={942} at={176} style={{ ...small(46), width: W, textAlign: "right" }}>I’m one guy with a plugin.</At>
      <At y={960} at={164} style={small(34, C.faint)}>Haiku, once per issue, on my machine. Not an official score.</At>
    </Scene>
  );
};

/* ---------- 6. outcome (bench/results/sealed.jsonl, 1.8.0 against no plugin) ---------- */
const WINS = [
  { icon: "bolt", word: "Faster.", at: 8, unit: "Average time", ours: "21s", theirs: "28s", ratio: 21.3 / 27.9, color: C.steel },
  { icon: "coin", word: "Cheaper.", at: 48, unit: "Average cost", ours: "$0.0068", theirs: "$0.0088", ratio: 0.00682 / 0.00879, color: C.amber },
  { icon: "open", word: "Free.", at: 88, unit: "", ours: "", theirs: "", ratio: 0, color: C.text },
] as const;
const Outcome: React.FC = () => (
  <Scene>
    {WINS.map((w, i) => {
      const x = L + i * 560, bw = 440;
      return (
        <React.Fragment key={w.word}>
          <Rise at={w.at - 4} style={{ position: "absolute", left: x, top: 150 }}><Icon name={w.icon} size={150} at={w.at - 2} color={w.color} weight={6} /></Rise>
          <At x={x} y={350} at={w.at} style={big(100)}>{w.word}</At>
          <Hair x={x} y={505} w={480} at={w.at + 4} />
          {w.unit ? (
            <>
              <At x={x} y={530} at={w.at + 10} style={small(36)}>{w.unit}</At>
              <Hair x={x} y={606} w={bw} at={w.at + 14} h={40} color={C.strong} />
              <At x={x} y={654} at={w.at + 18} style={{ ...small(34), width: bw, display: "flex", justifyContent: "space-between" }}><span>No plugin</span><span style={code(34, C.muted)}>{w.theirs}</span></At>
              <Hair x={x} y={732} w={bw * w.ratio} at={w.at + 20} h={40} color={w.color} />
              <At x={x} y={780} at={w.at + 24} style={{ ...small(34, C.text), width: bw, display: "flex", justifyContent: "space-between" }}><span>With it</span><span style={code(34)}>{w.ours}</span></At>
            </>
          ) : (
            <>
              <At x={x} y={530} at={w.at + 10} style={small(44, C.text)}>MIT licensed</At>
              <At x={x} y={594} at={w.at + 16} style={small(44)}>{"Every test run\nis in the repo"}</At>
            </>
          )}
        </React.Fragment>
      );
    })}
    <At y={945} at={112} style={small(34, C.faint)}>My own test on 1.8.0. 55 coding tasks, twice each, on Haiku.</At>
  </Scene>
);

/* ---------- 7. one prompt, three routes ---------- */
const PROMPT = "fix the login its broken again and make sure it works this time";
const CARD = [
  ["Goal", "People can log in again"],
  ["Done when", "The login test passes"],
  ["Scope", "Auth only. Leave the UI alone"],
  ["Size", "L, because it touches auth"],
  ["Assume", "The last fix hid the real cause"],
];
const LANES = [
  { name: "scout", icon: "search", model: "Haiku", job: "Finds, reads, sums up", color: C.steel, y: 330 },
  { name: "builder", icon: "cube", model: "Sonnet", job: "Edits from a plan, runs tests", color: C.amber, y: 525 },
  { name: "main thread", icon: "star", model: "your model", job: "Design, root cause, judgment", color: C.text, y: 720 },
] as const;
const Route: React.FC = () => {
  const f = useBeat();
  const open = p(f, 18, 42, INOUT), go = p(f, 82, 110, INOUT);
  const CW = 1240, H = mix(open, 96, 540), CY = 600;
  const scale = mix(go, 1, 0.62), cx = mix(go, L + CW / 2, L + (CW * 0.62) / 2);
  const right = L + CW * 0.62, bend = 1050, lane = 1160;
  return (
    <Scene>
      <At y={110} at={6} style={big(84)}>One prompt.</At>
      <At x={770} y={110} at={100} style={big(84)}>Three routes.</At>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        {LANES.map((l, i) => {
          const y = l.y + 77, draw = p(f, 104 + i * 6, 134 + i * 6, INOUT);
          return draw > 0 && <path key={l.name} d={`M${right} ${CY} H${bend} V${y} H${lane}`} pathLength={1} fill="none" stroke={l.color} strokeWidth={3} strokeDasharray={`${draw} 2`} />;
        })}
      </svg>
      <div style={{ ...box, left: cx - CW / 2, top: CY - H / 2, width: CW, height: H, transform: `scale(${scale})`, opacity: p(f, 10, 26), overflow: "hidden" }}>
        <div style={{ ...code(28, open > 0.5 ? C.muted : C.text), height: 92, padding: "0 40px", display: "flex", alignItems: "center", background: C.raised, borderBottom: `${HAIR}px solid ${C.strong}` }}>{PROMPT}</div>
        <div style={{ padding: "28px 40px" }}>
          {CARD.map(([k, v], i) => (
            <Rise key={k} at={34 + i * 7} style={{ display: "flex", alignItems: "baseline", height: 78 }}>
              <span style={{ ...code(30, C.muted), width: 290 }}>{k}</span>
              <span style={{ ...small(44, C.text), fontWeight: 550 }}>{v}</span>
            </Rise>
          ))}
        </div>
      </div>
      {LANES.map((l, i) => (
        <Rise key={l.name} at={124 + i * 7} style={{ ...box, left: lane, top: l.y, width: L + W - lane, height: 154, padding: "26px 34px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ ...big(38), display: "flex", alignItems: "center", gap: 20 }}>
              <Icon name={l.icon} size={46} at={126 + i * 7} color={l.color} />{l.name}
            </span>
            <span style={small(34, l.color)}>{l.model}</span>
          </div>
          <div style={{ ...small(32), marginTop: 8, paddingLeft: 66 }}>{l.job}</div>
        </Rise>
      ))}
      <At y={945} at={150} style={small(46, C.text)}>The cheapest model that can do it.</At>
    </Scene>
  );
};

/* ---------- 8. alert to pull request ---------- */
const STEPS = [
  { name: "Alert", icon: "alert", job: "Production error", color: C.danger, on: 14 },
  { name: "Worker", icon: "chip", job: "Checks it, starts the job", color: C.steel, on: 74 },
  { name: "Agent", icon: "term", job: "Runs Claude, read-only", color: C.steel, on: 100 },
  { name: "Pull request", icon: "pull", job: "Ready for review", color: C.amber, on: 126 },
] as const;
const Night: React.FC = () => {
  const f = useBeat();
  const NW = 364, GAP = 48, Y = 440, NH = 190;
  const grow = p(f, 158, 186, INOUT), fade = 1 - p(f, 150, 164, INOUT);
  const x4 = L + 3 * (NW + GAP);
  return (
    <Scene>
      <At y={110} at={4} out={108} style={big(84)}>An error hits production.</At>
      <At y={230} at={34} out={108} style={big(84, C.muted)}>You’re asleep.</At>
      <At y={110} at={122} style={big(84)}>You wake up to</At>
      <At y={230} at={128} style={big(84, C.amber)}>a pull request.</At>
      {STEPS.map((s, i) => {
        const x = L + i * (NW + GAP), on = p(f, s.on, s.on + 14);
        return (
          <React.Fragment key={s.name}>
            {i < 3 && <div style={{ position: "absolute", left: x + NW, top: Y + NH / 2 - 1, width: GAP * p(f, STEPS[i + 1].on - 20, STEPS[i + 1].on, INOUT), height: 3, background: STEPS[i + 1].color, opacity: fade }} />}
            {(i < 3 || grow === 0) && (
              <div style={{ ...box, left: x, top: Y, width: NW, height: NH, padding: "46px 30px", borderColor: on > 0.4 ? s.color : C.line, opacity: p(f, 6 + i * 4, 26 + i * 4) * mix(on, 0.5, 1) * (i < 3 ? fade : 1) }}>
                <div style={{ ...big(36), display: "flex", alignItems: "center", gap: 16 }}><Icon name={s.icon} size={42} color={on > 0.4 ? s.color : C.faint} />{s.name}</div>
                <div style={{ ...small(28), marginTop: 12 }}>{s.job}</div>
              </div>
            )}
          </React.Fragment>
        );
      })}
      <At y={700} at={22} out={146} style={code(38, C.danger)}>TypeError: cart.total is undefined</At>
      {grow > 0 && (
        <div style={{ ...box, left: mix(grow, x4, L), top: Y, width: mix(grow, NW, W), height: mix(grow, NH, 290), borderColor: C.amber, overflow: "hidden" }}>
          <div style={{ position: "absolute", left: 56, top: 60, opacity: p(f, 174, 192) }}>
            <div style={{ ...big(54), display: "flex", alignItems: "center", gap: 28 }}><Icon name="pull" size={60} at={176} color={C.amber} weight={5} />Fix: TypeError: cart.total is undefined</div>
            <div style={{ display: "flex", alignItems: "center", gap: 28, marginTop: 44, ...small(38) }}>
              <span style={{ padding: "8px 28px", background: C.amber, color: C.bg, fontWeight: 700 }}>Open</span>Waiting for your review
            </div>
          </div>
        </div>
      )}
      {["Never merges.", "Never deploys.", "You review."].map((t, i) => (
        <At key={t} x={L + i * 560} y={830} at={188 + i * 12} style={big(54, i < 2 ? C.muted : C.text)}>{t}</At>
      ))}
    </Scene>
  );
};

/* ---------- 9. one loop ---------- */
const LEFT = "M960 370 C 810 140, 480 140, 480 370 S 810 600, 960 370";
const RIGHT = "M960 370 C 1110 140, 1440 140, 1440 370 S 1110 600, 960 370";
const Loop: React.FC = () => {
  const f = useBeat();
  const a = p(f, 8, 46, Easing.in(Easing.sin)), b = p(f, 46, 87, Easing.out(Easing.sin));
  const run = ((f - 87) / 80) * 2; // laps the left half on 0–1, the right half on 1–2
  return (
    <Scene>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        <g fill="none" strokeWidth={8}>
          {a > 0 && <path d={LEFT} pathLength={1} stroke={C.steel} strokeDasharray={`${a} 2`} />}
          {b > 0 && <path d={RIGHT} pathLength={1} stroke={C.amber} strokeDasharray={`${b} 2`} />}
          {f > 87 && <path d={run % 2 < 1 ? LEFT : RIGHT} pathLength={1} stroke={C.text} strokeWidth={8} strokeDasharray="0.06 2" strokeDashoffset={-(run % 1) * 0.94} />}
        </g>
      </svg>
      <Rise at={20} style={{ position: "absolute", left: 500, width: 400, top: 344, textAlign: "center", ...small(38, C.steel) }}>route, recall, build</Rise>
      <Rise at={52} style={{ position: "absolute", left: 1020, width: 400, top: 344, textAlign: "center", ...small(38, C.amber) }}>alert, fix, review</Rise>
      <Rise at={12} style={{ position: "absolute", left: 0, width: 1920, top: 670, textAlign: "center", ...big(80, C.muted) }}>Development and maintenance.</Rise>
      <Rise at={85} style={{ position: "absolute", left: 0, width: 1920, top: 780, textAlign: "center", ...big(144) }}>One loop.</Rise>
    </Scene>
  );
};

/* ---------- 10. end card ---------- */
const End: React.FC = () => (
  <Scene hold>
    <At y={225} at={0} style={{ ...big(142), width: W }}>Amanu Intelligence</At>
    <Hair y={450} at={8} />
    <At y={495} at={14} style={code(46)}>github.com/Amanuel2x/amanu-intelligence</At>
    <At y={590} at={22} style={small(46)}>Try it, break it, and tell me what’s wrong with it.</At>
    <At y={760} at={30} style={big(100)}>Free.</At>
    <At x={530} y={760} at={48} style={big(100, C.amber)}>MIT licensed.</At>
    <At x={1370} y={760} at={83} style={big(100)}>Yours.</At>
  </Scene>
);

/* ---------- timeline (Sound.tsx and SOUND.md use the same film frames) ---------- */
const SCENES: [React.FC, number][] = [
  [ColdOpen, 195], [Title, 135], [Index, 240], [Recall, 270], [Swe, 255], [Outcome, 210], [Route, 210], [Night, 285], [Loop, 180], [End, 180],
];
const TOTAL = SCENES.reduce((n, [, d]) => n + d, 0);

const Film: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg }}>
    {SCENES.map(([S, d], i) => (
      <Sequence key={i} from={SCENES.slice(0, i).reduce((n, [, x]) => n + x, 0) * STEP} durationInFrames={d * STEP}><S /></Sequence>
    ))}
    <Sound />
  </AbsoluteFill>
);

export const Root: React.FC = () => <Composition id="Launch" component={Film} durationInFrames={TOTAL * STEP} fps={30 * STEP} width={1920} height={1080} />;
