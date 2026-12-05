# Walkthrough video pipeline

Builds the portal walkthrough videos from the scene manifests in `scenes/<video>.json` (format: [MANIFEST.md](MANIFEST.md)).
This folder is its own package. Nothing here is part of the app build.

```
scenes/<video>.json ─► tts.mjs ─► slides.mjs / capture.mjs ─► assemble.mjs ─► verify.mjs
                        audio       slide clips / app footage    mp4 vtt jpg json   checks + contact sheet
```

## Setup

You need Node 20 or later, and FFmpeg and FFprobe 6 or later on `PATH`. The FFmpeg build must include libx264, libfreetype and the xfade and loudnorm filters. The gyan.dev "full" build has all of them.

```sh
cd scripts/video
npm install
```

If `ffprobe` on `PATH` is a stale link (for example a WinGet shim left over from an uninstalled version), the scripts skip it and use the next working one. To choose binaries yourself, set `FFMPEG` and `FFPROBE` to full paths.

## Regenerate

All commands run from `scripts/video`.

| Goal | Command |
| --- | --- |
| Everything, all videos | `node run.mjs` |
| One video | `node run.mjs --video customer` |
| One scene, after editing its narration or steps | `node run.mjs --video customer --scene C04` |
| Rebuild ignoring caches | `node run.mjs --video customer --force` |
| Timing preview before clips exist | `node run.mjs --video customer --draft` |
| Smaller file / higher quality | `node run.mjs --video customer --crf 27` (higher number means smaller file) |

`run.mjs` runs the steps in order and stops at the first failure. `slides.mjs` and `capture.mjs` run only if they exist; a missing script is skipped with a warning. With `--draft`, a slides or capture failure only produces a warning. Use `--skip slides,capture,verify` to leave steps out.

Each step can also run by itself:

```sh
node tts.mjs      [--video x[,y]] [--scene id[,id]] [--force] [--provider edge|cartesia]
node slides.mjs   [--video x] [--scene id] [--force]
node capture.mjs  [--video x] [--scene id] [--force] [--rehearse] [--base https://…] [--headed]
node assemble.mjs [--video x] [--width 1280 --height 720] [--crf 25] [--draft] [--force] [--scene id]
node verify.mjs   [--video x] [--width 1280 --height 720]
```

- Without `--video`, every manifest runs except files whose names start with `_`. Those files, such as `_sample.json`, are pipeline tests and run only when named.
- `tts.mjs --scene` regenerates only those scenes. There is one exception: if other scenes of the same video were voiced by the other provider, the whole video is regenerated so that it uses a single voice.
- `assemble.mjs --scene` forces those segments to rebuild. Other segments are reused when their inputs are unchanged: the clip's size and mtime, the audio hash, the frame size, the CRF and the lower third. The final join always runs.

## Narration providers and environment

| Variable | Purpose |
| --- | --- |
| `CARTESIA_API_KEY` | When set, narration uses Cartesia (`/tts/bytes`, MP3, at most 2 requests at once, retries with backoff on 429, 5xx and network errors). |
| `CARTESIA_VOICE_ID` | Required with the key. Every scene uses this one voice. |
| `CARTESIA_MODEL` | Optional. Default `sonic-2`. Set it to the current Sonic model id to switch. |
| `CARTESIA_VERSION` | Optional `Cartesia-Version` header. Default `2025-04-16`. |
| `VIDEO_TTS_PROVIDER` | Optional `edge` or `cartesia`. Overrides the automatic choice (same as `--provider`). |
| `FFMPEG`, `FFPROBE` | Optional full paths to the binaries. |
| `VIDEO_SCENES_DIR` | Optional. Reads manifests from another folder; used for pipeline self-tests. |

Without a Cartesia key, narration uses Microsoft Edge TTS through `msedge-tts`. It uses the manifest's `voice` (default `en-US-AndrewMultilingualNeural`) and `rate` (default `-4%`), one request at a time with a 2.5 s gap (`EDGE_TTS_CONCURRENCY`, `EDGE_TTS_GAP_MS`) and the same retry. The Edge service drops streams under parallel load and throttles bursts for 10 to 20 minutes, so keep it slow. The library detects a dropped stream and the request is retried, so truncated audio is never kept. Apostrophes are sent as `&#39;`, because a raw or `&apos;` apostrophe breaks the stream when word boundaries are on.

**Never commit keys.** Put them in your shell or in a git-ignored `.env.local`. They are never written to the cache or the logs.

Spoken text is lightly normalised; captions keep the original wording. For example, `₹2.84 L` is spoken as "2.84 lakh rupees", `₹12,500` as "12,500 rupees", and `CLM-104201` as "C L M, 1 0 4, 2 0 1". The normaliser lives in `forSpeech()` in `tts.mjs`.

The audio cache key is sha256 of provider, voice, rate and spoken text. Changing any of them regenerates the clip, which also means one video never mixes two providers.

## Outputs

Paths are relative to the repo root. `.video-cache/` is ignored by git.

