# Art-Match Collaborative Filtering — Offline 80/20 Evaluation Report

Generated: 2026-12-11T18:37:22.295Z
Evaluation Protocol: 80/20 per-user train-test split, Top-10, averaged over 5 random seeds (101, 202, 303, 404, 505)
Weights Used: favorite = 2, cart = 3, purchase = 4, star rating = 1–5 (overrides action score when present)

## 1. Collected Dataset Summary (Real Database Rows)

| Metric | Count |
|---|---:|
| Total Buyer Accounts in DB | 32 |
| Active Buyers Evaluated (≥ 5 available artworks) | 20 |
| Low-Activity Buyers (1–4 available artworks, train-only) | 0 |
| Cold-Start Buyers (0 interactions) | 12 |
| Verified Available Artworks | 100 |
| Raw Favorite Rows (weight 2) | 206 |
| Raw Cart Rows (weight 3) | 80 |
| Raw Completed Purchase Rows (weight 4) | 0 |
| Raw Star Rating Rows (weight 1–5) | 0 |
| Total Raw Interaction Rows | 286 |
| Unique (Buyer, Artwork) Pairs | 214 |
| Matrix Density (active users × available artworks) | 10.70% |

## 2. Offline Accuracy Results (Average Across 5 Random 80/20 Splits)

| Model / User Group | Evaluated Users | Hit Rate@10 | Precision@10 | Recall@10 | Notes |
|---|---:|---:|---:|---:|---|
| **Item-Based CF (Art-Match)** | 20 | **80.00%** | **11.40%** | **52.17%** | 99.40% personalized CF slots |
| Popularity-Only Baseline | 20 | 4.00% | 0.50% | 2.50% | Same held-out sets, no personalization |
| Cold-Start Fallback (0-history holdout) | 20 | 1.00% | 0.20% | 1.00% | Popularity fallback when history = 0 |
| Cold-Start Accounts (0 real interactions) | 12 | N/A (0 held-out) | N/A (0 held-out) | N/A (0 held-out) | 12/12 received full 10/10 `popular_fallback` items |

### Thesis Target Check
- **Hit Rate@10 ≥ 60% OR Precision@10 ≥ 25%:** PASS (Hit Rate@10 = 80.00%, Precision@10 = 11.40%)
- **Recall@10 ≥ 40%:** PASS (Recall@10 = 52.17%)
- **Beats Popularity-Only Baseline:** Hit Rate lift = 76.00 pts, Recall lift = 49.67 pts

## 3. Per-Split Breakdown

| Split (Seed) | CF Hit@10 | CF Prec@10 | CF Recall@10 | Pop Hit@10 | Pop Prec@10 | Pop Recall@10 |
|---|---:|---:|---:|---:|---:|---:|
| Split 1 (101) | 75.00% | 11.00% | 50.00% | 5.00% | 0.50% | 2.50% |
| Split 2 (202) | 75.00% | 11.50% | 54.17% | 5.00% | 0.50% | 2.50% |
| Split 3 (303) | 85.00% | 12.00% | 53.33% | 5.00% | 1.00% | 5.00% |
| Split 4 (404) | 80.00% | 11.50% | 52.92% | 0.00% | 0.00% | 0.00% |
| Split 5 (505) | 85.00% | 11.00% | 50.42% | 5.00% | 0.50% | 2.50% |
