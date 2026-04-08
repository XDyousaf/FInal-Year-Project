// Premium prediction and risk factors from the model API
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import "@/components/AppLayout.css";
import "./PredictiveModeling.css";

const API = "http://localhost:8000";

interface RiskFactor {
  factor: string;
  raw_score: number;
  weighted_contribution: number;
  level: "Low" | "Medium" | "High";
}

interface PremiumRec {
  base_premium_etb: number;
  risk_loading_pct: number;
  recommended_low_etb: number;
  recommended_high_etb: number;
  currency: string;
}

interface FeatureImportanceItem {
  feature: string;
  importance: number;
}

interface PredictionResult {
  severity: string;
  risk_score: number;
  risk_level: "Low" | "Medium" | "High" | "Critical";
  probabilities: Record<string, number>;
  risk_factors: RiskFactor[];
  premium_recommendation: PremiumRec;
  underwriting_recommendation: string;
  threshold_explanation: string;
  components?: Record<string, number>;
  model_used?: string;
  ml_class_explanation?: string;
  feature_importance?: FeatureImportanceItem[];
}

// Text color for each risk level
const RISK_COLORS: Record<string, string> = {
  Low: "#16a34a",
  Medium: "#d97706",
  High: "#dc2626",
  Critical: "#7c2d12",
};

// Background color for risk level badges
const RISK_BG: Record<string, string> = {
  Low: "#dcfce7",
  Medium: "#fef3c7",
  High: "#fee2e2",
  Critical: "#fef2f2",
};

const FACTOR_COLORS: Record<string, string> = {
  Low: "#16a34a",
  Medium: "#d97706",
  High: "#dc2626",
};

type FormData = {
  time: string;
  day_of_week: string;
  age_band_of_driver: string;
  drivers_gender: string;
  educational_level: string;
  vehicle_driver_relation: string;
  driving_experience: string;
  type_of_vehicle: string;
  owner_of_vehicle: string;
  service_year_of_vehicle: string;
  defect_of_vehicle: string;
  area_accident_occured: string;
  weather_conditions: string;
  light_conditions: string;
  road_surface_conditions: string;
  junction_type: string;
  number_of_vehicles: number;
  number_of_casualties: number;
  use_custom_threshold: boolean;
  prediction_mode: string;
  ml_model_type?: string;
};

const DEFAULTS: FormData = {
  time: "08:30",
  day_of_week: "Monday",
  age_band_of_driver: "18-30",
  drivers_gender: "Male",
  educational_level: "Above high school",
  vehicle_driver_relation: "Employee",
  driving_experience: "1-2yr",
  type_of_vehicle: "Automobile",
  owner_of_vehicle: "Owner",
  service_year_of_vehicle: "1-2yr",
  defect_of_vehicle: "No defect",
  area_accident_occured: "Residential areas",
  weather_conditions: "Normal",
  light_conditions: "Daylight",
  road_surface_conditions: "Dry",
  junction_type: "No junction",
  number_of_vehicles: 1,
  number_of_casualties: 1,
  use_custom_threshold: true,
  prediction_mode: "rule_based",
  ml_model_type: "lightgbm",
};

const TOP_FEATURES = 20;

