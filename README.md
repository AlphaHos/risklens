# RiskLens — Risk Register, Heat Map & ALE Analysis

A browser-based risk management tool built as a practical project for the **Risk Management and Incident Response** course (Al-Shaab University, 2026–2027).

It applies the course concepts end-to-end: identify risks → analyse them qualitatively (likelihood × impact) and quantitatively (SLE / ALE) → choose a treatment and a security control → check whether the control is worth its cost → produce a report.

## Features

- **Risk register** — add, edit, delete, search, filter and sort risks. Each risk has an asset, threat, category, owner, status and treatment (Mitigate / Transfer / Accept / Avoid).
- **5×5 heat map** — inherent risk (before controls) and residual risk (after controls), colour-coded Low / Medium / High / Critical. Click a cell to list its risks.
- **Quantitative analysis** — SLE, ALE before and after controls, net value and ROSI for every risk, plus a stand-alone ALE calculator.
- **Control suggestions** — physical, technical and administrative controls suggested per risk category.
- **Dashboard** — totals, top risks, risks by level, controls by type.
- **Report** — a printable risk assessment report (print or save as PDF).
- **Import / export** — JSON and CSV (opens in Excel).
- **Sample case study** — a fictional hospital with 8 risks loads on first open.

## Formulas

| Measure | Formula |
|---|---|
| Risk score | Likelihood (1–5) × Impact (1–5) |
| Level | Low ≤ 4 · Medium ≤ 9 · High ≤ 16 · Critical ≥ 20 |
| SLE (Single Loss Expectancy) | Asset Value × Exposure Factor |
| ALE (Annualized Loss Expectancy) | SLE × ARO |
| Net value of a control | ALE before − ALE after − annual control cost |
| ROSI | Net value ÷ annual control cost |

A control is **justified** when its net value is positive: it removes more expected loss per year than it costs.

## How to run

No installation and no internet needed. Open `index.html` in any modern browser (Chrome, Edge, Firefox).

Data is saved in the browser (localStorage). Use **Export JSON** to keep a copy.

## Files

```
index.html   page layout
style.css    styling
app.js       all logic (plain JavaScript, no libraries)
```

## Note

The hospital and all figures in the sample data are fictional and for demonstration only.
