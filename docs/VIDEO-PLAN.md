| `overview` | Admin console only | Slides plus short clips from all four portals | 1 min 25 s, 3.5 MB || `admin` | Admin console `/admin` | Rules configurator, compliance auditor | 4 min 31 s, 10.9 MB || `ops` | Operations portal `/ops` | Sanjay Gupta (processor), Arjun Reddy (manager) | 5 min 34 s, 14.6 MB || `partner` | Partner portal `/p` | Anita Rao, hospital insurance desk | 3 min 22 s, 6.9 MB || `customer` | Customer portal `/c` | Priya Patel (claim in progress) | 5 min 2 s, 12.2 MB |# Walkthrough videos: production plan

Status: **built**. All five videos are generated in `public/video/`, and the floating player is in every portal.
Transcript: [VIDEO-SCRIPT.md](VIDEO-SCRIPT.md), generated from the scene manifests.

## 1. What we are making

The videos show **what each portal does on screen**. They cover no backend, database or code. Each video has a short animated opening, then works through the sidebar tabs from top to bottom: a quick introduction to each tab, plus a real action wherever the tab's value lies in what you can *do*. Each video ends with a summary.

| Video | Who sees it in the player | Viewer is signed in as | Length |
| --- | --- | --- | --- |
| `customer` | Customer portal `/c` | Priya Patel (claim in progress) | 5 min 2 s, 12.2 MB |
| `partner` | Partner portal `/p` | Anita Rao, hospital insurance desk | 3 min 22 s, 6.9 MB |
| `ops` | Operations portal `/ops` | Sanjay Gupta (processor), Arjun Reddy (manager) | 5 min 34 s, 14.6 MB |
| `admin` | Admin console `/admin` | Rules configurator, compliance auditor | 4 min 31 s, 10.9 MB |
| `overview` | Admin console only | Slides plus short clips from all four portals | 1 min 25 s, 3.5 MB |

**The admin player holds all five videos.** A row of chips across the top switches between them: Overview, Customers, Partners, Operations, Admin. Every other portal's player shows only its own video.

Lengths and sizes are FFprobe measurements of the final files, about 20 minutes in total. Each video passed `verify.mjs`: streams, duration, black frames, silence, -16 LUFS loudness, captions, player data and poster.

## 2. The floating player in each portal

The player is mounted once in the shared portal frame (`src/app/_shell/PortalFrame.tsx`). That frame already knows which portal and person is signed in, so each portal shows its own video and no page needs its own copy.

Its look follows the reference screenshot: a compact card in the bottom-right corner with a title, the running time, and minimise and close buttons.

```
┌ Customer portal overview · 5 min 30 s ─── – × ┐
│ [ Video ]  [ Tabs ]                           │
│ ┌──────────── poster / video ──────────────┐  │
│ │                 ▶                        │  │
│ └──────────────────────────────────────────┘  │
│ On this page: Renew → jump to 3:42            │
└───────────────────────────────────────────────┘
       minimised: [ ▶ Watch overview ]
```

- **Video view.** Native controls, fullscreen and English captions. It never autoplays and never plays sound until the viewer presses play.
- **Tabs view** (the "short summary of every tab, top to bottom"). Every sidebar tab is listed in sidebar order with a one-line summary. Each line has two links: **Watch** jumps the video to that tab's chapter, and **Open** goes to the page.
- **"On this page."** When the current page has a chapter, the player offers to jump straight to it. On `/c/renew`, for example, it offers the Renew chapter.
- **First visit and memory.** On the first visit in each portal the player opens. After that it remembers whether the viewer left it open, minimised or closed, separately for each portal. Playback carries on while the viewer moves between pages, because the frame stays mounted.
- **Accessibility and layout.**
  - Works with the keyboard, and Escape minimises it.
  - Sits below dialogs, popovers and toasts in stacking order.
  - Becomes a bottom sheet on narrow screens and stays clear of the mobile navigation.
  - Sized in rem only, with existing design tokens.
- **Hidden while recording.** The capture scripts set a `walkthrough=off` cookie, which keeps the player out of the footage.

Chapter times and the tab summaries come from one generated file per video (`public/video/<portal>.json`), so the player and the video can never disagree.

## 3. What goes on camera, and what stays off

Only features that work through the normal screens are shown. Based on the code review, these stay **off camera**:

- **Disabled or missing actions:**
  - Partner "Start a claim" and "Start a renewal" (both disabled).
  - Garage "Mark delivered".
  - Closing investigations and reissuing payments.
  - Deciding appeals and disputes.
  - Authoring a new rule from scratch.
  - Break-glass access.
  - Editing rate cards and announcements.
  - Changing nominees or bank details.
  - Granting delegation.
