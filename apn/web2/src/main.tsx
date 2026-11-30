import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import "./software.css";
import "./architecture.css";
const TOKEN = "apn-local-demo";
const headers = {
  Authorization: `Bearer ${TOKEN}`,
  "X-APN-Role": "Security Operator",
};
const api = async (path: string, options: RequestInit = {}) => {
  const response = await fetch(path, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) },
  });
  if (!response.ok) throw Error(`${response.status} ${await response.text()}`);
  return response.json();
};
type Camera = {
  id: string;
  name: string;
  clock_offset_s: number;
  agent_state: string;
};
type Observation = {
  camera_id: string;
  local_track_id: string;
  ts_source: number;
  store_ts: number;
  bbox_px: number[];
  confidence: number;
  zone?: string;
  source_clip_id?: string;
  source_clip_ts?: number;
};
type State = {
  timeline_label: string;
  cameras: Camera[];
  summary: any;
  handoffs: any[];
  cases: any[];
  messages: any[];
  media: MediaCatalog;
};
type MediaCatalog = {
  source_directory: string;
  discovered_files: number;
  assigned_files: number;
  unassigned_files: number;
  disclosure: string;
  source_connected: boolean;
  clips: { clip_id:string; filename:string; camera_id:string|null; duration_s:number; available:boolean }[];
  reels: { camera_id: string; name: string; duration_s: number; clip_count: number; segments: any[] }[];
};
type AskResult = {
  status: "answered" | "unsupported_scope";
  query_id: string;
  answer: string;
  facts: any;
  agents: string[];
  trace: string[];
  boundary: string;
  insights: string[];
  recommendation: string;
  evidence_window: { camera_id: string | null; start_s: number | null; end_s: number | null; window_s: number; locked: boolean };
};
function Surveillance({
  camera,
  sourceClip,
  observations,
  privacy,
  onTime,
}: {
  camera: Camera;
  sourceClip?: {clip_id:string;filename:string}|null;
  observations: Observation[];
  privacy: boolean;
  onTime: (n: number) => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    [ready, setReady] = useState(false);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.load();
    v.play().catch(() => {});
    setReady(false);
  }, [camera.id, sourceClip?.clip_id]);
  useEffect(() => {
    let frame = 0;
    const paint = () => {
      const v = video.current,
        c = canvas.current;
      if (v && c && v.readyState >= 2) {
        const w = v.videoWidth || 1280,
          h = v.videoHeight || 720;
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
        const ctx = c.getContext("2d")!;
        ctx.drawImage(v, 0, 0, w, h);
        const t = v.currentTime;
        onTime(t);
        const clipObservations = sourceClip
          ? observations.filter((row) => row.source_clip_id === sourceClip.clip_id)
          : observations;
        const observationTime = (row: Observation) =>
          sourceClip ? (row.source_clip_ts ?? row.ts_source) : row.ts_source;
        const nearest = clipObservations.reduce(
          (best, row) =>
            Math.abs(observationTime(row) - t) < Math.abs(best ? observationTime(best) - t : 999)
              ? row
              : best,
          undefined as Observation | undefined,
        );
        const active = nearest
          ? clipObservations.filter(
              (row) => Math.abs(observationTime(row) - observationTime(nearest)) < 0.001,
            )
          : [];
        for (const row of active) {
          const [x1, y1, x2, y2] = row.bbox_px;
          ctx.strokeStyle = "#63f5d2";
          ctx.lineWidth = Math.max(2, w / 500);
          ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
          ctx.fillStyle = "rgba(3,16,14,.86)";
          ctx.fillRect(x1, y1 - 24, Math.max(105, x2 - x1), 22);
          ctx.fillStyle = "#bfffee";
          ctx.font = `${Math.max(12, w / 80)}px ui-monospace`;
          ctx.fillText(row.local_track_id, x1 + 5, y1 - 8);
          if (privacy) {
            const fw = Math.max(6, Math.floor((x2 - x1) / 12)),
              fh = Math.max(6, Math.floor(((y2 - y1) * 0.23) / 8));
            const off = document.createElement("canvas");
            off.width = fw;
            off.height = fh;
            const ox = off.getContext("2d")!;
            ox.drawImage(v, x1, y1, x2 - x1, (y2 - y1) * 0.23, 0, 0, fw, fh);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(off, 0, 0, fw, fh, x1, y1, x2 - x1, (y2 - y1) * 0.23);
            ctx.imageSmoothingEnabled = true;
            ctx.strokeStyle = "#f3b64c";
            ctx.strokeRect(x1, y1, x2 - x1, (y2 - y1) * 0.23);
          }
        }
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [observations, privacy, onTime, sourceClip]);
  return (
    <div className="surveillance">
      <video
        ref={video}
        src={sourceClip ? `/api/source-video/${sourceClip.clip_id}?token=${TOKEN}` : `/api/video/${camera.id}?token=${TOKEN}`}
        muted
        autoPlay
        loop
        playsInline
        onCanPlay={() => {
          setReady(true);
          video.current?.play().catch(() => {});
        }}
      />
      <canvas ref={canvas} />
      {!ready && (
        <div className="videoLoading">
          <span />
          Loading surveillance…
        </div>
      )}
      <div className="videoStamp">
        <b>LIVE REPLAY</b>
        <span>
          {sourceClip ? `${sourceClip.filename} · ${camera.name}` : `${camera.id} · ${camera.name}`}
        </span>
      </div>
      <div className="videoLegend">
        <span className="boxIcon" /> Anonymous tracking box{" "}
        <span className="blurIcon" /> Privacy mask
      </div>
    </div>
  );
}

function OperatingBlueprint() {
  const stages = [
    { n:"01", title:"Camera input", output:"Video frames", kind:"source" },
    { n:"02", title:"Observe", output:"Anonymous tracks", kind:"process" },
    { n:"03", title:"Measure", output:"Movement · dwell · queue", kind:"process" },
    { n:"04", title:"Investigate", output:"Specialist findings", kind:"process" },
    { n:"05", title:"Verify evidence", output:"Supported facts + limits", kind:"decision" },
    { n:"06", title:"Explain", output:"Manager-ready answer", kind:"process" },
    { n:"07", title:"Human decision", output:"Approve · dismiss · assign", kind:"decision" },
    { n:"08", title:"Measure outcome", output:"Result + audit record", kind:"process" },
  ];
  return <div className="operatingBlueprint" aria-label="APN operating architecture">
    <div className="bpInput"><span>INPUT</span><b>Store cameras</b><small>Configured areas and video time</small></div>
    <div className="bpPipeline">{stages.map((stage,index)=><React.Fragment key={stage.n}><article className={stage.kind}><i>{stage.n}</i><b>{stage.title}</b><span>{stage.output}</span></article>{index<stages.length-1&&<em>→</em>}</React.Fragment>)}</div>
    <div className="bpSwimlanes"><section><b>Intelligence engine</b><span>01–03 · converts video into measurable, anonymous observations</span></section><section><b>Agentic workspace</b><span>04–06 · investigates, challenges and explains only supported findings</span></section><section><b>Business control</b><span>07–08 · keeps decisions human-controlled and verifies what happened next</span></section></div>
    <div className="bpSecurityRail"><b>Security layer surrounds every stage</b><span>Face masking</span><span>Anonymous IDs</span><span>Role access</span><span>Signed messages</span><span>Health checks</span><span>Audit trail</span></div>
    <div className="bpLoop"><span>↖</span><b>Outcome feedback loop</b><p>The next comparable video window is measured against the original evidence. APN does not call an action successful until the outcome is verified.</p></div>
    <div className="bpTruth"><span>CAMERA FACT</span><em>→</em><span>AGENT INTERPRETATION</span><em>→</em><span>HUMAN DECISION</span><em>→</em><span>MEASURED OUTCOME</span></div>
  </div>;
}
const AGENT_META: Record<string, { short: string; detail: string }> = {
  "Camera Agent": { short: "Camera", detail: "selected the relevant view" },
  "Tracking Agent": {
    short: "Tracking",
    detail: "counted local movement tracks",
  },
  "Identity Agent": { short: "Identity", detail: "checked duplicate handoffs" },
  "Movement Agent": { short: "Movement", detail: "analysed aisle flow" },
  "Queue Agent": { short: "Queue", detail: "measured checkout congestion" },
  "Business Agent": {
    short: "Business",
    detail: "translated measures into decisions",
  },
  "Evidence Agent": { short: "Evidence", detail: "verified supporting frames" },
};
function AgentFlow({
  phase,
  result,
}: {
  phase: number;
  result: AskResult | null;
}) {
  const agents = result?.agents || [
    "Camera Agent",
    "Tracking Agent",
    "Movement Agent",
    "Evidence Agent",
  ];
  return (
    <div className="agentFlow">
      <div className={`master ${phase > 0 ? "working" : ""}`}>
        <span className="orb">
          <i />
          <i />
          <i />
        </span>
        <div>
          <small>MASTER ORCHESTRATOR</small>
          <b>
            {phase === 0
              ? "Waiting for your question"
              : phase < agents.length + 2
                ? "Planning and delegating"
                : "Analysis complete"}
          </b>
        </div>
      </div>
      <div className="agentGrid">
        {agents.map((name, index) => {
          const active = phase === index + 2,
            done = phase > index + 2,
            meta = AGENT_META[name] || { short: name, detail: "working" };
          return (
            <article
              key={name}
              className={`${active ? "active" : ""} ${done ? "done" : ""}`}
            >
              <span>{done ? "✓" : String(index + 1).padStart(2, "0")}</span>
              <div>
                <b>{meta.short} agent</b>
                <small>
                  {active ? "working now…" : done ? meta.detail : "queued"}
                </small>
              </div>
              <i />
            </article>
          );
        })}
      </div>
      <svg
        className="flowLines"
        viewBox="0 0 800 80"
        preserveAspectRatio="none"
      >
        <path d="M400 0V25 M400 25H80V80 M400 25H290V80 M400 25H510V80 M400 25H720V80" />
      </svg>
    </div>
  );
}

function CameraEvidenceLayer({
  camera,
  observations,
}: {
  camera: Camera;
  observations: Observation[];
}) {
  const tracks = new Set(observations.map((row) => row.local_track_id)).size;
  const zones = Array.from(
    new Set(observations.map((row) => row.zone).filter(Boolean)),
  ) as string[];
  const buckets = [0, 1, 2, 3, 4, 5].map((bucket) => {
    const duration = observations.at(-1)?.ts_source || 1;
    const start = (duration / 6) * bucket;
    const end = (duration / 6) * (bucket + 1);
    return new Set(
      observations
        .filter((row) => row.ts_source >= start && row.ts_source < end)
        .map((row) => row.local_track_id),
    ).size;
  });
  const maximum = Math.max(...buckets, 1);
  const isShelfCamera = camera.id === "CAM-02";
  const handoffRisk = camera.id === "CAM-01" || camera.id === "CAM-04"
    ? "medium"
    : "review";
  return (
    <section className="cameraEvidenceLayer" aria-label="Selected camera evidence">
      <header>
        <div>
          <small>CAMERA EVIDENCE LAYER</small>
          <b>{camera.name} · observation queue</b>
        </div>
        <span>{observations.length} observations</span>
      </header>
      <div className="evidencePulse" aria-label="Observation activity sequence">
        {buckets.map((value, index) => (
          <i
            key={index}
            className={value ? "active" : ""}
            style={{ opacity: 0.2 + (0.8 * value) / maximum }}
            title={`Window ${index + 1}: ${value} local tracks`}
          />
        ))}
      </div>
      <div className="cameraEvidenceGrid">
        <article>
          <small>VISIBLE STATE</small>
          <strong>{tracks}</strong>
          <p>anonymous local tracks across {zones.length || 1} visible zone{zones.length === 1 ? "" : "s"}</p>
        </article>
        <article className={isShelfCamera ? "supported" : "blocked"}>
          <small>SHELF STATE</small>
          <strong>{isShelfCamera ? "linked" : "not observed"}</strong>
          <p>{isShelfCamera ? "The reviewed grocery interaction clips are mapped to this aisle reel." : "This camera cannot claim product picks or shelf gaps."}</p>
        </article>
        <article className={`risk ${handoffRisk}`}>
          <small>JOURNEY-LINK RISK</small>
          <strong>{handoffRisk}</strong>
          <p>Cross-camera identity remains a scored hypothesis until time, direction and appearance agree.</p>
        </article>
      </div>
      <aside>
        <b>TRUTH STATUS</b>
        <span>Observed:</span> detections, local tracks and zones.
        <span>Blocked:</span> purchase, exact SKU and confirmed cross-camera identity without matching evidence.
      </aside>
    </section>
  );
}

const STORE_SECTORS: Record<string, { role: string; question: string }> = {
  "CAM-01": { role: "Entry & produce", question: "Who entered, and where did traffic begin?" },
  "CAM-02": { role: "Grocery aisles", question: "What was viewed, picked, returned or left unavailable?" },
  "CAM-03": { role: "Promotions & assistance", question: "Where did congestion, assistance and dwell build up?" },
  "CAM-04": { role: "Checkout & exit", question: "Did visible journeys reach checkout, queue or leave?" },
};

function StoreOverview({
  state,
  observations,
  selected,
  onSelect,
}: {
  state: State;
  observations: Observation[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const counts = state.cameras.map((camera) => ({
    ...camera,
    tracks: new Set(
      observations
        .filter((row) => row.camera_id === camera.id)
        .map((row) => row.local_track_id),
    ).size,
  }));
  const totalTracks = counts.reduce((sum, item) => sum + item.tracks, 0);
  return (
    <section className="storeOverview" id="store-overview">
      <header>
        <div>
          <small>01 · STORE-WIDE OPERATING PICTURE</small>
          <h2>One supermarket, four evidence zones</h2>
          <p>Select a sector to move from the whole-store picture into its camera evidence.</p>
        </div>
        <div className="storeStatus"><i /> VALIDATION DATASET ACTIVE</div>
      </header>
      <div className="storeKpis">
        <span><b>{state.cameras.length}</b> connected camera roles</span>
        <span><b>{totalTracks}</b> camera-local tracks</span>
        <span><b>{state.media?.assigned_files || state.summary.source_clips || 0}</b> source clips with provenance</span>
        <span><b>0</b> forced identity matches</span>
      </div>
      <div className="storeRoute">
        {counts.map((camera, index) => {
          const meta = STORE_SECTORS[camera.id] || { role: camera.name, question: "Inspect this sector" };
          return <React.Fragment key={camera.id}>
            <button aria-label={`Open ${meta.role}`} className={selected === camera.id ? "selected" : ""} onClick={() => onSelect(camera.id)}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div><small>{camera.id}</small><b>{meta.role}</b><p>{meta.question}</p></div>
              <em>{camera.tracks} tracks</em>
            </button>
            {index < counts.length - 1 && <div className="handoffEdge"><i /><small>scored handoff</small></div>}
          </React.Fragment>;
        })}
      </div>
      <div className="storeTruth">
        <article><small>OBSERVED</small><b>Per-camera movement</b><p>Detections, local tracks, visible zones, dwell windows and occupancy.</p></article>
        <article><small>CORRELATED</small><b>Journey hypotheses</b><p>Time, adjacency, direction and appearance rank possible cross-camera links.</p></article>
        <article><small>NOT CLAIMED</small><b>Sales and identity</b><p>No purchase, lost-sale or same-person claim is made without supporting data.</p></article>
      </div>
    </section>
  );
}

function MediaProvenance({ catalog }: { catalog: MediaCatalog }) {
  return <section className="mediaProvenance">
    <header><div><small>VALIDATION MEDIA INTAKE</small><h2>Every clip accounted for</h2></div><span className={catalog.unassigned_files ? "needsReview" : "catalogReady"}>{catalog.unassigned_files ? `${catalog.unassigned_files} NEED REVIEW` : "CATALOG CURRENT"}</span></header>
    <div className="mediaStats">
      <article><strong>{catalog.discovered_files}</strong><span>files discovered</span></article>
      <article><strong>{catalog.assigned_files}</strong><span>mapped to store zones</span></article>
      <article><strong>{catalog.reels?.length || 0}</strong><span>camera replay reels</span></article>
      <article><strong>AUTO</strong><span>rescan on launch</span></article>
    </div>
    <div className="reelMap">{catalog.reels?.map(reel => <article key={reel.camera_id}><span>{reel.camera_id}</span><div><b>{reel.name}</b><small>{reel.clip_count} clips · {reel.duration_s.toFixed(1)} seconds</small></div><i style={{width: `${Math.max(8, Math.min(100, reel.clip_count * 12))}%`}} /></article>)}</div>
    <p><b>Evidence boundary:</b> {catalog.disclosure}</p>
  </section>;
}
function Answer({
  result,
  onExplore,
}: {
  result: AskResult;
  onExplore: () => void;
}) {
  return (
    <section className="answer">
      <header>
        <span>BUSINESS ANALYSIS · VERIFIED</span>
        <b>
          {result.facts.risk === "attention"
            ? "REVIEW SIGNAL"
            : "NORMAL SIGNAL"}
        </b>
      </header>
      <p>{result.answer}</p>
      <div className="metrics businessMetrics">
        <div>
          <strong>{result.facts.local_tracks ?? "—"}</strong>
          <span>local tracks</span>
        </div>
        <div>
          <strong>{result.facts.peak_occupancy ?? "—"}</strong>
          <span>peak occupancy</span>
        </div>
        <div>
          <strong>{result.facts.median_track_s ?? "—"}s</strong>
          <span>median observed span</span>
        </div>
        <div>
          <strong>
            {result.facts.rightward ?? "—"} / {result.facts.leftward ?? "—"}
          </strong>
          <span>right / left flow</span>
        </div>
      </div>
      <div className="insights">
        {result.insights.map((item, index) => (
          <p key={item}>
            <b>0{index + 1}</b>
            {item}
          </p>
        ))}
      </div>
      <div className="recommendation">
        <small>BUSINESS RECOMMENDATION</small>
        <b>{result.recommendation}</b>
      </div>
      <button className="explore" onClick={onExplore}>
        Open detailed analytics studio <span>↓</span>
      </button>
      <aside>{result.boundary}</aside>
    </section>
  );
}

const PHASES = [
  "Observe",
  "Remember",
  "Investigate",
  "Explain",
  "Simulate",
  "Verify",
];
function InvestigationTheatre() {
  const [data, setData] = useState<any>(null),
    [phase, setPhase] = useState(0),
    [staged, setStaged] = useState(true),
    [approval, setApproval] = useState<any>(null);
  useEffect(() => {
    setData(null);
    setApproval(null);
    api(`/api/showcase?staged_scenario=${staged}`).then(setData);
  }, [staged]);
  const approve = () =>
    api("/api/showcase/approve", { method: "POST" }).then(setApproval);
  if (!data)
    return (
      <section className="theatre">
        <div className="loader" />
        Reconstructing investigation…
      </section>
    );
  return (
    <section className="theatre" id="investigation-theatre">
      <header>
        <div>
          <small>04 · GUIDED CLOSED-LOOP INVESTIGATION</small>
          <h2>{data.title}</h2>
          <p>{data.question}</p>
        </div>
        <button
          className={staged ? "scenario on" : "scenario"}
          onClick={() => setStaged(!staged)}
        >
          <i />
          {staged ? "Staged disruption included" : "Measured footage only"}
        </button>
      </header>
      <nav>
        {PHASES.map((name, index) => (
          <button
            key={name}
            className={`${phase === index ? "active" : ""} ${phase > index ? "done" : ""}`}
            onClick={() => setPhase(index)}
          >
            <span>{phase > index ? "✓" : index + 1}</span>
            <b>{name}</b>
          </button>
        ))}
      </nav>
      <div className="truthBand">
        <span>
          <i className="observedDot" /> OBSERVED
        </span>
        <p>{data.truth_boundary.observed}</p>
        <span>
          <i className="stagedDot" /> STAGED INPUT
        </span>
        <p>{data.truth_boundary.staged}</p>
      </div>
      <div className="theatreBody">
        {phase === 0 && (
          <div className="observePhase">
            <div>
              <small>MEASURED FROM CAM-04</small>
              <strong>{data.observed.peak_occupancy}</strong>
              <span>peak simultaneous tracks</span>
            </div>
            <div>
              <small>LOCAL TRACKS</small>
              <strong>{data.observed.local_tracks}</strong>
              <span>anonymous, non-biometric</span>
            </div>
            <div>
              <small>MEAN OCCUPANCY</small>
              <strong>{data.observed.mean_occupancy}</strong>
              <span>sampled frames</span>
            </div>
            <div>
              <small>PRESSURE FRAMES</small>
              <strong>{data.observed.threshold_frames}</strong>
              <span>at review threshold</span>
            </div>
          </div>
        )}
        {phase === 1 && (
          <div className="memoryPhase">
            {data.spatial_memory.map((item: any, index: number) => (
              <article key={`${item.time}-${item.zone}`}>
                <span>{item.time}</span>
                <i />
                <div>
                  <b>{item.zone}</b>
                  <p>{item.event}</p>
                  <small
                    className={
                      item.source === "OBSERVED"
                        ? "observedSource"
                        : "stagedSource"
                    }
                  >
                    {item.source}
                  </small>
                </div>
                {index < data.spatial_memory.length - 1 && <em />}
              </article>
            ))}
          </div>
        )}
        {phase === 2 && (
          <div className="investigatePhase">
            <div className="orchestratorCore">
              <i />
              <b>Master Orchestrator</b>
              <span>delegated {data.agents.length - 1} specialist tasks</span>
            </div>
            <div className="investigationAgents">
              {data.agents.slice(1).map((agent: any, index: number) => (
                <article
                  key={agent.id}
                  style={
                    {
                      "--agent-delay": `${index * 0.08}s`,
                    } as React.CSSProperties
                  }
                >
                  <span>{agent.name}</span>
                  <b>{agent.task}</b>
                  <p>{agent.result}</p>
                  <em className={agent.state}>{agent.state}</em>
                </article>
              ))}
            </div>
          </div>
        )}
        {phase === 3 && (
          <div className="explainPhase">
            <div className="hypothesisGrid">
              {data.hypotheses.map((hypothesis: any) => (
                <article
                  key={hypothesis.id}
                  className={hypothesis.state === "leading" ? "leading" : ""}
                >
                  <header>
                    <span>{hypothesis.id}</span>
                    <b>{hypothesis.label}</b>
                    <strong>{Math.round(hypothesis.score * 100)}</strong>
                  </header>
                  <div className="scoreTrack">
                    <i style={{ width: `${hypothesis.score * 100}%` }} />
                  </div>
                  <p className="supports">+ {hypothesis.support[0]}</p>
                  <p className="contradicts">− {hypothesis.contradict[0]}</p>
                  <small>
                    {hypothesis.source} · {hypothesis.state}
                  </small>
                </article>
              ))}
            </div>
            <aside>
              <small>VERIFIER CONCLUSION</small>
              <b>{data.finding.label}</b>
              <p>{data.finding.explanation}</p>
              <span>{data.finding.confidence_state}</span>
            </aside>
          </div>
        )}
        {phase === 4 && (
          <div className="simulatePhase">
            <div className="scenarioCompare">
              <section>
                <small>CURRENT CAPACITY</small>
                <strong>{data.simulation.baseline.load_index}</strong>
                <span>load index</span>
                <em className={data.simulation.baseline.signal}>
                  {data.simulation.baseline.signal}
                </em>
              </section>
              <div>
                <span>+1 staffed checkout</span>
                <i>→</i>
                <b>{data.simulation.estimated_load_reduction_pct}%</b>
                <small>estimated load reduction</small>
              </div>
              <section>
                <small>PROJECTED CAPACITY</small>
                <strong>{data.simulation.projected.load_index}</strong>
                <span>load index</span>
                <em className={data.simulation.projected.signal}>
                  {data.simulation.projected.signal}
                </em>
              </section>
            </div>
            <p>{data.simulation.boundary}</p>
          </div>
        )}
        {phase === 5 && (
          <div className="verifyPhase">
            <div className="intervention">
              <small>HUMAN-CONTROLLED INTERVENTION</small>
              <h3>{data.intervention.action}</h3>
              <div>
                {data.intervention.success_criteria.map((criterion: string) => (
                  <span key={criterion}>○ {criterion}</span>
                ))}
              </div>
              <button onClick={approve} disabled={!!approval}>
                {approval ? "Pilot approved" : "Approve staged pilot"}
              </button>
              <p>No external action is triggered by this validation run.</p>
            </div>
            <div className={`verification ${approval ? "revealed" : ""}`}>
              <small>
                {approval
                  ? "STAGED VERIFICATION RESULT"
                  : "AWAITING HUMAN APPROVAL"}
              </small>
              {approval ? (
                <>
                  <div className="beforeAfter">
                    <section>
                      <span>Before</span>
                      <strong>{approval.verification.before.load_index}</strong>
                      <small>
                        load index · peak {approval.verification.before.peak}
                      </small>
                    </section>
                    <i>→</i>
                    <section>
                      <span>After</span>
                      <strong>{approval.verification.after.load_index}</strong>
                      <small>
                        load index · peak {approval.verification.after.peak}
                      </small>
                    </section>
                  </div>
                  <b>
                    {approval.verification.criteria_met}/
                    {approval.verification.criteria_total} success criteria met
                  </b>
                  <p>{approval.verification.conclusion}</p>
                </>
              ) : (
                <p>
                  APN will not simulate an approved outcome until a human
                  accepts the staged pilot.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      <footer>
        <button disabled={phase === 0} onClick={() => setPhase(phase - 1)}>
          ← Previous
        </button>
        <span>
          Step {phase + 1} of {PHASES.length}
        </span>
        <button
          disabled={phase === PHASES.length - 1}
          onClick={() => setPhase(phase + 1)}
        >
          Next: {PHASES[Math.min(PHASES.length - 1, phase + 1)]} →
        </button>
      </footer>
    </section>
  );
}

function BusinessIntelligence() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    api("/api/business/profile/supermarket").then(setData);
  }, []);
  return (
    <section className="businessBrief" id="business-intelligence">
      <header>
        <div>
          <small>05 · ANALYTICS OUTPUT CONTRACT</small>
          <h2>Which signals are measured, inferred, or still blocked?</h2>
          <p>Technical validation of the measures supplied to the manager workspace.</p>
        </div>
        <span className="verticalBadge">SUPERMARKET · SIGNAL CONTRACT</span>
      </header>
      {!data ? <div className="businessLoading"><div className="loader" /> Translating evidence…</div> : <>
        <div className="businessLead">
          <div><small>CURRENT DECISION FOCUS</small><h3>{data.primary}</h3><p>{data.action}</p></div>
          <div><small>BUSINESS QUESTIONS</small>{data.questions.map((x: string) => <span key={x}>→ {x}</span>)}</div>
        </div>
        <div className="zoneComparison">
          {data.comparison.map((item: any) => {
            const maxTracks = Math.max(...data.comparison.map((x: any) => x.local_tracks), 1);
            return <article key={item.camera_id}>
              <div><small>{item.camera_id}</small><b>{item.label}</b></div>
              <strong>{item.local_tracks}<small> local tracks</small></strong>
              <div className="comparisonBar"><i style={{width: `${item.local_tracks / maxTracks * 100}%`}} /></div>
              <p>Peak {item.peak_occupancy} · median visible {item.median_visible_s}s</p>
            </article>;
          })}
        </div>
        <div className="capabilityRoadmap">
          <article><small>MEASURABLE FROM CURRENT FOOTAGE</small>{data.available_now.map((x: string) => <span key={x}>✓ {x}</span>)}</article>
          <article><small>NEXT DATA + MODEL PATH FOR {data.label.toUpperCase()}</small>{data.future.map((x: string) => <span key={x}>+ {x}</span>)}</article>
        </div>
        <aside>{data.truth_boundary}</aside>
      </>}
    </section>
  );
}

function DeepAnalysis({ cameraId }: { cameraId: string }) {
  const [data, setData] = useState<any>(null),
    [counters, setCounters] = useState(1),
    [simulation, setSimulation] = useState<any>(null),
    [notice, setNotice] = useState("");
  useEffect(() => {
    Promise.all([
      api(`/api/business/spatial/${cameraId}`),
      api(`/api/business/comparison/${cameraId}`),
      api("/api/business/queue"),
      api("/api/business/funnel"),
      api("/api/business/recommendations"),
      api("/api/evaluation/robustness"),
    ]).then(
      ([spatial, comparison, queue, funnel, recommendations, evaluation]) =>
        setData({
          spatial,
          comparison,
          queue,
          funnel,
          recommendations,
          evaluation,
        }),
    );
  }, [cameraId]);
  const simulate = () =>
    api("/api/business/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "checkout", added_counters: counters }),
    }).then(setSimulation);
  const report = () => {
    setNotice("Generating operational report…");
    api("/api/reports/generate", { method: "POST" })
      .then((r) => {
        const blob = new Blob([JSON.stringify(r, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${r.report_id}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        setNotice(`Report ${r.report_id} downloaded · archived at ${r.saved_to}`);
      })
      .catch((error) => setNotice(`Report failed: ${error.message}`));
  };
  const decide = (id: string, decision: string) =>
    api(`/api/business/recommendations/${id}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, note: "Decision Studio review" }),
    }).then(() =>
      setNotice(`${id} marked ${decision}; no external action was taken.`),
    );
  if (!data)
    return (
      <section className="studio loadingStudio">
        <div className="loader" />
        Building Decision Studio from evidence…
      </section>
    );
  const { spatial, comparison, queue, funnel, recommendations, evaluation } =
    data;
  return (
    <section className="studio" id="decision-studio">
      <header>
        <div>
            <small>06 · DECISION STUDIO</small>
          <h2>From movement to operational decisions</h2>
          <p>
            Measured evidence, scenarios and human-controlled actions in one
            place.
          </p>
        </div>
        <button onClick={report}>Generate operational report</button>
      </header>
      <div className="studioGrid">
        <article className="heatmapCard">
          <div className="cardTitle">
            <b>Traffic heatmap & paths</b>
            <span>{cameraId}</span>
          </div>
          <div className="heatmap">
            {spatial.grid.flatMap((row: any[]) =>
              row.map((value: number, index: number) => (
                <i
                  key={`${index}-${value}`}
                  style={{
                    opacity:
                      0.12 + (0.88 * value) / Math.max(1, spatial.maximum),
                  }}
                />
              )),
            )}
            <svg viewBox="0 0 1 1" preserveAspectRatio="none">
              {spatial.paths.slice(0, 12).map((path: any, index: number) => (
                <polyline
                  key={path.track_id}
                  points={path.points
                    .map((p: any) => `${p.x},${p.y}`)
                    .join(" ")}
                  className={`path p${index % 4}`}
                />
              ))}
            </svg>
          </div>
          <p>{spatial.boundary}</p>
        </article>
        <article>
          <div className="cardTitle">
            <b>Time-window comparison</b>
            <span>within clip</span>
          </div>
          <div className="compare">
            <section>
              <small>FIRST HALF</small>
              <strong>{comparison.first.local_tracks}</strong>
              <span>tracks · peak {comparison.first.peak_occupancy}</span>
            </section>
            <em>→</em>
            <section>
              <small>SECOND HALF</small>
              <strong>{comparison.second.local_tracks}</strong>
              <span>tracks · peak {comparison.second.peak_occupancy}</span>
            </section>
          </div>
          <p>
            Track change {comparison.track_change >= 0 ? "+" : ""}
            {comparison.track_change}; peak change{" "}
            {comparison.peak_change >= 0 ? "+" : ""}
            {comparison.peak_change}. {comparison.boundary}
          </p>
        </article>
        <article>
          <div className="cardTitle">
            <b>Queue intelligence</b>
            <span className={queue.signal}>{queue.signal}</span>
          </div>
          <div className="queueNumbers">
            <strong>
              {queue.peak_occupancy}
              <small>peak</small>
            </strong>
            <strong>
              {queue.mean_occupancy}
              <small>mean</small>
            </strong>
            <strong>
              {queue.longest_observed_span_s}s<small>longest visible</small>
            </strong>
          </div>
          <p>
            {queue.frames_at_or_above_threshold} sampled frames met the review
            threshold of {queue.threshold}. {queue.boundary}
          </p>
        </article>
        <article className="funnelCard">
          <div className="cardTitle">
            <b>Operational passage funnel</b>
            <span>uncertainty-aware</span>
          </div>
          <div className="funnel">
            {funnel.stages.map((stage: any, index: number) => (
              <section
                key={stage.camera_id}
                style={{ width: `${Math.max(38, 100 - index * 12)}%` }}
              >
                <span>{stage.name}</span>
                <strong>{stage.local_tracks}</strong>
                <small>local tracks</small>
              </section>
            ))}
          </div>
          <p>
            Possible global identities: {funnel.global_identity_lower_bound}–
            {funnel.global_identity_upper_bound}. {funnel.boundary}
          </p>
        </article>
        <article className="simulationCard">
          <div className="cardTitle">
            <b>What-if simulation</b>
            <span>checkout capacity</span>
          </div>
          <label>
            Add <strong>{counters}</strong> checkout counter(s)
            <input
              type="range"
              min="1"
              max="4"
              value={counters}
              onChange={(e) => setCounters(Number(e.target.value))}
            />
          </label>
          <button onClick={simulate}>Run scenario</button>
          {simulation && (
            <div className="simResult">
              <span>Load index</span>
              <b>
                {simulation.baseline.load_index} →{" "}
                {simulation.projected.load_index}
              </b>
              <strong>
                {simulation.estimated_load_reduction_pct}% estimated reduction
              </strong>
              <small>{simulation.boundary}</small>
            </div>
          )}
        </article>
        <article className="recommendationsCard">
          <div className="cardTitle">
            <b>Human-controlled recommendations</b>
            <span>{recommendations.length} review item(s)</span>
          </div>
          {recommendations.map((item: any) => (
            <section key={item.id}>
              <div>
                <small>
                  {item.id} · {item.priority}
                </small>
                <b>{item.title}</b>
                <p>{item.reason}</p>
              </div>
              <button onClick={() => decide(item.id, "approve_for_pilot")}>
                Approve pilot
              </button>
              <button onClick={() => decide(item.id, "dismiss")}>
                Dismiss
              </button>
            </section>
          ))}
        </article>
        <article className="evaluationCard">
          <div className="cardTitle">
            <b>Robustness evaluation</b>
            <span>centralised vs agentic</span>
          </div>
          {evaluation.scenarios.map((item: any) => (
            <section key={item.scenario}>
              <b>{item.scenario.replaceAll("_", " ")}</b>
              <span>
                Central continuity {item.centralized.continuity_score}
              </span>
              <span>Agentic continuity {item.agentic.continuity_score}</span>
              <em>
                {item.agentic.abstains ? "abstains safely" : "operational"}
              </em>
            </section>
          ))}
          <p>{evaluation.boundary}</p>
        </article>
      </div>
      {notice && <div className="studioNotice">{notice}</div>}
    </section>
  );
}

function SystemLaboratory() {
  const [trajectory, setTrajectory] = useState<any>(null),
    [evidence, setEvidence] = useState<any>(null),
    [plan, setPlan] = useState<any>(null),
    [question, setQuestion] = useState(
      "Why did checkout pressure increase and what should we do?",
    ),
    [incident, setIncident] = useState("none"),
    [incidentResult, setIncidentResult] = useState<any>(null),
    [counters, setCounters] = useState(1),
    [twin, setTwin] = useState<any>(null),
    [benchmark, setBenchmark] = useState<any>(null);
  useEffect(() => {
    Promise.all([
      api("/api/lab/trajectories"),
      api("/api/lab/evidence"),
      api("/api/lab/benchmark"),
      api("/api/lab/network?incident=none"),
    ]).then(([t, e, b, network]) => {
      setTrajectory(t);
      setEvidence(e);
      setBenchmark(b);
      setIncidentResult({
        incident: "none",
        network,
        agent_response: "All camera agents are healthy. Choose an incident to test how APN degrades and recovers.",
        abstains: false,
      });
    });
    compile();
    runTwin(1);
  }, []);
  const compile = () =>
    api("/api/lab/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    }).then(setPlan);
  const inject = (name: string) => {
    setIncident(name);
    api("/api/lab/incidents", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-APN-Role": "Administrator",
      },
      body: JSON.stringify({ incident: name }),
    }).then(setIncidentResult);
  };
  const runTwin = (value: number) => {
    setCounters(value);
    api("/api/lab/digital-twin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ counters: value }),
    }).then(setTwin);
  };
  if (!trajectory || !evidence || !benchmark)
    return (
      <section className="systemLab">
        <div className="loader" />
        Starting System Laboratory…
      </section>
    );
  const maxQueue = Math.max(
    ...(twin?.series || [{ queue: 1 }]).map((x: any) => x.queue),
    1,
  );
  return (
    <section className="systemLab" id="system-lab">
      <header>
        <div>
          <small>07 · SECURITY, RESILIENCE & SYSTEM LABORATORY</small>
          <h2>Experiment with the intelligence network</h2>
          <p>These are executable system behaviours—not dashboard summaries.</p>
        </div>
        <span>7 interactive systems</span>
      </header>
      <div className="labGrid">
        <article className="trajectoryLab">
          <div className="labTitle">
            <b>01 · Cross-camera trajectory graph</b>
            <span>{trajectory.tracks.length} local trajectories</span>
          </div>
          <svg viewBox="0 0 1000 250">
            {trajectory.cameras.map((camera: any, index: number) => (
              <g key={camera.id}>
                <rect
                  x={40 + index * 240}
                  y="25"
                  width="200"
                  height="195"
                  rx="6"
                />
                <text x={140 + index * 240} y="50" textAnchor="middle">
                  {camera.id}
                </text>
              </g>
            ))}
            {trajectory.tracks.slice(0, 30).map((track: any, index: number) => {
              const cam = Number(track.camera_id.slice(-2)) - 1;
              const first = track.points[0],
                last = track.points.at(-1);
              return (
                <path
                  key={track.id}
                  d={`M${55 + cam * 240 + first.x * 170} ${70 + first.y * 125} Q${140 + cam * 240} ${110 + (index % 6) * 14} ${55 + cam * 240 + last.x * 170} ${70 + last.y * 125}`}
                  className={`trajectoryPath p${index % 4}`}
                />
              );
            })}
            {trajectory.handoffs.map((handoff: any, index: number) => (
              <path
                key={handoff.handoff_id}
                d={`M${225 + index * 240} 150 L${275 + index * 240} 150`}
                className={`handoffPath ${handoff.state}`}
              />
            ))}
          </svg>
          <p>{trajectory.boundary}</p>
        </article>
        <article className="plannerLab">
          <div className="labTitle">
            <b>02 · Live query compiler</b>
            <span>question → execution DAG</span>
          </div>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button onClick={compile}>Compile agent plan</button>
          {plan && (
            <div className="planGraph">
              {plan.nodes.map((node: any) => (
                <section key={node.id} className={node.kind}>
                  <b>{node.label}</b>
                  <small>{node.task}</small>
                </section>
              ))}
            </div>
          )}
        </article>
        <article className="evidenceLab">
          <div className="labTitle">
            <b>03 · Auto-selected evidence wall</b>
            <span>privacy masked</span>
          </div>
          <div>
            {evidence.evidence.slice(0, 8).map((item: any) => (
              <figure key={`${item.camera_id}-${item.track_id}`}>
                <img
                  src={`/api/evidence-thumb/${item.crop_ref}?token=${TOKEN}`}
                  alt={`Privacy-masked evidence from ${item.camera_id}, track ${item.track_id}`}
                />
                <figcaption>
                  <b>
                    {item.camera_id} · {item.track_id}
                  </b>
                  <span>
                    T+{item.ts.toFixed(1)}s · frame {item.frame_idx}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
          <p>
            {evidence.causal_graph.length} causal ledger nodes link observations
            to findings.
          </p>
        </article>
        <article className="incidentLab">
          <div className="labTitle">
            <b>04 · Incident injection laboratory</b>
            <span>
              {incidentResult?.network.global_confidence || "normal"} confidence
            </span>
          </div>
          <div className="incidentButtons">
            {[
              ["none", "Nominal"],
              ["camera_loss", "Kill CAM-03"],
              ["message_delay", "Add 5s delay"],
              ["identity_ambiguity", "Force ambiguity"],
              ["queue_surge", "Queue surge"],
              ["forged_message", "Forge message"],
            ].map(([id, label]) => (
              <button
                key={id}
                className={incident === id ? "active" : ""}
                onClick={() => inject(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {incidentResult && (
            <>
              <div className="edgeNodes">
                {incidentResult.network.nodes.map((node: any) => (
                  <section key={node.id} className={node.state}>
                    <i />
                    <b>{node.id}</b>
                    <span>{node.state}</span>
                    <small>
                      {node.processing_fps} FPS · {node.latency_ms}ms
                    </small>
                  </section>
                ))}
              </div>
              <aside>
                <b>APN RESPONSE</b>
                {incidentResult.agent_response}
                <span>
                  {incidentResult.abstains
                    ? "SAFE ABSTENTION ACTIVE"
                    : "NETWORK OPERATIONAL"}
                </span>
              </aside>
            </>
          )}
        </article>
        <article className="twinLab">
          <div className="labTitle">
            <b>05 · Animated operational twin</b>
            <span>{twin?.stable ? "stable" : "queue growing"}</span>
          </div>
          <label>
            Active checkout counters: <strong>{counters}</strong>
            <input
              type="range"
              min="1"
              max="4"
              value={counters}
              onChange={(e) => runTwin(Number(e.target.value))}
            />
          </label>
          {twin && (
            <svg viewBox="0 0 600 190">
              <line x1="35" y1="160" x2="570" y2="160" />
              <line x1="35" y1="20" x2="35" y2="160" />
              <polyline
                points={twin.series
                  .map(
                    (x: any) =>
                      `${35 + (x.minute / 12) * 535},${160 - (x.queue / maxQueue) * 130}`,
                  )
                  .join(" ")}
              />
              <text x="40" y="18">
                queue: {twin.final_queue} final · {twin.peak_queue} peak
              </text>
            </svg>
          )}
          <p>{twin?.boundary}</p>
        </article>
        <article className="benchmarkLab">
          <div className="labTitle">
            <b>06 · Architecture benchmark</b>
            <span>centralised vs APN</span>
          </div>
          {benchmark.experiments.map((item: any) => (
            <section key={item.incident}>
              <b>{item.incident.replaceAll("_", " ")}</b>
              <label>
                Centralised
                <i
                  style={{ width: `${item.centralized.task_coverage * 100}%` }}
                />
              </label>
              <label>
                Agentic APN
                <i style={{ width: `${item.agentic.task_coverage * 100}%` }} />
              </label>
              <em>{item.agentic.safe_abstention ? "safe abstention" : ""}</em>
            </section>
          ))}
          <p>{benchmark.boundary}</p>
        </article>
      </div>
    </section>
  );
}

type OwnerSection = "overview" | "performance" | "journeys" | "planning";

const hourlyTraffic = [28, 36, 52, 67, 61, 78, 92, 84, 69, 48];
const typicalTraffic = [31, 34, 45, 55, 58, 66, 75, 73, 60, 45];
const dayLabels = ["10a", "11a", "12p", "1p", "2p", "3p", "4p", "5p", "6p", "7p"];

function MiniLineChart() {
  const points = (values: number[]) => values.map((value, index) => `${index * 11.11},${100 - value}`).join(" ");
  const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long" }).format(new Date());
  return <div className="ownerLineChart" aria-label="Hourly footfall compared with typical traffic">
    <div className="chartLegend"><span><i className="todayDot" /> Today</span><span><i /> Typical {weekday}</span></div>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img">
      {[20, 40, 60, 80].map(y => <line key={y} x1="0" x2="100" y1={y} y2={y} />)}
      <polyline className="typicalLine" points={points(typicalTraffic)} />
      <polyline className="todayLine" points={points(hourlyTraffic)} />
    </svg>
    <div className="chartAxis">{dayLabels.map(x => <span key={x}>{x}</span>)}</div>
  </div>;
}

function ArchitectureBlueprint() {
  return <div className="architectureCanvas" aria-label="APN enterprise system architecture diagram">
    <svg viewBox="0 0 1200 720" role="img" aria-labelledby="blueprintTitle blueprintDesc">
      <title id="blueprintTitle">Agentic Perception Network end-to-end architecture</title>
      <desc id="blueprintDesc">A three-layer system diagram showing surveillance ingestion, perception, agent orchestration, manager decisions, security controls, data stores, audit, and the outcome feedback loop.</desc>
      <defs>
        <marker id="arrowBlue" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" /></marker>
        <marker id="arrowAmber" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" /></marker>
        <filter id="soft"><feDropShadow dx="0" dy="3" stdDeviation="4" floodOpacity=".12"/></filter>
      </defs>

      <rect className="bpBoundary" x="12" y="12" width="1176" height="696" rx="24" />
      <text className="bpSystemLabel" x="38" y="44">APN · STORE INTELLIGENCE SYSTEM BOUNDARY</text>
      <rect className="bpLane intelligence" x="35" y="70" width="1130" height="190" rx="18" />
      <rect className="bpLane agentic" x="35" y="280" width="1130" height="205" rx="18" />
      <rect className="bpLane action" x="35" y="505" width="1130" height="165" rx="18" />
      <text className="bpLaneTitle" x="55" y="98">01 · INTELLIGENCE ENGINE</text>
      <text className="bpLaneTitle" x="55" y="308">02 · AGENTIC WORKSPACE</text>
      <text className="bpLaneTitle" x="55" y="533">03 · BUSINESS DECISION LOOP</text>

      <g className="bpNode source" filter="url(#soft)"><path d="M70 137l35-18 35 18v50l-35 18-35-18z"/><text x="105" y="153">CAMERA</text><text x="105" y="170">RTSP / CLIPS</text></g>
      <path className="bpFlow" d="M145 162H205" markerEnd="url(#arrowBlue)" />
      <g className="bpNode process" filter="url(#soft)"><rect x="210" y="120" width="145" height="85" rx="12"/><text x="282" y="151">REGISTER</text><text x="282" y="170">source · clock sync</text><text x="282" y="187">camera topology</text></g>
      <path className="bpFlow" d="M355 162H405" markerEnd="url(#arrowBlue)" />
      <g className="bpNode process" filter="url(#soft)"><rect x="410" y="120" width="150" height="85" rx="12"/><text x="485" y="151">PERCEIVE</text><text x="485" y="170">YOLO · ByteTrack</text><text x="485" y="187">zones · movement</text></g>
      <path className="bpFlow" d="M560 162H610" markerEnd="url(#arrowBlue)" />
      <g className="bpNode privacy" filter="url(#soft)"><path d="M615 130h145v65H615z"/><path d="M625 120h125v10H625z"/><text x="687" y="153">PRIVACY GATE</text><text x="687" y="173">mask · anonymous IDs</text></g>
      <path className="bpFlow" d="M760 162H810" markerEnd="url(#arrowBlue)" />
      <g className="bpStore" filter="url(#soft)"><ellipse cx="895" cy="130" rx="72" ry="15"/><path d="M823 130v62c0 8 32 15 72 15s72-7 72-15v-62"/><ellipse cx="895" cy="192" rx="72" ry="15"/><text x="895" y="158">OBSERVATION</text><text x="895" y="176">LEDGER</text></g>
      <path className="bpFlow" d="M967 162H1020" markerEnd="url(#arrowBlue)" />
      <g className="bpNode decision" filter="url(#soft)"><path d="M1080 113l65 49-65 49-65-49z"/><text x="1080" y="157">QUALITY</text><text x="1080" y="174">SUFFICIENT?</text></g>

      <path className="bpFlow" d="M895 208V335" markerEnd="url(#arrowBlue)" />
      <g className="bpNode control" filter="url(#soft)"><circle cx="600" cy="375" r="60"/><text x="600" y="367">MASTER</text><text x="600" y="384">ORCHESTRATOR</text><text x="600" y="401">route · reconcile</text></g>
      <path className="bpFlow" d="M895 335C820 305 700 315 655 345" markerEnd="url(#arrowBlue)" />
      <g className="bpAgent"><rect x="90" y="340" width="145" height="64" rx="32"/><text x="162" y="367">CAMERA AGENTS</text><text x="162" y="385">local memory</text></g>
      <g className="bpAgent"><rect x="270" y="340" width="145" height="64" rx="32"/><text x="342" y="367">IDENTITY AGENT</text><text x="342" y="385">handoff court</text></g>
      <g className="bpAgent"><rect x="785" y="340" width="145" height="64" rx="32"/><text x="857" y="367">SPECIALISTS</text><text x="857" y="385">queue · movement</text></g>
      <g className="bpAgent"><rect x="965" y="340" width="145" height="64" rx="32"/><text x="1037" y="367">EVIDENCE AGENT</text><text x="1037" y="385">source · alternatives</text></g>
      <path className="bpMessage" d="M235 372H540" markerEnd="url(#arrowAmber)"/><path className="bpMessage" d="M415 390H540" markerEnd="url(#arrowAmber)"/><path className="bpMessage" d="M660 365H785" markerEnd="url(#arrowAmber)"/><path className="bpMessage" d="M660 395H965" markerEnd="url(#arrowAmber)"/>
      <g className="bpNode decision"><path d="M600 425l75 32-75 32-75-32z"/><text x="600" y="453">SUPPORTED?</text><text x="600" y="469">confidence + conflict</text></g>

      <path className="bpFlow" d="M600 489V550" markerEnd="url(#arrowBlue)" />
      <g className="bpNode process"><rect x="120" y="555" width="175" height="75" rx="12"/><text x="207" y="582">MANAGER QUESTION</text><text x="207" y="601">camera + locked window</text><text x="207" y="618">reproducible query ID</text></g>
      <path className="bpFlow" d="M295 592H400" markerEnd="url(#arrowBlue)" />
      <g className="bpNode process"><rect x="405" y="555" width="175" height="75" rx="12"/><text x="492" y="582">EVIDENCE ANSWER</text><text x="492" y="601">fact · inference</text><text x="492" y="618">unknowns · action</text></g>
      <path className="bpFlow" d="M580 592H680" markerEnd="url(#arrowBlue)" />
      <g className="bpNode decision"><path d="M755 545l80 47-80 47-80-47z"/><text x="755" y="587">HUMAN</text><text x="755" y="604">DECISION</text></g>
      <path className="bpFlow" d="M835 592H900" markerEnd="url(#arrowBlue)" />
      <g className="bpNode process"><rect x="905" y="555" width="190" height="75" rx="12"/><text x="1000" y="582">ACTION + OUTCOME</text><text x="1000" y="601">assign · measure · report</text><text x="1000" y="618">audit causal trace</text></g>
      <path className="bpFeedback" d="M1000 638V685H207V635" markerEnd="url(#arrowAmber)"/><text className="bpFeedbackLabel" x="600" y="697">FEEDBACK LOOP · compare equivalent evidence window</text>

      <rect className="bpSecurity" x="48" y="82" width="1104" height="570" rx="16" />
      <text className="bpSecurityLabel" x="1135" y="325" transform="rotate(90 1135 325)">SECURITY LAYER · RBAC · MASKING · SIGNED MESSAGES · HEALTH · AUDIT</text>
      <text className="bpLegend" x="72" y="243">Solid line = data flow</text><text className="bpLegend" x="245" y="243">Amber line = agent message / feedback</text><text className="bpLegend" x="520" y="243">Diamond = evidence decision</text><text className="bpLegend" x="750" y="243">Cylinder = governed store</text>
    </svg>
  </div>;
}

type BlueprintView = "context" | "containers" | "runtime" | "deployment";

function ProfessionalBlueprint() {
  const [view,setView]=useState<BlueprintView>("context");
  const views: Array<{id:BlueprintView;code:string;title:string;subtitle:string}> = [
    {id:"context",code:"C1",title:"System context",subtitle:"People, systems and responsibility"},
    {id:"containers",code:"C2/C3",title:"Container architecture",subtitle:"Services, agents, stores and flows"},
    {id:"runtime",code:"D1",title:"Runtime investigation",subtitle:"One question, end to end"},
    {id:"deployment",code:"D2",title:"Deployment & trust",subtitle:"Nodes, boundaries and controls"},
  ];
  return <div className="professionalBlueprint">
    <div className="blueprintViewTabs" role="tablist" aria-label="Architecture views">
      {views.map(item=><button key={item.id} className={view===item.id?"active":""} onClick={()=>setView(item.id)} role="tab" aria-selected={view===item.id}><i>{item.code}</i><span><b>{item.title}</b><small>{item.subtitle}</small></span></button>)}
    </div>
    <div className="blueprintSheetHead"><div><span>ARCHITECTURE BASELINE · APN-SUPERMARKET-01</span><h3>{views.find(item=>item.id===view)?.title}</h3></div><dl><div><dt>Revision</dt><dd>1.0</dd></div><div><dt>Scope</dt><dd>Store 01</dd></div><div><dt>Status</dt><dd>As implemented</dd></div></dl></div>

    {view==="context"&&<div className="contextBlueprint" aria-label="APN C4 system context diagram">
      <section className="externalActors leftActors"><article><i>PERSON</i><b>Store manager</b><p>Asks operational questions, reviews evidence and authorises actions.</p></article><article><i>PERSON</i><b>Operations team</b><p>Receives assignments and records completion.</p></article></section>
      <div className="contextConnections"><span>Questions · decisions</span><b>→</b><span>Alerts · evidence</span></div>
      <article className="systemOfInterest"><small>SOFTWARE SYSTEM · SCOPE BOUNDARY</small><h4>Agentic Perception Network</h4><p>Converts privacy-protected supermarket camera footage into evidence-bound operational findings, human-approved actions and measured outcomes.</p><div><span>Observe</span><span>Investigate</span><span>Explain</span><span>Verify</span></div></article>
      <div className="contextConnections reverse"><span>Video + timestamps</span><b>↔</b><span>Aggregated outcomes</span></div>
      <section className="externalActors rightActors"><article><i>EXTERNAL SYSTEM</i><b>Store camera network</b><p>Provides configured video sources from four operating areas.</p></article><article><i>FUTURE INTEGRATION</i><b>POS / workforce system</b><p>Would validate conversion, revenue and staff execution; not currently connected.</p></article></section>
      <aside><b>System responsibility</b><p>APN may recommend and explain. It cannot identify a person, fabricate an unsupported zone, or perform a physical action without a human decision.</p></aside>
    </div>}

    {view==="containers"&&<><ArchitectureBlueprint/><div className="blueprintDataContract"><b>Primary contracts</b><span>Video frame</span><em>→</em><span>Observation event</span><em>→</em><span>Agent finding</span><em>→</em><span>Evidence bundle</span><em>→</em><span>Decision record</span><em>→</em><span>Outcome record</span></div></>}

    {view==="runtime"&&<div className="runtimeBlueprint" aria-label="APN runtime sequence diagram">
      <div className="sequenceActors"><b>Manager UI</b><b>API gateway</b><b>Orchestrator</b><b>Specialist agents</b><b>Evidence service</b><b>Audit ledger</b></div>
      <ol>
        <li style={{gridColumn:"1 / 3"}}><i>01</i><b>Submit question + camera + locked time window</b><span>POST /api/ask</span></li>
        <li style={{gridColumn:"2 / 4"}}><i>02</i><b>Validate requested physical scope</b><span>Configured zone?</span></li>
        <li className="decisionPath" style={{gridColumn:"3 / 7"}}><i>02A</i><b>Unsupported → abstain, return zero evidence, write audit event</b><span>No invented answer</span></li>
        <li style={{gridColumn:"3 / 5"}}><i>03</i><b>Compile investigation plan and delegate</b><span>Typed agent tasks</span></li>
        <li style={{gridColumn:"4 / 6"}}><i>04</i><b>Measure tracks, dwell, movement and queue</b><span>Observation IDs retained</span></li>
        <li style={{gridColumn:"5 / 7"}}><i>05</i><b>Challenge claims against evidence and alternatives</b><span>Supported / ambiguous / rejected</span></li>
        <li style={{gridColumn:"3 / 6"}}><i>06</i><b>Reconcile conflicts and construct bounded answer</b><span>Facts + inference + limitations</span></li>
        <li style={{gridColumn:"1 / 7"}}><i>07</i><b>Return answer, source window, agent trace and recommendation</b><span>Deterministic query ID</span></li>
        <li className="humanPath" style={{gridColumn:"1 / 7"}}><i>08</i><b>Manager approves, dismisses or assigns → outcome is measured later</b><span>Human control + feedback loop</span></li>
      </ol>
      <footer><span className="solidKey">Solid</span> synchronous request <span className="dashKey">Dashed</span> evidence/feedback <span className="redKey">Red</span> safe refusal path</footer>
    </div>}

    {view==="deployment"&&<div className="deploymentBlueprint" aria-label="APN deployment and trust boundaries">
      <section className="deployZone edgeZone"><header><i>TRUST ZONE A</i><b>Store edge</b><span>Data minimisation boundary</span></header><div><article><b>Camera sources</b><small>CAM-01…CAM-04<br/>video + timestamps</small></article><article><b>Perception worker</b><small>YOLO · tracking<br/>face masking · zones</small></article><article className="storeNode"><b>Local evidence store</b><small>clips · observations<br/>retention controlled</small></article></div></section>
      <div className="deployLink"><b>HTTPS / JSON events</b><span>Masked evidence only →</span></div>
      <section className="deployZone appZone"><header><i>TRUST ZONE B</i><b>APN application</b><span>Authenticated service boundary</span></header><div><article><b>Web application</b><small>Manager workspace<br/>Technical workspace</small></article><article><b>FastAPI service</b><small>scope validation<br/>orchestration · reports</small></article><article><b>Agent runtime</b><small>specialists<br/>evidence arbitration</small></article><article className="storeNode"><b>Governed ledgers</b><small>findings · decisions<br/>audit · outcomes</small></article></div></section>
      <div className="deployLink"><b>Human-authorised action</b><span>Assignment / report →</span></div>
      <section className="deployZone humanZone"><header><i>TRUST ZONE C</i><b>Human operations</b><span>Physical action boundary</span></header><div><article><b>Manager device</b><small>role-based session<br/>approve / dismiss</small></article><article><b>Store team</b><small>executes assignment<br/>records completion</small></article></div></section>
      <aside className="controlMatrix"><b>Cross-cutting controls</b><span>Privacy masks before display</span><span>Anonymous camera-local IDs</span><span>Role-based access</span><span>Signed agent messages</span><span>Camera health monitoring</span><span>Immutable decision audit</span><span>Safe abstention</span><span>Human approval gate</span></aside>
    </div>}
    <div className="blueprintLegend"><b>Notation</b><span><i className="legendPerson"/> Person / external actor</span><span><i className="legendSystem"/> APN-owned system</span><span><i className="legendStore"/> Governed data store</span><span><i className="legendDecision"/> Validation / decision</span><span><i className="legendBoundary"/> Trust boundary</span></div>
  </div>;
}

function OwnerDashboard({ onTechnical, onExit }: { onTechnical: () => void; onExit: () => void }) {
  const [section, setSection] = useState<OwnerSection>("overview");
  const [profile, setProfile] = useState<any>(null);
  const [state, setState] = useState<State | null>(null);
  const [counters, setCounters] = useState(2);
  const [report, setReport] = useState<any>(null);
  const [reportStatus, setReportStatus] = useState("");
  const [evidence, setEvidence] = useState<any>(null);
  const [experiment, setExperiment] = useState<"closed" | "design" | "result">("closed");
  const [scenario, setScenario] = useState<"weekend" | "midweek" | "friday">("weekend");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [weekendPlanOpen, setWeekendPlanOpen] = useState(false);
  const [selectedFunnel, setSelectedFunnel] = useState("Stopped");
  const [dismissedAlerts, setDismissedAlerts] = useState<string[]>([]);
  const [actionedAlerts, setActionedAlerts] = useState<string[]>([]);
  const [operationalActions, setOperationalActions] = useState<Record<string,any>>({});
  const [ownerQuestion,setOwnerQuestion]=useState("How many customers were visible in the grocery area?");
  const [ownerAnswer,setOwnerAnswer]=useState<AskResult|null>(null);
  const [ownerBusy,setOwnerBusy]=useState(false);
  const [liveCamera,setLiveCamera]=useState("CAM-02");
  const [liveAt,setLiveAt]=useState(10);
  const [liveMetrics,setLiveMetrics]=useState<any>(null);
  const [theme, setTheme] = useState<"light" | "dark">(() => localStorage.getItem("apn-owner-theme") === "dark" ? "dark" : "light");
  const [toasts, setToasts] = useState<{id:number;title:string;detail:string;kind:string}[]>([]);
  const [blueprintOpen,setBlueprintOpen]=useState(false);
  const [intelligenceTool,setIntelligenceTool]=useState<"zones"|"interest"|"experiments">("zones");
  const [planningTool,setPlanningTool]=useState<"actions"|"readiness"|"reports">("actions");
  const mediaCount = useRef(0);
  const currentDate = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const greeting = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 17 ? "Good afternoon" : "Good evening";
  const pushToast = (title:string, detail:string, kind:"alert"|"media"|"success"="alert") => {
    const id=Date.now()+Math.random(); setToasts(items=>[...items.slice(-2),{id,title,detail,kind}]);
    window.setTimeout(()=>setToasts(items=>items.filter(x=>x.id!==id)),6500);
  };
  useEffect(() => {
    Promise.all([api("/api/business/profile/supermarket"), api("/api/state"), api("/api/operations/actions")])
      .then(([p, s, actions]) => { setProfile(p); setState(s); setOperationalActions(Object.fromEntries(actions.map((x:any)=>[x.action_id,x]))); mediaCount.current=s.media?.discovered_files||0; window.setTimeout(()=>pushToast("Live change detected","Customer hesitation crossed the review threshold in Grocery Aisle 2."),900); });
  }, []);
  useEffect(()=>{localStorage.setItem("apn-owner-theme",theme)},[theme]);
  useEffect(()=>{
    const timer=window.setInterval(()=>api("/api/media/catalog").then(media=>{
      if(mediaCount.current && media.discovered_files!==mediaCount.current) pushToast("Surveillance library updated",`${media.discovered_files} clips are now indexed across ${media.reels?.length||0} camera roles.`,"media");
      mediaCount.current=media.discovered_files; setState(current=>current?{...current,media}:current);
    }).catch(()=>{}),5000); return()=>window.clearInterval(timer);
  },[]);
  useEffect(()=>{api(`/api/live/window?camera_id=${liveCamera}&at_s=${liveAt}&window_s=10`).then(setLiveMetrics).catch(()=>{})},[liveCamera,liveAt]);
  const askOwner=async()=>{if(!ownerQuestion.trim())return;setOwnerBusy(true);setOwnerAnswer(null);try{setOwnerAnswer(await api("/api/ask",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:ownerQuestion,camera_id:liveCamera,at_s:liveAt,window_s:10})}))}finally{setOwnerBusy(false)}};
  const updateAction=async(action_id:string,status:string,owner:string,note:string)=>{const saved=await api("/api/operations/actions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action_id,status,owner,note})});setOperationalActions(current=>({...current,[action_id]:saved}));pushToast(status==="verify"?"Outcome review scheduled":"Operational action updated",`${owner} · ${status.replace("_"," ")}`,"success")};
  const maxTraffic = Math.max(...(profile?.comparison || []).map((x: any) => x.local_tracks), 1);
  const prepareReport = (openPlanning = false) => {
    setReportStatus("Preparing report from the current evidence ledger…");
    if (openPlanning) setSection("planning");
    api("/api/reports/generate", { method: "POST" })
      .then((value) => { setReport(value); setReportStatus(""); })
      .catch((error) => setReportStatus(`Report failed: ${error.message}`));
  };
  const downloadReport = () => {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `${report.report_id}.json`; link.click(); URL.revokeObjectURL(url);
  };
  const evidenceItems = [
    { n: 3, t: "Long hesitation", d: "Grocery aisle · no visible assistance", camera: "CAM-02", window: "3.mp4 · reel T+20–30s", observed: "Extended visible dwell in the reviewed grocery shelf clip.", inference: "Assistance opportunity; intent and satisfaction are not claimed." },
    { n: 2, t: "Comparison pattern", d: "Grocery shelf · repeated product consideration", camera: "CAM-02", window: "4.mp4 · reel T+30–40s", observed: "Repeated shelf-facing movement marked for interaction-model review.", inference: "Possible comparison event; exact SKU requires product labels." },
    { n: 1, t: "Shelf access blocked", d: "Trolley congestion in grocery aisle", camera: "CAM-02", window: "5.mp4 · reel T+40–50s", observed: "Overlapping tracks and trolley placement reduced visible shelf access.", inference: "Congestion cue; commercial impact requires repeated windows." },
  ];
  const scenarioModels = {
    weekend: { label: "Weekend rush", crowd: "High", mission: "Quick completion", category:"Breakfast essentials", variantA:"Group cereal, milk and spreads in a short route", variantB:"Separate essentials to increase discovery", winner: "A", title: "Reduce search friction", explanation: "High crowd pressure makes a longer discovery route frustrating. A compact essentials route prioritises completion and aisle flow.", a: [86, 91, 78, 88], b: [54, 48, 63, 59], action: "Pilot a compact breakfast-essentials route and monitor congestion and search time." },
    midweek: { label: "Midweek restock", crowd: "Low–medium", mission: "Full-basket restock", category:"Home and personal care", variantA:"Group replenishment categories together", variantB:"Create a measured discovery route across adjacent sections", winner: "B", title: "Use a measured discovery route", explanation: "Restock shoppers already traverse several sections and the store has spare movement capacity. A short discovery route can be tested without peak-hour friction.", a: [68, 72, 71, 69], b: [82, 65, 88, 79], action: "Test cleaning, paper-goods and personal-care placement across a short route." },
    friday: { label: "Friday occasion shop", crowd: "Medium–high", mission: "Occasion-led basket", category:"Snacks and beverages", variantA:"Keep standard category layout", variantB:"Build a mission-led hosting display", winner: "C", title: "Use an occasion-led display", explanation: "Occasion shopping benefits from a clearly priced mission zone while normal staples remain easy to locate.", a: [71, 76, 69, 72], b: [62, 55, 78, 64], action: "Pilot a snacks, mixers and eligible-beverages hosting display." },
  } as const;
  const activeScenario = scenarioModels[scenario];
  const alerts = [
    { id: "assist", level: "now", title: "Customer assistance recommended", detail: "Extended hesitation detected in Grocery Aisle 2.", source: "CAM-02 · 3 dwell signals", action: "Dispatch floor staff" },
    { id: "safety", level: "review", title: "Possible aisle obstruction", detail: "Shelf access reduced during a congested window. Inspect for a spill, fallen item or blocked path.", source: "CAM-02 · access signal", action: "Send safety check" },
    { id: "surge", level: "tomorrow", title: "Tomorrow’s surge may exceed baseline", detail: "Weekend profile indicates higher traffic. Compact complementary products and prepare checkout capacity.", source: "Projected operating baseline", action: "Prepare weekend plan" },
  ];
  const activeAlerts = alerts.filter(x => !dismissedAlerts.includes(x.id));
  const funnelStages = [
    { label: "Passed shelf", value: 100, meaning: "Visible in the shelf zone", evidence: "Anonymous path crossed the configured product zone." },
    { label: "Looked", value: 72, meaning: "Head and body orientation cue", evidence: "Requires the interaction model; shown as a validation scenario." },
    { label: "Stopped", value: 51, meaning: "Movement slowed near the shelf", evidence: "Supported by visible dwell and track displacement." },
    { label: "Touched", value: 34, meaning: "Hand approached the shelf", evidence: "Requires hand–product interaction detection." },
    { label: "Picked up", value: 23, meaning: "Possible shelf-removal event", evidence: "Requires shelf-state change plus hand tracking." },
    { label: "Retained", value: 16, meaning: "Item remained with shopper", evidence: "Purchase is not claimed without checkout/POS linkage." },
  ];
  const activeFunnel = funnelStages.find(x => x.label === selectedFunnel)!;
  const nav: { id: OwnerSection; label: string; hint: string }[] = [
    { id: "overview", label: "1 · Observe", hint: "Evidence & live questions" },
    { id: "performance", label: "2 · Understand", hint: "Patterns & comparisons" },
    { id: "journeys", label: "3 · Decide", hint: "Journeys & intervention points" },
    { id: "planning", label: "4 · Act & verify", hint: "Actions, outcomes & reports" },
  ];
  return <main className={`ownerApp ownerV3 ${theme === "dark" ? "ownerDark" : "ownerLight"}`}>
    <header className="ownerTopbar">
      <div className="ownerBrand"><span>M</span><div><b>Meridian Operations</b><small>Store intelligence by APN</small></div></div>
      <div className="ownerStore"><i /> {currentDate} <small>· Store 01</small></div>
      <div className="notificationControl"><button aria-label="Open operational notifications" className="notificationBell" onClick={() => setNotificationsOpen(!notificationsOpen)}>◉<span>{activeAlerts.length}</span></button>{notificationsOpen && <div className="notificationPanel"><header><div><small>OPERATIONAL NOTIFICATIONS</small><b>What needs attention</b></div><button onClick={() => setNotificationsOpen(false)}>×</button></header>{activeAlerts.length ? activeAlerts.map(alert => <article key={alert.id} className={alert.level}><i/><div><small>{alert.level === "now" ? "ACT NOW" : alert.level === "tomorrow" ? "PLAN AHEAD" : "REVIEW"}</small><b>{alert.title}</b><p>{alert.detail}</p><em>{alert.source}</em><div><button onClick={() => {setActionedAlerts([...actionedAlerts, alert.id]); if(alert.id === "surge"){setWeekendPlanOpen(true);setNotificationsOpen(false);}}}>{actionedAlerts.includes(alert.id) ? "Action assigned ✓" : alert.action}</button><button onClick={() => setDismissedAlerts([...dismissedAlerts, alert.id])}>Dismiss</button></div></div></article>) : <p className="allClear">All operational alerts reviewed.</p>}</div>}</div>
      <button className="themeToggle" aria-label={`Switch to ${theme === "light" ? "dark" : "light"} view`} onClick={()=>setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? "◐ Dark" : "○ Light"}</button>
      <button className="technicalDoor" onClick={onTechnical}>Technical evidence ↗</button>
      <button className="quietButton" onClick={()=>setBlueprintOpen(true)}>System blueprint</button>
      <button className="quietButton" onClick={onExit}>Sign out</button>
    </header>
    <div className="ownerShell">
      <aside className="ownerSidebar">
        <div><small>STORE MANAGER</small><b>{greeting}, Bhumi</b><p>{activeAlerts.length} decisions need your attention</p></div>
        <nav>{nav.map(item => <button key={item.id} className={section === item.id ? "active" : ""} onClick={() => {setSection(item.id);window.scrollTo({top:0,behavior:"smooth"})}}><span>{item.label}</span><small>{item.hint}</small></button>)}</nav>
        <div className="ownerTruth"><b>Today’s brief</b><span><i /> Current footage reviewed</span><span><i className="demo" /> Forecast clearly labelled</span><p>Commercial results remain pending until POS is connected.</p></div>
      </aside>
      <section className="ownerContent">
        <div className="managerFlow" aria-label="Manager decision flow">
          <span className={section === "overview" ? "active" : ""}><i>1</i><b>Observe</b><small>Evidence & questions</small></span>
          <em>→</em>
          <span className={section === "performance" ? "active" : ""}><i>2</i><b>Understand</b><small>Patterns & comparisons</small></span>
          <em>→</em>
          <span className={section === "journeys" ? "active" : ""}><i>3</i><b>Decide</b><small>Intervention points</small></span>
          <em>→</em>
          <span className={section === "planning" ? "active" : ""}><i>4</i><b>Act & verify</b><small>Outcomes & reports</small></span>
        </div>
        {section === "overview" && <>{activeAlerts.some(x => x.level === "now") && <div className="liveAlert"><span><i/> LIVE RECOMMENDATION</span><div><b>Customer may need assistance in Grocery Aisle 2</b><p>Three extended dwell signals were detected without visible staff engagement.</p></div><button onClick={() => { setActionedAlerts([...actionedAlerts,"assist"]); setDismissedAlerts([...dismissedAlerts,"assist"]); }}>Dispatch staff</button><button className="alertEvidence" onClick={() => setEvidence(evidenceItems[0])}>Evidence</button></div>}
        <section className="ownerAsk"><header><div><small>STEP 1 · ASK THE CURRENT VIDEO EVIDENCE</small><h2>Ask against a locked camera window.</h2></div><span><i/> {liveMetrics?.source||"Connecting to evidence ledger"}</span></header><div className="liveEvidenceBar"><label>Evidence zone<select value={liveCamera} onChange={e=>{setLiveCamera(e.target.value);setOwnerAnswer(null)}}>{state?.cameras?.map(camera=><option key={camera.id} value={camera.id}>{camera.id} · {camera.name}</option>)}</select></label><span><small>VIDEO SEGMENT</small><b>{Math.max(0,liveAt-10)}–{liveAt}s</b></span><span><small>OBSERVATIONS</small><b>{liveMetrics?.observations??"—"}</b></span><span><small>VISIBLE TRACKS</small><b>{liveMetrics?.local_tracks??"—"}</b></span><span><small>PEAK OCCUPANCY</small><b>{liveMetrics?.peak_occupancy??"—"}</b></span></div><div className="windowControls"><button onClick={()=>{setLiveAt(Math.max(10,liveAt-10));setOwnerAnswer(null)}} disabled={liveAt<=10}>← Earlier video segment</button><span>APN analyses this exact 10-second segment. Move only when you want different evidence.</span><button onClick={()=>{setLiveAt(liveAt+10);setOwnerAnswer(null)}}>Later video segment →</button></div><form onSubmit={e=>{e.preventDefault();askOwner()}}><input aria-label="Ask your store" value={ownerQuestion} onChange={e=>setOwnerQuestion(e.target.value)} placeholder="Ask about a configured area, count, queue, movement or bottleneck…"/><button disabled={ownerBusy}>{ownerBusy?"Agents investigating…":"Ask APN →"}</button></form>{ownerAnswer&&<div className={`ownerAnswer ${ownerAnswer.status==="unsupported_scope"?"abstained":""}`}><div><small>{ownerAnswer.status==="unsupported_scope"?"CANNOT ANSWER FROM CURRENT CONFIGURATION":"REPRODUCIBLE ANSWER"} · {ownerAnswer.query_id}</small><p>{ownerAnswer.answer}</p>{ownerAnswer.status==="answered"&&<span className="answerProvenance">Evidence: {ownerAnswer.evidence_window.start_s}–{ownerAnswer.evidence_window.end_s}s · {ownerAnswer.facts.observations} observations · {ownerAnswer.facts.local_tracks} local tracks</span>}</div><aside><b>{ownerAnswer.status==="unsupported_scope"?"APN abstained correctly":`${ownerAnswer.agents.length} agents consulted`}</b><span>{ownerAnswer.agents.join(" → ")}</span><em>{ownerAnswer.boundary}</em></aside></div>}</section>
        <div className="decisionHorizon"><article className="now"><small>NOW</small><b>Support Grocery Aisle</b><p>Repeated hesitation is visible in the current replay.</p></article><article><small>NEXT SHIFT</small><b>Prepare checkout capacity</b><p>Use the queue trigger before opening another counter.</p></article><article><small>LEARN</small><b>Run one controlled placement test</b><p>Compare ease, congestion and abandonment—not assumptions.</p></article></div></>}
        {section === "overview" && <>
          <header className="ownerPageHead"><div><small>01 · EXECUTIVE BRIEF · UPDATED JUST NOW</small><h1>Your store, in one decision-ready view</h1><p>The current replay supports a checkout-pressure review. Forecast panels below are clearly marked planning scenarios.</p></div><button onClick={() => prepareReport(true)}>Generate owner brief</button></header>
          {reportStatus && <div className="ownerNotice">{reportStatus}</div>}
          <div className="ownerKpis">
            <article><small>ANONYMOUS MOVEMENT TRACKS</small><strong>{state?.summary?.local_tracks ?? "—"}</strong><span>Camera-local; repeat visitors are not assumed</span></article>
            <article><small>STORE AREAS REVIEWED</small><strong>{state?.cameras?.length ?? "—"}</strong><span>Entrance, grocery, assistance and checkout</span></article>
            <article><small>BUSIEST ZONE</small><strong>{[...(profile?.comparison || [])].sort((a:any,b:any)=>b.local_tracks-a.local_tracks)[0]?.label || "—"}</strong><span>Measured from current footage</span></article>
            <article><small>CHECKOUT PRESSURE</small><strong>{counters === 2 ? "Elevated" : "Controlled"}</strong><span>{counters} active counters</span></article>
          </div>
          <article className="businessCoverage"><div><small>EVIDENCE COVERAGE</small><b>All four operating areas reviewed</b><p>{state?.media?.assigned_files || 0} clips are available to the evidence team. Technical file names, detector settings and provenance stay in the Technical Evidence workspace.</p></div><button onClick={onTechnical}>Inspect evidence integrity ↗</button></article>
          <div className="ownerGrid overviewGrid">
            <article className="ownerCard trafficCard"><header><div><small>02 · RUSH FORECAST</small><h2>Traffic today</h2></div><span className="demoBadge">PROJECTED BASELINE</span></header><MiniLineChart /><footer><b>Forecast</b><span>92 visitors at 4 PM</span><p>Prepare one additional checkout counter by 3:45 PM.</p></footer></article>
            <article className="ownerCard actionCard"><header><div><small>DECISIONS THAT NEED ATTENTION</small><h2>Recommended now</h2></div><b>3</b></header>
              <section><span className="priority high">HIGH</span><div><b>Prepare checkout capacity</b><p>Traffic is moving toward the projected peak.</p></div><button onClick={() => setCounters(3)}>Apply</button></section>
              <section><span className="priority medium">MED</span><div><b>Inspect Grocery Aisle 2</b><p>High attention with repeated hesitation signals.</p></div><button onClick={() => { setSection("journeys"); setEvidence(evidenceItems[0]); }}>Evidence</button></section>
              <section><span className="priority low">TEST</span><div><b>Review category placement experiments</b><p>Choose breakfast, home-care or occasion-led scenarios and define measurable outcomes.</p></div><button onClick={() => { setSection("performance"); setIntelligenceTool("experiments"); }}>Design</button></section>
            </article>
            <article className="ownerCard staffCard"><header><div><small>RUSH RESPONSE SIMULATOR</small><h2>What if we open another counter?</h2></div></header><div className="counterControl"><button onClick={() => setCounters(Math.max(1, counters - 1))}>−</button><strong>{counters}<small> active counters</small></strong><button onClick={() => setCounters(Math.min(5, counters + 1))}>+</button></div><div className="pressureTrack"><i style={{ width: `${Math.max(18, 82 - counters * 17)}%` }} /></div><p>Projected checkout pressure: <b>{counters >= 3 ? "Low" : counters === 2 ? "Medium" : "High"}</b></p><aside>Recommended: 3 counters between 3:45–5:15 PM.</aside></article>
          </div>
        </>}

        {section === "performance" && <>
          <header className="ownerPageHead"><div><small>STORE & PRODUCT INTELLIGENCE</small><h1>Where attention becomes opportunity</h1><p>Compare zones, understand visible product interest and design measurable placement experiments.</p></div><span className="ownerPill">{state?.cameras?.length || 0} roles · {state?.media?.discovered_files || 0} clips</span></header>
          <nav className="workspaceTabs" aria-label="Store intelligence tools"><button className={intelligenceTool==="zones"?"active":""} onClick={()=>setIntelligenceTool("zones")}><b>Zone performance</b><span>Compare configured areas</span></button><button className={intelligenceTool==="interest"?"active":""} onClick={()=>setIntelligenceTool("interest")}><b>Interest model</b><span>Inspect evidence readiness</span></button><button className={intelligenceTool==="experiments"?"active":""} onClick={()=>setIntelligenceTool("experiments")}><b>Experiment library</b><span>Design category tests</span></button></nav>
          <div className="ownerGrid performanceGrid">
            <article className={`ownerCard aisleCard ${intelligenceTool!=="zones"?"toolHidden":""}`}><header><div><small>03 · AREA PERFORMANCE</small><h2>Configured zone comparison</h2></div><span>Current footage</span></header><div className="aisleTable">
              {(profile?.comparison || []).map((item: any, index: number) => <section key={item.camera_id}><div><b>{item.label}</b><small>{item.camera_id}</small></div><strong>{item.local_tracks}</strong><div className="ownerBar"><i style={{width: `${item.local_tracks / maxTraffic * 100}%`}} /></div><span>{index === 0 ? "High flow" : index === 1 ? "Engagement opportunity" : index === 3 ? "Pressure watch" : "Stable"}</span></section>)}
            </div></article>
            <article className={`ownerCard funnelOwner ${intelligenceTool!=="interest"?"toolHidden":""}`}><header><div><small>04 · PRODUCT-INTEREST FUNNEL</small><h2>Where visible interest may drop</h2></div><span className="futureBadge">MODEL READINESS</span></header><div className="funnelInteractive">{funnelStages.map(stage => <button key={stage.label} className={selectedFunnel === stage.label ? "active" : ""} onClick={() => setSelectedFunnel(stage.label)}><span style={{width:`${stage.value}%`}}/><b>{stage.label}</b><em>{stage.value}</em></button>)}</div><aside className="funnelExplanation"><small>SELECTED STAGE</small><b>{activeFunnel.label}: {activeFunnel.meaning}</b><p>{activeFunnel.evidence}</p></aside><p className="truthNote">Values demonstrate the intended interaction funnel. Camera-only observations and future-model stages are explicitly separated.</p></article>
            <article className={`ownerCard placementCard ${intelligenceTool!=="experiments"?"toolHidden":""}`}><header><div><small>05 · EXPERIMENT LIBRARY</small><h2>Choose a category test for the operating situation</h2></div><span className="demoBadge">CONTROLLED TEST</span></header><div className="placementChoices"><article><small>WEEKEND RUSH</small><b>Breakfast essentials</b><p>Test a compact cereal, milk and spreads route for faster completion.</p></article><article><small>MIDWEEK RESTOCK</small><b>Home and personal care</b><p>Test a short discovery route across cleaning, paper and personal-care sections.</p></article><article><small>FRIDAY OCCASION</small><b>Snacks and beverages</b><p>Test a clearly priced hosting display while retaining the standard layout.</p></article></div><button onClick={() => setExperiment("design")}>Open experiment designer</button></article>
          </div>
        </>}

        {section === "journeys" && <>
          <header className="ownerPageHead"><div><small>CUSTOMER EXPERIENCE</small><h1>See journeys, friction and missed moments</h1><p>Movement becomes an operational story while identity uncertainty stays visible.</p></div><span className="ownerPill">Privacy protected</span></header>
          <div className="ownerGrid journeyGrid">
            <article className="ownerCard journeyCard"><header><div><small>06 · CUSTOMER JOURNEY</small><h2>Most common observed route</h2></div><span>Journey hypothesis</span></header><div className="journeyRoute">{["Entrance","Produce","Grocery","Service","Checkout","Exit"].map((x,i) => <React.Fragment key={x}><span><i>{i+1}</i>{x}<small>{[100,72,64,38,55,48][i]}%</small></span>{i<5&&<b>→</b>}</React.Fragment>)}</div><div className="journeyStats"><span><b>2m 48s</b> visible journey proxy</span><span><b>Grocery</b> longest dwell zone</span><span><b>Service</b> largest route drop</span></div><p className="truthNote">Cross-camera links are scored hypotheses until synchronized footage confirms continuity.</p></article>
            <article className="ownerCard lossCard"><header><div><small>07 · LOST-OPPORTUNITY DETECTOR</small><h2>Moments worth reviewing</h2></div><b>6 signals</b></header>
              {evidenceItems.map(x => <section key={x.t}><strong>{x.n}</strong><div><b>{x.t}</b><p>{x.d}</p></div><button onClick={() => setEvidence(x)}>View evidence</button></section>)}
              <aside><b>Potential action:</b> Place assistance near Grocery Aisle 2 during the next comparable peak and measure whether hesitation falls.</aside>
            </article>
          </div>
        </>}

        {section === "planning" && <>
          <header className="ownerPageHead"><div><small>PLANNING & LEARNING</small><h1>Turn every shift into a better next shift</h1><p>Compare periods, deploy staff, run experiments and close the loop with a daily report.</p></div><button onClick={() => prepareReport()}>Prepare daily report</button></header>
          {reportStatus && <div className="ownerNotice">{reportStatus}</div>}
          <nav className="workspaceTabs" aria-label="Action and verification tools"><button className={planningTool==="actions"?"active":""} onClick={()=>setPlanningTool("actions")}><b>Action centre</b><span>Assign and track work</span></button><button className={planningTool==="readiness"?"active":""} onClick={()=>setPlanningTool("readiness")}><b>Shift readiness</b><span>Plan people and capacity</span></button><button className={planningTool==="reports"?"active":""} onClick={()=>setPlanningTool("reports")}><b>Reports & comparison</b><span>Verify and export</span></button></nav>
          <div className="ownerGrid planningGrid">
            <article className={`ownerCard actionCentre ${planningTool!=="actions"?"toolHidden":""}`}><header><div><small>08 · CLOSED-LOOP ACTION CENTRE</small><h2>From recommendation to verified outcome</h2></div><span>Audited locally</span></header>
              {[
                {id:"assist-grocery",title:"Support Grocery Aisle",owner:"Floor lead",sla:"5 min",evidence:"CAM-02 · dwell review"},
                {id:"checkout-capacity",title:"Prepare Counter 3",owner:"Checkout lead",sla:"Before 3:45",evidence:"CAM-04 · pressure cue"},
                {id:"aisle-safety",title:"Inspect blocked shelf access",owner:"Safety associate",sla:"Now",evidence:"CAM-02 · congestion window"},
              ].map(task=>{const saved=operationalActions[task.id];const status=saved?.status||"open";return <section key={task.id}><div><small>{task.evidence}</small><b>{task.title}</b><p>{task.owner} · target {task.sla}</p></div><span className={`taskStatus ${status}`}>{status.replace("_"," ")}</span><div className="taskButtons">{status==="open"&&<button onClick={()=>updateAction(task.id,"assigned",task.owner,"Assigned from manager workspace")}>Assign</button>}{status==="assigned"&&<button onClick={()=>updateAction(task.id,"in_progress",task.owner,"Team acknowledged")}>Acknowledge</button>}{status==="in_progress"&&<button onClick={()=>updateAction(task.id,"verify",task.owner,"Await comparable evidence window")}>Request verification</button>}{status==="verify"&&<button disabled>Awaiting evidence</button>}</div></section>})}
              <aside>No action is marked successful until a comparable post-action camera window or manager confirmation is available.</aside>
            </article>
            <article className={`ownerCard readinessCard ${planningTool!=="readiness"?"toolHidden":""}`}><header><div><small>09 · SHIFT READINESS PLANNER</small><h2>Prepare before pressure builds</h2></div><span className="demoBadge">PLANNING SCENARIO</span></header><div className="readinessScore"><strong>74</strong><span><b>Readiness score</b><small>3 items need confirmation</small></span></div><section><b>Checkout capacity</b><span>Counter 3 readiness</span><em>Confirm</em></section><section><b>Grocery assistance</b><span>Flexible employee at peak</span><em>Plan</em></section><section><b>Aisle safety</b><span>Trolley and spill walk-through</span><em>Check</em></section><button onClick={()=>setWeekendPlanOpen(true)}>Open shift operating plan</button></article>
            <article className={`ownerCard deploymentCard ${planningTool!=="readiness"?"toolHidden":""}`}><header><div><small>10 · STAFF DEPLOYMENT</small><h2>Recommended coverage</h2></div><span className="demoBadge">PROJECTED COVERAGE</span></header>{[["Entrance & Produce",2,"Covered"],["Main Grocery",3,"+1 at 4 PM"],["Service Counter",1,"Stable"],["Checkout",3,"+1 at 3:45 PM"]].map(([zone,note,status]) => <section key={String(zone)}><div><b>{zone}</b><small>{status}</small></div><strong>{note}</strong><span>staff</span></section>)}</article>
            <article className={`ownerCard compareCard ${planningTool!=="reports"?"toolHidden":""}`}><header><div><small>11 · COMPARATIVE ANALYTICS</small><h2>Weekday vs weekend</h2></div><span className="demoBadge">PROJECTED BASELINE</span></header>{[["Footfall",68,88],["Engagement",54,63],["Checkout pressure",42,76],["Assistance demand",36,58]].map(([label,weekday,weekend]) => <section key={String(label)}><b>{label}</b><div><i style={{width:`${weekday}%`}}/><span style={{width:`${weekend}%`}}/></div><small>Weekday {weekday} · Weekend {weekend}</small></section>)}<footer><span><i /> Weekday</span><span><i /> Weekend</span></footer></article>
            <article className={`ownerCard reportCard ${planningTool!=="reports"?"toolHidden":""}`}><header><div><small>12 · AUTOMATED OWNER REPORT</small><h2>Operational report centre</h2></div><span>{report ? "Prepared now" : "On demand"}</span></header><div className="reportPreview"><small>EXECUTIVE SUMMARY</small><p>The current footage produced a checkout-pressure review cue and measurable grocery-area dwell. Longer operating samples are required before calling either a recurring trend.</p><b>Next controlled test</b><p>Trial one additional checkout counter and one employee near the grocery area during a comparable window, then compare pressure and hesitation.</p>{report && <div className="reportLocation"><b>{report.report_id}</b><span>Stored locally at</span><code>{report.saved_to}</code></div>}</div><div className="reportActions"><button onClick={() => prepareReport()}>{report ? "Regenerate report" : "Generate operational report"}</button>{report && <button className="secondary" onClick={downloadReport}>Download report</button>}</div><p className="truthNote">Includes evidence, confidence and explicit data limitations.</p></article>
          </div>
        </>}
        {blueprintOpen&&<div className="ownerModal" role="dialog" aria-label="APN system blueprint"><div className="modalCard blueprintModal"><header><div><small>APN · PROFESSIONAL ARCHITECTURE BLUEPRINT</small><h2>System architecture, runtime and deployment</h2><p>Four coordinated views based on C4 architecture levels, runtime sequencing and explicit trust boundaries.</p></div><button onClick={()=>setBlueprintOpen(false)}>×</button></header><ProfessionalBlueprint/><footer><span className="blueprintNote">Architecture truth: unsupported physical scopes terminate at validation; operational changes require human approval.</span><button onClick={()=>setBlueprintOpen(false)}>Close blueprint</button><button onClick={onTechnical}>Inspect technical evidence</button></footer></div></div>}
        {evidence && <div className="ownerModal" role="dialog" aria-label="Evidence review"><div className="modalCard"><header><div><small>CAMERA EVIDENCE REVIEW</small><h2>{evidence.t}</h2></div><button onClick={() => setEvidence(null)}>×</button></header><div className="evidenceSource"><span><b>{evidence.camera}</b> source camera</span><span><b>{evidence.window}</b> evidence window</span><span><b>{evidence.n}</b> detected signals</span></div><section><small>OBSERVED BY THE CAMERA PIPELINE</small><p>{evidence.observed}</p></section><section><small>BUSINESS INTERPRETATION</small><p>{evidence.inference}</p></section><aside>Privacy-safe evidence uses anonymous local track IDs. No face identity is stored or claimed.</aside><footer><button onClick={() => setEvidence(null)}>Close</button><button onClick={onTechnical}>Open technical evidence workspace</button></footer></div></div>}
        <div className="toastStack" aria-live="polite">{toasts.map(toast=><article key={toast.id} className={toast.kind}><i/><div><small>{toast.kind === "media" ? "MEDIA UPDATE" : "LIVE CHANGE"}</small><b>{toast.title}</b><p>{toast.detail}</p></div><button aria-label="Dismiss notification" onClick={()=>setToasts(items=>items.filter(x=>x.id!==toast.id))}>×</button></article>)}</div>
        {weekendPlanOpen && <div className="ownerModal" role="dialog" aria-label="Weekend operating plan"><div className="modalCard weekendPlan"><header><div><small>WEEKEND OPERATING PLAN</small><h2>A practical plan your team can use</h2><p>Built from the projected weekend profile and current checkout review cue.</p></div><button onClick={() => setWeekendPlanOpen(false)}>×</button></header><div className="planSummary"><span><small>PLAN WINDOW</small><b>Saturday · 3:30–6:00 PM</b></span><span><small>PRIMARY RISK</small><b>Checkout and aisle congestion</b></span><span><small>OWNER</small><b>Shift manager</b></span></div><div className="planTimeline"><article><time>Before 3:30</time><div><b>Prepare capacity</b><p>Brief one flexible employee, confirm Counter 3 readiness and clear trolley obstructions.</p></div><span>Manager</span></article><article><time>3:45 PM</time><div><b>Open Counter 3 if queue threshold is reached</b><p>Trigger only when four or more visible tracks persist across the review window.</p></div><span>Checkout lead</span></article><article><time>4:00–5:15</time><div><b>Place assistance near Grocery</b><p>Respond to repeated hesitation while keeping the aisle route clear.</p></div><span>Floor lead</span></article><article><time>After 6:00</time><div><b>Close the learning loop</b><p>Compare queue pressure, assistance signals and congestion against the previous window.</p></div><span>APN report</span></article></div><aside><b>Success measures</b><span>Lower pressure frames</span><span>Shorter visible hesitation</span><span>No increase in blocked access</span></aside><footer><button onClick={() => setWeekendPlanOpen(false)}>Close</button><button onClick={() => {setSection("planning");setWeekendPlanOpen(false);}}>Review planning metrics</button></footer></div></div>}
        {experiment !== "closed" && <div className="ownerModal" role="dialog" aria-label="A/B placement experiment"><div className="modalCard experimentModal"><header><div><small>SCENARIO-AWARE PLACEMENT ENGINE</small><h2>Compare category strategies under different store conditions</h2></div><button onClick={() => setExperiment("closed")}>×</button></header><div className="scenarioTabs">{(Object.keys(scenarioModels) as Array<keyof typeof scenarioModels>).map(key => <button key={key} className={scenario === key ? "active" : ""} onClick={() => { setScenario(key); setExperiment("design"); }}><b>{scenarioModels[key].label}</b><small>{scenarioModels[key].category}</small></button>)}</div>{experiment === "design" ? <><div className="scenarioContext"><span><small>CATEGORY SET</small><b>{activeScenario.category}</b></span><span><small>EXPECTED CROWD</small><b>{activeScenario.crowd}</b></span><span><small>SHOPPING MISSION</small><b>{activeScenario.mission}</b></span></div><div className="variantGrid"><article><small>VARIANT A</small><b>Convenience strategy</b><p>{activeScenario.variantA}</p></article><article><small>VARIANT B</small><b>Discovery strategy</b><p>{activeScenario.variantB}</p></article></div><section><small>SUCCESS MEASURES</small><p>Search time · route friction · congestion · category discovery · abandonment · POS basket value when connected</p></section><aside>This is a controlled experiment design, not a claim that the camera observed a purchase.</aside><footer><button onClick={() => setExperiment("closed")}>Cancel</button><button onClick={() => setExperiment("result")}>Evaluate this scenario</button></footer></> : <><div className={`experimentResult winner${activeScenario.winner}`}><small>RECOMMENDATION FOR {activeScenario.label.toUpperCase()}</small><strong>{activeScenario.winner === "C" ? "Mission strategy" : `Variant ${activeScenario.winner}`}</strong><span>{activeScenario.title}</span><p>{activeScenario.explanation}</p></div><div className="scenarioScores"><header><b>Why this result changes</b><span>Projected decision indices</span></header>{["Customer ease","Congestion control","Discovery potential","Overall fit"].map((label,index) => <section key={label}><b>{label}</b><div><span>A</span><i style={{width:`${activeScenario.a[index]}%`}}/><em>{activeScenario.a[index]}</em></div><div><span>B</span><i className="b" style={{width:`${activeScenario.b[index]}%`}}/><em>{activeScenario.b[index]}</em></div></section>)}</div><div className="scenarioAction"><small>RECOMMENDED PILOT</small><b>{activeScenario.action}</b></div><footer><button onClick={() => setExperiment("design")}>Change scenario</button><button onClick={() => setExperiment("closed")}>Save pilot plan</button></footer></>}</div></div>}
      </section>
    </div>
  </main>;
}

function Landing({ onEnter }: { onEnter: () => void }) {
  const [role, setRole] = useState("Store Manager");
  const [dark,setDark]=useState(false);
  return <main className={`apnLanding landingV2 ${dark?"landingDark":"landingLight"}`}>
    <nav><div className="landingBrand"><span>M</span><div><b>Meridian Intelligence</b><small>Powered by Agentic Perception Network</small></div></div><div className="landingNavMeta"><small>SUPERMARKET · STORE 01</small><button aria-label={`Switch landing to ${dark?"light":"dark"} view`} onClick={()=>setDark(!dark)}>{dark?"○ Light":"◐ Dark"}</button></div></nav>
    <section className="landingHero">
      <div className="landingCopy"><small>THE CAMERA-TO-DECISION OPERATING SYSTEM</small><h1>Your store already sees everything.<br/><em>Now it can understand.</em></h1><p>APN turns privacy-protected camera evidence into rush forecasts, aisle intelligence, customer-journey findings and decisions your team can act on.</p><div className="landingSignals"><span><i /> Anonymous movement</span><span><i /> Multi-agent reasoning</span><span><i /> Human-controlled action</span></div></div>
      <form className="accessCard" onSubmit={e => { e.preventDefault(); onEnter(); }}><small>SECURE WORKSPACE ACCESS</small><h2>Enter Meridian Supermarket</h2><p>Choose your role to open the appropriate intelligence workspace.</p><label>Work email<input type="email" defaultValue="manager@meridian.local" required /></label><label>Role<select value={role} onChange={e => setRole(e.target.value)}><option>Store Manager</option><option>Operations Lead</option><option>Technical Reviewer</option></select></label><label>Password<input type="password" defaultValue="apn-local" required /></label><button type="submit">Open {role} workspace <span>→</span></button><aside><i /> Local validation workspace · no external data is transmitted</aside></form>
    </section>
    <footer><span>Observe</span><i /><span>Investigate</span><i /><span>Explain</span><i /><span>Simulate</span><i /><span>Verify</span></footer>
  </main>;
}

function ProductPortal() {
  const [entered, setEntered] = useState(false);
  const [workspace, setWorkspace] = useState<"owner" | "technical">("owner");
  const [technicalDark,setTechnicalDark]=useState(true);
  if (!entered) return <Landing onEnter={() => setEntered(true)} />;
  if (workspace === "owner") return <OwnerDashboard onTechnical={() => setWorkspace("technical")} onExit={() => setEntered(false)} />;
  return <div className={`technicalPortal technicalV2 ${technicalDark?"technicalDark":"technicalLight"}`}><nav className="portalReturn"><button onClick={() => setWorkspace("owner")}>← Manager workspace</button><b>APN EVIDENCE LAB</b><div><span>TECHNICAL WORKSPACE</span><button aria-label={`Switch technical workspace to ${technicalDark?"light":"dark"} view`} onClick={()=>setTechnicalDark(!technicalDark)}>{technicalDark?"○ Light":"◐ Dark"}</button></div></nav><App /></div>;
}
function App() {
  const [state, setState] = useState<State | null>(null),
    [observations, setObservations] = useState<Observation[]>([]),
    [cameraId, setCameraId] = useState("CAM-02"),
    [sourceClipId, setSourceClipId] = useState<string | null>(null),
    [privacy, setPrivacy] = useState(true),
    [techView,setTechView]=useState<"evidence"|"agents"|"lab">("evidence"),
    [error, setError] = useState(""),
    [time, setTime] = useState(0);
  useEffect(() => {
    Promise.all([api("/api/state"), api("/api/observations")])
      .then(([s, o]) => {
        setState(s);
        setObservations(o);
      })
      .catch((e) => setError(e.message));
  }, []);
  const camera = state?.cameras.find((c) => c.id === cameraId),
    sourceClip = state?.media?.clips?.find((clip) => clip.clip_id === sourceClipId),
    cameraRows = useMemo(
      () => observations.filter((row) => row.camera_id === cameraId),
      [observations, cameraId],
    );
  if (error)
    return (
      <main className="boot">
        <h1>APN is not running</h1>
        <p>The interface cannot reach the intelligence engine.</p>
        <code>cd apn && ./run.sh</code>
        <small>{error}</small>
      </main>
    );
  if (!state || !camera)
    return (
      <main className="boot">
        <div className="loader" />
        Connecting surveillance to the agent network…
      </main>
    );
  return (
    <main className="command">
      <header className="header">
        <div className="logo">APN</div>
        <div>
          <h1>Agentic Perception Network</h1>
          <p>Ask the space. Watch the agents investigate.</p>
        </div>
        <span className="dataset">
          CONTROLLED SURVEILLANCE RUN · {state.summary.observations} OBSERVATIONS
        </span>
        <div className="status">
          <i /> system ready
        </div>
      </header>
      <section className="osHero">
        <small>THE CAMERA-TO-DECISION OPERATING SYSTEM</small>
        <h2>Observe. Investigate. Explain. Simulate. Verify.</h2>
        <p>
          One guided operational story built from surveillance evidence,
          multi-agent reasoning and human-controlled action.
        </p>
        <a href="#store-overview">Start with the store overview ↓</a>
      </section>
      <nav className="techSections"><button className={techView==="evidence"?"active":""} onClick={()=>setTechView("evidence")}><b>Evidence</b><small>Feeds, detections & provenance</small></button><button className={techView==="agents"?"active":""} onClick={()=>setTechView("agents")}><b>Agent validation</b><small>Delegation, reasoning & verification</small></button><button className={techView==="lab"?"active":""} onClick={()=>setTechView("lab")}><b>Model laboratory</b><small>Heatmaps, robustness & incidents</small></button></nav>
      {techView === "evidence" && <>
      <StoreOverview
        state={state}
        observations={observations}
        selected={cameraId}
        onSelect={(id)=>{setCameraId(id);setSourceClipId(null)}}
      />
      <MediaProvenance catalog={state.media} />
      <section className="workspace evidenceWorkspace" id="workspace">
        <div className="videoColumn">
          <div className="sectionTitle">
            <div>
              <small>02 · SELECTED CAMERA EVIDENCE</small>
              <h2>See what the system sees</h2>
            </div>
            <button
              className={privacy ? "privacy on" : "privacy"}
              onClick={() => setPrivacy(!privacy)}
            >
              <span /> Face privacy {privacy ? "on" : "off"}
            </button>
          </div>
          <div className="cameraStrip">
            {state.cameras.map((c) => (
              <button
                key={c.id}
                className={cameraId === c.id ? "selected" : ""}
                onClick={() => {setCameraId(c.id);setSourceClipId(null)}}
              >
                <i />
                <span>
                  <b>{c.id}</b>
                  <small>{c.name}</small>
                </span>
                <em>{c.agent_state}</em>
              </button>
            ))}
          </div>
          <div className="sourceFeedHeader"><div><small>ALL DISCOVERED SURVEILLANCE</small><b>{state.media.clips.length} indexed source feeds</b></div><span className={state.media.source_connected?"driveOnline":"driveOffline"}>{state.media.source_connected?"External drive connected · choose any clip":"External drive disconnected · reconnect One Touch to play source files"}</span></div>
          <div className="sourceFeedGrid">{state.media.clips.map((clip,index)=><button disabled={!clip.available} key={clip.clip_id} className={`${sourceClipId===clip.clip_id?"selected":""} ${!clip.available?"unavailable":""}`} onClick={()=>{setSourceClipId(clip.clip_id);if(clip.camera_id)setCameraId(clip.camera_id)}}><i>{String(index+1).padStart(2,"0")}</i><span><b>{clip.filename}</b><small>{clip.available?(clip.camera_id||"Unassigned"):"Drive unavailable"}</small></span></button>)}</div>
          <Surveillance
            key={`${camera.id}-${sourceClipId||"reel"}`}
            camera={camera}
            sourceClip={sourceClip}
            observations={cameraRows}
            privacy={privacy}
            onTime={setTime}
          />
          <div className="videoTimeline">
            <span>{time.toFixed(1)}s</span>
            <div>
              <i
                style={{
                  width: `${Math.min(100, (time / (cameraRows.at(-1)?.ts_source || 1)) * 100)}%`,
                }}
              />
            </div>
            <span>{cameraRows.length} detections</span>
          </div>
          <CameraEvidenceLayer camera={camera} observations={cameraRows} />
        </div>
      </section>
      </>}
      {techView === "agents" && <InvestigationTheatre />}
      {techView === "lab" && <><DeepAnalysis cameraId={cameraId} /><SystemLaboratory /></>}
      <footer>
        <span>
          <i className="boxIcon" /> detection & tracking
        </span>
        <span>
          <i className="blurIcon" /> privacy by design
        </span>
        <span>
          <i className="agentIcon" /> visible multi-agent reasoning
        </span>
        <b>Scores are decision cues, not identity probabilities.</b>
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<ProductPortal />);
