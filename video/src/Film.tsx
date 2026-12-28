import React from "react";
import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, Composition, Easing, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Sound } from "./Sound";
import martian from "../node_modules/@fontsource-variable/martian-mono/files/martian-mono-latin-standard-normal.woff2";
import schibsted from "../node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2";

loadFont({ family: "Martian", url: martian, format: "woff2", weight: "100 800", stretch: "75% 112.5%" });
loadFont({ family: "Schibsted", url: schibsted, format: "woff2", weight: "400 900" });

const C = { ink: "#e6e9f5", dim: "#9aa4c7", line: "#2a3566", card: "#121932", cyan: "#5eead4", violet: "#a78bfa", amber: "#fbbf24", red: "#fb7185" };
const mono: React.CSSProperties = { fontFamily: "Martian", fontStretch: "80%" };
const sans: React.CSSProperties = { fontFamily: "Schibsted" };
const GRADIENT = `linear-gradient(90deg, ${C.cyan}, ${C.violet} 50%, ${C.amber})`;
const PROMPT = "fix the login its broken again and make sure it works this time";

/* ---------- motion ---------- */
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const INOUT = Easing.bezier(0.65, 0, 0.35, 1);
/** Eased 0→1 progress between two frames. */
const p = (f: number, a: number, b: number, easing = OUT) =>
  interpolate(f, [a, b], [0, 1], { easing, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
const mix = (t: number, a: number, b: number) => a + (b - a) * t;

/** The one entrance every line uses: rise, focus, settle. `out` sends it away the same way. */
const Rise: React.FC<{ at: number; out?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ at, out, style, children }) => {
  const f = useCurrentFrame();
  const a = p(f, at, at + 24);
  const b = out === undefined ? 0 : p(f, out, out + 12, Easing.in(Easing.quad));
  const blur = (1 - a) * 12 + b * 8;
  return (
    <div style={{ ...style, opacity: a * (1 - b), transform: `translateY(${(1 - a) * 34 - b * 20}px)`, filter: blur > 0.05 ? `blur(${blur}px)` : undefined }}>
      {children}
    </div>
  );
};

/** Absolutely placed, centred row at a given top. */
const Row: React.FC<{ y: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ y, children, style }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: y, display: "flex", justifyContent: "center", gap: "0.55em", whiteSpace: "pre", ...style }}>{children}</div>
);

const big = (size: number, color = C.ink): React.CSSProperties => ({ ...mono, fontWeight: 650, fontSize: size, lineHeight: 1.15, letterSpacing: "-0.035em", color });
const small = (size: number, color = C.dim): React.CSSProperties => ({ ...sans, fontWeight: 450, fontSize: size, lineHeight: 1.3, color });

const Scene: React.FC<{ hold?: boolean; children: React.ReactNode }> = ({ hold, children }) => {
  const f = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  const out = hold ? 0 : p(f, d - 12, d - 1, Easing.in(Easing.quad));
  return <AbsoluteFill style={{ opacity: 1 - out, transform: `scale(${1 + out * 0.025})` }}>{children}</AbsoluteFill>;
};

const Caret: React.FC<{ size: number; solid?: boolean }> = ({ size, solid }) => {
  const f = useCurrentFrame();
  return <span style={{ display: "inline-block", width: size * 0.5, height: size * 1.05, marginLeft: size * 0.12, verticalAlign: "-0.16em", background: C.cyan, opacity: solid || f % 30 < 17 ? 1 : 0, boxShadow: `0 0 ${size * 0.6}px ${C.cyan}55` }} />;
};

const typed = (text: string, f: number, a: number, b: number) => text.slice(0, Math.round(interpolate(f, [a, b], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })));

const Wordmark: React.FC<{ size: number }> = ({ size }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ ...big(size), padding: "0.08em 0.05em", backgroundImage: `linear-gradient(90deg, ${C.cyan}, ${C.violet}, ${C.amber}, ${C.violet}, ${C.cyan})`, backgroundSize: "200% 100%", backgroundPosition: `${mix(p(f, 8, 105, INOUT), 75, 0)}% 0`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
      Amanu Intelligence
    </div>
  );
};

