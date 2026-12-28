import React from "react";
import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, Composition, Easing, Sequence, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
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
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const INOUT = Easing.bezier(0.65, 0, 0.35, 1);
const IN = Easing.in(Easing.quad);
/** Eased 0→1 progress between two frames. */
const p = (f: number, a: number, b: number, easing = OUT) =>
  interpolate(f, [a, b], [0, 1], { easing, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
const mix = (t: number, a: number, b: number) => a + (b - a) * t;

/** The one entrance everything uses: rise and settle. `out` sends it away. */
const Rise: React.FC<{ at: number; out?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ at, out, style, children }) => {
  const f = useCurrentFrame();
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
  <div style={{ position: "absolute", left: x, top: y, width: w * p(useCurrentFrame(), at, at + 34, INOUT), height: h, background: color }} />
);

const big = (size: number, color = C.text): React.CSSProperties => ({ ...mono, fontWeight: 600, fontSize: size, lineHeight: 1.15, letterSpacing: "-0.035em", color });
const code = (size: number, color = C.text): React.CSSProperties => ({ ...mono, fontWeight: 400, fontSize: size, lineHeight: 1.4, letterSpacing: "-0.01em", color });
const small = (size: number, color = C.muted): React.CSSProperties => ({ fontFamily: "Schibsted", whiteSpace: "pre", fontWeight: 450, fontSize: size, lineHeight: 1.3, color });
const amber = { color: C.amber };
const box: React.CSSProperties = { position: "absolute", boxSizing: "border-box", background: C.surface, border: `${HAIR}px solid ${C.strong}` };

const Scene: React.FC<{ hold?: boolean; children: React.ReactNode }> = ({ hold, children }) => {
  const f = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  return <AbsoluteFill style={{ opacity: hold ? 1 : 1 - p(f, d - 10, d - 1, IN) }}>{children}</AbsoluteFill>;
};

const typed = (text: string, f: number, a: number, b: number) => text.slice(0, Math.round(interpolate(f, [a, b], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })));
const Caret: React.FC<{ size: number; solid?: boolean }> = ({ size, solid }) => (
  <span style={{ display: "inline-block", width: size * 0.5, height: size, marginLeft: size * 0.14, verticalAlign: "-0.14em", background: C.amber, opacity: solid || useCurrentFrame() % 30 < 17 ? 1 : 0 }} />
);

/* ---------- 1. cold open: the same files, read again ---------- */
const FILES = ["README.md", "package.json", "src/app.py", "src/routes.py", "src/auth.py", "tests/test_auth.py", "docs/setup.md"];
const ColdOpen: React.FC = () => {
  const f = useCurrentFrame();
  const dim = 1 - 0.55 * p(f, 88, 112, INOUT);
  return (
    <Scene>
      <AbsoluteFill style={{ opacity: dim }}>
        {["Monday", "Tuesday", "Wednesday"].map((day, c) => {
          const x = L + c * 560, at = 6 + c * 27;
          return (
            <React.Fragment key={day}>
              <At x={x} y={140} at={at} style={small(40, C.text)}>{day}</At>
              <Hair x={x} y={208} w={480} at={at} />
              {FILES.map((file, i) => (
                <At key={file} x={x} y={232 + i * 58} at={at + 6 + i * 3.5} style={{ ...code(27, C.muted), width: 480, display: "flex", justifyContent: "space-between" }}>
                  <span>{file}</span><span style={{ color: C.faint }}>read</span>
                </At>
              ))}
            </React.Fragment>
          );
        })}
      </AbsoluteFill>
      <At y={745} at={70} style={big(74)}>Every session,</At>
      <At y={845} at={92} style={big(74)}>your agent <span style={amber}>starts over.</span></At>
    </Scene>
  );
};

/* ---------- 2. title ---------- */
const Title: React.FC = () => (
  <Scene>
    <At y={225} at={8} style={big(142)}>Amanu Intelligence</At>
    <Hair y={450} at={20} />
    <At x={L - 14} y={470} at={64} style={{ ...big(380, C.amber), letterSpacing: "-0.06em" }}>1.0</At>
    <At x={1160} y={744} at={82} style={{ ...small(46), width: 600, textAlign: "right" }}>Free. Built for Claude Code.</At>
  </Scene>
);

