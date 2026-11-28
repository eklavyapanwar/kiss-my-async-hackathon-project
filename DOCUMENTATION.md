# Before It Breaks (PS-04) — Simple Project Guide

> **Event:** INNOVEDAM 2026 · Problem Statement PS-04 (*"Before It Breaks"*)  
> **One-line summary:** Like a weather forecast for software updates—before changing one part of a system, our tool shows **every connected part that could break, how badly, why, and how to fix it safely.**

---

## 1. The Problem & Our Solution

In a large company, software is split into dozens of small connected services (login, payments, orders, shipping, etc.). If an engineer updates or shuts down one service, it can cause a **domino effect** that breaks other services several steps away—especially when documentation is incomplete or services loop back on each other.

**What we built:** A fast, visual **Change Impact Simulator** that reads the system's map and traffic history, applies all 6 safety rules automatically, verifies its own accuracy at 100%, and gives teams an interactive **2D & 3D dashboard**, **bulk file checker**, **web API**, and **command-line tool**.

---

## 2. The Data We Worked With

We used the official PS-04 Excel dataset (`PS04_Before_It_Breaks.xlsx`, converted to `ps04.json`):
- **60 Services** across **6 business areas** (10 each): *Identity, Commerce, Fulfillment, Billing, Analytics, Platform* — ranked by importance (**19** critical Tier 0, **16** Tier 1, **25** Tier 2).
- **107 Connections** between services across 4 types (*API, Event, Auth, Data*), rated by strength (*Hard, Soft, Unknown*) and proof (*Confirmed, Observed, Inferred*).
- **600 Traffic Records** showing real call counts, delays, and errors (*OK, Timeout, Retry*) across 105 service pairs.
- **36 Practice Scenarios** and **6 Official Rules (R1–R6)**.

---

## 3. What We Used (Tools & Tech Stack)

Everything was kept lightweight and fast—no bloated frameworks:

| Tool / Library | What It Is (In Simple Words) | Why We Used It |
|---|---|---|
| **JavaScript & Node.js** | The core programming language & runtime | Lets the **exact same brain (`engine/`)** run inside the web browser *and* on the backend server—no duplicate code. |
| **React 19 & Vite 8** | Modern website builder & fast dev server | Builds a smooth, instant dashboard (`http://localhost:5173`) with light/dark themes. |
| **React Flow & Dagre** | 2D interactive diagram & auto-layout tools | Draws clean service boxes, risk-colored arrows, and hierarchical impact trees without overlapping lines. |
| **Three.js & 3D Force Graph** | 3D graphics engine (with moving particle paths) | Creates a 3D interactive service map grouped by domain, showing matte risk-rimmed nodes, crisp labels, and flowing particles. |
| **read-excel-file** | Spreadsheet reader | Converts the `.xlsx` data file to JSON and lets users upload Excel sheets directly in the browser. |
| **Built-in Node HTTP & Test** | Server & automated testing tools built into Node.js | Runs our backend API (`http://localhost:4000`) and 18 automated tests with **zero extra server packages**. |
| **Oxlint** | Automated code checker | Checks all frontend files for bugs and coding issues in milliseconds. |

---

## 4. What We Have Done (Step by Step)

### A. Excel Data Converter (`backend/scripts/xlsx-to-json.mjs`)
- Automatically turns the 6 sheets of `PS04_Before_It_Breaks.xlsx` into clean digital data (`data/ps04.json`), carefully marking empty cells as "unknown" instead of guessing.

### B. The Smart Impact Engine (`engine/`)
One shared pure-JavaScript engine handles all calculations in under a millisecond:
1. **Follows Impact Downstream (Rule R1):** Reverses the "A depends on B" list so when B changes, we immediately trace forward to everyone relying on B.
2. **Checks Connection Types (Rules R2 & R3):**
   - If a service goes completely **Unavailable**, *every* direct connection breaks.
   - If only one type changes (like **API, Event, Auth, or Schema/Data**), only matching direct connections break—other safe services are listed separately with an explanation.
   - After the first jump, *any* further downstream connection is exposed.
3. **Scores Link Risk (Rule R4):**
   - **High** (50 links): Hard dependency + Confirmed/Observed proof.
   - **Degraded** (24 links): Soft dependency + Confirmed/Observed proof.
   - **Uncertain** (33 links): Unknown strength or Inferred/missing proof.
4. **Finds the Worst Real Risk & Stops Loops (Rule R5):**
   - Uses a smart shortest-path search (3-pass Dijkstra) in priority order (**High → Degraded → Uncertain**) picking the most reliable path at each level.
   - A path's risk equals its **weakest link**; if two routes reach a service, the **strongest route** wins.
   - Tracks visited services so **circular loops never cause infinite hangs**, and uses **Tarjan's cycle finder** to highlight exact feedback loops.
5. **Traffic Trust Score (Confidence):**
   - Real traffic data **never changes** the risk label; instead, it gives a **0–100% confidence score** (`high`, `medium`, `low`) based on evidence quality and sample count.
   - Automatically spots **already unstable** links by comparing error rates against the worst 25% of the fleet (~85%+ failed calls).
