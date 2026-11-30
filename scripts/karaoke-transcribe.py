#!/usr/bin/env python3
"""Reads a karaoke song's sung line off the artist's own recordings.

For a Creative Commons song that ships a full mix and a free instrumental
(Josh Woodward's pages do), this finds the vocal by subtracting the
instrumental from the mix, then reports when each lyric line starts and the
melody string for src/game/karaokeBook/modern.ts. Run each step on a pair
downloaded into its own empty directory; the files are untrusted. Needs
numpy, librosa and soundfile (make a venv with `uv venv`, then
`uv pip install numpy librosa soundfile`):

  karaoke-transcribe.py stem <mix.mp3> <instrumental.mp3> <vocal.wav>
  karaoke-transcribe.py lines <vocal.wav> [threshold gap]  # phrase starts, s
  karaoke-transcribe.py notes <vocal.wav> <notes.json>     # pitched notes
  karaoke-transcribe.py melody <notes.json> t0 t1 tonic minor bpm [shift]
  karaoke-transcribe.py selftest                           # asserts for the octave fit

`lines` prints the start and end of each stretch of singing: match them to
the published lyric lines by counting syllables, and check the first stretch
against the instrumental by ear. `melody` snaps the notes between t0 and t1
(seconds) to the key (tonic as a pitch class, minor 0 or 1), drops octave
errors and notes closer than 0.3 s, and prints the tokens for `melody`, with
beat 0 on the first note; `shift` moves them whole octaves into MIDI 50-84.
It cannot hear the song: it needs the vocal stem to be clean (the mix and the
instrumental must be the same master; if the stem is noisy, try another song).
"""

import json
import sys

import librosa
import numpy as np
import soundfile as sf

SR = 22050
HOP = 512
NAMES = "C C# D D# E F F# G G# A A# B".split()


def stem(mix: str, inst: str, out: str) -> None:
    """Keeps what the mix has over the instrumental (spectral subtraction)."""
    f, _ = librosa.load(mix, sr=SR, mono=True)
    i, _ = librosa.load(inst, sr=SR, mono=True)
    n = min(len(f), len(i))
    mix_spec = librosa.stft(f[:n], n_fft=2048, hop_length=HOP)
    inst_spec = librosa.stft(i[:n], n_fft=2048, hop_length=HOP)
    gain = np.clip((np.abs(mix_spec) - np.abs(inst_spec)) / (np.abs(mix_spec) + 1e-9), 0, 1)
    sf.write(out, librosa.istft(gain**1.5 * mix_spec, hop_length=HOP, length=n), SR)


