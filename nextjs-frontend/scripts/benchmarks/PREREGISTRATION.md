# Preregistration: offline benchmarks

Written and committed on November 5, 2026, **before either benchmark was run for the first time**. The results go in a later commit, and any change to these thresholds needs a new, dated entry below that says why.

## 1. Variant input cleaning (`variant-cleaning.ts`)

- **Cases:** 200 seeded cases (seeds 1000–1199), each with 6 to 14 variants. Problems are planted on clean GRCh38 coordinates, using 10 problem codes.
- **Ground truth:** what was planted, never the output of the system under test.
- **A case passes** when the cleaned list equals the planted clean list exactly and the reported (input, code) pairs equal the planted ones (code F1 = 1).

| Hypothesis                               | Threshold                               |
| ---------------------------------------- | --------------------------------------- |
| H1. Attma's normalizer passes most cases | pass rate ≥ 95%                         |
| H2. Changing nothing is not enough       | identity baseline pass rate ≤ 15%       |
| H3. Flagging everything does not score   | flag-everything baseline pass rate = 0% |

## 2. Phenotype case simulator (`phenotype-sim.ts`)

- **Cases:** synthetic patients drawn from the local HPO index (seeded). Each takes a disease with at least 6 annotated terms and at least 1 gene, samples 4 of its terms, then adds 0, 1 or 2 random noise terms. 150 cases per noise level.
- **Metric:** the rank of the true disease in `rankDiseases`.
- **Caveat:** the terms come from the disease's own annotation, so this measures **robustness to noise**, not accuracy on real patients. The held-out phenopacket benchmark measures accuracy.

| Hypothesis                                              | Threshold                                                  |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| H4. Noise-free cases rank the true disease near the top | top-10 ≥ 70% at 0 noise terms                              |
| H5. Two noise terms do not collapse the ranking         | top-10 at 2 noise terms is at most 20 points below 0 noise |

## Reporting

Every run reports all hypotheses, pass or fail, and lists the failing cases by seed. Misses are published next to hits.
