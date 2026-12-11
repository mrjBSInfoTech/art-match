import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

import {
  buildScoreMatrices,
  recommendArtworks,
} from "../collaborativeFiltering/recommender.js";
import {
  INTERACTION_WEIGHTS,
  computePreferenceScore,
} from "../collaborativeFiltering/interactionWeights.js";
import {
  getArtworkSoldOutSql,
  getArtworkSoldQuantitySql,
  getCompletedOrderCondition,
} from "../utils/artworkAvailability.js";
import { enrichArtworksWithOptionStock } from "../utils/inventoryStock.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");

// Capture any URL passed directly in the terminal BEFORE loading backend/.env
// so Railway's MYSQL_PUBLIC_URL always takes precedence over local DB_HOST.
const cliUrlArgIndex = process.argv.indexOf("--url");
const cliUrl =
  cliUrlArgIndex !== -1 && process.argv[cliUrlArgIndex + 1]
    ? process.argv[cliUrlArgIndex + 1].trim()
    : "";
const shellRailwayUrl = String(
  cliUrl ||
    process.env.RAILWAY_MYSQL_URL ||
    process.env.MYSQL_PUBLIC_URL ||
    process.env.MYSQL_URL ||
    process.env.DATABASE_URL ||
    "",
).trim();

dotenv.config({ path: path.join(BACKEND_ROOT, ".env"), quiet: true });

const TOP_K = 10;
const TEST_RATIO = 0.2;
const MIN_INTERACTIONS_FOR_SPLIT = 5;
const SEEDS = [101, 202, 303, 404, 505];

function parseMysqlUrl(urlString) {
  const parsed = new URL(urlString);
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 3306,
    user: decodeURIComponent(parsed.username || ""),
    password: decodeURIComponent(parsed.password || ""),
    database: parsed.pathname.replace(/^\//, ""),
  };
}

function resolveEnvDbConfig(env = process.env) {
  const urlString = String(
    env.MYSQL_PUBLIC_URL || env.MYSQL_URL || env.DATABASE_URL || "",
  ).trim();
  if (urlString) {
    return parseMysqlUrl(urlString);
  }
  const hasExplicitDbHost = Boolean(String(env.DB_HOST || "").trim());
  if (hasExplicitDbHost) {
    const rawPort = Number(String(env.DB_PORT || "").trim());
    return {
      host: String(env.DB_HOST).trim() === "localhost" ? "127.0.0.1" : String(env.DB_HOST).trim(),
      port: Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 3306,
      user: String(env.DB_USER || "").trim() || undefined,
      password: env.DB_PASSWORD,
      database: String(env.DB_NAME || "").trim() || undefined,
    };
  }
  const rawPort = Number(String(env.MYSQLPORT || "").trim());
  return {
    host: String(env.MYSQLHOST || "").trim() || undefined,
    port: Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 3306,
    user: String(env.MYSQLUSER || "").trim() || undefined,
    password: env.MYSQLPASSWORD,
    database: String(env.MYSQLDATABASE || "").trim() || undefined,
  };
}

function getConnectionConfig() {
  if (shellRailwayUrl) {
    return {
      source: "MYSQL_PUBLIC_URL / CLI URL",
      config: parseMysqlUrl(shellRailwayUrl),
    };
  }

  return {
    source: "backend/.env",
    config: resolveEnvDbConfig(process.env),
  };
}

