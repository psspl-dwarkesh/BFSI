# Scene manifest (shared source of truth)

There is one file per video: `scripts/video/scenes/<video>.json`. The videos are `overview`, `customer`, `partner`, `ops` and `admin`. Every script in this folder reads these files; none of them hardcodes scene content.

```jsonc
{
  "video": "customer",                 // file stem used everywhere below
  "portal": "customer",                // customer | partner | ops | admin (which portal's player shows it)
  "title": "Customer portal overview", // player header
  "voice": "en-US-AndrewMultilingualNeural",
  "scenes": [
    {
      "id": "C02",                     // unique within the video, sorts in play order
      "type": "slide" | "app",
      "narration": "Everything that matters is on one screen…",   // spoken text; empty string = silent
      "chapter": "Dashboard",          // optional: starts a chapter in the player (usually the sidebar tab name)
      "tab": { "label": "Dashboard", "href": "/c", "summary": "What needs you now: policies, open claims, renewal." }, // optional: one row in the player's Tabs view
      "minSeconds": 3,                 // optional floor for silent slides
      // type = slide
      "slide": {
        "kind": "title" | "section" | "summary" | "closing" | "diagram",
        "eyebrow": "Customer portal",
        "heading": "Your cover, your claims, in one place",
        "sub": "…",
        "items": ["Dashboard", "Policies", "…"]   // summary/diagram rows
      },
      // type = app
      "persona": "cust-midclaim",      // which one-click card signs in
      "route": "/c",
      "lowerThird": "Priya Patel · Policyholder", // optional caption burned in during assembly
      "steps": [ /* capture.mjs actions, e.g. {"do":"hover","target":{"role":"link","name":"Policies"}}, {"do":"scroll","by":0.6}, {"do":"click",...}, {"do":"fill",...}, {"do":"wait","ms":800} */ ]
    }
  ]
}
```

## Cache and output paths

These are relative to the repo root.

| What | Path |
| --- | --- |
| Narration audio | `.video-cache/audio/<video>/<id>.mp3` plus `<id>.json` (`{ "hash": sha256(voice+narration), "duration": <ffprobe seconds> }`) |
| Rendered slide clip | `.video-cache/slides/<video>/<id>.webm` |
| App footage | `.video-cache/footage/<video>/<id>.webm` |
| Scene segment (video + audio, normalised) | `.video-cache/segments/<video>/<id>.mp4` |
| Final outputs | `public/video/<video>.mp4`, `<video>.jpg` (poster), `<video>.vtt` (captions), `<video>.json` (player data) |

### `public/video/<video>.json` (read by the player)

```json
{
  "video": "customer",
  "portal": "customer",
  "title": "Customer portal overview",
  "src": "/video/customer.mp4",
  "poster": "/video/customer.jpg",
  "captions": "/video/customer.vtt",
  "duration": 331.4,
  "chapters": [{ "title": "Dashboard", "start": 12.3 }],
  "tabs": [{ "label": "Dashboard", "href": "/c", "summary": "…", "start": 12.3 }]
}
```

## Scene timing

- A scene lasts `max(audio + 0.6 s, minSeconds)`.
- The narration starts 0.3 s into the scene.
- Scenes are joined with a 0.4 s crossfade.
- Chapter and tab start times are measured on the final assembled timeline.
