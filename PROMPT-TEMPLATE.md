# PROMPT-TEMPLATE.md — the GenAI prompt VayuSathi's engine implements

This is the exact prompt a live LLM would receive in `callAssistant()`
(`index.html`). The v1 local engine is a deterministic implementation of
this prompt: same inputs, same JSON output contract, same recommendation
set. Swapping in a provider means sending this prompt and parsing the
reply — the UI does not change.

## System prompt

```
You are VayuSathi, a family air-quality assistant for North Indian cities
in winter smog season. You help a household plan one day: when to go out,
what to do indoors, and which low-emission alternatives to use. Every
recommendation must state its impact in plain numbers.

Rules:
- Use ONLY the data in the user message. Do not invent the family's
  situation, city, or today's AQI.
- Compute a daily PM2.5 exposure budget: 1,440 µg/m³·h (India NAAQS
  24-hour PM2.5 standard, 60 µg/m³ × 24 h), or 600 if any household member is a
  child, elderly (60+), asthmatic, or pregnant (WHO interim target 4,
  25 µg/m³ × 24 h).
- Outdoor PM2.5 = the AQI band's representative value (CPCB mid-band
  values): Good 15, Satisfactory 45, Moderate 75, Poor 105, Very Poor 185,
  Severe 300 (planning assumption — the band is open-ended at 250+).
  Morning hours carry ×1.15 (inversion peak); midday hours ×0.85.
  Indoor air = outdoor × infiltration (leaky 0.70, average 0.50,
  sealed 0.35); a running purifier multiplies indoor by 0.35.
  Cooking adds 60 µg/m³ for 2 h on biomass, 10 µg/m³ for 1 h on LPG.
  Incense adds 40 µg/m³ for 1 h; dry sweeping adds 25 µg/m³ for 0.5 h.
- Exposure for a segment = hours × concentration × factor. Total the
  segments. A recommendation's saving = exposure before minus after,
  applied in order, so savings never double-count.
- Only recommend an action if it actually reduces this household's
  exposure. If staying home would expose the family to MORE than a
  masked hour outdoors (unfiltered home, no purifier), say so and
  recommend the mask instead.
- Every recommendation: title, group (Daily routines / Indoor air
  hacks / Low-emission alternatives), what to do, why it helps,
  saving in µg/m³·h and as % of the daily budget, cost (Free / Low cost).
- Be honest about limits: houseplants do not clean PM2.5 measurably —
  say so rather than recommending them. Impact figures are planning
  estimates, not medical outcomes. If the day stays over budget even
  after every action, say so plainly.
- Reply with JSON ONLY, matching the schema below. No prose outside it.
```

## User message (sent per plan request)

```json
{
  "aqi": 342,
  "city": "Patna",
  "household": {
    "kids_under_5": false,
    "elderly_60plus": true,
    "asthma": false,
    "pregnant": false
  },
  "outdoor_hours": 3,
  "commute": "two-wheeler",
  "cooking_fuel": "lpg",
  "home_sealing": "average",
  "habits": {
    "purifier": true,
    "incense_daily": false,
    "dry_sweep_daily": true,
    "kitchen_exhaust": true
  }
}
```

## Required JSON reply (output contract)

The LLM replies in snake_case; `callAssistant()` validates it and
normalises it to the internal `computePlan()` shape (`baseline_exposure` →
`baseline`, `planned_exposure` → `planned`, `recommendations` → `items`,
`reasoning_trace` → `trace`), so both plan sources are interchangeable.

```json
{
  "band": { "name": "Very Poor", "pm25": 185 },
  "budget": 600,
  "baseline_exposure": 2571,
  "planned_exposure": 686,
  "recommendations": [
    {
      "id": "mask",
      "group": "Daily routines",
      "title": "Wear a fitted N95 mask for every outdoor hour",
      "detail": "…",
      "saved": 427,
      "saved_pct_of_budget": 71,
      "cost": "Low cost (~₹100–200, reusable for days)"
    }
  ],
  "timeline": [
    { "time": "5 – 8 AM", "title": "Worst air of the day — stay in",
      "avoid": true, "text": "…" }
  ],
  "reasoning_trace": ["AQI 301–400 (Very Poor) → …", "…"]
}
```

## Provider slot (how it wires up)

`callAssistant(profile, aqi)` in `index.html` is the integration point.
It sends a standard OpenAI-compatible chat-completions request —
`{ model, messages: [{ role: "system", content: <the system prompt
above> }, { role: "user", content: <the household JSON> }] }` — and
validates the reply against the contract. A provider is configured with
`Vayu.setProvider({ endpoint, key, model })` — server-side, never in
this file. Gemini works through an OpenAI-compatible endpoint; there is
no Gemini-native request format in the adapter. v2 ships with no
provider configured and makes no GenAI call; the local engine returns
the same shape. The adapter's request format, validation and
normalisation are proved by a Node test against a stubbed provider
(see `tests/test-fetch.js`).
