// VayuSathi v2 — Node tests for the live-data path (plain Node assert).
// Fully offline/deterministic: fetch is stubbed. Run: node tests/test-fetch.js
// from the build-v2 directory.
"use strict";
const assert = require("assert");
const fs = require("fs");

const html = fs.readFileSync("index.html", "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const Vayu = new Function(script + "\n;return Vayu;")();

let passed = 0;
function t(name, fn) {
  fn();
  passed++;
  console.log("ok - " + name);
}
async function ta(name, fn) {
  await fn();
  passed++;
  console.log("ok - " + name);
}

// 48-hour fixture, pm2_5 rising 60 + 3h, EU AQI 50 + h.
function fixture() {
  const f = { latitude: 28.65, longitude: 77.23, timezone: "Asia/Kolkata",
    hourly: { time: [], pm2_5: [], european_aqi: [], us_aqi: [] } };
  for (let h = 0; h < 48; h++) {
    const day = h < 24 ? "2026-11-27" : "2026-11-28";
    f.hourly.time.push(day + "T" + String(h % 24).padStart(2, "0") + ":00");
    f.hourly.pm2_5.push(60 + h * 3);
    f.hourly.european_aqi.push(50 + h);
    f.hourly.us_aqi.push(150 + h);
  }
  return f;
}

(async () => {
  t("parse: 24 values from the current IST hour", () => {
    const p = Vayu.parseAirQuality(fixture(), "2026-11-27T15:00");
    assert(p && p.pm25.length === 24 && p.euAqi.length === 24);
    assert.strictEqual(p.times[0], "2026-11-27T15:00");
    assert.strictEqual(p.pm25[0], 105);
    assert.strictEqual(p.euAqi[0], 65);
    assert.strictEqual(p.times[23], "2026-11-28T14:00");
  });

  t("parse: late hour still yields 24 values across midnight", () => {
    const p = Vayu.parseAirQuality(fixture(), "2026-11-27T23:00");
    assert(p && p.pm25.length === 24);
    assert.strictEqual(p.times[0], "2026-11-27T23:00");
    assert.strictEqual(p.times[1], "2026-11-28T00:00");
    assert.strictEqual(p.pm25[0], 60 + 23 * 3);
  });

  t("parse: fewer than 12 usable values returns null", () => {
    const f = fixture();
    f.hourly.time = f.hourly.time.slice(0, 10);
    f.hourly.pm2_5 = f.hourly.pm2_5.slice(0, 10);
    f.hourly.european_aqi = f.hourly.european_aqi.slice(0, 10);
    assert.strictEqual(Vayu.parseAirQuality(f, "2026-11-27T00:00"), null);
  });

  t("parse: missing european_aqi returns null", () => {
    const f = fixture();
    delete f.hourly.european_aqi;
    assert.strictEqual(Vayu.parseAirQuality(f, "2026-11-27T00:00"), null);
  });

  t("parse: missing hourly block returns null", () => {
    assert.strictEqual(Vayu.parseAirQuality({}, "2026-11-27T00:00"), null);
    assert.strictEqual(Vayu.parseAirQuality(null, "2026-11-27T00:00"), null);
  });

  await ta("fetchAirQuality: stub fetch returns parsed 24h series + correct URL", async () => {
    let seenUrl = "";
    const stub = async (url) => {
      seenUrl = url;
      return { ok: true, json: async () => fixture() };
    };
    // Stub the clock: parseAirQuality uses the real current hour; the
    // fixture covers 2026-11-27/28, so force the hour via a wrapper is not
    // possible — instead assert on shape, not exact start.
    const p = await Vayu.fetchAirQuality(25.59408, 85.13563, stub);
    assert(p.pm25.length >= 12 && p.pm25.length <= 24);
    assert(p.euAqi.length === p.pm25.length);
    assert(seenUrl.includes("latitude=25.59408"));
    assert(seenUrl.includes("longitude=85.13563"));
    assert(seenUrl.includes("hourly=pm2_5"));
    assert(seenUrl.includes("european_aqi"));
    assert(seenUrl.includes("us_aqi"));
    assert(seenUrl.includes("forecast_days=2"));
    assert.strictEqual(p.latitude, 25.59408);
  });

  await ta("fetchAirQuality: failing fetch retries once then throws", async () => {
    let calls = 0;
    const stub = async () => { calls++; throw new Error("network down"); };
    await assert.rejects(Vayu.fetchAirQuality(25.59, 85.13, stub), /network down/);
    assert.strictEqual(calls, 2);
  });

  await ta("fetchAirQuality: HTTP 500 retries once then throws", async () => {
    let calls = 0;
    const stub = async () => { calls++; return { ok: false, status: 500 }; };
    await assert.rejects(Vayu.fetchAirQuality(25.59, 85.13, stub), /HTTP 500/);
    assert.strictEqual(calls, 2);
  });

  await ta("fetchAirQuality: unusable payload throws", async () => {
    const stub = async () => ({ ok: true, json: async () => ({ hourly: { time: [] } }) });
    await assert.rejects(Vayu.fetchAirQuality(25.59, 85.13, stub), /unusable payload/);
  });

  t("decideMode: live / stale / offline", () => {
    assert.strictEqual(Vayu.decideMode(true, null), "live");
    assert.strictEqual(Vayu.decideMode(false, { pm25: new Array(24).fill(100), euAqi: new Array(24).fill(80) }), "stale");
    assert.strictEqual(Vayu.decideMode(false, { pm25: [1, 2, 3] }), "offline");
    assert.strictEqual(Vayu.decideMode(false, null), "offline");
  });

  t("staleLabel: 13:00 UTC renders as 18:30 IST", () => {
    assert.strictEqual(Vayu.staleLabel({ fetchedAt: "2026-11-27T13:00:00.000Z" }), "Cached 18:30 IST");
    assert.strictEqual(Vayu.staleLabel(null), "Cached reading (time unknown)");
    assert.strictEqual(Vayu.staleLabel({}), "Cached reading (time unknown)");
  });

  t("euBandFor: boundaries 0/20/40/60/80/100", () => {
    const n = (v) => Vayu.euBandFor(v).name;
    assert.strictEqual(n(0), "Good");
    assert.strictEqual(n(19), "Good");
    assert.strictEqual(n(20), "Fair");
    assert.strictEqual(n(39), "Fair");
    assert.strictEqual(n(40), "Moderate");
    assert.strictEqual(n(59), "Moderate");
    assert.strictEqual(n(60), "Poor");
    assert.strictEqual(n(79), "Poor");
    assert.strictEqual(n(80), "Very Poor");
    assert.strictEqual(n(99), "Very Poor");
    assert.strictEqual(n(100), "Extremely Poor");
    assert.strictEqual(n(500), "Extremely Poor");
  });

  t("bandForPm25: exact inverse of the CPCB mid-band table", () => {
    const n = (v) => Vayu.bandForPm25(v).name;
    assert.strictEqual(n(15), "Good");
    assert.strictEqual(n(30), "Good");
    assert.strictEqual(n(31), "Satisfactory");
    assert.strictEqual(n(45), "Satisfactory");
    assert.strictEqual(n(60), "Satisfactory");
    assert.strictEqual(n(61), "Moderate");
    assert.strictEqual(n(75), "Moderate");
    assert.strictEqual(n(90), "Moderate");
    assert.strictEqual(n(91), "Poor");
    assert.strictEqual(n(105), "Poor");
    assert.strictEqual(n(120), "Poor");
    assert.strictEqual(n(121), "Very Poor");
    assert.strictEqual(n(185), "Very Poor");
    assert.strictEqual(n(250), "Very Poor");
    assert.strictEqual(n(251), "Severe");
    assert.strictEqual(n(300), "Severe");
  });

  t("liveFactors: morning-peak shape gives peakF>1, normalF<1", () => {
    const lf = Vayu.liveFactors(Vayu.makeSeries(185, "morning-peak"));
    assert(Math.abs(lf.mean - 185) < 0.001);
    assert(lf.peakF > 1.0 && lf.peakF <= 2.0);
    assert(lf.normalF < 1.0 && lf.normalF >= 0.5);
  });

  t("liveFactors: flat shape gives both factors 1.0", () => {
    const lf = Vayu.liveFactors(Vayu.makeSeries(105, "flat"));
    assert(Math.abs(lf.mean - 105) < 0.001);
    assert.strictEqual(lf.peakF, 1);
    assert.strictEqual(lf.normalF, 1);
  });

  t("liveFactors: extreme morning spike clamps peakF to 2.0", () => {
    const times = [];
    for (let h = 0; h < 24; h++) times.push("2026-11-27T" + String(h).padStart(2, "0") + ":00");
    const pm25 = new Array(24).fill(50);
    pm25[5] = pm25[6] = pm25[7] = 1000;
    const lf = Vayu.liveFactors({ times, pm25 });
    assert.strictEqual(lf.peakF, 2.0);
  });

  t("bestWorstWindows: SAMPLE series worst starts 06:00, best 12:00", () => {
    const times = Vayu.hourStringsFrom({ year: 2026, month: 11, day: 27, hour: 0 });
    const bw = Vayu.bestWorstWindows({ times, pm25: Vayu.SAMPLE.pm25 });
    assert.strictEqual(bw.worst.start, 6);
    assert(Math.abs(bw.worst.mean - 241.66666666666666) < 0.001);
    assert.strictEqual(bw.best.start, 12);
    assert(Math.abs(bw.best.mean - 143.33333333333334) < 0.001);
  });

  t("SAMPLE demo series has exact mean 185", () => {
    const m = Vayu.SAMPLE.pm25.reduce((a, b) => a + b, 0) / 24;
    assert.strictEqual(m, 185);
    assert.strictEqual(Vayu.SAMPLE.pm25.length, 24);
    assert.strictEqual(Vayu.SAMPLE.euAqi, 84);
  });

  t("hourStringsFrom: rolls over midnight and month boundary", () => {
    const h = Vayu.hourStringsFrom({ year: 2026, month: 11, day: 27, hour: 23 });
    assert.strictEqual(h.length, 24);
    assert.strictEqual(h[0], "2026-11-27T23:00");
    assert.strictEqual(h[1], "2026-11-28T00:00");
    const m = Vayu.hourStringsFrom({ year: 2026, month: 11, day: 30, hour: 22 });
    assert.strictEqual(m[2], "2026-12-01T00:00");
  });

  t("computePlanLive: mean-185 morning-peak day is Very Poor, trace cites measured mean", () => {
    const prof = { kids: true, elderly: false, asthma: false, pregnant: false,
      outdoorHours: 3, commute: "two-wheeler", fuel: "biomass", seal: "average",
      purifier: true, incense: true, sweep: true, exhaust: true };
    const plan = Vayu.computePlanLive(prof, Vayu.makeSeries(185, "morning-peak"));
    assert.strictEqual(plan.band.name, "Very Poor");
    assert(plan.trace[0].includes("modelled 24-hour mean PM2.5 185"));
    assert(plan.trace.some((x) => x.includes("Live data: 24 hourly PM2.5 values")));
    assert(plan.planned <= plan.baseline);
  });

  t("computePlanLive: same profile, flat vs morning-peak shapes differ", () => {
    const prof = { kids: false, elderly: false, asthma: false, pregnant: false,
      outdoorHours: 3, commute: "two-wheeler", fuel: "lpg", seal: "average",
      purifier: false, incense: false, sweep: false, exhaust: true };
    const a = Vayu.computePlanLive(prof, Vayu.makeSeries(185, "morning-peak"));
    const b = Vayu.computePlanLive(prof, Vayu.makeSeries(185, "flat"));
    assert.notStrictEqual(a.baseline, b.baseline);
  });

  t("live grid: 6 levels x 3 shapes x purifier on/off = 36 profiles, 0 violations", () => {
    let bad = 0;
    for (const level of [15, 45, 75, 105, 185, 300])
      for (const shape of ["morning-peak", "midday-best", "flat"])
        for (const pur of [false, true]) {
          const series = Vayu.makeSeries(level, shape);
          const prof = { kids: true, elderly: false, asthma: false, pregnant: false,
            outdoorHours: 3, commute: "two-wheeler", fuel: "biomass", seal: "average",
            purifier: pur, incense: true, sweep: true, exhaust: true };
          const plan = Vayu.computePlanLive(prof, series);
          const dayH = plan.state.peakH + plan.state.normH + plan.state.inDayH + plan.state.inNightH;
          if (Math.abs(dayH - 24) > 0.001) bad++;
          if (plan.planned > plan.baseline + 0.001) bad++;
          if (plan.planned < 0 || plan.baseline < 0) bad++;
          if (plan.items.some((i) => i.saved < -0.001)) bad++;
        }
    assert.strictEqual(bad, 0);
  });

  t("manual grid: 8 AQI x 7 outdoor-hours x 3 seals x purifier = 336 profiles, 0 violations", () => {
    let bad = 0;
    for (const aqi of [40, 90, 150, 250, 320, 380, 450, 500])
      for (const oh of [0, 1, 2, 3, 4, 6, 8])
        for (const seal of ["leaky", "average", "sealed"])
          for (const pur of [false, true]) {
            const prof = { kids: false, elderly: false, asthma: false, pregnant: false,
              outdoorHours: oh, commute: "two-wheeler", fuel: "lpg", seal,
              purifier: pur, incense: false, sweep: false, exhaust: true };
            const plan = Vayu.computePlan(prof, aqi);
            const dayH = plan.state.peakH + plan.state.normH + plan.state.inDayH + plan.state.inNightH;
            if (Math.abs(dayH - 24) > 0.001) bad++;
            if (plan.planned > plan.baseline + 0.001) bad++;
            if (plan.planned < 0 || plan.baseline < 0) bad++;
            if (plan.items.some((i) => i.saved < -0.001)) bad++;
          }
    assert.strictEqual(bad, 0);
  });

  t("parse: null PM2.5 rejected", () => {
    const f = fixture();
    f.hourly.pm2_5[3] = null;
    assert.strictEqual(Vayu.parseAirQuality(f, "2026-11-27T00:00"), null);
  });

  t("parse: negative PM2.5 rejected", () => {
    const f = fixture();
    f.hourly.pm2_5[3] = -5;
    assert.strictEqual(Vayu.parseAirQuality(f, "2026-11-27T00:00"), null);
  });

  t("parse: 23 values rejected (exactly 24 required)", () => {
    const f = fixture();
    f.hourly.time = f.hourly.time.slice(0, 23);
    f.hourly.pm2_5 = f.hourly.pm2_5.slice(0, 23);
    f.hourly.european_aqi = f.hourly.european_aqi.slice(0, 23);
    assert.strictEqual(Vayu.parseAirQuality(f, "2026-11-27T00:00"), null);
  });

  t("isValidSeries: 24 finite non-negative values only", () => {
    const good = { pm25: new Array(24).fill(100), euAqi: new Array(24).fill(80) };
    assert.strictEqual(Vayu.isValidSeries(good), true);
    assert.strictEqual(Vayu.isValidSeries({ pm25: new Array(23).fill(100), euAqi: new Array(23).fill(80) }), false);
    assert.strictEqual(Vayu.isValidSeries({ pm25: new Array(24).fill(null), euAqi: new Array(24).fill(80) }), false);
    assert.strictEqual(Vayu.isValidSeries({ pm25: new Array(24).fill(-1), euAqi: new Array(24).fill(80) }), false);
    assert.strictEqual(Vayu.isValidSeries({ pm25: new Array(24).fill(100) }), false);
    assert.strictEqual(Vayu.isValidSeries(null), false);
  });

  t("istParts: 13:00 UTC is 18:30 IST in any runtime timezone", () => {
    const p = Vayu.istParts(new Date("2026-11-27T13:00:00.000Z"));
    assert.strictEqual(p.hour, 18);
    assert.strictEqual(p.minute, 30);
    assert.strictEqual(p.day, 27);
  });

  t("ageStatus: live within 60 min, stale after, offline with no cache", () => {
    const now = Date.now();
    assert.strictEqual(Vayu.ageStatus(now - 30 * 60000, now, true), "live");
    assert.strictEqual(Vayu.ageStatus(now - 60 * 60000, now, true), "live");
    assert.strictEqual(Vayu.ageStatus(now - 61 * 60000, now, true), "stale");
    assert.strictEqual(Vayu.ageStatus(null, now, false), "offline");
    assert.strictEqual(Vayu.ageStatus(null, now, true), "stale");
  });

  t("bestWorstWindows: flat series ties worst and best on the same window", () => {
    const bw = Vayu.bestWorstWindows(Vayu.makeSeries(105, "flat"));
    assert.strictEqual(bw.worst.start, bw.best.start);
  });

  t("timelineFor: morning-peak series derives the windows from the data", () => {
    const series = Vayu.makeSeries(185, "morning-peak");
    const tl = Vayu.timelineFor({ min: 301, max: 400, name: "Very Poor" }, { kids: false }, series);
    assert(tl[0].time.indexOf("05:00") === 0, "worst window starts 05:00, got " + tl[0].time);
    assert(tl[0].title.includes("from today's forecast"));
  });

  t("timelineFor: pregnant counts as vulnerable", () => {
    const tl = Vayu.timelineFor({ min: 301, max: 400, name: "Very Poor" }, { pregnant: true });
    assert(tl[1].text.includes("Children and elders stay in"));
  });

  t("computePlan: unticked items return as disabledItems with would-be savings", () => {
    const prof = { kids: true, elderly: false, asthma: false, pregnant: false,
      outdoorHours: 3, commute: "two-wheeler", fuel: "biomass", seal: "average",
      purifier: true, incense: true, sweep: true, exhaust: true };
    const all = ["mask", "shift", "wfh", "kids-in", "metro", "cook-lpg", "exhaust",
      "ventilate", "seal-night", "purifier", "no-incense", "wet-mop", "plants-note"];
    const plan = Vayu.computePlan(prof, 450, new Set(all.filter((id) => id !== "mask")));
    assert(!plan.items.some((i) => i.id === "mask"));
    const dis = plan.disabledItems.find((i) => i.id === "mask");
    assert(dis && dis.saved > 0, "mask disabled with a would-be saving");
  });

  await ta("fetchAirQuality: timeout covers a stalled res.json()", async () => {
    // The stub models a real fetch: its json() rejects when the abort
    // signal fires (a real body stream aborts the same way).
    const stub = async (url, opts) => ({
      ok: true,
      json: async () => new Promise((resolve, reject) => {
        const t = setTimeout(() => resolve(fixture()), 20000);
        if (opts && opts.signal) opts.signal.addEventListener("abort", () => {
          clearTimeout(t);
          reject(new Error("aborted"));
        });
      }),
    });
    const t0 = Date.now();
    await assert.rejects(Vayu.fetchAirQuality(25.59, 85.13, stub, { timeoutMs: 50 }), /abort/i);
    assert(Date.now() - t0 < 5000, "aborted promptly, took " + (Date.now() - t0) + " ms");
  });

  await ta("fetchAirQuality: aborted outer signal rejects as superseded", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const stub = async () => ({ ok: true, json: async () => fixture() });
    await assert.rejects(
      Vayu.fetchAirQuality(25.59, 85.13, stub, { signal: ctrl.signal }),
      /superseded/);
  });

  await ta("callAssistant: stubbed provider returns a normalised plan (standard messages format)", async () => {
    const seen = {};
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, opts) => {
      seen.url = url;
      seen.body = JSON.parse(opts.body);
      seen.auth = opts.headers.Authorization;
      return { ok: true, json: async () => ({
        band: { name: "Very Poor", pm25: 185 }, budget: 1440,
        baseline_exposure: 2100, planned_exposure: 1350,
        recommendations: [{ id: "mask", group: "Daily routines", title: "Mask", detail: "d", saved: 400, cost: "Low cost" }],
        timeline: [], reasoning_trace: ["trace line"],
      }) };
    };
    try {
      Vayu.setProvider({ endpoint: "https://example.invalid/v1/chat/completions", key: "sk-test", model: "test-model" });
      const prof = { kids: false, outdoorHours: 3, commute: "car", fuel: "lpg", seal: "average" };
      const plan = await Vayu.callAssistant(prof, 320);
      assert.strictEqual(seen.url, "https://example.invalid/v1/chat/completions");
      assert.strictEqual(seen.body.model, "test-model");
      assert(Array.isArray(seen.body.messages) && seen.body.messages.length === 2);
      assert.strictEqual(seen.body.messages[0].role, "system");
      assert.strictEqual(seen.body.messages[1].role, "user");
      assert(seen.body.messages[0].content.includes("Use ONLY the data in the user message"));
      assert.strictEqual(seen.auth, "Bearer sk-test");
      assert.strictEqual(plan.baseline, 2100);
      assert.strictEqual(plan.planned, 1350);
      assert.strictEqual(plan.items[0].id, "mask");
      assert.deepStrictEqual(plan.trace, ["trace line"]);
    } finally {
      globalThis.fetch = realFetch;
      Vayu.setProvider(null);
    }
  });

  await ta("callAssistant: rejects with no provider configured", async () => {
    Vayu.setProvider(null);
    await assert.rejects(Vayu.callAssistant({}, 320), /No GenAI provider configured/);
  });

  await ta("callAssistant: rejects a reply that breaks the contract", async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ plan: {} }) });
    try {
      Vayu.setProvider({ endpoint: "https://example.invalid/v1/chat/completions" });
      await assert.rejects(Vayu.callAssistant({}, 320), /did not match the plan contract/);
    } finally {
      globalThis.fetch = realFetch;
      Vayu.setProvider(null);
    }
  });

  t("systemPrompt contains the three template rules the subset omitted", () => {
    const sp = Vayu.systemPrompt();
    assert(sp.includes("Use ONLY the data in the user message"));
    assert(sp.includes("MORE than a masked hour outdoors"));
    assert(sp.includes("over budget even after every action"));
  });

  t("in-app self-checks: 23/23 pass in Node", () => {
    const res = Vayu.runSelfChecks();
    const fails = res.filter((r) => !r.pass);
    assert.strictEqual(res.length, 23, "expected 23 checks, got " + res.length);
    assert.strictEqual(fails.length, 0, "failing: " + fails.map((f) => f.name).join("; "));
  });

  console.log("\nALL " + passed + " NODE TESTS PASSED");
})().catch((e) => {
  console.error("\nTEST FAILURE:", e);
  process.exit(1);
});
