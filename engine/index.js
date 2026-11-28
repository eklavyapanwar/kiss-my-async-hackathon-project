// Public entry point of the impact engine (pure JS, browser and Node).
export { buildModel, edgeRisk, edgeConfidence, contractForChange, RISK_RANK, RISK_BY_RANK } from './model.js';
export { analyzeChange, confidenceLabel } from './impact.js';
export { mitigationsFor, mitigationPlan } from './mitigation.js';
export { oracle, benchmarkChange, runBenchmark } from './benchmark.js';
