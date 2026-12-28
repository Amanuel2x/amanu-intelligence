import React from "react";
import { Audio, Sequence, interpolate, staticFile } from "remotion";
import peaks from "../public/sfx/peaks.json";

/* Every frame below is a film frame (30 fps). The cue sheet with the reasons is ../SOUND.md. */
const END = 2100;
const env = (f: number, at: number[], to: number[]) => interpolate(f, at, to, { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

/** Voice lines: file and the frame its matching copy appears. */
const VOICE: [string, number][] = [
  ["1-introducing", 198], ["2-route", 585], ["3-recall", 778], ["4-turn", 904], ["5-pull-request", 1172], ["6-loop", 1362], ["7-yours", 1901],
];
/** Where somebody is actually speaking (the pause inside lines 4 and 6 stays open for the picture). */
const SPOKEN = [[198, 270], [585, 623], [778, 833], [904, 941], [962, 999], [1172, 1228], [1362, 1415], [1433, 1457], [1901, 1967]];
/** Busy picture moments: only the beds step back. */
const DENSE = [[527, 577], [744, 768]];

const dip = (f: number, spans: number[][], low: number) =>
  Math.min(1, ...spans.map(([a, b]) => env(f, [a - 6, a, b, b + 6], [1, low, low, 1])));
const master = (f: number) => env(f, [0, 15, END - 45, END - 1], [0, 1, 1, 0]);
const underVoice = (f: number) => dip(f, SPOKEN, 0.42); // -7.5 dB

/** Beds: file, start frame, level over film frames. */
const BEDS: [string, number, (f: number) => number][] = [
  ["air.m4a", 0, (f) => env(f, [150, 213, 944, 1010, 1350, 1424], [0.6, 0.16, 0.16, 0.35, 0.35, 0.16])],
  ["day.m4a", 213, (f) => env(f, [213, 930, 1010], [0.6, 0.6, 0])],
  ["night.m4a", 944, (f) => env(f, [944, 1000, 1350, 1424], [0, 0.24, 0.24, 0])],
  ["loop.m4a", 1424, () => 0.6],
];

/** Effects: file, frame, gain. The loudest moment lands on the frame; typing starts on it instead. */
const CUES: [string, number, number][] = [
  ["type-prompt.wav", 24, 0.3],
  ["whoosh-a.wav", 98, 0.16],
  ["rise.m4a", 188, 0.3],
  ["whoosh-b.wav", 363, 0.24],
  ["tick.wav", 377, 0.4], ["tick.wav", 392, 0.4], ["tick.wav", 407, 0.4], ["tick.wav", 422, 0.4], ["tick.wav", 437, 0.4],
  ["whoosh-c.wav", 518, 0.24],
  ["signal.wav", 544, 0.2], ["signal.wav", 552, 0.2], ["signal.wav", 560, 0.2],
  ["note-d.wav", 555, 0.2], ["note-fs.wav", 563, 0.2], ["note-a.wav", 571, 0.2],
  ["whoosh-a.wav", 690, 0.2],
  ["type-ask.wav", 704, 0.3],
  ["snap.wav", 749, 0.32], ["snap.wav", 756, 0.32], ["snap.wav", 763, 0.32],
  ["nightfall.m4a", 952, 0.4],
  ["alert.wav", 1034, 0.36], ["alert.wav", 1062, 0.2],
  ["note-low.wav", 1112, 0.22], ["note-d.wav", 1150, 0.22],
  ["bloom.m4a", 1243, 0.45],
  ["swell.m4a", 1422, 0.32], ["close.m4a", 1424, 0.5],
  ["whoosh-b.wav", 1540, 0.26],
  ["click.wav", 1599, 0.36], ["click.wav", 1679, 0.36],
  ["type-command.wav", 1870, 0.36],
  ["hit.wav", 1896, 0.55],
  ["end.m4a", 1984, 0.45],
];

const startOf = (file: string, frame: number) =>
  file.startsWith("type-") ? frame : Math.round(frame - peaks[file.split(".")[0] as keyof typeof peaks] * 30);

export const Sound: React.FC = () => (
  <>
    {BEDS.map(([file, from, level]) => (
      <Sequence key={file} from={from}>
        <Audio src={staticFile(`sfx/${file}`)} volume={(f) => level(from + f) * dip(from + f, DENSE, 0.75) * underVoice(from + f) * master(from + f)} />
      </Sequence>
    ))}
    {CUES.map(([file, frame, gain]) => {
      const from = startOf(file, frame);
      return (
        <Sequence key={`${file}${frame}`} from={from}>
          <Audio src={staticFile(`sfx/${file}`)} volume={(f) => gain * underVoice(from + f) * master(from + f)} />
        </Sequence>
      );
    })}
    {VOICE.map(([file, from]) => (
      <Sequence key={file} from={from}><Audio src={staticFile(`vo/${file}.wav`)} volume={1} /></Sequence>
    ))}
  </>
);