/* ---------- 1. cold open ---------- */
const ColdOpen: React.FC = () => {
  const f = useCurrentFrame();
  const up = p(f, 84, 112, INOUT);
  return (
    <Scene>
      <Row y={mix(up, 505, 300)} style={{ ...mono, fontSize: 44, color: C.ink, opacity: mix(up, 1, 0.45), gap: 0 }}>
        {typed(PROMPT, f, 24, 80)}
        <Caret size={44} solid={f > 24 && f < 84} />
      </Row>
      <Row y={470} style={big(88)}><Rise at={92}>You know what you meant.</Rise></Row>
      <Row y={600} style={big(88, C.dim)}><Rise at={124}>Your agent has to guess.</Rise></Row>
    </Scene>
  );
};

/* ---------- 2. reveal ---------- */
const Reveal: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Scene>
      <AbsoluteFill style={{ opacity: p(f, 18, 60), background: `radial-gradient(900px 340px at 50% 50%, ${C.violet}2e, transparent 70%)` }} />
      <AbsoluteFill style={{ transform: `scale(${mix(p(f, 0, 120, Easing.linear), 0.985, 1.02)})` }}>
        <Row y={335} style={small(46)}><Rise at={2}>Introducing</Rise></Row>
        <Row y={420}><Rise at={18}><Wordmark size={156} /></Rise></Row>
        <Row y={660} style={small(46, C.ink)}><Rise at={46}>New. Free. Built for Claude Code.</Rise></Row>
      </AbsoluteFill>
    </Scene>
  );
};

/* ---------- 3. task card, then route ---------- */
const CARD = [
  ["Goal", "People can log in again"],
  ["Done when", "The login test passes"],
  ["Scope", "Auth only. Leave the UI alone"],
  ["Size", "L, because it touches auth"],
  ["Assume", "The last fix hid the real cause"],
];
const LANES = [
  { name: "scout", model: "Haiku", job: "find, read, summarize", color: C.cyan, y: 330 },
  { name: "builder", model: "Sonnet", job: "edits from a plan, tests", color: C.violet, y: 520 },
  { name: "main thread", model: "your model", job: "design, root cause, judgment", color: C.amber, y: 710 },
];

