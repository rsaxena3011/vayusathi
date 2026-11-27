# VayuSathi v2 — 90-second demo video script

**Format:** screen recording of the real app + voiceover. No staged or
faked data — every number on screen is the app's real output at record
time, and the voiceover must match the screen: if the live reading
differs at record time, re-record the voiceover lines to the numbers on
screen. Upload UNLISTED to the Strange Sightings channel (per the
PromptWars form's own instruction). Voiceover: ElevenLabs "David —
Audiobook and Documentary", Eleven v3, plus very light background music.
Boss approves the final cut before upload.

**Reference numbers (live run, 27 Nov 2026 ~20:03 IST, default
household — two adults, no children, 3 hours outdoors, two-wheeler,
LPG, average sealing, no purifier, no incense, dry sweep, exhaust):**
Patna, European AQI 111, PM2.5 now 168 µg/m³, 24-hour mean 150 µg/m³,
planning band Very Poor; plan baseline 2,107 → planned 1,358 µg/m³·h
(36% cut, 94% of the 1,440 budget, 7 recommendations, mask the top
saver at ~362). The household has NO vulnerable members, so the budget
is 1,440 — a household with children gets the 600 budget instead, and
the same plan would be 226% of it. Do not use the two-children
household against the 1,440 budget.

## Shots (total ~90 s)

| Time | On screen | Voiceover |
|---|---|---|
| 0:00–0:08 | App opens on Patna. LIVE status line, hourly strip. | "This is VayuSathi. The air in Patna right now is Very Poor — not a preset, a live model reading from Open-Meteo." |
| 0:08–0:20 | Cursor over the strip; worst/best 3-hour outlines; band box (European AQI + planning band, PM2.5 now and 24-hour mean). | "The next 24 hours, hour by hour. The worst three hours are outlined in red, the best three in green — whatever the real data says at record time." |
| 0:20–0:35 | Household answers ticked (two adults, no children, 3 hours outdoors, two-wheeler, LPG). "Plan my day" clicked; budget block updates (baseline, budget, planned, 36% cut). | "I tell it about my family — two adults, three hours outdoors — and it plans the day against a daily exposure budget, the same way you plan money." |
| 0:35–0:55 | Recommendations, grouped: Daily routines (mask, shift to midday), Indoor air, Low-emission alternatives. One item unticked — it stays visible as disabled and the meter moves. | "Every recommendation shows exactly what it saves. Untick the mask, and the budget moves — nothing is hidden, the maths is on screen." |
| 0:55–1:10 | "Try demo data" clicked — DEMO DATA banner; then Refresh — back to LIVE. Then "Simulate offline" — general action cards, no fake plan. | "No signal? It says so, shows the last saved reading with its time, and never invents a plan. The demo data is labelled demo." |
| 1:10–1:20 | "Why this plan" trace open; Export plan (.txt) clicked. | "And the reasoning is right there — every factor, every number. You can print it or export it." |
| 1:20–1:30 | Closing frame: app name + "Built for PromptWars Challenge 06". | "VayuSathi — a day plan for the air your family actually breathes. The plan comes from a transparent local engine — no live GenAI call is made in this version; the integration point is documented in the README." |

## Honesty notes for the cut
- Do not claim a live GenAI call: the plan comes from the deterministic
  engine; the GenAI integration point is documented in the README, and
  the closing voiceover says so plainly.
- Do not present the demo sample as a live reading: the DEMO DATA banner
  must be visible in that shot.
- The strip's worst/best windows are whatever the real data says at
  record time — do not re-record to force a morning peak.
- The plan numbers in the voiceover are the live run above; if the live
  reading at record time gives different numbers, say the numbers on
  screen, not the ones in this script.
- Keep the voiceover to what is on screen; no silent stretches.
