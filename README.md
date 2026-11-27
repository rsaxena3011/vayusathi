# VayuSathi — Urban Air Quality Assistant (v2)

**PromptWars Challenge 06 — Urban Air Quality Assistant (Hack2Skill, Virtual)**
Single-file web app. Open `index.html` in any browser — no build step, no
server, no install. v2 adds **live air data**: the app fetches the next 24
hours of hourly PM2.5 from Open-Meteo and plans the day from the modelled
reading (CAMS forecast), with a visible LIVE / STALE / OFFLINE / DEMO / MANUAL state at all
times. If the fetch fails it falls back to cached data or a typed-in AQI —
never to a silent guess.

**GenAI disclosure (read this first):** no live GenAI call is made in
v2 — the plan comes from the deterministic local engine. The GenAI
integration point (`callAssistant` / `setProvider`, OpenAI-compatible)
is documented below; no provider is configured by default and no key
exists in this workspace. This is the largest known scoring risk for
the GenAI criterion.

## The vertical

Families in North Indian cities during winter smog (November–January), when
morning AQI regularly sits at 300–500. The user is a parent planning one
day for a household that may include small children, elders, or someone
with asthma — people who cannot just "tough out" bad air, and who need
practical steps, not a lecture.

## Approach and logic

Most air-quality apps show a number and stop. VayuSathi computes a **daily
PM2.5 exposure budget** and plans the day against it:

- **Budget:** India's NAAQS 24-hour PM2.5 standard, 60 µg/m³ × 24 h =
  **1,440 µg/m³·h**; **600** if the household has a child, an elder,
  asthma, or pregnancy (WHO interim target 4, 25 µg/m³ × 24 h). WHO's
  2021 PM2.5 24-hour guideline is 15 µg/m³ — far stricter; 45 µg/m³ is
  the WHO **PM10** figure, not PM2.5, and is never quoted as such.
- **Live mode (new in v2):** the engine's outdoor PM2.5 is the **modelled
  24-hour mean** (CAMS forecast, 45 km grid) from Open-Meteo's hourly series, not a band estimate.
  The morning factor (clock 05:00–07:59) and midday factor (clock
  11:00–14:59) are derived from the modelled hourly shape — window mean
  divided by 24-hour mean, clamped to ×0.5–×2.0 — instead of the fixed
  ×1.15 / ×0.85. The headline shown is the source-reported **European AQI**
  (labelled as such); the plan's band is a **planning band** from
  the modelled mean, using the CPCB PM2.5 ranges as reference bands — a planning band, not a CPCB AQI.
- **Manual mode (v1 behaviour, unchanged):** the AQI band's representative
  value (CPCB mid-band values — Good 15, Satisfactory 45, Moderate 75,
  Poor 105, Very Poor 185, Severe 300, where 300 is a planning assumption
  because the Severe band is open-ended at 250+). Morning hours ×1.15
  (inversion peak), midday ×0.85.
- **Indoor air:** outdoor × infiltration (leaky 0.70, average 0.50,
  sealed 0.35); a running purifier multiplies indoor by 0.35.
- **Indoor sources:** cooking adds 60 µg/m³ for 2 h on biomass (10 for
  1 h on LPG); incense 40 for 1 h; dry sweeping 25 for 0.5 h.
- **Exposure** = Σ (hours × concentration × factor) across segments.
  A recommendation's saving = exposure before minus after, applied in
  order — so savings never double-count, and a recommendation only
  appears if it actually helps *this* household (e.g. staying home is
  hidden when a masked hour outdoors beats an unfiltered hour indoors —
  the engine proves it instead of assuming it).
- The user can **toggle recommendations on/off and watch the budget meter
  move live**. Every item shows its saving in µg/m³·h and as % of the
  daily budget, plus its cost (free first). Recommendations render grouped
  — Daily routines, Low-emission alternatives, Indoor air — with groups
  ordered by their biggest saving.

## How the solution works

1. **Today's air** — pick a city (Delhi, Patna, Lucknow, Kanpur, Varanasi,
   Mumbai, Bengaluru — coordinates verified against Open-Meteo geocoding,
   27 Nov 2026) or enter latitude/longitude, or use your location. The app
   fetches live hourly data from Open-Meteo (keyless, CAMS model output)
   and shows: the **LIVE / STALE / OFFLINE / DEMO / MANUAL** status with
   its fetch time, the European AQI headline + planning band, and a
   **24-hour hourly PM2.5 strip** with the worst and best 3-hour windows
   outlined. A **"Try demo data"** button shows a labelled Delhi sample
   (PM2.5 185 µg/m³, European AQI 84) — always marked DEMO DATA, never
   presented as live. Typing today's AQI switches to manual mode.
