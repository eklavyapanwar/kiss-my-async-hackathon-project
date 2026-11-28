// Plain-language labels and short explanations, so non-specialists can read the results.
// The engine keeps its technical names (High / Degraded / Uncertain); only the UI wording changes.

export const RISK_LABEL = { High: 'High', Degraded: 'Slows down', Uncertain: 'Not sure' }
export const riskLabel = (r) => RISK_LABEL[r] ?? r

export const GLOSSARY = {
  High: 'Breaks outright. Every link on the way is a hard dependency with confirmed or observed evidence. (Technical name: High.)',
  Degraded: 'Keeps working, but slower or with reduced features, because at least one link on the way is a soft dependency. (Technical name: Degraded.)',
  Uncertain: 'Might be hit. The path goes through an inferred link or one of unknown strength, so check it before go-live. (Technical name: Uncertain.)',
  blastRadius: 'Blast radius: the share of the other 59 services this change reaches.',
  tier0: 'Tier 0: business-critical services, such as checkout or login. An outage here is customer-facing.',
  cycles: 'Cycles: services that depend on each other in a loop. Failures can echo around a loop, so the engine visits each service once and flags the loop.',
  hop: 'Hop: one step along a dependency. Hop 1 is a direct consumer of the changed service, hop 2 consumes a hop-1 service, and so on.',
  affected: 'Every service that can feel this change, directly or through other services.',
  direct: 'Direct: consumes the changed service itself. Indirect: is reached through other services.',
}
