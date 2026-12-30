import React from "react";
import { Audio, Sequence, interpolate, staticFile } from "remotion";
import { STEP } from "./beat";
import peaks from "../public/sfx/peaks.json";

/* Every frame below is a film beat, 30 a second. The film draws STEP frames to a beat. The cue sheet with the reasons is ../SOUND.md. */
const END = 2160;
const env = (f: number, at: number[], to: number[]) => interpolate(f, at, to, { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

/** Voice lines: file and the frame its matching copy appears. */
const VOICE: [string, number][] = [
  ["1-over", 68], ["2-title", 205], ["3-knows", 340], ["4-ask", 576], ["5-swe", 850], ["6-wins", 1103], ["7-routes", 1313], ["8-loop", 1812], ["9-yours", 2010],
];
/** Where somebody is actually speaking (the pauses between phrases stay open for the picture). */
const SPOKEN = [[68, 139], [153, 188], [205, 253], [262, 326], [340, 414], [442, 487], [576, 594], [603, 621], [850, 920], [992, 1054], [1103, 1123], [1143, 1160], [1183, 1197], [1313, 1358], [1405, 1434], [1812, 1865], [1887, 1913], [2010, 2078]];
/** Busy picture moments: only the beds step back. */
const DENSE = [[1410, 1450], [640, 668]];

const dip = (f: number, spans: number[][], low: number) =>
  Math.min(1, ...spans.map(([a, b]) => env(f, [a - 6, a, b, b + 6], [1, low, low, 1])));
const master = (f: number) => env(f, [0, 15, END - 45, END - 1], [0, 1, 1, 0]);
const underVoice = (f: number) => dip(f, SPOKEN, 0.42); // -7.5 dB

/** Beds: file, start frame, level over film frames, seconds skipped at the head of the file. */
const BEDS: [string, number, (f: number) => number, number?][] = [
  ["air.m4a", 0, (f) => env(f, [140, 213, 1505, 1560, 1810, 1887], [0.6, 0.16, 0.16, 0.35, 0.35, 0.16])],
  ["day.m4a", 213, (f) => env(f, [213, 1470, 1530], [0.6, 0.6, 0])],
  ["night.m4a", 1500, (f) => env(f, [1500, 1550, 1810, 1887], [0, 0.24, 0.24, 0])],
  // five bars in, so the bed's last downbeat falls on the end card and rings out under it
  ["loop.m4a", 1887, () => 0.6, 15.44],
];

/** Effects: file, frame, gain. The loudest moment lands on the frame; typing starts on it instead. */
const CUES: [string, number, number][] = [
  ["snap.wav", 9, 0.26], ["snap.wav", 25, 0.26], ["snap.wav", 38, 0.26], ["snap.wav", 48, 0.26], ["snap.wav", 56, 0.3],
  ["rise.m4a", 188, 0.3],
  ["hit.wav", 259, 0.5],
  ["tick.wav", 346, 0.36], ["tick.wav", 360, 0.36], ["tick.wav", 374, 0.36], ["tick.wav", 388, 0.36],
  ["whoosh-b.wav", 414, 0.22],
  ["note-low.wav", 438, 0.22], ["note-d.wav", 446, 0.2], ["note-a.wav", 454, 0.18],
  ["type-ask.wav", 598, 0.28],
  ["snap.wav", 645, 0.3], ["snap.wav", 653, 0.3], ["snap.wav", 661, 0.3],
  ["whoosh-c.wav", 722, 0.24], ["whoosh-a.wav", 748, 0.2], ["hit.wav", 782, 0.45], ["note-a.wav", 790, 0.2],
  ["whoosh-b.wav", 850, 0.2],
  ...Array.from({ length: 10 }, (_, i): [string, number, number] => ["tick.wav", 876 + Math.round(i * 6.75), 0.3]),
  ["note-low.wav", 946, 0.2], ["note-d.wav", 952, 0.22], ["signal.wav", 968, 0.2],
  ["note-d.wav", 1104, 0.22], ["note-fs.wav", 1144, 0.22], ["note-a.wav", 1184, 0.22],
  ["whoosh-b.wav", 1330, 0.24],
  ["tick.wav", 1343, 0.36], ["tick.wav", 1350, 0.36], ["tick.wav", 1357, 0.36], ["tick.wav", 1364, 0.36], ["tick.wav", 1371, 0.36],
  ["whoosh-c.wav", 1396, 0.22],
  ["signal.wav", 1418, 0.2], ["signal.wav", 1424, 0.2], ["signal.wav", 1430, 0.2],
  ["note-d.wav", 1433, 0.2], ["note-fs.wav", 1440, 0.2], ["note-a.wav", 1447, 0.2],
  ["nightfall.m4a", 1510, 0.4],
  ["alert.wav", 1533, 0.36], ["alert.wav", 1561, 0.2],
  ["note-low.wav", 1592, 0.22], ["note-d.wav", 1618, 0.22],
  ["bloom.m4a", 1690, 0.45],
  ["swell.m4a", 1885, 0.32], ["close.m4a", 1887, 0.5],
  ["end.m4a", 1984, 0.45],
];

const startOf = (file: string, frame: number) =>
  file.startsWith("type-") ? frame : Math.round(frame - peaks[file.split(".")[0] as keyof typeof peaks] * 30);

export const Sound: React.FC = () => (
  <>
    {BEDS.map(([file, from, level, skip = 0]) => (
      <Sequence key={file} from={from * STEP}>
        <Audio src={staticFile(`sfx/${file}`)} trimBefore={Math.round(skip * 30 * STEP)} volume={(n) => { const f = from + n / STEP; return level(f) * dip(f, DENSE, 0.75) * underVoice(f) * master(f); }} />
      </Sequence>
    ))}
    {CUES.map(([file, frame, gain]) => {
      const from = startOf(file, frame);
      return (
        <Sequence key={`${file}${frame}`} from={from * STEP}>
          <Audio src={staticFile(`sfx/${file}`)} volume={(n) => gain * underVoice(from + n / STEP) * master(from + n / STEP)} />
        </Sequence>
      );
    })}
    {VOICE.map(([file, from]) => (
      <Sequence key={file} from={from * STEP}><Audio src={staticFile(`vo/${file}.wav`)} volume={1} /></Sequence>
    ))}
  </>
);