| Path | What |
| --- | --- |
| `.video-cache/audio/<video>/<id>.mp3` + `.json` | Narration and its metadata: `hash`, `duration` (from ffprobe), `voice`, `provider`, `timing`, `sentences`, `words` |
| `.video-cache/slides/<video>/<id>.webm` | Slide clips (`slides.mjs`) |
| `.video-cache/footage/<video>/<id>.webm` | App footage (`capture.mjs`) |
| `.video-cache/segments/<video>/<id>.mp4` + `.json` | Normalised scene segments: 30 fps, yuv420p, lossless ALAC audio, with a sidecar of input fingerprints |
| `.video-cache/verify/<video>-contact.jpg` | One labelled frame from the middle of every scene |
| `public/video/<video>.mp4` | H.264 High, CRF 25, preset slow, tune animation, AAC 112 kb/s 48 kHz, -16 LUFS, `+faststart` |
| `public/video/<video>.vtt` | WebVTT captions: cues of at most 84 characters on at most 2 lines |
| `public/video/<video>.jpg` | Poster: the middle of the first app scene, or the last second of the title slide |
| `public/video/<video>.json` | Player data: chapters and tabs with start times on the final timeline, and the duration from ffprobe |

### Timing

- A scene lasts `max(audio + 0.6 s, minSeconds ?? 3)`, rounded up to a whole frame. `sceneDuration()` and `timeline()` in `lib.mjs` compute it.
- Narration starts 0.3 s into the scene.
- Scenes are joined with 0.4 s crossfades (`xfade` and `acrossfade`), so scene *k* starts at the sum of the earlier scene lengths minus 0.4 s × *k*.
- A clip that is shorter than its scene holds its last frame. A longer clip is trimmed. A clip of a different size is scaled and padded on navy.
- The first scene fades in from black and the last fades out.
- Videos with more than 12 scenes are joined in batches of 12 and then the batches are crossfaded, which keeps memory flat.
- Loudness is normalised in two passes. The first pass measures the joined narration (audio only); the second applies `loudnorm` linearly during the final encode.
- Caption timing uses Edge TTS word boundaries: each caption sentence starts at its first word and ends at its last, and long sentences split at the word nearest the break. Cartesia's bytes endpoint returns no timings, so its captions are timed in proportion to character count within the scene's audio.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `No narration audio for <video>/<id>` | Run `node tts.mjs --video <video>` first. |
| `narration changed since the audio was made` | The manifest was edited after TTS. Run `node tts.mjs --video <video>`. |
| `N clip(s) missing: …` | Render the clips with `slides.mjs` or `capture.mjs`, or preview the timing with `--draft`. Draft runs show a navy card with the scene id in place of each missing clip. |
| `Edge TTS: Stream closed before the synthesis completed` | A transient error is retried automatically. If every request fails, the service is throttling: wait 10 to 20 minutes, then rerun. Cached scenes are skipped. |
| `Cartesia HTTP 401/403` | Check `CARTESIA_API_KEY`. These errors are not retried. |
| `Cartesia HTTP 4xx` naming the voice or model | Check `CARTESIA_VOICE_ID` and `CARTESIA_MODEL`. |
| `ffprobe not found` / `spawn ffprobe ENOENT` | Put FFmpeg on `PATH`, or set `FFMPEG` and `FFPROBE`. |
| `verify`: black frames mid-video | A clip has a black stretch longer than 0.5 s. Look at that scene in the contact sheet and re-record it with `--scene`. |
| `verify`: silence inside narration | The scene's audio has a gap longer than 1 s. Regenerate it with `node tts.mjs --scene <id> --force`. |
| Lower-third font | The lower third uses Inter if an Inter TTF or OTF is installed, otherwise Segoe UI Semibold. The chosen font is copied to `.video-cache/fonts/`. |

## App footage and scene authoring

- `capture.mjs` signs in through the live site's one-click sign-in (`/sign-in?as=<persona>`), caching each session for 6 hours in `.video-cache/auth/`. It also:
  - sets the `walkthrough=off` cookie, so the floating player stays out of the footage;
  - hides the role switcher and the clock chip;
  - draws a cursor on screen.

  Frames come from the Edge DevTools screencast and are written to FFmpeg at a constant 30 fps in real time, so each clip is exactly the scene length. It uses the installed Microsoft Edge (`channel: 'msedge'`), so no Playwright browser or Playwright ffmpeg download is needed.
- Steps marked `"submit": true` save data.
  - `--rehearse` only points at those steps and writes its clips to `.video-cache/footage-rehearse/`, so you can tune scenes without changing anything.
  - A real capture changes live data, so scenes that submit run once, in manifest order.
  - A step that stalls or fails marks the scene ✗ and writes `<id>.error.png`.
- `explore.mjs` surveys every sidebar tab for the one-click personas and saves a full-page screenshot and a text outline of each page in `.video-cache/explore/`. It is read-only. Use it after UI changes to rewrite scenes.
- `script.mjs` rebuilds `docs/VIDEO-SCRIPT.md` from the manifests.

### When the app changes

1. Run `node explore.mjs` and compare the new outlines with the scenes that use those pages.
2. Edit `scenes/<video>.json`, then run `node capture.mjs --video <video> --scene <id> --rehearse` until it passes.
3. Run `node run.mjs --video <video> --scene <id>`. It regenerates only that scene's audio, slide or footage and reassembles the video.
4. Run `node script.mjs` to refresh the transcript.