- **Screens with visible bugs, until they are fixed:**
  - The settlement page labels a rejected amount "Approved".
  - The coverage page shows a 404 when a claim has no coverage sheet yet.
  - Several forms give no success message.
- **Demo-only controls:**
  - The role switcher.
  - The clock-offset chip.
  - The one-click sign-in cards.
- **Wording.** Nothing says demo, sample or test, per CLAUDE.md.
- **Integrations not live.** WhatsApp, SMS and email are only described as notification channels the customer can choose. They are not demonstrated as live, because their provider keys aren't set.

## 4. Pipeline (as built)

The MRE repository was not on this machine, so the same approach was rebuilt in `scripts/video/` with the same tools. [scripts/video/README.md](../scripts/video/README.md) covers regeneration and troubleshooting; [MANIFEST.md](../scripts/video/MANIFEST.md) covers the scene format.

```
scenes/<video>.json ─► tts.mjs ─► slides.mjs / capture.mjs ─► assemble.mjs ─► verify.mjs ─► script.mjs
                        voice       slide clips / app footage    mp4 vtt jpg json   checks       VIDEO-SCRIPT.md
```

| Part | As built |
| --- | --- |
| Voice | Microsoft Edge neural voice `en-US-AndrewMultilingualNeural` at -4 %, one request at a time. Cartesia is used instead when `CARTESIA_API_KEY` and `CARTESIA_VOICE_ID` are set. Captions are timed from word boundaries. |
| Slides | HTML/CSS/SVG brand cards (title, section, diagram, summary, closing), rendered frame by frame |
| App footage | Recorded on the live site through the one-click sign-in, using the installed Microsoft Edge and its screencast at a constant 30 fps, with an on-screen cursor. The player, role switcher and clock chip are hidden. |
| Assembly | 0.4 s crossfades, two-pass loudness normalisation to -16 LUFS, H.264 CRF 25 `tune animation`, AAC 112 kb/s, `+faststart`, 1280×720 at 30 fps |
| Outputs | `public/video/<video>.mp4`, `.jpg` poster, `.vtt` captions, `.json` chapters and tab summaries |

## 5. People on camera

Only the six one-click sign-in roles can be used on the live site, so the videos use these people:

| Video | Signed in as |
| --- | --- |
| Customer | Priya Patel, policyholder with a claim in progress |
| Partner | Anita Rao, hospital insurance desk. Garage, surveyor, investigator and agent screens are not covered. |
| Operations | Sanjay Gupta (claims processor) and Arjun Reddy (claims manager), for the tabs those two roles see |
| Admin | Rules configurator and compliance auditor, for the tabs those two roles see |

## 6. Live-site findings

These turned up during recording. The affected scenes point at the control without saving. All five are now fixed. Each fix was checked against the live data inside a transaction that was rolled back. The videos still show the read-only versions until those scenes are recorded again.

| Finding | Cause | Fix |
| --- | --- | --- |
| Customer document upload failed ("Something went wrong on our side") | The extraction values called `.slice` on the claim's incident time, which the database driver returns as a date object, not text | Take the calendar day from either form (`documents.ts`) |
| Partner enhancement failed ("SLA preauth is not configured") | Cashless requests asked for a `preauth` clock that the SLA config never defined. Initial requests and query answers failed the same way. | Initial requests use `cashless_initial`, enhancements and query answers use `preauth_review`, discharge uses `discharge` (`requestClock` in `cashless.ts`) |
| Partner discharge failed ("Something went wrong on our side") | The stored product rules hold only a few seed terms, so the bill engine had no non-payable keyword list. The same gap made health coverage run the motor rules and gave cashless requests no packages. | `withDefaultRules` lays the stored terms over the full defaults wherever the engines read rules. The engines now also receive ISO timestamps. |
| System health: "Delivery is waiting for a database update" | Migration `20261206000200_messaging.sql` had never been applied | Applied. WhatsApp, SMS and email remain "not configured" until provider accounts and keys are added. |
| Audit explorer: "Hash-chain mismatch detected" | Each event linked to the highest id rather than the last commit, which caused out-of-order links and forks under concurrent writes. The hashed time also depended on the session time zone, and the seed hashed its own text. | Migration `20261207000100_audit_chain_order.sql` keeps the chain head under the chain lock, records each event's position, and hashes the time as UTC. The explorer recomputes each hash and checks its link. The seed asks Postgres for the hash. Existing events are append-only and stay as written; the 16 seed events at the start of the log do not recompute, and they fall outside the shown window. |

Recording made real changes on the live site, as approved:
- Claim CLM-104307 for ₹48,500 was filed, and complaint GRV-2301 was raised.
- An assistant question was asked.
- ₹64,800 was approved on CLM-104204, routed to the manager, and approved by the manager.
- Fraud alert FA-2203 was dismissed.

Re-recording those scenes needs a data reset first, or the actions will fail as duplicates.
