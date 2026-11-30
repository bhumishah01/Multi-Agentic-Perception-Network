# APN end-to-end blueprint

This blueprint explains what happens from the moment a store manager enters APN until an operational outcome is verified. It separates measured camera evidence from hypotheses, forecasts and human decisions.

## One-page operating story

```mermaid
flowchart LR
    A[Manager signs in] --> B[Selects store and role]
    B --> C[Sees current priorities]
    C --> D[Asks the store a question]
    D --> E[Orchestrator creates an investigation plan]
    E --> F[Specialist agents inspect relevant evidence]
    F --> G[Verifier checks support and uncertainty]
    G --> H[Manager receives finding and recommendation]
    H --> I[Manager reviews camera evidence]
    I --> J[Action is assigned to a store role]
    J --> K[Team acknowledges and performs action]
    K --> L[APN waits for a comparable evidence window]
    L --> M[Outcome is verified or remains unresolved]
    M --> N[Operational report and audit record]
```

In plain language: APN does not jump from a camera box to a business conclusion. It observes, investigates, explains, requests a human decision and then measures what happened next.

## The three system layers

| Layer | Responsibility | Main outputs |
|---|---|---|
| Intelligence Engine | Converts camera frames into anonymous, evidence-linked observations and specialist findings | detections, tracks, zones, occupancy, dwell, queue cues, handoff candidates |
| Agentic Workspace | Selects agents, combines their evidence, answers questions and manages actions | investigation plan, competing hypotheses, recommendation, assigned task, outcome status |
| Security Layer | Protects identity, access and evidence integrity throughout the flow | face masking, anonymous IDs, RBAC decisions, retention enforcement, audit hashes |

Security is not a final filter. It surrounds every stage.

## Complete technical data flow

```mermaid
flowchart TD
    subgraph Input[Store input]
      V[Camera clips or RTSP/NVR streams]
      Z[Camera roles, zones and topology]
      U[Manager question or operating trigger]
    end

    subgraph Intelligence[The Intelligence Engine]
      R[Media discovery and fingerprinting]
      P[YOLO person detection]
      T[ByteTrack camera-local tracking]
      X[Privacy masking and anonymous track IDs]
      O[Observation ledger]
      M[Local spatial-temporal memory]
      H[Uncertain cross-camera handoff ranking]
    end

    subgraph Agents[The Agentic Workspace]
      Q[Master orchestrator]
      C[Camera and tracking agents]
      S[Movement, queue, safety and business specialists]
      E[Evidence verifier]
      Y[Finding with confidence and alternatives]
      A[Operational Action Centre]
      W[Post-action outcome review]
    end

    subgraph Security[The Security Layer]
      RB[Role-based access]
      PR[Privacy and retention controls]
      AU[Hash-chained audit trail]
      HM[Camera and feed health monitoring]
    end

    V --> R --> P --> T --> X --> O --> M --> H
    Z --> R
    U --> Q
    O --> C --> Q
    M --> S --> Q
    H --> Q
    Q --> E --> Y --> A --> W
    RB -. controls .-> V
    RB -. controls .-> A
    PR -. protects .-> X
    PR -. limits .-> O
    HM -. qualifies .-> Y
    AU -. records .-> O
    AU -. records .-> Y
    AU -. records .-> A
    AU -. records .-> W
```

## Chronological runtime sequence

### 1. Access and role selection

The user enters the store workspace as a manager, operations lead or technical reviewer. Role-based access determines whether the user can view manager findings, masked evidence, raw footage, technical controls or audit information.

### 2. Camera intake

APN scans the configured source, fingerprints every clip, ignores operating-system sidecars and assigns files to configured camera roles. Clips from the same area form a replay reel while each observation retains its original filename and local timestamp.

For production, this adapter is replaced by synchronized RTSP or NVR streams. The remaining pipeline stays the same.

### 3. Perception and local identity

YOLO detects people. ByteTrack follows them only inside the current camera. APN records the bounding box, timestamp, foot point, zone, confidence, crop reference and quality measurements. A local track is not automatically a unique customer count.

### 4. Privacy protection

The interface masks head regions before evidence is shown to normal business users. Tracks use anonymous local identifiers. APN does not perform face recognition or attach a civil identity to a shopper.

### 5. Camera-agent memory

Each camera agent maintains recent occupancy, dwell, direction, zone transitions and exit cues. Local reasoning continues when another camera becomes unavailable.

### 6. Cross-camera negotiation