// Deterministic PRNG (Mulberry32) so 80/20 splits are 100% reproducible for thesis review
function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed(items, seed) {
  const copy = [...items];
  const rand = createSeededRandom(seed);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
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

function formatPct(value) {
  return `${(value * 100).toFixed(2)}%`;
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * Popularity-only baseline ranking (identical to recommender.js fallback logic,
 * without any item-based personalization).
 */
function recommendByPopularity({
  trainInteractionRows,
  excludedArtworkIds,
  availableArtworkIds,
  topK = TOP_K,
}) {
  const { itemScores } = buildScoreMatrices(trainInteractionRows);
  const excluded = new Set(excludedArtworkIds.map(String));

  return availableArtworkIds
    .map(String)
    .filter((artworkId) => !excluded.has(artworkId))
    .map((artworkId) => {
      const buyers = itemScores[artworkId] || {};
      const totalPoints = Object.values(buyers).reduce((sum, pts) => sum + pts, 0);
      return { artworkId, score: totalPoints };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

function evaluateSplit({
  seed,
  combinedPairsByUser,
  availableArtworkIds,
  availableArtworkSet,
}) {
  const trainRows = [];
  const testTargetsByUser = new Map();
  const trainIdsByUser = new Map();

  for (const [customerId, pairs] of combinedPairsByUser.entries()) {
    const availablePairs = pairs.filter((pair) =>
      availableArtworkSet.has(String(pair.artworkId)),
    );
    const unavailablePairs = pairs.filter(
      (pair) => !availableArtworkSet.has(String(pair.artworkId)),
    );

    // Keep any unavailable-artwork interactions in training history only
    for (const pair of unavailablePairs) {
      trainRows.push(pair);
    }

    if (availablePairs.length < MIN_INTERACTIONS_FOR_SPLIT) {
      for (const pair of availablePairs) {
        trainRows.push(pair);
      }
      continue;
    }

    const userSeed = seed * 1000003 + Number(customerId) * 97;
    const shuffled = shuffleWithSeed(availablePairs, userSeed);
    const testCount = Math.max(1, Math.round(shuffled.length * TEST_RATIO));
    const splitIndex = shuffled.length - testCount;

    const userTrain = shuffled.slice(0, splitIndex);
    const userTest = shuffled.slice(splitIndex);

    for (const pair of userTrain) {
      trainRows.push(pair);
    }

    trainIdsByUser.set(
      customerId,
      userTrain.map((pair) => String(pair.artworkId)),
    );
    testTargetsByUser.set(
      customerId,
      new Set(userTest.map((pair) => String(pair.artworkId))),
    );
  }

  const cfHits = [];
  const cfPrecisions = [];
  const cfRecalls = [];
  const cfSlotRatios = [];

  const popHits = [];
  const popPrecisions = [];
  const popRecalls = [];

  const coldStartHoldoutHits = [];
  const coldStartHoldoutPrecisions = [];
  const coldStartHoldoutRecalls = [];

  for (const [customerId, testSet] of testTargetsByUser.entries()) {
    // 1. Item-Based CF (your actual production recommender)
    const cfRecs = recommendArtworks({
      interactionRows: trainRows,
      targetCustomerId: customerId,
      availableArtworkIds,
      topK: TOP_K,
    });
    const cfHitCount = cfRecs.filter((rec) => testSet.has(String(rec.artworkId))).length;
    const cfStrategyCount = cfRecs.filter((rec) => rec.strategy === "item_based_cf").length;
    cfHits.push(cfHitCount >= 1 ? 1 : 0);
    cfPrecisions.push(cfHitCount / TOP_K);
    cfRecalls.push(cfHitCount / testSet.size);
    cfSlotRatios.push(cfRecs.length ? cfStrategyCount / cfRecs.length : 0);

    // 2. Popularity-Only Baseline (excluding the same training artworks)
    const popRecs = recommendByPopularity({
      trainInteractionRows: trainRows,
      excludedArtworkIds: trainIdsByUser.get(customerId) || [],
      availableArtworkIds,
      topK: TOP_K,
    });
    const popHitCount = popRecs.filter((rec) => testSet.has(String(rec.artworkId))).length;
    popHits.push(popHitCount >= 1 ? 1 : 0);
    popPrecisions.push(popHitCount / TOP_K);
    popRecalls.push(popHitCount / testSet.size);

    // 3. Cold-Start Fallback Simulation (pretend this user has 0 history -> guest/new user)
    const coldRecs = recommendArtworks({
      interactionRows: trainRows,
      targetCustomerId: null,
      availableArtworkIds,
      topK: TOP_K,
    });
    const coldHitCount = coldRecs.filter((rec) => testSet.has(String(rec.artworkId))).length;
    coldStartHoldoutHits.push(coldHitCount >= 1 ? 1 : 0);
    coldStartHoldoutPrecisions.push(coldHitCount / TOP_K);
    coldStartHoldoutRecalls.push(coldHitCount / testSet.size);
  }

  return {
    seed,
    evaluatedUsers: testTargetsByUser.size,
    cf: {
      hitRate: average(cfHits),
      precision: average(cfPrecisions),
      recall: average(cfRecalls),
      cfSlotRatio: average(cfSlotRatios),
    },
    popularity: {
      hitRate: average(popHits),
      precision: average(popPrecisions),
      recall: average(popRecalls),
    },
    coldStartHoldout: {
      hitRate: average(coldStartHoldoutHits),
      precision: average(coldStartHoldoutPrecisions),
      recall: average(coldStartHoldoutRecalls),
    },
  };
}

async function main() {
  const { source, config } = getConnectionConfig();
  if (!config.host || !config.database) {
    console.error(
      "Missing MySQL connection details. Pass Railway's MYSQL_PUBLIC_URL via:\n" +
        '  $env:MYSQL_PUBLIC_URL = "mysql://..."\n' +
        "  node scripts/exportAndEvaluateCF.js",
    );
    process.exit(1);
  }

  console.log(
    `Connecting READ-ONLY to MySQL (${source}: host=${config.host}, port=${config.port || 3306}, db=${config.database})...`,
  );

  const connection = await mysql.createConnection({
    ...config,
    connectTimeout: 15000,
  });

  try {
    // Strictly READ-ONLY SELECT queries matching backend/routes/buyer/recommendation.js
    const [
      [customerRows],
      [favoriteRows],
      [cartRows],
      [purchaseRows],
      [reviewRows],
      [artworkRows],
    ] = await Promise.all([
      connection.query(
        `SELECT customer_id, username
         FROM customer
         ORDER BY customer_id ASC`,
      ),
      connection.query(
        `SELECT customer_id, artwork_id
         FROM customer_favorite`,
      ),
      connection.query(
        `SELECT ac.customer_id, ci.artwork_id
         FROM add_cart ac
         JOIN cart_item ci ON ci.add_to_id = ac.add_to_id`,
      ),
      connection.query(
        `SELECT o.customer_id, oi.artwork_id
         FROM marketplace_order o
         JOIN marketplace_order_item oi ON oi.order_id = o.order_id
         WHERE oi.artwork_id IS NOT NULL
           AND ${getCompletedOrderCondition("o")}`,
      ),
      connection.query(
        `SELECT customer_id, artwork_id, rating
         FROM artwork_reviews
         WHERE artwork_id IS NOT NULL
           AND order_id IS NOT NULL`,
      ),
      connection.query(
        `SELECT
           a.artwork_id,
           a.title,
           a.art_type,
           a.exact_art_type,
           a.genre,
           a.product,
           a.product_type,
           a.artwork_details,
           JSON_UNQUOTE(JSON_EXTRACT(a.artwork_details, '$.stock_available')) AS stock_available,
           ${getArtworkSoldQuantitySql()} AS sold_quantity,
           ${getArtworkSoldOutSql()} AS is_sold_out
         FROM artwork a
         LEFT JOIN accregistration ac ON a.student_id = ac.student_id
         WHERE (ac.register_status IS NULL OR LOWER(ac.register_status) = 'verified')
           AND EXISTS (
             SELECT 1 FROM artupload au
             WHERE au.artwork_id = a.artwork_id
               AND LOWER(au.request_status) = 'verified'
           )
           AND ${getArtworkSoldOutSql("a")} = 0
         ORDER BY a.artwork_id ASC`,
      ),
    ]);

    const enrichedArtworks = await enrichArtworksWithOptionStock(
      connection,
      artworkRows,
    );
    const availableArtworks = enrichedArtworks.filter(
      (item) => !Number(item.is_sold_out),
    );
    const availableArtworkIds = availableArtworks.map((item) => item.artwork_id);
    const availableArtworkSet = new Set(availableArtworkIds.map(String));

    // Build raw interaction export rows
    const rawExportRows = [
      ...favoriteRows.map((row) => ({
        customer_id: row.customer_id,
        artwork_id: row.artwork_id,
        action_type: "favorite",
        weight: INTERACTION_WEIGHTS.favorite,
      })),
      ...cartRows.map((row) => ({
        customer_id: row.customer_id,
        artwork_id: row.artwork_id,
        action_type: "cart",
        weight: INTERACTION_WEIGHTS.cart,
      })),
      ...purchaseRows.map((row) => ({
        customer_id: row.customer_id,
        artwork_id: row.artwork_id,
        action_type: "purchase",
        weight: INTERACTION_WEIGHTS.purchase,
      })),
      ...reviewRows.map((row) => ({
        customer_id: row.customer_id,
        artwork_id: row.artwork_id,
        action_type: "rating",
        weight: Number(row.rating) || 0,
      })),
    ];

    // Build recommender-format rows & combined (customerId, artworkId) entries
    const interactionRows = [
      ...favoriteRows.map((row) => ({
        customerId: row.customer_id,
        artworkId: row.artwork_id,
        favorited: true,
      })),
      ...cartRows.map((row) => ({
        customerId: row.customer_id,
        artworkId: row.artwork_id,
        inCart: true,
      })),
      ...purchaseRows.map((row) => ({
        customerId: row.customer_id,
        artworkId: row.artwork_id,
        purchased: true,
      })),
      ...reviewRows.map((row) => ({
        customerId: row.customer_id,
        artworkId: row.artwork_id,
        rating: row.rating,
      })),
    ];

    const combinedMap = new Map();
    for (const row of interactionRows) {
      const customerId = String(row.customerId);
      const artworkId = String(row.artworkId);
      const key = `${customerId}:${artworkId}`;
      if (!combinedMap.has(key)) {
        combinedMap.set(key, {
          customerId,
          artworkId,
          favorited: false,
          inCart: false,
          purchased: false,
          rating: 0,
        });
      }
      const entry = combinedMap.get(key);
      if (row.favorited) entry.favorited = true;
      if (row.inCart) entry.inCart = true;
      if (row.purchased) entry.purchased = true;
      if (Number(row.rating) > 0) entry.rating = Number(row.rating);
    }

    const combinedPairsByUser = new Map();
    const matrixExportRows = [];
    for (const entry of combinedMap.values()) {
      const finalScore = computePreferenceScore(entry);
      if (finalScore <= 0) continue;

      if (!combinedPairsByUser.has(entry.customerId)) {
        combinedPairsByUser.set(entry.customerId, []);
      }
      combinedPairsByUser.get(entry.customerId).push(entry);

      matrixExportRows.push({
        customer_id: entry.customerId,
        artwork_id: entry.artworkId,
        final_score: finalScore,
        favorited: entry.favorited ? 1 : 0,
        in_cart: entry.inCart ? 1 : 0,
        purchased: entry.purchased ? 1 : 0,
        rating: entry.rating || 0,
        is_available: availableArtworkSet.has(entry.artworkId) ? 1 : 0,
      });
    }

    // Per-buyer summary (including real 0-interaction cold-start accounts)
    const userSummaryRows = customerRows.map((customer) => {
      const id = String(customer.customer_id);
      const pairs = combinedPairsByUser.get(id) || [];
      const availableCount = pairs.filter((pair) =>
        availableArtworkSet.has(String(pair.artworkId)),
      ).length;
      let group = "cold_start";
      if (availableCount >= MIN_INTERACTIONS_FOR_SPLIT) {
        group = "active_cf_evaluated";
      } else if (pairs.length > 0) {
        group = "low_activity_train_only";
      }
      return {
        customer_id: customer.customer_id,
        username: customer.username,
        unique_artworks: pairs.length,
        available_artworks: availableCount,
        group,
      };
    });

    const realColdStartUsers = userSummaryRows.filter(
      (row) => row.group === "cold_start",
    );
    const activeEvaluatedUsers = userSummaryRows.filter(
      (row) => row.group === "active_cf_evaluated",
    );
    const lowActivityUsers = userSummaryRows.filter(
      (row) => row.group === "low_activity_train_only",
    );

    // Verify cold-start fallback on every actual 0-interaction account
    const coldStartChecks = realColdStartUsers.map((user) => {
      const recs = recommendArtworks({
        interactionRows,
        targetCustomerId: user.customer_id,
        availableArtworkIds,
        topK: TOP_K,
      });
      const fallbackCount = recs.filter(
        (rec) => rec.strategy === "popular_fallback",
      ).length;
      return {
        customerId: user.customer_id,
        returned: recs.length,
        fallbackCount,
      };
    });
    const coldStartFullCoverage = coldStartChecks.filter(
      (item) => item.returned === Math.min(TOP_K, availableArtworkIds.length) && item.fallbackCount === item.returned,
    ).length;

    // Run 5 deterministic 80/20 splits
    const splitResults = SEEDS.map((seed) =>
      evaluateSplit({
        seed,
        combinedPairsByUser,
        availableArtworkIds,
        availableArtworkSet,
      }),
    );

    const summary = {
      cf: {
        hitRate: average(splitResults.map((r) => r.cf.hitRate)),
        precision: average(splitResults.map((r) => r.cf.precision)),
        recall: average(splitResults.map((r) => r.cf.recall)),
        cfSlotRatio: average(splitResults.map((r) => r.cf.cfSlotRatio)),
      },
      popularity: {
        hitRate: average(splitResults.map((r) => r.popularity.hitRate)),
        precision: average(splitResults.map((r) => r.popularity.precision)),
        recall: average(splitResults.map((r) => r.popularity.recall)),
      },
      coldStartHoldout: {
        hitRate: average(splitResults.map((r) => r.coldStartHoldout.hitRate)),
        precision: average(splitResults.map((r) => r.coldStartHoldout.precision)),
        recall: average(splitResults.map((r) => r.coldStartHoldout.recall)),
      },
    };

    const activeAvailablePairsCount = matrixExportRows.filter(
      (row) => row.is_available === 1,
    ).length;
    const density =
      activeEvaluatedUsers.length > 0 && availableArtworkIds.length > 0
        ? activeAvailablePairsCount /
          (Math.max(1, combinedPairsByUser.size) * availableArtworkIds.length)
        : 0;

    // Save exports
    const outDir = path.join(BACKEND_ROOT, "cf-evaluation-output");
    fs.mkdirSync(outDir, { recursive: true });

    const rawCsvPath = path.join(outDir, "cf_interactions_raw.csv");
    const matrixCsvPath = path.join(outDir, "cf_user_matrix.csv");
    const summaryCsvPath = path.join(outDir, "cf_user_summary.csv");
    const reportMdPath = path.join(outDir, "cf_offline_report.md");

    writeCsv(
      rawCsvPath,
      ["customer_id", "artwork_id", "action_type", "weight"],
      rawExportRows,
    );
    writeCsv(
      matrixCsvPath,
      [
        "customer_id",
        "artwork_id",
        "final_score",
        "favorited",
        "in_cart",
        "purchased",
        "rating",
        "is_available",
      ],
      matrixExportRows,
    );
    writeCsv(
      summaryCsvPath,
      [
        "customer_id",
        "username",
        "unique_artworks",
        "available_artworks",
        "group",
      ],
      userSummaryRows,
    );

    const passedHitOrPrecision =
      summary.cf.hitRate >= 0.6 || summary.cf.precision >= 0.25;
    const passedRecall = summary.cf.recall >= 0.4;

    const reportLines = [
      "# Art-Match Collaborative Filtering — Offline 80/20 Evaluation Report",
      "",
      `Generated: ${new Date().toISOString()}`,
      `Evaluation Protocol: 80/20 per-user train-test split, Top-${TOP_K}, averaged over ${SEEDS.length} random seeds (${SEEDS.join(", ")})`,
      `Weights Used: favorite = ${INTERACTION_WEIGHTS.favorite}, cart = ${INTERACTION_WEIGHTS.cart}, purchase = ${INTERACTION_WEIGHTS.purchase}, star rating = 1–5 (overrides action score when present)`,
      "",
      "## 1. Collected Dataset Summary (Real Database Rows)",
      "",
      "| Metric | Count |",
      "|---|---:|",
      `| Total Buyer Accounts in DB | ${customerRows.length} |`,
      `| Active Buyers Evaluated (≥ ${MIN_INTERACTIONS_FOR_SPLIT} available artworks) | ${activeEvaluatedUsers.length} |`,
      `| Low-Activity Buyers (1–${MIN_INTERACTIONS_FOR_SPLIT - 1} available artworks, train-only) | ${lowActivityUsers.length} |`,
      `| Cold-Start Buyers (0 interactions) | ${realColdStartUsers.length} |`,
      `| Verified Available Artworks | ${availableArtworkIds.length} |`,
      `| Raw Favorite Rows (weight 2) | ${favoriteRows.length} |`,
      `| Raw Cart Rows (weight 3) | ${cartRows.length} |`,
      `| Raw Completed Purchase Rows (weight 4) | ${purchaseRows.length} |`,
      `| Raw Star Rating Rows (weight 1–5) | ${reviewRows.length} |`,
      `| Total Raw Interaction Rows | ${rawExportRows.length} |`,
      `| Unique (Buyer, Artwork) Pairs | ${matrixExportRows.length} |`,
      `| Matrix Density (active users × available artworks) | ${formatPct(density)} |`,
      "",
      "## 2. Offline Accuracy Results (Average Across 5 Random 80/20 Splits)",
      "",
      "| Model / User Group | Evaluated Users | Hit Rate@10 | Precision@10 | Recall@10 | Notes |",
      "|---|---:|---:|---:|---:|---|",
      `| **Item-Based CF (Art-Match)** | ${activeEvaluatedUsers.length} | **${formatPct(summary.cf.hitRate)}** | **${formatPct(summary.cf.precision)}** | **${formatPct(summary.cf.recall)}** | ${formatPct(summary.cf.cfSlotRatio)} personalized CF slots |`,
      `| Popularity-Only Baseline | ${activeEvaluatedUsers.length} | ${formatPct(summary.popularity.hitRate)} | ${formatPct(summary.popularity.precision)} | ${formatPct(summary.popularity.recall)} | Same held-out sets, no personalization |`,
      `| Cold-Start Fallback (0-history holdout) | ${activeEvaluatedUsers.length} | ${formatPct(summary.coldStartHoldout.hitRate)} | ${formatPct(summary.coldStartHoldout.precision)} | ${formatPct(summary.coldStartHoldout.recall)} | Popularity fallback when history = 0 |`,
      `| Cold-Start Accounts (0 real interactions) | ${realColdStartUsers.length} | N/A (0 held-out) | N/A (0 held-out) | N/A (0 held-out) | ${coldStartFullCoverage}/${realColdStartUsers.length} received full ${Math.min(TOP_K, availableArtworkIds.length)}/${TOP_K} \`popular_fallback\` items |`,
      "",
      "### Thesis Target Check",
      `- **Hit Rate@10 ≥ 60% OR Precision@10 ≥ 25%:** ${passedHitOrPrecision ? "PASS" : "BELOW TARGET"} (Hit Rate@10 = ${formatPct(summary.cf.hitRate)}, Precision@10 = ${formatPct(summary.cf.precision)})`,
      `- **Recall@10 ≥ 40%:** ${passedRecall ? "PASS" : "BELOW TARGET"} (Recall@10 = ${formatPct(summary.cf.recall)})`,
      `- **Beats Popularity-Only Baseline:** Hit Rate lift = ${((summary.cf.hitRate - summary.popularity.hitRate) * 100).toFixed(2)} pts, Recall lift = ${((summary.cf.recall - summary.popularity.recall) * 100).toFixed(2)} pts`,
      "",
      "## 3. Per-Split Breakdown",
      "",
      "| Split (Seed) | CF Hit@10 | CF Prec@10 | CF Recall@10 | Pop Hit@10 | Pop Prec@10 | Pop Recall@10 |",
      "|---|---:|---:|---:|---:|---:|---:|",
      ...splitResults.map(
        (r, idx) =>
          `| Split ${idx + 1} (${r.seed}) | ${formatPct(r.cf.hitRate)} | ${formatPct(r.cf.precision)} | ${formatPct(r.cf.recall)} | ${formatPct(r.popularity.hitRate)} | ${formatPct(r.popularity.precision)} | ${formatPct(r.popularity.recall)} |`,
      ),
      "",
    ];

    const reportText = reportLines.join("\n");
    fs.writeFileSync(reportMdPath, reportText, "utf8");

    console.log("\n" + reportText);
    console.log("Saved files:");
    console.log(`  - ${rawCsvPath}`);
    console.log(`  - ${matrixCsvPath}`);
    console.log(`  - ${summaryCsvPath}`);
    console.log(`  - ${reportMdPath}`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Failed to export/evaluate CF data:", error?.message || error);
  process.exit(1);
});
