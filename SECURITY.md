# Security — VayuSathi v2

## What this app does with data
- **No accounts, no tracking, no analytics.** The app stores one thing
  locally: the last fetched air-quality reading, in the browser's
  `localStorage`, keyed by coordinates (`vayusathi.aqi.<lat>,<lon>`), so a
  failed fetch can fall back to a labelled STALE reading. Nothing leaves
  the device except the Open-Meteo request itself.
- **The only network call** is a keyless `GET` to
  `https://air-quality-api.open-meteo.com/v1/air-quality` with latitude,
  longitude and the requested hourly variables. It carries coordinates
  only — no name, no account, no personal data. It fires only when the
  user asks (page load, city change, Refresh button) — never on a timer.
- **No API keys exist in this repository.** The Open-Meteo API is keyless.
  The GenAI integration point (`Vayu.setProvider({ endpoint, key, model })`)
  is server-side configuration by design: never ship a provider key in
  this file or in the public repo. Any future bring-your-own-key UI must
  hold the key in session memory only, never persist it, and label the
  provider as provisional.

## Reporting a vulnerability
Open an issue on the GitHub repo with the details. Do not include any
personal data or credentials in the report.