function FeatureImportanceChart({ items }: { items: FeatureImportanceItem[] }) {
  const sorted = [...items]
    .sort((a, b) => b.importance - a.importance)
    .slice(0, TOP_FEATURES);
  const maxVal = Math.max(...sorted.map((x) => x.importance), 1);

  return (
    <div className="pm-feature-importance">
      <div className="pm-feature-importance-list">
        {sorted.map(({ feature, importance }) => (
          <div key={feature} className="pm-feature-row">
            <span className="pm-feature-name" title={feature}>
              {feature.length > 45 ? feature.slice(0, 42) + "…" : feature}
            </span>
            <div className="pm-feature-bar-wrap">
              <div
                className="pm-feature-bar"
                style={{
                  width: `${(importance / maxVal) * 100}%`,
                }}
              />
            </div>
            <span className="pm-feature-val">{importance.toFixed(2)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RiskGauge({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score));
  const angle = (clamped / 100) * 180 - 90;
  const level =
    clamped >= 65 ? "Critical" : clamped >= 48 ? "High" : clamped >= 30 ? "Medium" : "Low";
  const color = RISK_COLORS[level];

  return (
    <div className="gauge-wrap">
      <svg viewBox="0 0 200 120" className="gauge-svg">
        {/* Background arc */}
        <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#e5e7eb" strokeWidth="16" strokeLinecap="round" />
        {/* Colored zones */}
        <path d="M 20 100 A 80 80 0 0 1 76 28" fill="none" stroke="#dcfce7" strokeWidth="16" strokeLinecap="round" />
        <path d="M 76 28 A 80 80 0 0 1 124 28" fill="none" stroke="#fef3c7" strokeWidth="16" strokeLinecap="round" />
        <path d="M 124 28 A 80 80 0 0 1 158 56" fill="none" stroke="#fee2e2" strokeWidth="16" strokeLinecap="round" />
        <path d="M 158 56 A 80 80 0 0 1 180 100" fill="none" stroke="#fca5a5" strokeWidth="16" strokeLinecap="round" />
        {/* Needle */}
        <g transform={`rotate(${angle}, 100, 100)`}>
          <line x1="100" y1="100" x2="100" y2="30" stroke={color} strokeWidth="3" strokeLinecap="round" />
          <circle cx="100" cy="100" r="6" fill={color} />
        </g>
        {/* Score text */}
        <text x="100" y="95" textAnchor="middle" fontSize="26" fontWeight="700" fill={color}>{clamped.toFixed(0)}</text>
        <text x="100" y="112" textAnchor="middle" fontSize="11" fill="#6b7280">Risk Score</text>
        {/* Labels */}
        <text x="14" y="118" fontSize="9" fill="#16a34a">Low</text>
        <text x="76" y="18" fontSize="9" fill="#d97706">Med</text>
        <text x="152" y="118" fontSize="9" fill="#dc2626">Critical</text>
      </svg>
    </div>
  );
}

type TabId = "assessment" | "outputs";

// Risk assessment form and result with premium recommendation and output images
export default function PredictiveModeling() {
  const [activeTab, setActiveTab] = useState<TabId>("assessment");
  const [form, setForm] = useState<FormData>(DEFAULTS);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [outputImages, setOutputImages] = useState<string[]>([]);
  const [outputsLoading, setOutputsLoading] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab === "outputs") {
      setOutputsLoading(true);
      fetch(`${API}/api/outputs/list`)
        .then((r) => r.ok ? r.json() : { images: [] })
        .then((data) => setOutputImages(Array.isArray(data?.images) ? data.images : []))
        .catch(() => setOutputImages([]))
        .finally(() => setOutputsLoading(false));
    }
  }, [activeTab]);

  const set = (k: keyof FormData, v: string | number | boolean) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const isMlResult = result != null && result.model_used != null && /LightGBM|XGBoost|Combined/i.test(result.model_used);
  const probsToShow = result != null
    ? (isMlResult ? Object.fromEntries(Object.entries(result.probabilities).filter(([k]) => k !== "Fatal injury")) : result.probabilities)
    : {};

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    try {
      // Determine final prediction_mode based on selection
      let finalMode = form.prediction_mode;
      if (form.prediction_mode === "ml_model" && form.ml_model_type) {
        finalMode = form.ml_model_type === "lightgbm" ? "ml_lightgbm" : "ml_xgboost";
      }
      
      const payload = { ...form, prediction_mode: finalMode };
      
      const res = await fetch(`${API}/api/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server error ${res.status}`);
      }
      setResult(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prediction failed");
    } finally {
      setLoading(false);
    }
  };

  const Field = ({
    label, children,
  }: { label: string; children: React.ReactNode }) => (
    <div className="pm-field">
      <label className="pm-label">{label}</label>
      {children}
    </div>
  );

  const Sel = ({
    k, opts,
  }: { k: keyof FormData; opts: string[] }) => (
    <select
      className="pm-input app-select"
      value={form[k] as string}
      onChange={(e) => set(k, e.target.value)}
    >
      {opts.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  return (
    <AppLayout>
      <div className="page-header">
        <h1>
          <svg style={{ width: 24, height: 24, verticalAlign: "middle", marginRight: 8 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
          </svg>
          Predictive Risk Modeling
        </h1>
      </div>

      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.25rem", borderBottom: "1px solid var(--border)", paddingBottom: "0.75rem" }}>
        <button
          type="button"
          className={activeTab === "assessment" ? "btn btn-primary" : "btn btn-ghost"}
          onClick={() => setActiveTab("assessment")}
        >
          Risk Assessment
        </button>
        <button
          type="button"
          className={activeTab === "outputs" ? "btn btn-primary" : "btn btn-ghost"}
          onClick={() => setActiveTab("outputs")}
        >
          Outputs (PNG)
        </button>
      </div>

      {activeTab === "outputs" && (
        <div className="card" style={{ padding: "1.5rem" }}>
          <h3 className="card-title" style={{ marginBottom: "1rem" }}>Output images</h3>
          {outputsLoading ? (
            <p className="loading-text">Loading outputs…</p>
          ) : outputImages.length === 0 ? (
            <p style={{ color: "var(--muted-foreground)", margin: 0 }}>No PNG files in the outputs folder. Add .png files to the project <code>outputs</code> folder to see them here.</p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: "1.25rem",
                alignItems: "start",
              }}
            >
              {outputImages.map((name) => (
                <div
                  key={name}
                  className="card"
                  style={{
                    margin: 0,
                    padding: "0.75rem",
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    cursor: "pointer",
                  }}
                  onClick={() => setLightboxImage(name)}
                  title="Click to view full size"
                >
                  <img
                    src={`${API}/outputs/${encodeURIComponent(name)}`}
                    alt={name}
                    style={{
                      width: "100%",
                      height: "auto",
                      maxHeight: 320,
                      objectFit: "contain",
                      borderRadius: 8,
                      background: "var(--muted)",
                    }}
                  />
                  <span style={{ fontSize: "0.8rem", marginTop: "0.5rem", color: "var(--muted-foreground)", wordBreak: "break-all" }}>{name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "assessment" && (
      <div className="pm-layout">
        {/* ── FORM ─────────────────────────────────────────────── */}
        <div className="pm-form-col">
          <form onSubmit={handleSubmit}>
            {/* Driver Profile */}
            <div className="pm-section">
              <div className="pm-section-title">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                Driver Profile
              </div>
              <div className="pm-grid-2">
                <Field label="Age Band">
                  <Sel k="age_band_of_driver" opts={["Under 18", "18-30", "31-50", "Over 51"]} />
                </Field>
                <Field label="Gender">
                  <Sel k="drivers_gender" opts={["Male", "Female"]} />
                </Field>
                <Field label="Driving Experience">
                  <Sel k="driving_experience" opts={["No Licence", "Below 1yr", "1-2yr", "2-5yr", "5-10yr", "Above 10yr"]} />
                </Field>
                <Field label="Educational Level">
                  <Sel k="educational_level" opts={["Illiterate", "Writing & reading", "Elementary school", "Junior high school", "High school", "Above high school"]} />
                </Field>
                <Field label="Driver-Vehicle Relation">
                  <Sel k="vehicle_driver_relation" opts={["Owner", "Employee", "Other"]} />
                </Field>
              </div>
            </div>

            {/* Vehicle */}
            <div className="pm-section">
              <div className="pm-section-title">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="1" y="3" width="15" height="13" /><polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                  <circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" />
                </svg>
                Vehicle Information
              </div>
              <div className="pm-grid-2">
                <Field label="Vehicle Type">
                  <Sel k="type_of_vehicle" opts={[
                    "Automobile", "Public (> 45 seats)", "Public (13-45 seats)", "Public (12 seats)",
                    "Lorry (41-100Q)", "Lorry (11-40Q)", "Long lorry", "Pick up upto 10Q",
                    "Stationwagen", "Bajaj", "Bicycle", "Motorcycle", "Special vehicle", "Other",
                  ]} />
                </Field>
                <Field label="Vehicle Service Year">
                  <Sel k="service_year_of_vehicle" opts={["Below 1yr", "1-2yr", "2-5yrs", "5-10yrs", "Above 10yr"]} />
                </Field>
                <Field label="Vehicle Owner">
                  <Sel k="owner_of_vehicle" opts={["Owner", "Governmental", "Organization"]} />
                </Field>
                <Field label="Defect of Vehicle">
                  <Sel k="defect_of_vehicle" opts={["No defect", "Tyre related", "Brake related", "Engine related", "Lights related", "Other"]} />
                </Field>
              </div>
            </div>

            {/* Incident Context */}
            <div className="pm-section">
              <div className="pm-section-title">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                </svg>
                Incident Context
              </div>
              <div className="pm-grid-2">
                <Field label="Time of Day">
                  <input className="pm-input" type="time" value={form.time} onChange={(e) => set("time", e.target.value)} />
                </Field>
                <Field label="Day of Week">
                  <Sel k="day_of_week" opts={["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]} />
                </Field>
                <Field label="Area / Location">
                  <Sel k="area_accident_occured" opts={[
                    "Residential areas", "Office areas", "Commercial areas", "Recreational areas",
                    "Industrial areas", "Market areas", "Rural areas", "Other",
                  ]} />
                </Field>
                <Field label="Number of Vehicles">
                  <input className="pm-input" type="number" min={1} max={10} value={form.number_of_vehicles}
                    onChange={(e) => set("number_of_vehicles", Number(e.target.value))} />
                </Field>
                <Field label="Number of Casualties">
                  <input className="pm-input" type="number" min={0} max={50} value={form.number_of_casualties}
                    onChange={(e) => set("number_of_casualties", Number(e.target.value))} />
                </Field>
              </div>
            </div>

            {/* Environment */}
            <div className="pm-section">
              <div className="pm-section-title">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
                </svg>
                Environmental Conditions
              </div>
              <div className="pm-grid-2">
                <Field label="Weather">
                  <Sel k="weather_conditions" opts={["Normal", "Raining", "Windy", "Cloudy", "Fog or mist", "Raining and Windy", "Snow", "Other"]} />
                </Field>
                <Field label="Light Conditions">
                  <Sel k="light_conditions" opts={["Daylight", "Darkness - lights lit", "Darkness - lights unlit", "Darkness - no lighting"]} />
                </Field>
                <Field label="Road Surface">
                  <Sel k="road_surface_conditions" opts={["Dry", "Wet or damp", "Snow", "Flood over 3cm. deep", "Other"]} />
                </Field>
                <Field label="Junction Type">
                  <Sel k="junction_type" opts={["No junction", "Y Shape", "T Shape", "X Shape", "O Shape", "Crossing", "Other", "Unknown"]} />
                </Field>
              </div>
            </div>

            {/* Threshold toggle */}
            <div className="pm-threshold-row">
              <label className="pm-toggle">
                <input
                  type="checkbox"
                  checked={form.use_custom_threshold}
                  onChange={(e) => set("use_custom_threshold", e.target.checked)}
                />
                <span className="pm-toggle-label">
                  Use Custom Thresholds
                  <span className="pm-toggle-hint">
                    {form.use_custom_threshold
                      ? "Fatal 0.20, Serious 0.25 threshold for better recall on high risk cases"
                      : "Default argmax for higher accuracy on slight injury"}
                  </span>
                </span>
              </label>
            </div>

            {/* Prediction Mode Selection */}
            <div className="pm-section">
              <div className="pm-section-title">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
                Prediction Model
              </div>
              <div className="pm-grid-2">
                <Field label="Prediction Mode">
                  <select
                    className="pm-input app-select"
                    value={form.prediction_mode}
                    onChange={(e) => set("prediction_mode", e.target.value)}
                  >
                    <option value="rule_based">Rule-Based (Evidence-Based Scoring)</option>
                    <option value="ml_model">ML Model (LightGBM / XGBoost)</option>
                    <option value="combined">Combined (Rule-Based + ML)</option>
                  </select>
                </Field>
                {form.prediction_mode === "ml_model" && (
                  <Field label="ML Model Type">
                    <select
                      className="pm-input app-select"
                      value={form.ml_model_type}
                      onChange={(e) => set("ml_model_type", e.target.value)}
                    >
                      <option value="lightgbm">LightGBM</option>
                      <option value="xgboost">XGBoost</option>
                    </select>
                  </Field>
                )}
              </div>
              <div style={{ fontSize: "0.85rem", color: "#6b7280", marginTop: "0.5rem", paddingLeft: "0.25rem" }}>
                {form.prediction_mode === "rule_based" && (
                  <span>📊 Uses evidence-based weights derived from 13,063 RTA records</span>
                )}
                {form.prediction_mode === "ml_model" && (
                  <span>🤖 Uses trained ML model ({form.ml_model_type === "lightgbm" ? "LightGBM" : "XGBoost"}) on RTA dataset</span>
                )}
                {form.prediction_mode === "combined" && (
                  <span>🔀 Combines Rule-Based scoring (30%) with LightGBM ML predictions (70%)</span>
                )}
              </div>
            </div>

            <button type="submit" className="pm-submit" disabled={loading}>
              {loading ? (
                <>
                  <span className="pm-spinner" />
                  Analysing Risk…
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                  </svg>
                  Run Risk Assessment
                </>
              )}
            </button>
          </form>
        </div>

        {/* ── RESULTS ──────────────────────────────────────────── */}
        <div className="pm-result-col">
          {error && <div className="pm-error">{error}</div>}

          {!result && !loading && (
            <div className="pm-placeholder">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
              </svg>
              <p>Fill in the risk assessment form and click <strong>Run Risk Assessment</strong> to see results.</p>
              <ul className="pm-placeholder-list">
                <li>Overall risk score (0–100)</li>
                <li>Predicted accident severity</li>
                <li>Severity probability breakdown</li>
                <li>Risk factor analysis</li>
                <li>Premium recommendation (ETB)</li>
                <li>Underwriting recommendation</li>
              </ul>
            </div>
          )}

          {result && (
            <>
              {/* Model used badge */}
              {result.model_used && (
                <div style={{
                  background: "#eff6ff",
                  border: "1px solid #3b82f6",
                  borderRadius: "8px",
                  padding: "0.75rem 1rem",
                  marginBottom: "1rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "0.9rem",
                  color: "#1e40af",
                  fontWeight: 500
                }}>
                  <svg style={{ width: 18, height: 18, flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                  Model Used: {result.model_used}
                </div>
              )}

              {/* Overall Risk Assessment hidden for ML mode */}
              {!isMlResult && (
                <div className="pm-result-card pm-gauge-card">
                  <div className="pm-result-card-title">Overall Risk Assessment</div>
                  <RiskGauge score={result.risk_score} />
                  <div
                    className="pm-risk-level-badge"
                    style={{
                      background: RISK_BG[result.risk_level],
                      color: RISK_COLORS[result.risk_level],
                    }}
                  >
                    {result.risk_level} Risk
                  </div>
                </div>
              )}

              {/* Predicted severity for ML no Fatal class show notebook explanation */}
              <div className="pm-result-card">
                <div className="pm-result-card-title">Predicted Severity</div>
                <div
                  className="pm-severity-badge"
                  style={{
                    background:
                      result.severity.includes("Serious")
                        ? "#fef3c7"
                        : "#dcfce7",
                    color:
                      result.severity.includes("Serious")
                        ? "#b45309"
                        : "#15803d",
                  }}
                >
                  {result.severity}
                </div>
                <div className="pm-probs">
                  {Object.entries(probsToShow).map(([label, prob]) => (
                    <div key={label} className="pm-prob-row">
                      <span className="pm-prob-label">{label}</span>
                      <div className="pm-prob-track">
                        <div
                          className="pm-prob-fill"
                          style={{
                            width: `${(prob * 100).toFixed(1)}%`,
                            background: label.includes("Serious") ? "#d97706" : "#16a34a",
                          }}
                        />
                      </div>
                      <span className="pm-prob-val">{(prob * 100).toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
                {isMlResult && result.ml_class_explanation && (
                  <div className="pm-threshold-note" style={{ marginTop: "0.75rem", fontStyle: "italic", borderLeft: "3px solid #3b82f6", paddingLeft: "0.75rem" }}>
                    {result.ml_class_explanation}
                  </div>
                )}
                {!isMlResult && <div className="pm-threshold-note">{result.threshold_explanation}</div>}
              </div>

              {/* Model Feature Importance (ML only) */}
              {isMlResult && result.feature_importance && result.feature_importance.length > 0 && (
                <div className="pm-result-card">
                  <div className="pm-result-card-title">Model Feature Importance</div>
                  <FeatureImportanceChart items={result.feature_importance} />
                </div>
              )}

              {/* Risk factors */}
              <div className="pm-result-card">
                <div className="pm-result-card-title">Risk Factor Breakdown</div>
                <div className="pm-factors">
                  {result.risk_factors.map((f) => (
                    <div key={f.factor} className="pm-factor-row">
                      <div className="pm-factor-header">
                        <span className="pm-factor-name">{f.factor}</span>
                        <span
                          className="pm-factor-badge"
                          style={{
                            background: FACTOR_COLORS[f.level] + "22",
                            color: FACTOR_COLORS[f.level],
                          }}
                        >
                          {f.level}
                        </span>
                      </div>
                      <div className="pm-factor-bar-row">
                        <div className="pm-factor-track">
                          <div
                            className="pm-factor-fill"
                            style={{
                              width: `${f.raw_score}%`,
                              background: FACTOR_COLORS[f.level],
                            }}
                          />
                        </div>
                        <span className="pm-factor-pct">{f.raw_score}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Premium recommendation */}
              <div className="pm-result-card pm-premium-card">
                <div className="pm-result-card-title">Premium Recommendation</div>
                <div className="pm-premium-grid">
                  <div className="pm-premium-item">
                    <span className="pm-premium-label">Base Premium</span>
                    <span className="pm-premium-val">
                      ETB {result.premium_recommendation.base_premium_etb.toLocaleString()}
                    </span>
                  </div>
                  <div className="pm-premium-item">
                    <span className="pm-premium-label">Risk Loading</span>
                    <span
                      className="pm-premium-val"
                      style={{
                        color:
                          result.premium_recommendation.risk_loading_pct > 50
                            ? "#dc2626"
                            : result.premium_recommendation.risk_loading_pct > 20
                            ? "#d97706"
                            : "#16a34a",
                      }}
                    >
                      +{result.premium_recommendation.risk_loading_pct.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="pm-premium-range">
                  <div className="pm-premium-range-label">Recommended Annual Premium</div>
                  <div className="pm-premium-range-val">
                    ETB {result.premium_recommendation.recommended_low_etb.toLocaleString()}
                    {" to "}
                    ETB {result.premium_recommendation.recommended_high_etb.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Underwriting recommendation */}
              <div
                className="pm-result-card pm-underwriting-card"
                style={{
                  borderLeft: `4px solid ${RISK_COLORS[result.risk_level]}`,
                  background: RISK_BG[result.risk_level],
                }}
              >
                <div className="pm-result-card-title" style={{ color: RISK_COLORS[result.risk_level] }}>
                  Underwriting Recommendation
                </div>
                <p className="pm-underwriting-text">{result.underwriting_recommendation}</p>
              </div>
            </>
          )}
        </div>
      </div>
      )}

      {/* Image Lightbox Modal */}
      {lightboxImage && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.9)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 2000,
            padding: "2rem",
          }}
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            style={{
              position: "absolute",
              top: "1rem",
              right: "1rem",
              background: "rgba(255, 255, 255, 0.2)",
              border: "none",
              color: "white",
              fontSize: "2rem",
              width: 48,
              height: 48,
              borderRadius: "50%",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            onClick={() => setLightboxImage(null)}
            title="Close"
          >
            ×
          </button>
          <img
            src={`${API}/outputs/${encodeURIComponent(lightboxImage)}`}
            alt={lightboxImage}
            style={{
              maxWidth: "90%",
              maxHeight: "90%",
              objectFit: "contain",
              borderRadius: 8,
            }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            style={{
              position: "absolute",
              bottom: "1rem",
              left: "50%",
              transform: "translateX(-50%)",
              background: "rgba(0, 0, 0, 0.7)",
              color: "white",
              padding: "0.5rem 1rem",
              borderRadius: 8,
              fontSize: "0.9rem",
            }}
          >
            {lightboxImage}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