const Route: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const open = p(f, 34, 62, INOUT);
  const go = p(f, 186, 220, INOUT);
  const W = 1040, H = mix(open, 96, 520), CY = 595;
  const scale = mix(go, 1, 0.64), cx = mix(go, 960, 450);
  const right = 450 + (W * 0.64) / 2;
  return (
    <Scene>
      <Row y={130} style={big(76)}>
        <Rise at={2} out={184}>A messy prompt in.</Rise>
        <Rise at={44} out={184}><span style={{ color: C.cyan }}>A clear plan out.</span></Rise>
      </Row>
      <Row y={130} style={big(76)}><Rise at={202}>The right model for every step.</Rise></Row>

      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        {LANES.map((l, i) => {
          const y = l.y + 75;
          const d = `M${right} ${CY} C ${right + 220} ${CY}, ${1190 - 220} ${y}, 1190 ${y}`;
          const draw = p(f, 212 + i * 8, 246 + i * 8, INOUT);
          const t = ((f - 256 - i * 9) % 42) / 42;
          return (
            <g key={l.name} fill="none" strokeLinecap="round">
              <path d={d} pathLength={1} stroke={l.color} strokeWidth={14} opacity={0.13} strokeDasharray={`${draw} 2`} visibility={draw ? "visible" : "hidden"} />
              <path d={d} pathLength={1} stroke={l.color} strokeWidth={3.5} strokeDasharray={`${draw} 2`} visibility={draw ? "visible" : "hidden"} />
              {f > 256 + i * 9 && <path d={d} pathLength={1} stroke="#fff" strokeWidth={7} strokeDasharray="0.05 2" strokeDashoffset={-t * 0.95} opacity={Math.sin(Math.PI * t)} />}
            </g>
          );
        })}
      </svg>

      <div style={{ position: "absolute", left: cx - W / 2, top: CY - H / 2, width: W, height: H, transform: `scale(${scale})`, opacity: p(f, 6, 24), overflow: "hidden", borderRadius: 26, background: C.card, border: `2px solid ${go > 0.5 ? C.violet : C.line}`, boxShadow: `0 40px 120px #0008, 0 0 90px ${C.violet}${go > 0.5 ? "33" : "14"}` }}>
        <div style={{ ...mono, height: 94, padding: "0 40px", display: "flex", alignItems: "center", fontSize: 24, color: open > 0.5 ? C.dim : C.ink, whiteSpace: "pre", borderBottom: `2px solid ${C.line}` }}>{PROMPT}</div>
        <div style={{ padding: "26px 40px" }}>
          {CARD.map(([k, v], i) => (
            <Rise key={k} at={58 + i * 15} style={{ display: "flex", alignItems: "baseline", height: 74 }}>
              <span style={{ ...mono, fontSize: 27, width: 240, color: C.cyan }}>{k}</span>
              <span style={{ ...sans, fontSize: 40, fontWeight: 550, color: C.ink }}>{v}</span>
            </Rise>
          ))}
        </div>
      </div>

      {LANES.map((l, i) => {
        const s = spring({ frame: f - 236 - i * 8, fps, config: { damping: 22, stiffness: 160 } });
        return (
          <div key={l.name} style={{ position: "absolute", left: 1190, top: l.y, width: 600, height: 150, boxSizing: "border-box", padding: "27px 36px", borderRadius: 20, background: C.card, border: `2px solid ${l.color}88`, boxShadow: `0 0 70px ${l.color}22, inset 6px 0 0 ${l.color}`, opacity: Math.min(1, s), transform: `translateX(${(1 - s) * 60}px)` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={big(42)}>{l.name}</span>
              <span style={{ ...small(32, l.color), fontWeight: 600 }}>{l.model}</span>
            </div>
            <div style={{ ...small(31), marginTop: 6 }}>{l.job}</div>
          </div>
        );
      })}

      <Row y={945} style={{ ...small(42, C.ink), fontWeight: 550, gap: 54 }}>
        <Rise at={270}>One turn to route.</Rise>
        <Rise at={286}>Three skills max.</Rise>
        <Rise at={302}>Cheapest capable model.</Rise>
      </Row>
    </Scene>
  );
};

/* ---------- 4. recall (question, paths and lines are recall's real answer on this repo) ---------- */
const ASK = "where do we claim the daily cap";
const HITS = [
  { kind: "code", at: "persistent/sentry-agent/worker.js:57", text: "export async function claim(kv, issueId, today, cap)", color: C.cyan },
  { kind: "code", at: "persistent/sentry-agent/worker.test.mjs:1", text: "production only, one run per issue, daily cap", color: C.cyan },
  { kind: "note", at: "persistent/sentry-agent/README.md:12", text: "Once per issue, production only, under a daily cap.", color: C.violet },
];
const Recall: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Scene>
      <Row y={92} style={small(42)}><Rise at={0}>Your agent asks recall first.</Rise></Row>
      <Rise at={4} style={{ position: "absolute", left: 310, top: 175, width: 1300, height: 108, borderRadius: 24, padding: 3, boxSizing: "border-box", background: GRADIENT, boxShadow: `0 0 90px ${C.cyan}22` }}>
        <div style={{ ...mono, height: "100%", borderRadius: 21, background: C.card, display: "flex", alignItems: "center", padding: "0 40px", fontSize: 42, color: C.ink, whiteSpace: "pre" }}>
          {typed(ASK, f, 14, 48)}<Caret size={42} solid={f < 50} />
        </div>
      </Rise>
      {HITS.map((h, i) => {
        const s = spring({ frame: f - 56 - i * 7, fps, config: { damping: 20, stiffness: 220 } });
        return (
          <div key={h.at} style={{ position: "absolute", left: 310, top: 315 + i * 146, width: 1300, height: 128, boxSizing: "border-box", padding: "20px 40px", borderRadius: 18, background: C.card, border: `2px solid ${C.line}`, boxShadow: `inset 6px 0 0 ${h.color}`, opacity: Math.min(1, s), transform: `translateY(${(1 - s) * 44}px)` }}>
            <div style={{ ...mono, fontSize: 32, fontWeight: 600, color: C.ink }}>
              <span style={{ color: h.color, display: "inline-block", width: 116 }}>{h.kind}</span>{h.at}
            </div>
            <div style={{ ...small(30), marginTop: 8, paddingLeft: 116 }}>{h.text}</div>
          </div>
        );
      })}
      <Row y={795} style={big(88)}><Rise at={88}>Find it without re-reading it.</Rise></Row>
      <Row y={930} style={small(40)}><Rise at={112}>Notes, sessions and code. About 50 ms on our own repo.</Rise></Row>
    </Scene>
  );
};

