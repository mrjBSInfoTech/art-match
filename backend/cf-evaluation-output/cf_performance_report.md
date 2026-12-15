# Art-Match Collaborative Filtering — Performance Testing Report

Generated: 2026-12-12T01:00:42.984Z
Endpoint Tested: `GET https://art-match-production.up.railway.app/api/buyer/recommendations?top_k=10`
Requests per Scenario: 50 (+ 2 warm-up requests)
Thesis Target: Load time < 2000 ms (2.000 seconds)

## 1. Live End-to-End API Response Time (Railway Server, 1x Real Data)

| Test Scenario | Requests (N) | Cold 1st Request | Average (Mean) | Median (p50) | 95th Percentile (p95) | Min | Max | Strategy Split | Pass (< 2,000 ms)? |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| Logged-in Buyer (Item-Based CF, 1x Live) | 50 | 4441.61 ms | **735.75 ms** (0.736 s) | 676.63 ms | **1043.09 ms** (1.043 s) | 436.27 ms | 1690.75 ms | 10.0 CF / 0.0 Fallback | **PASS** |
| Guest / Cold-Start (Popularity Fallback, 1x Live) | 50 | 1195.78 ms | **903.97 ms** (0.904 s) | 780.01 ms | **1390.60 ms** (1.391 s) | 568.84 ms | 3102.55 ms | 0.0 CF / 10.0 Fallback | **PASS** |

## 2. Algorithm Scalability Benchmark (1x, 2x, 5x Cloned Real Dataset — Read-Only)

Measured `recommendArtworks()` execution directly on 1x, 2x, and 5x copies of your exported Railway dataset in memory (without modifying Railway MySQL), plus projected total API time based on your live 1x network+DB overhead.

| Data Scale | Active Users | Artworks | Interactions | CF Compute Mean | CF Compute p95 | Projected End-to-End Mean | Projected End-to-End p95 | Pass (< 2,000 ms)? |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **1x** | 20 | 100 | 286 | 6.51 ms | 20.08 ms | **735.75 ms** | **1043.09 ms** | **PASS** |
| **2x** | 40 | 200 | 572 | 9.80 ms | 24.36 ms | **739.03 ms** | **1047.37 ms** | **PASS** |
| **5x** | 100 | 500 | 1430 | 62.61 ms | 267.98 ms | **791.84 ms** | **1290.99 ms** | **PASS** |

### Thesis Target Check
- **End-to-End Load Time < 2,000 ms (2 seconds):** PASS
