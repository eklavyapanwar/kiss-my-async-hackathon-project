# Impact engine (PS-04 "Before It Breaks")

Pure JavaScript, no dependencies. The backend imports it, and the React frontend can import it directly to run analyses in the browser.

```js
import { buildModel, analyzeChange } from '../engine/index.js';
const model = buildModel(dataset);            // dataset = data/ps04.json
const result = analyzeChange(model, { component_id: 'S006', change_type: 'Event incompatible', urgency: 'Planned' });
```

## How it applies the Rules sheet

| Rule | Implementation |
|---|---|
| R1 consumer relies on provider | Graph is reversed: `consumersOf(provider)`; traversal walks provider to consumer. |
| R2 Unavailable hits every first-hop contract, `<X> incompatible` only contract X | `contractForChange()` maps the change type to a scope; only the first hop is filtered. `Schema incompatible` maps to the `Data` contract. |
| R3 any contract after the first hop | No filter after hop 1. |
| R4 edge risk | Hard + Confirmed/Observed = High, Unknown strength or Inferred evidence = Uncertain, Soft + Confirmed/Observed = Degraded. Blank strength/evidence counts as unknown. |
| R5 weakest link, strongest path wins, root High, cycles terminate | For each level (High, then Degraded, then Uncertain) a Dijkstra search runs over edges at or above that level. The first level that reaches a component is its risk; the path found is the most credible one at that level. Every search keeps a visited set, so cycles terminate. Tarjan's algorithm reports cycles in the impacted subgraph. |
| R6 simulated exposure | Every result carries the disclaimer. |

Assumption: for "weakest link" the order is **High > Degraded > Uncertain** (an unproven link is treated as the weakest).

## Confidence and telemetry

Telemetry never changes a risk label; it qualifies it. Each edge gets a confidence (Confirmed 0.95, Observed 0.85, Inferred 0.55; x0.6 when strength is Unknown). Real traffic in telemetry (3+ samples) adds 0.05; no telemetry multiplies by 0.75. A component's confidence is the product along its path (`high` >= 0.75, `medium` >= 0.5, else `low`). Edges in the worst quarter of the fleet by failed calls are flagged as already unstable.

## Output per affected component

`risk`, `relation` (direct if it consumes the root over a broken contract, else indirect), `hops`, `path`, `edges`, `weakestLink`, `confidence`, `telemetryNotes`, a plain-English `reason`, and `mitigations`. The result also has a `summary` (overall risk, counts, blast radius, owners to notify), `notAffected` (direct consumers on an unbroken contract), `cycles`, and an ordered `mitigationPlan`.

## Benchmark

The dataset has no expected answers, so `benchmark.js` checks the engine against an independent brute-force oracle that enumerates every simple path, plus rule invariants (10 checks per change). Run `cd backend && npm run bench`; the latest report is in `data/benchmark-report.md`.