/* ---------- 5. the turn, then the night shift ---------- */
const Turn: React.FC = () => (
  <Scene>
    <Row y={470} style={big(118)}><Rise at={4} out={50}>That’s development.</Rise></Row>
    <Row y={470} style={big(118)}><Rise at={62}>Now, maintenance.</Rise></Row>
  </Scene>
);

const STEPS = [
  { name: "Alert", job: "production error", color: C.red, on: 14 },
  { name: "Worker", job: "checks it, starts the job", color: C.cyan, on: 92 },
  { name: "Agent", job: "runs Claude, read-only", color: C.violet, on: 130 },
  { name: "Pull request", job: "ready for review", color: C.amber, on: 168 },
];
const Night: React.FC = () => {
  const f = useCurrentFrame();
  const NW = 395, GAP = 60, X0 = 80, Y = 470, NH = 190;
  const grow = p(f, 208, 238, INOUT);
  const fade = 1 - p(f, 200, 216, INOUT);
  const x4 = X0 + 3 * (NW + GAP);
  return (
    <Scene>
      <Row y={190} style={big(76)}>
        <Rise at={4} out={136}>An error hits production.</Rise>
        <Rise at={40} out={136}><span style={{ color: C.dim }}>You’re asleep.</span></Rise>
      </Row>
      <Row y={190} style={big(76)}><Rise at={152}>You wake up to a pull request.</Rise></Row>

      {STEPS.map((s, i) => {
        const x = X0 + i * (NW + GAP);
        const on = p(f, s.on, s.on + 14);
        const pulse = i === 0 ? 0.5 + 0.5 * Math.sin((f - 14) / 4.5) : 0;
        const travel = i < 3 ? p(f, STEPS[i + 1].on - 22, STEPS[i + 1].on, INOUT) : 0;
        return (
          <React.Fragment key={s.name}>
            {i < 3 && (
              <div style={{ position: "absolute", left: x + NW, top: Y + NH / 2 - 2, width: GAP, height: 4, background: C.line, opacity: fade * p(f, 10, 30) }}>
                <div style={{ width: `${travel * 100}%`, height: "100%", background: STEPS[i + 1].color, boxShadow: `0 0 24px 4px ${STEPS[i + 1].color}` }} />
              </div>
            )}
            {(i < 3 || grow === 0) && (
              <div style={{ position: "absolute", left: x, top: Y, width: NW, height: NH, boxSizing: "border-box", padding: "46px 32px", borderRadius: 22, background: C.card, border: `2px solid ${on > 0.4 ? s.color : C.line}`, boxShadow: `0 0 ${50 + pulse * 60}px ${s.color}${on > 0.4 ? "44" : "00"}`, opacity: p(f, 6 + i * 4, 26 + i * 4) * mix(on, 0.45, 1) * (i < 3 ? fade : 1) }}>
                <div style={{ ...big(40), display: "flex", alignItems: "center", gap: 16 }}>
                  <span style={{ width: 16, height: 16, borderRadius: 8, background: on > 0.4 ? s.color : C.line }} />{s.name}
                </div>
                <div style={{ ...small(28), marginTop: 12, whiteSpace: "nowrap" }}>{s.job}</div>
              </div>
            )}
          </React.Fragment>
        );
      })}
      <Row y={730} style={{ ...mono, fontSize: 34, color: C.red }}><Rise at={22} out={194}>TypeError: cart.total is undefined</Rise></Row>

      {grow > 0 && (
        <div style={{ position: "absolute", left: mix(grow, x4, 310), top: mix(grow, Y, 400), width: mix(grow, NW, 1300), height: mix(grow, NH, 280), boxSizing: "border-box", borderRadius: 26, background: C.card, border: `2px solid ${C.amber}`, boxShadow: `0 50px 140px #000a, 0 0 120px ${C.amber}2e`, overflow: "hidden" }}>
          <div style={{ ...big(40), position: "absolute", left: 32, top: 46, display: "flex", alignItems: "center", gap: 16, opacity: 1 - p(f, 209, 219, Easing.linear) }}>
            <span style={{ width: 16, height: 16, borderRadius: 8, background: C.amber }} />Pull request
          </div>
          <div style={{ position: "absolute", left: 56, top: 54, width: 1190, opacity: p(f, 220, 238) }}>
            <div style={{ ...big(48), whiteSpace: "pre" }}>Fix: TypeError: cart.total is undefined</div>
            <div style={{ display: "flex", alignItems: "center", gap: 26, marginTop: 40, ...small(34) }}>
              <span style={{ padding: "8px 28px", borderRadius: 40, background: C.cyan, color: "#0b1020", fontWeight: 700 }}>Open</span>
              Waiting for your review
            </div>
          </div>
        </div>
      )}
      <Row y={790} style={{ ...big(66), gap: 60 }}>
        <Rise at={228}>Never merges.</Rise>
        <Rise at={242}>Never deploys.</Rise>
        <Rise at={256}><span style={{ color: C.amber }}>You review.</span></Rise>
      </Row>
    </Scene>
  );
};