6. **Simulation Note & Actionable Fixes (Rule R6 & `mitigation.js`):**
   - Every report includes the Rule R6 disclaimer (simulation, not a live outage guarantee).
   - Generates **plain-English explanations** and **custom fix checklists** (e.g., API versioning, dual-publishing events, backup caches, Tier-0 sign-offs, and Planned vs. Emergency rollout plans).

### C. Self-Checking & Accuracy Proof (`engine/benchmark.js` & Tests)
Because the problem statement didn't include an answer key, we built a **second, independent brute-force checker ("Oracle")** that tests *every possible simple path* from scratch and verifies **10 rules per scenario**:
- **36 / 36 practice scenarios pass (100%)** — **360 / 360 checks** passed, taking **0.24 ms** on average (max **6.36 ms**).
- **18 / 18 automated tests pass** (`13` core logic unit tests + `5` API server tests).
- **0 linter errors** across all 30 frontend files.

### D. The Interactive Web App (`frontend/`) — 4 Pages
The website runs the engine directly inside your browser (so it works instantly even without a backend):
1. **Analyze (Main Dashboard):**
   - **One-Click Demo & Guided Tour:** *"Simulate a breaking change"* button picks dramatic scenarios immediately, plus a **4-step guided tour** (`Tour.jsx`) and collapsible intro hero.
   - **Plain-Language Verdict & Tooltips:** Shows a **one-sentence verdict** (`Verdict.jsx`) telling what breaks and which service to fix first, friendly labels (*High, Slows down, Not sure*), and **`ⓘ` explainers** for technical terms.
   - **Practice or What-If Mode:** Choose any of the 36 official scenarios, or test *any* of the 60 services with any change type and urgency (*Planned / Emergency*).
   - **Hop-by-Hop Ripple Playback:** Play/pause animation lighting up services wave by wave (Hop 0 → Hop 1 → Hop 2…).
   - **3 Visual Map Views:** *All 60 by Domain* (clean 6-column grid), *Impact Tree* (left-to-right flow with MiniMap), and a *3D Service Map* (matte risk-rimmed spheres, domain clusters, crisp pill labels, camera fly-to, and flowing particles).
   - **Interactive Filtering, Tickable Checklist & Exports:** Click summary cards or legend items to filter both the map and table; tick off action steps in the **Rollout Checklist** (`RolloutChecklist.jsx`); click any service for its path, weakest link, confidence bar, and fix steps; download **Markdown, JSON, or Print** reports.
2. **Batch Run:** Paste text (CSV/JSON) or upload an `.xlsx` file to analyze dozens of unseen changes at once and export CSV/JSON/Markdown summaries.
3. **Benchmark:** Runs all 36 scenarios live in the browser against the brute-force checker, showing a 100% score ring and all 10 checks per row.
4. **How It Works:** Visual reference inside the app explaining Rules R1–R6 and the confidence math.

### E. Backend API & Terminal CLI (`backend/`)
- **REST API (`http://localhost:4000`):** 7 endpoints (`/api/health`, `/api/graph`, `/api/changes`, `/api/impact/:id`, `POST /api/impact`, `POST /api/impact/batch`, `/api/benchmark`) ready for automated grading or external tools.
- **CLI Tool (`npm run analyze`):** Quickly analyze single changes or JSON batch files directly from the terminal.

---

## 5. How to Explain This to Faculty (30-Second Pitch & Quick Answers)

**30-Second Summary:**
> *"Our project, **Before It Breaks**, predicts the blast radius of software changes before deployment. Using a dataset of 60 services, 107 dependencies, and 600 traffic signals, we built a pure-JavaScript graph engine that follows all 6 rules (R1–R6), handles uncertain links and circular loops safely, and gives plain-English mitigation plans. Because there was no answer key, we verified our engine against an independent brute-force path checker—achieving **36/36 (100%)** accuracy in under 1 millisecond—and wrapped it in a React 2D/3D visual simulator, batch Excel analyzer, REST API, and CLI."*

**Quick Answers to Likely Questions:**
- **Why not a simple graph search?** Simple search only finds the *fewest jumps*, which misses stronger risky paths that take 2 steps instead of 1. Our 3-pass search finds the **highest risk path** accurately every time.
- **What if services depend on each other in a loop?** Every search remembers visited services so it never freezes, and a cycle detector highlights the loop to warn engineers about retry storms.
- **Does noisy traffic change the risk rating?** No—risk follows documented rules (R4/R5). Traffic data only adjusts our **confidence score (%)** and flags already-failing connections.
- **Why does the UI work without waiting on a server?** Because our core engine has zero dependencies, the browser runs it locally in milliseconds, while our Node.js API exposes the exact same engine for batch judging and integrations.

---

## 6. Commands to Run Everything Live

```bash
# Start Frontend Website (http://localhost:5173)
cd frontend && npm run dev

# Start Backend API Server (http://localhost:4000)
cd backend && npm start

# Run All 18 Tests (Engine + API)
cd backend && npm test

# Run 36-Scenario Benchmark
cd backend && npm run bench

# Analyze a Change in Terminal
cd backend && npm run analyze -- S006 "Event incompatible"
```