/* ---------- 3. project state (excerpts of the real brief on this repo at 1e89c12, then 58222f4) ---------- */
const ROWS = [
  ["Branch", "master at 1e89c12", "master at 58222f4"],
  ["Indexed", "101 files", "109 files"],
  ["Layout", "skills/ (36)  console-src/ (26)  amanu/ (17)  hooks/ (5)", "skills/ (36)  console-src/ (38)  amanu/ (17)  hooks/ (5)"],
  ["Last commit", "Add self-updating project state, a garbage collector", "Redraw the About avatar, add state metrics to the README"],
  ["Hot files", "README.md (22)  .gitignore (5)  plugin.json (4)", "README.md (19)  .gitignore (5)  console/index.html (4)"],
];
const State: React.FC = () => {
  const f = useCurrentFrame();
  const COMMIT = 168, FRESH = 216;
  return (
    <Scene>
      <At y={110} at={6} out={COMMIT - 12} style={big(84)}>It already knows your project.</At>
      <At y={110} at={COMMIT} style={big(84)}>You commit. <span style={amber}>It keeps up.</span></At>
      <div style={{ ...box, left: L, top: 270, width: W, height: 560, opacity: p(f, 20, 40) }}>
        <div style={{ height: 76, boxSizing: "border-box", padding: "0 40px", display: "flex", alignItems: "center", justifyContent: "space-between", background: C.raised, borderBottom: `${HAIR}px solid ${C.strong}`, ...code(26, C.muted) }}>
          <span>Session start</span><span>.amanu/STATE.md</span>
        </div>
        {ROWS.map(([k, before, after], i) => {
          const y = 98 + i * 90, turn = FRESH + i * 4;
          const row: React.CSSProperties = { position: "absolute", left: 340, top: y + 15, ...code(32) };
          return (
            <React.Fragment key={k}>
              {i > 0 && <Hair x={40} y={y - 4} w={W - 84} at={34 + i * 9} color={C.line} />}
              <Rise at={38 + i * 9} style={{ position: "absolute", left: 40, top: y + 16, ...small(32) }}>{k}</Rise>
              <Rise at={42 + i * 9} out={turn - 8} style={row}>{before}</Rise>
              {f >= turn && <Rise at={turn} style={{ ...row, color: i === 0 ? C.amber : C.text }}>{after}</Rise>}
            </React.Fragment>
          );
        })}
      </div>
      <At y={885} at={92} out={COMMIT - 12} style={small(46, C.text)}>About 240 tokens. No model call.</At>
      <div style={{ position: "absolute", left: L, top: 885, ...code(40), opacity: p(f, COMMIT, COMMIT + 8) }}>
        <span style={{ color: C.faint }}>$ </span>{typed("git commit", f, COMMIT + 6, COMMIT + 34)}<Caret size={38} solid={f < COMMIT + 36} />
      </div>
      <At x={860} y={880} at={FRESH + 18} style={{ ...small(46, C.text), width: 900, textAlign: "right" }}>Refreshed in 65 ms, in the background.</At>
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
const FULL = 7740, FOUND = 266; // scripts/bench.py, tokens per lookup
const Recall: React.FC = () => {
  const f = useCurrentFrame();
  const CUT = 142;
  return (
    <Scene>
      <At y={100} at={4} out={CUT - 10} style={big(116)}>Ask.</At>
      <At x={500} y={100} at={33} out={CUT - 10} style={big(116, C.muted)}>Don’t grep.</At>
      <Rise at={14} out={CUT - 10} style={{ ...box, left: L, top: 310, width: W, height: 116, padding: "0 40px", display: "flex", alignItems: "center", ...code(44) }}>
        {typed(ASK, f, 28, 62)}<Caret size={42} solid={f < 64} />
      </Rise>
      {HITS.map(([kind, at, text], i) => (
        <Rise key={at} at={72 + i * 8} out={CUT - 10} style={{ position: "absolute", left: L, top: 470 + i * 158, width: W, height: 150, boxSizing: "border-box", borderBottom: `${HAIR}px solid ${C.line}` }}>
          <div style={{ position: "absolute", left: 40, top: 40, width: 18, height: 18, background: kind === "code" ? C.steel : C.amber }} />
          <div style={{ position: "absolute", left: 84, top: 24, ...code(34) }}>{at}</div>
          <div style={{ position: "absolute", left: 84, top: 80, ...small(34) }}>{text}</div>
        </Rise>
      ))}

      <At x={L - 14} y={70} at={CUT} style={{ ...big(400, C.amber), letterSpacing: "-0.06em" }}>29×</At>
      <At x={1010} y={352} at={CUT + 12} style={big(50)}>{"more context\nto grep and read."}</At>
      <At y={600} at={CUT + 22} style={small(42)}>Grep, then read three files</At>
      <Hair y={666} at={CUT + 26} h={44} color={C.strong} />
      <At y={600} at={CUT + 34} style={{ ...code(42), width: W, textAlign: "right" }}>7,740 tokens</At>
      <At y={770} at={CUT + 40} style={small(42, C.text)}>Ask recall</At>
      <Hair y={836} w={W * FOUND / FULL} at={CUT + 44} h={44} color={C.amber} />
      <At y={770} at={CUT + 48} style={{ ...code(42), width: W, textAlign: "right" }}>266 tokens</At>
      <At y={945} at={CUT + 58} style={small(34, C.faint)}>Per lookup, measured on this repo.</At>
    </Scene>
  );
};

/* ---------- 5. one prompt, three routes ---------- */
const PROMPT = "fix the login its broken again and make sure it works this time";
const CARD = [
  ["Goal", "People can log in again"],
  ["Done when", "The login test passes"],
  ["Scope", "Auth only. Leave the UI alone"],
  ["Size", "L, because it touches auth"],
  ["Assume", "The last fix hid the real cause"],
];
const LANES = [
  { name: "scout", model: "Haiku", job: "Finds, reads, sums up", color: C.steel, y: 330 },
  { name: "builder", model: "Sonnet", job: "Edits from a plan, runs tests", color: C.amber, y: 525 },
  { name: "main thread", model: "your model", job: "Design, root cause, judgment", color: C.text, y: 720 },
];
const Route: React.FC = () => {
  const f = useCurrentFrame();
  const open = p(f, 26, 52, INOUT), go = p(f, 108, 138, INOUT);
  const CW = 1240, H = mix(open, 96, 540), CY = 600;
  const scale = mix(go, 1, 0.62), cx = mix(go, L + CW / 2, L + (CW * 0.62) / 2);
  const right = L + CW * 0.62, bend = 1050, lane = 1160;
  return (
    <Scene>
      <At y={110} at={6} style={big(84)}>One prompt.</At>
      <At x={770} y={110} at={126} style={big(84)}>Three routes.</At>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        {LANES.map((l, i) => {
          const y = l.y + 77, draw = p(f, 132 + i * 7, 164 + i * 7, INOUT);
          return draw > 0 && <path key={l.name} d={`M${right} ${CY} H${bend} V${y} H${lane}`} pathLength={1} fill="none" stroke={l.color} strokeWidth={3} strokeDasharray={`${draw} 2`} />;
        })}
      </svg>
      <div style={{ ...box, left: cx - CW / 2, top: CY - H / 2, width: CW, height: H, transform: `scale(${scale})`, opacity: p(f, 10, 26), overflow: "hidden" }}>
        <div style={{ ...code(28, open > 0.5 ? C.muted : C.text), height: 92, padding: "0 40px", display: "flex", alignItems: "center", background: C.raised, borderBottom: `${HAIR}px solid ${C.strong}` }}>{PROMPT}</div>
        <div style={{ padding: "28px 40px" }}>
          {CARD.map(([k, v], i) => (
            <Rise key={k} at={46 + i * 9} style={{ display: "flex", alignItems: "baseline", height: 78 }}>
              <span style={{ ...code(30, C.muted), width: 290 }}>{k}</span>
              <span style={{ ...small(44, C.text), fontWeight: 550 }}>{v}</span>
            </Rise>
          ))}
        </div>
      </div>
      {LANES.map((l, i) => (
        <Rise key={l.name} at={156 + i * 8} style={{ ...box, left: lane, top: l.y, width: L + W - lane, height: 154, padding: "26px 34px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ ...big(38), display: "flex", alignItems: "center", gap: 20 }}>
              <span style={{ width: 18, height: 18, boxSizing: "border-box", background: i < 2 ? l.color : undefined, border: `3px solid ${l.color}` }} />{l.name}
            </span>
            <span style={small(34, l.color)}>{l.model}</span>
          </div>
          <div style={{ ...small(32), marginTop: 8, paddingLeft: 38 }}>{l.job}</div>
        </Rise>
      ))}
      <At y={945} at={196} style={small(46, C.text)}>The cheapest model that can do it.</At>
    </Scene>
  );
};

/* ---------- 6. garbage collector ---------- */
const MONTHS = ["2026-06", "2026-07", "2026-08"];
const FINDS = [["Duplicate notes", "Listed"], ["Dead links", "Listed"], ["Your files", "Asks first"]];
const Clean: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Scene>
      <At y={110} at={6} style={big(84)}>It cleans up after itself.</At>
      <div style={{ position: "absolute", left: L, top: 262, ...code(40, C.muted), opacity: p(f, 14, 22) }}>
        {typed("/amanu-intelligence:gc", f, 18, 44)}<Caret size={38} solid={f < 46} />
      </div>
      {MONTHS.map((m, c) => {
        const x = L + c * 560, fold = p(f, 62 + c * 8, 92 + c * 8, INOUT);
        return (
          <React.Fragment key={m}>
            {[3, 7, 11, 14, 18, 22, 27].map((d, i) => (
              <div key={d} style={{ position: "absolute", left: x, top: 385 + i * 52 * (1 - fold), ...code(28, C.faint), opacity: p(f, 10 + i * 2, 30 + i * 2) * (1 - p(fold, 0.55, 1, Easing.linear)) }}>
                {`.sessions/${m}-${String(d).padStart(2, "0")}.md`}
              </div>
            ))}
            <At x={x} y={375} at={84 + c * 8} style={code(40, C.amber)}>{`${m}.md`}</At>
            <At x={x} y={440} at={90 + c * 8} style={small(36)}>One digest for the month</At>
            <Hair x={x} y={585} w={480} at={104 + c * 6} />
            <At x={x} y={610} at={108 + c * 6} style={small(42, C.text)}>{FINDS[c][0]}</At>
            <At x={x} y={668} at={112 + c * 6} style={small(38)}>{FINDS[c][1]}</At>
          </React.Fragment>
        );
      })}
      <At y={885} at={112} style={small(46, C.text)}>It only writes inside .amanu/</At>
    </Scene>
  );
};

/* ---------- 7. bundled skills ---------- */
const SKILLS = [
  "code-review", "coding-standards", "compress", "design-system", "frontend-a11y", "frontend-design-direction",
  "frontend-patterns", "goal", "plan", "ponytail", "ponytail-review", "preserve",
  "prompt-optimizer", "resume", "security-review", "seo", "tdd-workflow", "video-editing",
];
const Skills: React.FC = () => (
  <Scene>
    <At x={L - 14} y={150} at={0} style={{ ...big(440, C.amber), letterSpacing: "-0.06em" }}>18</At>
    <At y={690} at={8} style={big(66)}>{"skills\nincluded."}</At>
    {SKILLS.map((s, i) => {
      const x = i < 9 ? 900 : 1390, y = 210 + (i % 9) * 74;
      return <At key={s} x={x} y={y} at={8 + (i % 9) * 2 + (i < 9 ? 0 : 6)} style={code(30)}>{s}</At>;
    })}
  </Scene>
);

/* ---------- 8. alert to pull request ---------- */
const STEPS = [
  { name: "Alert", job: "Production error", color: C.danger, on: 14 },
  { name: "Worker", job: "Checks it, starts the job", color: C.steel, on: 74 },
  { name: "Agent", job: "Runs Claude, read-only", color: C.steel, on: 100 },
  { name: "Pull request", job: "Ready for review", color: C.amber, on: 126 },
];
const Night: React.FC = () => {
  const f = useCurrentFrame();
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
                <div style={{ ...big(36), display: "flex", alignItems: "center", gap: 16 }}><span style={{ width: 18, height: 18, background: on > 0.4 ? s.color : C.strong }} />{s.name}</div>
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
            <div style={big(54)}>Fix: TypeError: cart.total is undefined</div>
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
  const f = useCurrentFrame();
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
    <At y={495} at={14} style={{ ...code(46, C.muted), width: W, textAlign: "right" }}>1.0</At>
    <At y={760} at={30} style={big(100)}>Free.</At>
    <At x={530} y={760} at={48} style={big(100, C.amber)}>MIT licensed.</At>
    <At x={1370} y={760} at={114} style={big(100)}>Yours.</At>
  </Scene>
);

/* ---------- timeline (Sound.tsx and SOUND.md use the same film frames) ---------- */
const SCENES: [React.FC, number][] = [
  [ColdOpen, 195], [Title, 135], [State, 330], [Recall, 270], [Route, 285], [Clean, 195], [Skills, 105], [Night, 285], [Loop, 180], [End, 180],
];
const TOTAL = SCENES.reduce((n, [, d]) => n + d, 0);

const Film: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg }}>
    {SCENES.map(([S, d], i) => (
      <Sequence key={i} from={SCENES.slice(0, i).reduce((n, [, x]) => n + x, 0)} durationInFrames={d}><S /></Sequence>
    ))}
    <Sound />
  </AbsoluteFill>
);

export const Root: React.FC = () => <Composition id="Launch" component={Film} durationInFrames={TOTAL} fps={30} width={1920} height={1080} />;
