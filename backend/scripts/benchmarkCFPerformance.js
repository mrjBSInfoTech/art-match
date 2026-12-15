import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

import { recommendArtworks } from "../collaborativeFiltering/recommender.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(BACKEND_ROOT, "cf-evaluation-output");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env"), quiet: true });

function getArg(flag, fallback = "") {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith("--")) {
    return process.argv[idx + 1].trim();
  }
  return fallback;
}

const rawApiUrl = String(
  getArg("--api-url") ||
    process.env.CF_API_URL ||
    process.env.API_URL ||
    "",
)
  .trim()
  .replace(/\/+$/, "");

const API_BASE_URL =
  rawApiUrl && !/^https?:\/\//i.test(rawApiUrl)
    ? `${/^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(rawApiUrl) ? "http" : "https"}://${rawApiUrl}`
    : rawApiUrl;

const BUYER_USERNAME = String(
  getArg("--username") || process.env.CF_TEST_USERNAME || "",
).trim();
const BUYER_PASSWORD = String(
  getArg("--password") || process.env.CF_TEST_PASSWORD || "",
);
const REQUEST_COUNT = Math.max(
  10,
  Number(getArg("--requests") || process.env.CF_REQUEST_COUNT || 50) || 50,
);
const TOP_K = Math.max(1, Number(getArg("--top-k") || 10) || 10);
const WARMUP_COUNT = 2;
const TARGET_MS = 2000;

function percentile(sortedValues, p) {
  if (!sortedValues.length) return 0;
  const idx = (p / 100) * (sortedValues.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sortedValues[lower];
  return sortedValues[lower] + (sortedValues[upper] - sortedValues[lower]) * (idx - lower);
}

function summarizeTimings(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    count: sorted.length,
    min: sorted[0] ?? 0,
    mean: sorted.length ? sum / sorted.length : 0,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    max: sorted[sorted.length - 1] ?? 0,
  };
}

function fmtMs(ms) {
  return `${ms.toFixed(2)} ms`;
}

function fmtSec(ms) {
  return `${(ms / 1000).toFixed(3)} s`;
}

function csvEscape(value) {
  const text = value == null ? "" : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function writeCsv(filePath, headers, rows) {
  const lines = [
    headers.map(csvEscape).join(","),
    ...rows.map((row) => headers.map((header) => csvEscape(row[header])).join(",")),
  ];
  fs.writeFileSync(filePath, `${lines.join("\n")}\n`, "utf8");
}

function parseSimpleCsv(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, "utf8").trim();
  if (!raw) return [];
  const lines = raw.split(/\r?\n/);
  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const parts = line.split(",");
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (parts[i] ?? "").trim();
    });
    return obj;
  });
}

