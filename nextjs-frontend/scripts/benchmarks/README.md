# Offline benchmarks

Deterministic, seeded and offline: no API keys and no network. They run in the eval gate (`scripts/eval-gate/`). The hypotheses and thresholds were committed in [PREREGISTRATION.md](PREREGISTRATION.md) before the first run.

```bash
bun scripts/benchmarks/variant-cleaning.ts
bun scripts/benchmarks/phenotype-sim.ts
```

## Results, first run (November 5, 2026)

| Hypothesis                                           | Threshold   | Result                               |             |
| ---------------------------------------------------- | ----------- | ------------------------------------ | ----------- |
| H1. The normalizer passes most cases                 | ≥ 95%       | **100%** (200/200)                   | met         |
| H2. Changing nothing is not enough                   | ≤ 15%       | 0%                                   | met         |
| H3. Flagging everything does not score               | = 0%        | 0% (code F1 0.196)                   | met         |
| H4. Noise-free top-10                                | ≥ 70%       | **96.7%** (top-1 69.3%)              | met         |
| H5. Two noise terms cost at most 20 points of top-10 | ≤ 20 points | 96.7% → 73.3%, **a 23.4-point drop** | **not met** |

**Reading the results:**

- **H1** is a development number. The normalizer and the case generator were written by the same person, so this shows the planted problem codes are covered, not how the normalizer does on real pasted lists.
- **H5 failed.** The HPO ranking scores the patient's side of the match, so a random unrelated phenotype pulls diseases that share it up the list. With one noise term, top-10 is 81.3%. The next step is noise-robust scoring that down-weights low-information terms and favors the symmetric mode when many terms are given. Any change must be measured against this run, and against the held-out phenopacket benchmark so accuracy does not regress.

The phenotype cases are drawn from each disease's own annotation, so they measure robustness to noise, not accuracy on real patients. For accuracy, see the held-out [rare-disease benchmark](../rare-disease-eval/README.md).
