# PS-04 benchmark

Dataset: ps04.json (60 components, 107 dependencies, 600 telemetry rows)

**36/36 changes pass (100%)**, 360/360 checks. Model build 2.1 ms, analysis avg 0.29 ms, max 7.61 ms.

Each change is compared with a brute-force oracle that enumerates every simple path, plus rule checks (R1-R5).

| Change | Component | Type | Overall | Affected | High | Degraded | Uncertain | Direct | Indirect | Cycles | ms | Result |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CH001 | S036 | Unavailable | Medium | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 1.14 | PASS |
| CH002 | S033 | API incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.05 | PASS |
| CH003 | S002 | Event incompatible | High | 1 | 1 | 0 | 0 | 1 | 0 | 0 | 0.19 | PASS |
| CH004 | S023 | Auth incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.04 | PASS |
| CH005 | S057 | Auth incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.03 | PASS |
| CH006 | S009 | Event incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.12 | PASS |
| CH007 | S002 | Schema incompatible | Medium | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0.08 | PASS |
| CH008 | S001 | Event incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.05 | PASS |
| CH009 | S006 | Event incompatible | Medium | 20 | 0 | 15 | 5 | 1 | 19 | 1 | 7.61 | PASS |
| CH010 | S040 | Event incompatible | High | 5 | 1 | 0 | 4 | 3 | 2 | 1 | 0.17 | PASS |
| CH011 | S026 | Event incompatible | Medium | 9 | 0 | 5 | 4 | 2 | 7 | 0 | 0.1 | PASS |
| CH012 | S011 | API incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH013 | S006 | Unavailable | High | 22 | 1 | 15 | 6 | 4 | 18 | 1 | 0.26 | PASS |
| CH014 | S056 | Event incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.09 | PASS |
| CH015 | S029 | Unavailable | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.02 | PASS |
| CH016 | S058 | Auth incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH017 | S044 | Schema incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH018 | S011 | Unavailable | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH019 | S026 | Auth incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH020 | S045 | Event incompatible | High | 1 | 1 | 0 | 0 | 1 | 0 | 0 | 0.04 | PASS |
| CH021 | S040 | Schema incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH022 | S052 | API incompatible | Low (uncertain) | 1 | 0 | 0 | 1 | 1 | 0 | 0 | 0.02 | PASS |
| CH023 | S042 | API incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH024 | S046 | Schema incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH025 | S034 | Event incompatible | High | 1 | 1 | 0 | 0 | 1 | 0 | 0 | 0.02 | PASS |
| CH026 | S060 | API incompatible | Critical | 1 | 1 | 0 | 0 | 1 | 0 | 0 | 0.02 | PASS |
| CH027 | S060 | Auth incompatible | Low (uncertain) | 4 | 0 | 0 | 4 | 1 | 3 | 0 | 0.05 | PASS |
| CH028 | S059 | Schema incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH029 | S039 | API incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH030 | S058 | Unavailable | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH031 | S024 | Auth incompatible | Critical | 8 | 3 | 0 | 5 | 2 | 6 | 0 | 0.11 | PASS |
| CH032 | S052 | Auth incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH033 | S024 | API incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH034 | S001 | Event incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH035 | S011 | Auth incompatible | None | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.01 | PASS |
| CH036 | S034 | Unavailable | High | 4 | 3 | 1 | 0 | 3 | 1 | 1 | 0.14 | PASS |