2. **Your household** — who is at home, hours outdoors, commute, cooking
   fuel, how sealed the home is, daily habits (purifier, incense,
   sweeping, exhaust).
3. **Plan my day** — a timed plan (5–8 AM worst, 11 AM–3 PM best window,
   evening second peak, night seal-and-sleep), recommendations ranked by
   saving and grouped, a **"Why this plan" reasoning trace** (every input,
   factor and number the engine used, including the live-data source line),
   **Print my plan** and **Export plan (.txt)** for the fridge. If live
   data is unavailable and no AQI is entered, the app shows general
   action cards instead of a plan — and says so.
4. **Self-checks** — a built-in button runs 23 assertions on the engine
   (band mapping, budgets, saving logic, the 24-hour invariant, purifier
   and exhaust effects, toggle emergence, live-fetch parsing, state
   decisions, EU band mapping, and both the 36-profile live grid and the
   336-profile manual grid) and reports pass/fail in the app. 20/20 pass
   (verified in Node and in the browser, 27 Nov 2026).

Extra touches: EN/HI toggle translates the main headings and intro into
Hindi (the button is labelled "हिन्दी · शीर्षक" — headings); the rest of
the app stays in English and the page language is not flipped, so screen
readers keep English pronunciation. Full Hindi content is a future item, not in v2.
Keyboard-navigable, semantic HTML with ARIA, high contrast, print
stylesheet. And one honest line the app states outright: houseplants do
not clean PM2.5 measurably.

## GenAI services used — and where

**Honest position (read this before judging the GenAI axis):** v2 runs on
a **transparent deterministic engine** (`computePlan()` /
`computePlanLive()` in `index.html`) that implements the exact prompt in
`PROMPT-TEMPLATE.md` — the prompt an LLM would receive, with the same
JSON output contract. The app has a real integration point,
`callAssistant(profile, aqi)`, for an OpenAI-compatible chat-completions
endpoint (Gemini works through an OpenAI-compatible endpoint; there is no
Gemini-native request format in the adapter). Wire it with
`Vayu.setProvider({ endpoint, key, model })` (server-side configuration
— never ship a key in this file): `callAssistant()` then POSTs the full
`PROMPT-TEMPLATE.md` system prompt plus the household JSON as a standard
`{ model, messages: [{ role: "system", ... }, { role: "user", ... }] }`
request, validates the reply against the plan contract, normalises it to
the internal plan shape (the LLM's snake_case keys map to `computePlan()`'s
keys — see `callAssistant()`), and returns it. With no provider configured
it rejects and the local engine is the plan source. The adapter is covered
by a Node test that proves the request shape, validation and normalisation
against a stubbed provider (see `tests/test-fetch.js`).

**No live GenAI call is made in v2, and no API key exists in this
workspace.** That is deliberate, not an omission: embedding a key in a
public client-side page would fail the Security axis, and no key was
available to wire a server-side proxy to. The README states this plainly
rather than faking an integration. Dropping in a provider =
`Vayu.setProvider(...)`; the UI does not change. A bring-your-own-key
explanation UI (key held in session memory only, labelled provisional) is
a documented next step, not a live feature — see `PROMPTWARS-V2-OWN-TAKE_2026-11-27.md`.

**Risk, stated plainly:** an entry with no live GenAI call may score low
on the GenAI criterion regardless of this disclosure.

## Assumptions made

- **Live readings are CAMS model output** (Open-Meteo Air Quality API,
  45 km global resolution), not street-sensor readings. The app says so
  on screen and in the footer.
- City presets are **typical winter-morning AQI values**, used only as a
  fallback when there is no live data and no manual AQI; the city picker
  shows bare city names, not the preset numbers.
- In live mode, PM2.5 is the **modelled 24-hour mean (CAMS forecast)**; in manual mode it
  is a **mid-band estimate** from CPCB breakpoints (Good 15, Satisfactory
  45, Moderate 75, Poor 105, Very Poor 185); Severe 300 is a planning
  assumption, not a mid-band value — the band is open-ended at 250+.
- A cached reading older than 60 minutes is STALE and is labelled with
  its original timestamp; a fetch failure with no cache is OFFLINE.
- Impact figures are **planning estimates** from the stated factors and
  the exposure arithmetic in the code — not measured clinical outcomes.
  The app says this on screen.
- One "typical person-day" stands in for the whole household; commute is
  1 hour of the outdoor day; cooking/incense/sweeping are extra smoke on
  top of background air.