/* ---------- 6. one loop ---------- */
const LOOP = "M960 400 C 1110 170, 1440 170, 1440 400 S 1110 630, 960 400 C 810 170, 480 170, 480 400 S 810 630, 960 400";
const Loop: React.FC = () => {
  const f = useCurrentFrame();
  const draw = p(f, 6, 70, INOUT);
  const flash = p(f, 66, 74) * (1 - p(f, 74, 110));
  const run = (f - 74) / 90;
  return (
    <Scene>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        <defs>
          <linearGradient id="g" gradientUnits="userSpaceOnUse" x1={480} x2={1440} y1={0} y2={0}>
            <stop offset="0" stopColor={C.cyan} /><stop offset="0.5" stopColor={C.violet} /><stop offset="1" stopColor={C.amber} />
          </linearGradient>
        </defs>
        <g fill="none" stroke="url(#g)" strokeLinecap="round">
          <path d={LOOP} pathLength={1} strokeWidth={44} opacity={0.1 + flash * 0.25} strokeDasharray={`${draw} 2`} />
          <path d={LOOP} pathLength={1} strokeWidth={10 + flash * 5} strokeDasharray={`${draw} 2`} />
          {f > 74 && [0, 0.5].map((o) => (
            <path key={o} d={LOOP} pathLength={1} stroke="#fff" strokeWidth={8} opacity={0.9 * p(f, 74, 90)} strokeDasharray="0.03 0.97" strokeDashoffset={-(run + o)} />
          ))}
        </g>
      </svg>
      <Rise at={44} style={{ position: "absolute", left: 480, width: 400, top: 374, textAlign: "center", ...small(36, C.cyan), fontWeight: 600 }}>route, recall, build</Rise>
      <Rise at={24} style={{ position: "absolute", left: 1040, width: 400, top: 374, textAlign: "center", ...small(36, C.amber), fontWeight: 600 }}>alert, fix, review</Rise>
      <Row y={690} style={big(80, C.dim)}><Rise at={12}>Development and maintenance.</Rise></Row>
      <Row y={800} style={big(132)}><Rise at={72}>One loop.</Rise></Row>
    </Scene>
  );
};

/* ---------- 7. console, real captures ---------- */
const Console: React.FC = () => {
  const f = useCurrentFrame();
  const t = p(f, 4, 64);
  const shots = [["recall-empty.png", 0], ["recall.png", 62], ["stack.png", 142]] as const;
  return (
    <Scene>
      <Row y={62} style={big(66)}><Rise at={0}>Meet the console.</Rise></Row>
      <div style={{ position: "absolute", left: 296, top: 182, width: 1328, height: 747, opacity: p(f, 6, 30), transform: `perspective(2200px) translateY(${(1 - t) * 190}px) rotateX(${(1 - t) * 38}deg) scale(${mix(t, 0.86, 1) + f * 0.00006})`, borderRadius: 22, overflow: "hidden", border: `2px solid ${C.line}`, boxSizing: "border-box", boxShadow: `0 60px 160px #000c, 0 0 140px ${C.violet}30` }}>
        {shots.map(([src, at]) => (
          <Img key={src} src={staticFile(src)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: at ? p(f, at, at + 14, INOUT) : 1 }} />
        ))}
      </div>
      <Row y={972} style={{ ...small(42, C.ink), fontWeight: 550, gap: 28 }}>
        <Rise at={74}>Runs on your machine.</Rise>
        <Rise at={96}>Sends nothing anywhere.</Rise>
      </Row>
    </Scene>
  );
};