When a track exits one view, the system ranks possible tracks in neighbouring cameras using time, store topology, direction and appearance descriptors. Results remain accepted, ambiguous or rejected. Weak candidates are not silently merged.

### 7. Trigger or manager question

An investigation begins either because a measured threshold was crossed or because a manager asked a question. The question compiler selects only the agents needed for that question.

### 8. Specialist investigation

Camera and tracking agents retrieve the relevant window. Movement, queue, safety and business agents analyse their domains. The evidence agent checks that every claim has a source window. Specialists may disagree; competing explanations remain visible.

### 9. Verification and answer

The orchestrator combines specialist outputs. The verifier checks confidence, missing data, alternative explanations and camera health. The manager receives:

- what was observed;
- what the system infers;
- what remains unknown;
- the recommended next action;
- the camera and time window supporting the answer.

### 10. Human-controlled action

The manager can assign an action such as sending aisle assistance, preparing another counter or requesting a safety inspection. APN stores the owner, service target, status, note, timestamp and acting role. It does not silently change physical store operations.

### 11. Outcome verification

An assigned task moves through open, assigned, acknowledged, in progress and verification requested. APN waits for a comparable post-action window or manager confirmation. Until then, the outcome is labelled awaiting evidence—not successful.

### 12. Report and audit

The operational report contains the evidence window, measured facts, interpretations, decisions, confidence boundaries and unresolved items. The technical audit retains the chain of observations, agent messages and human decisions.

## What each user sees

### Store manager

1. Current operational priorities
2. Ask-the-store prompt
3. Today’s evidence-backed brief
4. Store and shopper patterns
5. Planning scenarios clearly labelled as projections
6. Action assignment and readiness plan
7. Outcome status and operational report

### Technical reviewer

1. Media catalogue and exact provenance
2. All camera reels and source clips
3. Detection, tracking and privacy overlays
4. Observation queue and spatial analysis
5. Agent delegation and competing hypotheses
6. Cross-camera handoff uncertainty
7. Incident injection, robustness and audit verification

## Evidence truth states

| State | Meaning | Example |
|---|---|---|
| Observed | Directly measured from frames or tracks | five local tracks were visible in the checkout window |
| Inferred | Supported interpretation with limitations | the aisle may need assistance because dwell increased without visible staff engagement |
| Projected | Scenario or forecast, not a current fact | a third counter may reduce pressure during the planned peak |
| Awaiting verification | An action occurred but outcome evidence is incomplete | floor staff was assigned; the next comparable window has not arrived |
| Blocked | Required evidence does not exist | purchase conversion cannot be claimed without POS or item-retention evidence |

## Failure and fallback paths

```mermaid
flowchart TD
    A[New evidence arrives] --> B{Camera healthy?}
    B -- No --> C[Mark coverage degraded]
    C --> D[Continue local reasoning on available cameras]
    D --> E[Lower global confidence and notify reviewer]
    B -- Yes --> F{Identity link strong enough?}
    F -- No --> G[Keep candidates ambiguous]
    G --> H[Request human review when consequential]
    F -- Yes --> I[Accept link with evidence trace]
    I --> J{Business claim supported?}
    H --> J
    J -- No --> K[Abstain and state missing evidence]
    J -- Yes --> L[Issue evidence-linked finding]
```

Additional protections:

- A disconnected external drive does not erase processed results; source playback is marked unavailable.
- A frozen or replayed feed degrades trust rather than creating a normal finding.
- A forged observation fails integrity verification.
- An uncalibrated camera uses image-plane positions and does not claim metric distance or speed.
- Missing POS data blocks sales and conversion claims.

## Storage map

| Data | Location | Retention and purpose |
|---|---|---|
| Original surveillance | External drive or configured NVR | remains outside Git; used for authorised replay or production ingestion |
| Camera-role reels | `data/supermarket_final/reels/` | local integration cache |
| Anonymous observations | `output/phase2_yolo/observations.json` | reproducible perception result |
| Evidence crops and embeddings | `output/phase2_yolo/` | governed by privacy-retention settings |
| Agent messages | hash-chained ledger | evidence lineage and tamper detection |
| Human actions | `runtime.sqlite3` | assignment, status, role and timestamp |
| Operational reports | `output/reports/` | evidence-linked manager exports |

## Current deployment boundary

The current build is a local controlled-surveillance validation system. It proves media discovery, perception, privacy, agent coordination, manager questioning, action tracking and auditability. Production claims require synchronized store streams, calibrated zones, consented evaluation data, long-duration baselines and authorised POS or inventory integration where commercial outcomes are measured.