async function loginBuyer(apiBaseUrl, username, password) {
  const response = await fetch(`${apiBaseUrl}/api/buyer/authenticate/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
    body: JSON.stringify({ username, password }),
    signal: AbortSignal.timeout(30000),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.token) {
    throw new Error(
      `Buyer login failed (HTTP ${response.status}): ${payload?.message || "No token returned"}`,
    );
  }
  return {
    token: payload.token,
    customerId: payload.customer_id,
    username: payload.username,
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJsonWithRetry(url, options, maxRetries = 2) {
  let attempt = 0;
  let retriesUsed = 0;
  while (true) {
    const start = performance.now();
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(30000),
      });
      const body = await res.json().catch(() => ({}));
      const elapsed = performance.now() - start;
      return { res, body, elapsed, retriesUsed };
    } catch (err) {
      attempt += 1;
      if (attempt > maxRetries) {
        const cause = err?.cause?.code || err?.cause?.message || "";
        throw new Error(
          `${err?.message || "fetch failed"}${cause ? ` (${cause})` : ""}`,
        );
      }
      retriesUsed += 1;
      await sleep(300 * attempt);
    }
  }
}

async function measureApiScenario({ apiBaseUrl, scenarioLabel, token = null }) {
  const url = `${apiBaseUrl}/api/buyer/recommendations?top_k=${TOP_K}`;
  const headers = { Accept: "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // Warm-up requests (not included in steady-state stats, recorded separately)
  const warmupMs = [];
  for (let i = 0; i < WARMUP_COUNT; i += 1) {
    const { res, elapsed } = await fetchJsonWithRetry(url, { headers });
    if (!res.ok) {
      throw new Error(`Warm-up request failed with HTTP ${res.status} on ${url}`);
    }
    warmupMs.push(elapsed);
    await sleep(100);
  }

  const timings = [];
  const rawRows = [];
  let cfStrategyItems = 0;
  let fallbackStrategyItems = 0;
  let totalRetries = 0;
  let lastCount = 0;

  for (let i = 1; i <= REQUEST_COUNT; i += 1) {
    const { res, body, elapsed, retriesUsed } = await fetchJsonWithRetry(url, { headers });
    totalRetries += retriesUsed;

    if (!res.ok) {
      throw new Error(`Request #${i} failed with HTTP ${res.status}: ${body?.message || ""}`);
    }

    const recs = Array.isArray(body?.recommendations) ? body.recommendations : [];
    const cfCount = recs.filter((r) => r.recommendation_strategy === "item_based_cf").length;
    const fbCount = recs.filter((r) => r.recommendation_strategy === "popular_fallback").length;
    cfStrategyItems += cfCount;
    fallbackStrategyItems += fbCount;
    lastCount = recs.length;

    timings.push(elapsed);
    rawRows.push({
      scenario: scenarioLabel,
      request_number: i,
      http_status: res.status,
      duration_ms: Number(elapsed.toFixed(2)),
      returned_items: recs.length,
      cf_items: cfCount,
      fallback_items: fbCount,
    });

    if (i % 10 === 0 || i === REQUEST_COUNT) {
      console.log(`  [${scenarioLabel}] ${i}/${REQUEST_COUNT} done (last: ${elapsed.toFixed(0)} ms)`);
    }
    await sleep(100);
  }

  return {
    scenarioLabel,
    warmupFirstMs: warmupMs[0] ?? 0,
    stats: summarizeTimings(timings),
    avgCfItems: cfStrategyItems / REQUEST_COUNT,
    avgFallbackItems: fallbackStrategyItems / REQUEST_COUNT,
    totalRetries,
    lastCount,
    rawRows,
  };
}

/**
 * Scales the real exported Railway dataset by factor (1x, 2x, 5x) in memory
 * (without touching Railway MySQL) to measure pure CF algorithm scaling.
 */
function runScalingBenchmark() {
  const rawCsvPath = path.join(OUTPUT_DIR, "cf_interactions_raw.csv");
  const matrixCsvPath = path.join(OUTPUT_DIR, "cf_user_matrix.csv");

  const rawRows = parseSimpleCsv(rawCsvPath);
  const matrixRows = parseSimpleCsv(matrixCsvPath);
  if (!rawRows.length) {
    return null;
  }

  const baseInteractions = rawRows.map((row) => ({
    customerId: String(row.customer_id),
    artworkId: String(row.artwork_id),
    favorited: row.action_type === "favorite",
    inCart: row.action_type === "cart",
    purchased: row.action_type === "purchase",
    rating: row.action_type === "rating" ? Number(row.weight) || 0 : 0,
  }));

  const uniqueActiveUsers = [...new Set(baseInteractions.map((r) => r.customerId))];
  const uniqueArtworks = [
    ...new Set([
      ...baseInteractions.map((r) => r.artworkId),
      ...matrixRows.map((r) => String(r.artwork_id)),
    ]),
  ];
  // Pad to 100 available artworks if any artworks had 0 interactions in raw CSV
  while (uniqueArtworks.length < 100) {
    uniqueArtworks.push(`uninteracted_${uniqueArtworks.length + 1}`);
  }

  const scales = [1, 2, 5];
  const results = [];

  for (const scale of scales) {
    const scaledInteractions = [];
    const scaledArtworkIds = [];
    const scaledUsers = [];

    for (let copy = 0; copy < scale; copy += 1) {
      const prefix = copy === 0 ? "" : `s${copy}_`;
      for (const artId of uniqueArtworks) {
        scaledArtworkIds.push(`${prefix}${artId}`);
      }
      for (const userId of uniqueActiveUsers) {
        scaledUsers.push(`${prefix}${userId}`);
      }
      for (const row of baseInteractions) {
        scaledInteractions.push({
          ...row,
          customerId: `${prefix}${row.customerId}`,
          artworkId: `${prefix}${row.artworkId}`,
        });
      }
    }

    // Warm-up V8 JIT
    for (let w = 0; w < 5; w += 1) {
      recommendArtworks({
        interactionRows: scaledInteractions,
        targetCustomerId: scaledUsers[w % scaledUsers.length],
        availableArtworkIds: scaledArtworkIds,
        topK: TOP_K,
      });
    }

    const timings = [];
    for (let i = 0; i < REQUEST_COUNT; i += 1) {
      const targetUser = scaledUsers[i % scaledUsers.length];
      const start = performance.now();
      recommendArtworks({
        interactionRows: scaledInteractions,
        targetCustomerId: targetUser,
        availableArtworkIds: scaledArtworkIds,
        topK: TOP_K,
      });
      timings.push(performance.now() - start);
    }

    results.push({
      scale: `${scale}x`,
      activeUsers: scaledUsers.length,
      artworks: scaledArtworkIds.length,
      interactions: scaledInteractions.length,
      stats: summarizeTimings(timings),
    });
  }

  return results;
}