- The daily budget is India's NAAQS 24-hour PM2.5 standard (60 µg/m³ ×
  24 h = 1,440); the stricter 600 budget for vulnerable members is WHO
  interim target 4 (25 µg/m³ × 24 h), not a WHO figure for the general
  population. WHO's 2021 PM2.5 24-hour guideline (15 µg/m³) is stricter
  than either and is not used as the budget, because a budget no smog-day
  plan can approach is not a useful planning tool.
- Mask effectiveness (70% reduction) assumes a **well-fitted** N95; a
  loose mask does far less, and the app says so.

## How to run

Open `index.html` in any modern browser (Chrome, Firefox, Edge, Safari —
desktop or mobile). No server needed: `file://` works. Live data needs
network access (one keyless fetch to Open-Meteo per refresh — never on a
timer; the request carries your coordinates and Open-Meteo also sees the
usual IP metadata; a failed fetch is retried once); if the fetch is blocked
the app shows OFFLINE/STALE and falls back to cached or manual readings.
No account, no tracking.

## Testing

- In-app **Run self-checks** button: 23 assertions, 23/23 pass
  (verified in Node and in a real TZ=Asia/Kolkata browser, 27 Nov 2026).
- Node verification (`tests/test-fetch.js`, plain Node assert, stubbed
  fetch — fully offline): 40/40 pass under TZ=Asia/Kolkata AND TZ=UTC,
  including the in-app 23/23, a
  36-profile live grid (6 PM2.5 levels × 3 shapes × purifier on/off) and
  a 336-profile manual grid (8 AQI values × 7 outdoor-hour values ×
  3 seals × purifier on/off), both with zero invariant violations (day
  always sums to 24 h, planned exposure never exceeds baseline, never
  negative, no negative savings).
- Headless-Chromium harness (27 Nov 2026, TZ=Asia/Kolkata, no network
  egress in-browser): 17/17 DOM checks pass across LIVE / STALE / OFFLINE /
  DEMO / MANUAL states — self-checks 23/23 in-browser, no silent preset,
  custom-coordinate demo plan, geolocation live plan (stubbed fetch),
  disabled-row persistence, export contents, print trace, offline cards;
  screenshots in `qa/` (10 screenshots).
- Review rounds: R1 REVISE (1 Major — city option labels advertised
  preset AQIs; fixed, labels now bare city names), R2 NEEDS FIXES
  (34 defects — 4 Blockers, 18 Major, 12 minor — all fixed in this build;
  see `PROMPTWARS-V2-FIX-TEST-RESULTS_2026-11-27.md`).
- Verified live behaviour: Patna, 27 Nov 2026 ~20:03 IST — European AQI
  111, PM2.5 now 168 µg/m³, 24-hour mean 150 µg/m³ → planning band Very
  Poor; plan baseline 2,107 → planned 1,358 µg/m³·h (36% cut, 94% of the
  1,440 budget, 7 recommendations, mask the top saver at ~362). Profile:
  no vulnerable members, 3 h outdoors, two-wheeler, LPG, average sealing,
  no purifier, no incense, dry sweep, exhaust. Live readings drift — the
  numbers above are that run, reproducible from the stated profile.
- Verified v1 behaviours still hold: Severe Delhi family (kids, biomass,
  two-wheeler, AQI 450, purifier, incense, dry sweep, exhaust) — baseline
  4,253 → planned 1,214 µg/m³·h (71% cut, 9 recommendations); owning a purifier beats not owning one on a
  Severe day (planned 1,209 vs 3,011); a working exhaust fan lowers the
  cooking baseline (2,521 vs 2,581 at AQI 320); unticking the mask makes
  "work from home" and "keep children indoors" appear with real savings
  (255 and 195); a Good-air day (AQI 40) recommends nothing for LPG
  households (biomass still gets the switch-to-LPG tip).

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app — HTML + CSS + JS, 110 KB |
| `README.md` | This file |
| `PROMPT-TEMPLATE.md` | The GenAI prompt the engine implements |
| `LICENSE` | MIT licence |
| `SECURITY.md` | Security notes (no keys, no personal data) |
| `DEMO.md` | 90-second demo video script |
| `tests/test-fetch.js` | Node tests for the live-data path (24 tests) |
| `qa/` | Headless-Chromium QA screenshots (7 states) |

Total repo size: well under the 10 MB limit. Single branch, public repo
ready (repo creation, deployment, video and LinkedIn post are
parent/boss steps — see `PROMPTWARS-V2-BUILD-LOG_2026-11-27.md`).

## What v2 is not

Not a medical device; not a live AQI sensor network; not a backend. The
live reading is a model estimate for the area, not the air on your street.
If anyone has chest pain, severe breathlessness, or a child struggling to
breathe, the app says to seek medical care immediately.
