import React from "react";
import { Audio, Sequence, interpolate, staticFile } from "remotion";
import peaks from "../public/sfx/peaks.json";

/* Every frame below is a film frame (30 fps). The cue sheet with the reasons is ../SOUND.md. */
const END = 2160;
const env = (f: number, at: number[], to: number[]) => interpolate(f, at, to, { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

/** Voice lines: file and the frame its matching copy appears. */
const VOICE: [string, number][] = [
  ["1-over", 68], ["2-title", 205], ["3-knows", 338], ["4-ask", 666], ["5-routes", 938], ["6-cleans", 1223], ["7-loop", 1812], ["8-yours", 2010],
];
/** Where somebody is actually speaking (the pauses inside lines 2, 4, 5 and 7 stay open for the picture). */
const SPOKEN = [[68, 147], [205, 252], [262, 297], [338, 399], [666, 686], [693, 723], [938, 970], [1058, 1090], [1223, 1280], [1812, 1873], [1887, 1915], [2010, 2118]];
/** Busy picture moments: only the beds step back. */
const DENSE = [[1062, 1110], [735, 762]];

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
  ["type-prompt.wav", 10, 0.26], ["type-ask.wav", 64, 0.2],
  ["rise.m4a", 188, 0.3],
  ["hit.wav", 259, 0.5],
  ["whoosh-b.wav", 350, 0.22],
  ["tick.wav", 374, 0.36], ["tick.wav", 383, 0.36], ["tick.wav", 392, 0.36], ["tick.wav", 401, 0.36], ["tick.wav", 410, 0.36],
  ["type-command.wav", 504, 0.34],
  ["signal.wav", 540, 0.2], ["note-d.wav", 548, 0.22], ["note-a.wav", 564, 0.18],
  ["type-ask.wav", 688, 0.28],
  ["snap.wav", 735, 0.3], ["snap.wav", 743, 0.3], ["snap.wav", 751, 0.3],
  ["whoosh-c.wav", 798, 0.24], ["hit.wav", 806, 0.5], ["note-low.wav", 850, 0.2],
  ["whoosh-b.wav", 968, 0.24],
  ["tick.wav", 980, 0.36], ["tick.wav", 989, 0.36], ["tick.wav", 998, 0.36], ["tick.wav", 1007, 0.36], ["tick.wav", 1016, 0.36],
  ["whoosh-c.wav", 1053, 0.22],
  ["signal.wav", 1078, 0.2], ["signal.wav", 1085, 0.2], ["signal.wav", 1092, 0.2],
  ["note-d.wav", 1090, 0.2], ["note-fs.wav", 1098, 0.2], ["note-a.wav", 1106, 0.2],
  ["type-command.wav", 1233, 0.32],
  ["whoosh-a.wav", 1291, 0.2], ["snap.wav", 1303, 0.26], ["snap.wav", 1311, 0.26], ["snap.wav", 1319, 0.26],
  ["click.wav", 1414, 0.36],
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
      <Sequence key={file} from={from}>
        <Audio src={staticFile(`sfx/${file}`)} trimBefore={Math.round(skip * 30)} volume={(f) => level(from + f) * dip(from + f, DENSE, 0.75) * underVoice(from + f) * master(from + f)} />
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