def lines(vocal: str, threshold: float = 0.02, gap: float = 0.5) -> None:
    """Prints each stretch of singing: where the voice stays above `threshold`
    (RMS), joined across silences shorter than `gap` seconds."""
    y, sr = sf.read(vocal)
    h = int(sr * 0.05)
    rms = np.sqrt(np.mean(y[: len(y) // h * h].reshape(-1, h) ** 2, axis=1))
    out, start, last = [], None, 0.0
    for k, loud in enumerate(rms > threshold):
        t = k * 0.05
        if loud:
            start = t if start is None else start
            last = t
        elif start is not None and t - last >= gap:
            out.append((start, last + 0.05))
            start = None
    if start is not None:
        out.append((start, last + 0.05))
    print("  ".join(f"{a:.2f}-{b:.2f}" for a, b in out))


def notes(vocal: str, out: str) -> None:
    """Tracks the pitch (pYIN) and cuts it into notes: (start, end, MIDI)."""
    y, _ = librosa.load(vocal, sr=SR, mono=True)
    f0, voiced, _ = librosa.pyin(
        y, fmin=librosa.note_to_hz("C2"), fmax=librosa.note_to_hz("C6"), sr=SR,
        frame_length=2048, hop_length=HOP,
    )
    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=HOP)[0]
    n = min(len(f0), len(rms))
    midi = np.where(voiced[:n] & (rms[:n] > 0.004),
                    librosa.hz_to_midi(np.nan_to_num(f0[:n], nan=1.0)), np.nan)
    dt = HOP / SR
    found, cur, start = [], [], 0
    def flush(end: int) -> None:
        if len(cur) >= 4:
            found.append((round(start * dt, 3), round(end * dt, 3), float(np.median(cur))))
        cur.clear()
    for k in range(n):
        m = midi[k]
        if np.isnan(m):
            flush(k)
        else:
            if cur and abs(m - np.median(cur[-8:])) > 0.9:
                flush(k)
            if not cur:
                start = k
            cur.append(m)
    flush(n)
    json.dump(found, open(out, "w"))


def fit_shift(pitches: list[int]) -> int:
    """The whole-octave shift that puts every pitch in MIDI 50-84.

    Prefers the one nearest the old rule (up an octave when the median is
    below 55); exits if the notes span more than the range allows.
    """
    want = 12 if np.median(pitches) < 55 else 0
    fits = [k * 12 for k in range(-5, 6)
            if min(pitches) + k * 12 >= 50 and max(pitches) + k * 12 <= 84]
    if not fits:
        sys.exit(f"notes span MIDI {min(pitches)}-{max(pitches)}: no octave shift fits 50-84")
    return min(fits, key=lambda f: abs(f - want))


def selftest() -> None:
    """Asserts for fit_shift: low notes lift into range, wide spans exit."""
    assert fit_shift([36, 40, 43]) == 24  # C2..G2 would print C3 at +12
    assert fit_shift([60, 64]) == 0
    assert fit_shift([50, 52]) == 12
    try:
        fit_shift([40, 90])
    except SystemExit:
        return
    raise AssertionError("a span wider than 50-84 should exit")


def melody(path: str, t0: float, t1: float, tonic: int, minor: int, bpm: float,
           shift: int | None = None) -> None:
    """Prints the melody tokens (quarter-beat grid) for notes in [t0, t1)."""
    scale = [0, 2, 3, 5, 7, 8, 10] if minor else [0, 2, 4, 5, 7, 9, 11]
    raw = [n for n in json.load(open(path)) if t0 <= n[0] < t1 and n[1] - n[0] >= 0.1]
    # nearest in-key pitch (a chromatic note moves to a neighbor in the scale)
    snapped = [[s, e, min((x for x in range(int(m) - 3, int(m) + 4) if (x - tonic) % 12 in scale),
                          key=lambda x: abs(x - m))]
               for s, e, m in raw]
    pitches = [n[2] for n in snapped]
    snapped = [n for i, n in enumerate(snapped)
               if abs(n[2] - float(np.median(pitches[max(0, i - 3): i + 4]))) <= 7]
    merged: list[list[float]] = []
    for s, e, m in snapped:
        if merged and merged[-1][2] == m and s - merged[-1][1] < 0.12:
            merged[-1][1] = e
        else:
            merged.append([s, e, m])
    kept: list[list[float]] = []
    for s, e, m in merged:
        if kept and s - kept[-1][0] < 0.3:
            if e - s > kept[-1][1] - kept[-1][0]:
                kept[-1] = [s, e, m]
            continue
        kept.append([s, e, m])
    if not kept:
        sys.exit("no usable notes in this interval")
    shift_in = [int(k[2]) for k in kept]
    if shift is None:
        shift = fit_shift(shift_in)
    base, span = kept[0][0], 60 / bpm
    tokens, pos = [], 0.0
    for i, (s, e, m) in enumerate(kept):
        b = max(pos, round((s - base) / span * 4) / 4)
        if b > pos:
            tokens.append(f"r/{b - pos:g}")
        nxt = round((kept[i + 1][0] - base) / span * 4) / 4 if i + 1 < len(kept) else b + 2
        dur = max(0.25, min(round((e - s) / span * 4) / 4, nxt - b if nxt > b else 0.25))
        pitch = int(m) + shift
        tokens.append(f"{NAMES[pitch % 12]}{pitch // 12 - 1}/{dur:g}")
        pos = b + dur
    print(f"offset (first note, s): {base:.2f}  notes: {len(kept)}")
    print(" ".join(tokens))


if __name__ == "__main__":
    step, args = sys.argv[1], sys.argv[2:]
    if step == "selftest":
        selftest()
    elif step == "stem":
        stem(*args)
    elif step == "lines":
        lines(args[0], *map(float, args[1:]))
    elif step == "notes":
        notes(*args)
    elif step == "melody":
        melody(args[0], float(args[1]), float(args[2]), int(args[3]), int(args[4]),
               float(args[5]), int(args[6]) if len(args) > 6 else None)
    else:
        sys.exit(__doc__)