/* ---------- 8. audit ---------- */
const Audit: React.FC = () => (
  <Scene>
    <Row y={430} style={big(76, C.dim)}><Rise at={2}>The audit reads how you use Claude Code.</Rise></Row>
    <Row y={550} style={big(76)}><Rise at={28}>Then shows which settings <span style={{ color: C.amber }}>waste tokens.</span></Rise></Row>
  </Scene>
);

/* ---------- 9. one command ---------- */
const Command: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Scene>
      <Row y={225} style={small(52)}><Rise at={0}>One command.</Rise></Row>
      <Row y={400} style={{ ...big(172), gap: 0 }}>
        <span style={{ color: C.cyan }}>$ </span>{typed("bash setup.sh", f, 10, 36)}<Caret size={150} solid={f < 38} />
      </Row>
      <Row y={735} style={{ ...big(72), gap: 60 }}>
        <Rise at={44}>Free.</Rise><Rise at={54}>MIT.</Rise><Rise at={64}><span style={{ color: C.cyan }}>Yours.</span></Rise>
      </Row>
    </Scene>
  );
};

/* ---------- 10. end card ---------- */
const End: React.FC = () => (
  <Scene hold>
    <Row y={335}><Rise at={0}><Wordmark size={140} /></Rise></Row>
    <Row y={560} style={{ ...mono, fontSize: 42, color: C.ink }}><Rise at={14}>github.com/Amanuel2x/amanu-intelligence</Rise></Row>
    <Row y={675} style={small(44)}><Rise at={28}>Star it if you ship something cool.</Rise></Row>
  </Scene>
);

/* ---------- timeline ---------- */
const SCENES: [React.FC, number][] = [
  [ColdOpen, 195], [Reveal, 120], [Route, 375], [Recall, 210], [Turn, 120], [Night, 330], [Loop, 180], [Console, 225], [Audit, 105], [Command, 120], [End, 120],
];
const TOTAL = SCENES.reduce((n, [, d]) => n + d, 0);
const startOf = (S: React.FC) => SCENES.slice(0, SCENES.findIndex(([x]) => x === S)).reduce((n, [, d]) => n + d, 0);

/** One sky behind the whole film. Night falls on "Now, maintenance." and lifts as the loop closes. */
const Sky: React.FC = () => {
  const f = useCurrentFrame();
  const night = p(f, startOf(Turn) + 44, startOf(Turn) + 115, INOUT) * (1 - p(f, startOf(Loop) + 20, startOf(Loop) + 90, INOUT));
  const dawn = p(f, startOf(ColdOpen) + 80, startOf(Reveal) + 40, INOUT);
  return (
    <AbsoluteFill style={{ background: "#05070f" }}>
      <AbsoluteFill style={{ opacity: dawn * (1 - night), background: "linear-gradient(135deg, #0b1020, #131a35)" }} />
      <AbsoluteFill style={{ opacity: dawn * (1 - night * 0.75), transform: `translateY(${night * 260}px)`, background: `radial-gradient(1300px 420px at 50% 108%, ${C.violet}30, ${C.violet}14 32%, ${C.violet}06 52%, transparent 72%)` }} />
      <svg width={1920} height={1080} style={{ position: "absolute", opacity: night }}>
        {Array.from({ length: 110 }, (_, i) => {
          const r = (k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
          return <circle key={i} cx={r(1) * 1920} cy={r(2) * 1080 - night * 20} r={0.8 + r(3) * 1.5} fill={C.ink} opacity={0.2 + 0.4 * r(4) + 0.2 * Math.sin(f / 22 + i)} />;
        })}
      </svg>
    </AbsoluteFill>
  );
};

const Film: React.FC = () => (
  <AbsoluteFill>
    <Sky />
    {SCENES.map(([S, d], i) => (
      <Sequence key={i} from={startOf(S)} durationInFrames={d}><S /></Sequence>
    ))}
    {/* fixed grain: hides banding in the dark gradients and costs almost no bitrate */}
    <AbsoluteFill style={{ backgroundImage: `url(${staticFile("grain.png")})`, opacity: 0.035, mixBlendMode: "overlay" }} />
    <Sound />
  </AbsoluteFill>
);

export const Root: React.FC = () => <Composition id="Launch" component={Film} durationInFrames={TOTAL} fps={30} width={1920} height={1080} />;
