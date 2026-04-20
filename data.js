// ── Synthetic Data Generation ──────────────────────────────────────────────
// N=12 families × 16 weeks = 192 sessions
// All data is synthetic but realistic

const DEMOGRAPHICS = ["Emirati", "South Asian expat", "Arab expat"];
const FAMILY_DEMOGRAPHICS = {
  F001: "Emirati",       F002: "Emirati",       F003: "Emirati",       F004: "Emirati",
  F005: "South Asian expat", F006: "South Asian expat", F007: "South Asian expat", F008: "South Asian expat",
  F009: "Arab expat",    F010: "Arab expat",    F011: "Arab expat",    F012: "Arab expat"
};

// Seeded pseudo-random for reproducibility
function seededRandom(seed) {
  let s = seed;
  return function() {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 4294967296;
  };
}

function generateData() {
  const data = [];
  const familySeeds = {
    F001: 42, F002: 137, F003: 259, F004: 371,
    F005: 483, F006: 591, F007: 603, F008: 717,
    F009: 829, F010: 941, F011: 1053, F012: 1167
  };

  // Base HRV by family (family-specific baseline)
  const familyBaselines = {
    F001: 58, F002: 62, F003: 55, F004: 67,
    F005: 61, F006: 54, F007: 70, F008: 59,
    F009: 64, F010: 57, F011: 66, F012: 52
  };

  const families = Object.keys(familySeeds);

  families.forEach(fid => {
    const rng = seededRandom(familySeeds[fid]);
    const baseline = familyBaselines[fid];
    const demographic = FAMILY_DEMOGRAPHICS[fid];

    // Family-level trend slope (some families improve more)
    const trendSlope = 0.4 + rng() * 0.8; // 0.4–1.2 ms/week

    // Running sum for running average
    let runningSum = 0;
    const weeklyHRV = [];

    for (let week = 1; week <= 16; week++) {
      // HRV: baseline + trend + noise
      const noise = (rng() - 0.5) * 14;
      const hrv_mean = Math.max(45, Math.min(85,
        baseline + trendSlope * (week - 1) + noise
      ));

      // Credible interval: wider early, narrower later
      const ciWidth = 6 + 8 * Math.exp(-week / 6); // narrows with observations
      const hrv_lower = Math.max(35, hrv_mean - ciWidth * (0.9 + rng() * 0.2));
      const hrv_upper = Math.min(95, hrv_mean + ciWidth * (0.9 + rng() * 0.2));

      weeklyHRV.push(hrv_mean);
      runningSum += hrv_mean;
      const running_mean = runningSum / week;

      // EDA: inversely correlated with HRV loosely, plus noise
      const eda_peak_count = Math.round(
        Math.max(3, Math.min(18, 14 - (hrv_mean - 45) / 5 + (rng() - 0.5) * 6))
      );

      // Sync score: demographic-shifted + week trend + noise
      const demoShift = demographic === "Emirati" ? 0.05 : demographic === "South Asian expat" ? -0.03 : 0.01;
      const sync_score = Math.max(0, Math.min(1,
        0.45 + demoShift + trendSlope * 0.01 * week + (rng() - 0.5) * 0.28
      ));

      // Engagement label
      let engagement_label;
      if (sync_score > 0.65) engagement_label = "High Engagement";
      else if (sync_score >= 0.35) engagement_label = "Moderate Engagement";
      else engagement_label = "Low Engagement";

      // Annotation flag (~20%)
      const annotation_flag = rng() < 0.20;

      data.push({
        family_id: fid,
        week,
        demographic,
        hrv_mean: +hrv_mean.toFixed(2),
        hrv_lower: +hrv_lower.toFixed(2),
        hrv_upper: +hrv_upper.toFixed(2),
        eda_peak_count,
        sync_score: +sync_score.toFixed(3),
        engagement_label,
        annotation_flag,
        running_mean: +running_mean.toFixed(2)
      });
    }
  });

  return data;
}

const ALL_DATA = generateData();
const FAMILIES = Object.keys(FAMILY_DEMOGRAPHICS);