async function main() {
  if (!API_BASE_URL) {
    console.error(
      "Missing live API URL. Run with:\n" +
        '  $env:CF_API_URL = "https://your-railway-backend-url"\n' +
        '  $env:CF_TEST_USERNAME = "your_active_buyer_username"\n' +
        '  $env:CF_TEST_PASSWORD = "your_active_buyer_password"\n' +
        "  node scripts/benchmarkCFPerformance.js",
    );
    process.exit(1);
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const apiScenarios = [];
  const allRawRows = [];

  console.log(`Target API: ${API_BASE_URL}/api/buyer/recommendations?top_k=${TOP_K}`);
  console.log(`Requests per scenario: ${REQUEST_COUNT} (+ ${WARMUP_COUNT} warm-up)\n`);

  // 1. Logged-in Active Buyer (Item-Based CF)
  if (BUYER_USERNAME && BUYER_PASSWORD) {
    console.log(`Logging in as buyer "${BUYER_USERNAME}"...`);
    const auth = await loginBuyer(API_BASE_URL, BUYER_USERNAME, BUYER_PASSWORD);
    console.log(
      `Authenticated as customer_id=${auth.customerId}. Running ${REQUEST_COUNT} CF API requests...`,
    );
    const cfApiResult = await measureApiScenario({
      apiBaseUrl: API_BASE_URL,
      scenarioLabel: "Logged-in Buyer (Item-Based CF, 1x Live)",
      token: auth.token,
    });
    apiScenarios.push(cfApiResult);
    allRawRows.push(...cfApiResult.rawRows);
  } else {
    console.log(
      "Skipping authenticated buyer scenario (set CF_TEST_USERNAME and CF_TEST_PASSWORD to include it).",
    );
  }

  // 2. Guest / Cold-Start User
  console.log(`Running ${REQUEST_COUNT} Guest / Cold-Start API requests...`);
  const guestApiResult = await measureApiScenario({
    apiBaseUrl: API_BASE_URL,
    scenarioLabel: "Guest / Cold-Start (Popularity Fallback, 1x Live)",
    token: null,
  });
  apiScenarios.push(guestApiResult);
  allRawRows.push(...guestApiResult.rawRows);

  // 3. In-memory Algorithm Scaling Benchmark (1x, 2x, 5x real exported dataset)
  console.log(`Running 1x / 2x / 5x algorithm scaling benchmark (${REQUEST_COUNT} runs each)...`);
  const scalingResults = runScalingBenchmark();

  const rawCsvPath = path.join(OUTPUT_DIR, "cf_performance_raw.csv");
  const reportMdPath = path.join(OUTPUT_DIR, "cf_performance_report.md");

  writeCsv(
    rawCsvPath,
    [
      "scenario",
      "request_number",
      "http_status",
      "duration_ms",
      "returned_items",
      "cf_items",
      "fallback_items",
    ],
    allRawRows,
  );

  const liveCfBaseline = apiScenarios[0];
  const scale1xComputeMean = scalingResults?.[0]?.stats.mean ?? 0;
  const scale1xComputeP95 = scalingResults?.[0]?.stats.p95 ?? 0;

  const lines = [
    "# Art-Match Collaborative Filtering — Performance Testing Report",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Endpoint Tested: \`GET ${API_BASE_URL}/api/buyer/recommendations?top_k=${TOP_K}\``,
    `Requests per Scenario: ${REQUEST_COUNT} (+ ${WARMUP_COUNT} warm-up requests)`,
    `Thesis Target: Load time < ${TARGET_MS} ms (2.000 seconds)`,
    "",
    "## 1. Live End-to-End API Response Time (Railway Server, 1x Real Data)",
    "",
    "| Test Scenario | Requests (N) | Cold 1st Request | Average (Mean) | Median (p50) | 95th Percentile (p95) | Min | Max | Strategy Split | Pass (< 2,000 ms)? |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---|---|",
    ...apiScenarios.map((s) => {
      const passed = s.stats.mean < TARGET_MS && s.stats.p95 < TARGET_MS;
      const strategyText = `${s.avgCfItems.toFixed(1)} CF / ${s.avgFallbackItems.toFixed(1)} Fallback`;
      return `| ${s.scenarioLabel} | ${s.stats.count} | ${fmtMs(s.warmupFirstMs)} | **${fmtMs(s.stats.mean)}** (${fmtSec(s.stats.mean)}) | ${fmtMs(s.stats.p50)} | **${fmtMs(s.stats.p95)}** (${fmtSec(s.stats.p95)}) | ${fmtMs(s.stats.min)} | ${fmtMs(s.stats.max)} | ${strategyText} | **${passed ? "PASS" : "EXCEEDS TARGET"}** |`;
    }),
    "",
  ];

  if (scalingResults) {
    lines.push(
      "## 2. Algorithm Scalability Benchmark (1x, 2x, 5x Cloned Real Dataset — Read-Only)",
      "",
      "Measured `recommendArtworks()` execution directly on 1x, 2x, and 5x copies of your exported Railway dataset in memory (without modifying Railway MySQL), plus projected total API time based on your live 1x network+DB overhead.",
      "",
      "| Data Scale | Active Users | Artworks | Interactions | CF Compute Mean | CF Compute p95 | Projected End-to-End Mean | Projected End-to-End p95 | Pass (< 2,000 ms)? |",
      "|---|---:|---:|---:|---:|---:|---:|---:|---|",
      ...scalingResults.map((r) => {
        const extraMean = Math.max(0, r.stats.mean - scale1xComputeMean);
        const extraP95 = Math.max(0, r.stats.p95 - scale1xComputeP95);
        const projMean = (liveCfBaseline?.stats.mean ?? 0) + extraMean;
        const projP95 = (liveCfBaseline?.stats.p95 ?? 0) + extraP95;
        const passed = projMean < TARGET_MS && projP95 < TARGET_MS;
        return `| **${r.scale}** | ${r.activeUsers} | ${r.artworks} | ${r.interactions} | ${fmtMs(r.stats.mean)} | ${fmtMs(r.stats.p95)} | **${fmtMs(projMean)}** | **${fmtMs(projP95)}** | **${passed ? "PASS" : "EXCEEDS TARGET"}** |`;
      }),
      "",
    );
  }

  const allLivePassed = apiScenarios.every(
    (s) => s.stats.mean < TARGET_MS && s.stats.p95 < TARGET_MS,
  );
  lines.push(
    "### Thesis Target Check",
    `- **End-to-End Load Time < 2,000 ms (2 seconds):** ${allLivePassed ? "PASS" : "NEEDS OPTIMIZATION"}`,
    "",
  );

  const reportText = lines.join("\n");
  fs.writeFileSync(reportMdPath, reportText, "utf8");

  console.log("\n" + reportText);
  console.log("Saved files:");
  console.log(`  - ${rawCsvPath}`);
  console.log(`  - ${reportMdPath}`);
}

main().catch((error) => {
  const cause = error?.cause?.code || error?.cause?.message || "";
  console.error(
    "Performance benchmark failed:",
    `${error?.message || error}${cause ? ` (${cause})` : ""}`,
  );
  process.exit(1);
});
