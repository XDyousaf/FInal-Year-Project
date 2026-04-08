// Analytics and severity charts from accident data
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import "@/components/AppLayout.css";
import "./Analytics.css";

const API = "http://localhost:8000";

const SEVERITY_COLORS: Record<string, string> = {
  "Slight Injury": "#16a34a",
  "Serious Injury": "#d97706",
  "Fatal injury": "#dc2626",
};

function BarChart({ data, colorFn }: { data: Record<string, number>; colorFn?: (k: string) => string }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const max = Math.max(...entries.map(([, v]) => v));
  return (
    <div className="h-bar-chart">
      {entries.map(([k, v]) => (
        <div key={k} className="h-bar-row">
          <span className="h-bar-label" title={k}>{k.length > 22 ? k.slice(0, 22) + "…" : k}</span>
          <div className="h-bar-track">
            <div
              className="h-bar-fill analytics-bar-fill"
              style={{ ["--bar-width" as string]: `${(v / max) * 100}%`, ["--bar-bg" as string]: colorFn ? colorFn(k) : "var(--primary)" } as React.CSSProperties}
            />
          </div>
          <span className="h-bar-value">{v.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

// RTA analytics page with tabs for severity causes drivers vehicles environment and casualties
export default function Analytics() {
  const [kpi, setKpi] = useState<any>(null);
  const [severity, setSeverity] = useState<any>(null);
  const [causes, setCauses] = useState<any>(null);
  const [vehicles, setVehicles] = useState<any>(null);
  const [drivers, setDrivers] = useState<any>(null);
  const [env, setEnv] = useState<any>(null);
  const [cas, setCas] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);

  // Load all analytics datasets from the backend on mount
  useEffect(() => {
    Promise.all([
      fetch(`${API}/api/analytics/kpi`).then(r => r.json()),
      fetch(`${API}/api/analytics/severity`).then(r => r.json()),
      fetch(`${API}/api/analytics/causes`).then(r => r.json()),
      fetch(`${API}/api/analytics/vehicles`).then(r => r.json()),
      fetch(`${API}/api/analytics/drivers`).then(r => r.json()),
      fetch(`${API}/api/analytics/environment`).then(r => r.json()),
      fetch(`${API}/api/analytics/casualties`).then(r => r.json()),
    ]).then(([k, s, c, v, d, e, ca]) => {
      setKpi(k); setSeverity(s); setCauses(c); setVehicles(v);
      setDrivers(d); setEnv(e); setCas(ca);
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  const TABS = [
    { id: "overview", label: "Overview" },
    { id: "severity", label: "Severity" },
    { id: "causes", label: "Causes" },
    { id: "drivers", label: "Drivers" },
    { id: "vehicles", label: "Vehicles" },
    { id: "environment", label: "Environment" },
    { id: "casualties", label: "Casualties" },
  ];

  return (
    <AppLayout>
      <div className="page-header">
        <h1>
          <svg className="analytics-header-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 20V10M12 20V4M6 20v-6" />
          </svg>
          RTA Data Analytics
        </h1>
      </div>

      {loading && <p className="loading-text">Loading RTA analytics… (processing 13,063 records)</p>}

      {/* KPI Strip */}
      {kpi && (
        <div className="analytics-kpi-strip">
          {[
            { label: "Total Accidents", val: kpi.total_accidents?.toLocaleString(), cls: "icon-blue" },
            { label: "Fatal Accidents", val: kpi.fatal_accidents?.toLocaleString(), cls: "icon-red" },
            { label: "Fatality Rate", val: `${kpi.fatality_rate_pct}%`, cls: "icon-red" },
            { label: "Serious Injury Rate", val: `${kpi.serious_injury_rate_pct}%`, cls: "icon-amber" },
            { label: "Total Casualties", val: cas?.total_casualties?.toLocaleString(), cls: "icon-purple" },
            { label: "Peak Hour", val: `${kpi.peak_hour}:00`, cls: "icon-teal" },
            { label: "Unique Areas", val: kpi.unique_areas, cls: "icon-green" },
          ].map(c => (
            <div key={c.label} className="mini-stat analytics-kpi">
              <div className={`mini-stat-icon ${c.cls}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                </svg>
              </div>
              <span className="mini-stat-label">{c.label}</span>
              <span className="mini-stat-value analytics-kpi-value">{c.val}</span>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="analytics-tabs">
        {TABS.map(t => (
          <button
            key={t.id}
            className={`analytics-tab${activeTab === t.id ? " active" : ""}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {!loading && (
        <div className="analytics-content">
          {/* Overview */}
          {activeTab === "overview" && kpi && severity && (
            <div>
              <div className="two-col">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Accident Severity Distribution</h3></div>
                  <div className="card-body">
                    {severity?.severity_counts && (
                      <BarChart
                        data={severity.severity_counts}
                        colorFn={(k) => SEVERITY_COLORS[k] || "#6b7280"}
                      />
                    )}
                  </div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Most Dangerous Area</h3></div>
                  <div className="card-body">
                    <div className="analytics-highlight">
                      <div className="analytics-highlight-val">{kpi.most_dangerous_area}</div>
                      <div className="analytics-highlight-sub">Highest fatality area</div>
                    </div>
                    <div className="analytics-highlight analytics-highlight--mt">
                      <div className="analytics-highlight-val">{kpi.top_cause}</div>
                      <div className="analytics-highlight-sub">Top accident cause</div>
                    </div>
                    <div className="analytics-highlight analytics-highlight--mt">
                      <div className="analytics-highlight-val">{kpi.peak_hour}:00 to {kpi.peak_hour + 1}:00</div>
                      <div className="analytics-highlight-sub">Peak accident hour</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="two-col analytics-two-col-mt">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Accidents by Day of Week</h3></div>
                  <div className="card-body">
                    {severity?.by_day_of_week && (
                      <BarChart
                        data={Object.fromEntries(
                          Object.entries(severity.by_day_of_week).map(([day, vals]: [string, any]) => [
                            day,
                            Object.values(vals as Record<string, number>).reduce((a: number, b) => a + Number(b), 0),
                          ])
                        )}
                      />
                    )}
                  </div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Accident Areas</h3></div>
                  <div className="card-body">
                    {env?.accident_areas && <BarChart data={env.accident_areas} />}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Severity */}
          {activeTab === "severity" && severity && (
            <div>
              <div className="two-col">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Severity Percentages</h3></div>
                  <div className="card-body">
                    {Object.entries(severity.severity_percentages || {}).map(([sev, pct]) => (
                      <div key={sev} className="analytics-severity-row">
                        <div className="analytics-severity-row-inner">
                          <span className="analytics-severity-label">{sev}</span>
                          <span className="analytics-severity-value" style={{ ["--sev-color" as string]: SEVERITY_COLORS[sev] } as React.CSSProperties}>{Number(pct)}%</span>
                        </div>
                        <div className="progress-bar">
                          <div className="progress-fill analytics-progress-fill" style={{ ["--pct" as string]: `${pct}%`, ["--fill-color" as string]: SEVERITY_COLORS[sev] || "#6b7280" } as React.CSSProperties} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Severity by Day of Week</h3></div>
                  <div className="card-body">
                    <div className="analytics-day-grid">
                      {Object.entries(severity.by_day_of_week || {}).map(([day, vals]: [string, any]) => {
                        const total = Object.values(vals as Record<string, number>).reduce((a: number, b) => a + Number(b), 0);
                        return (
                          <div key={day} className="analytics-day-item">
                            <div className="analytics-day-name">{day.slice(0, 3)}</div>
                            <div className="analytics-day-bar">
                              {Object.entries(vals as Record<string, number>).map(([sev, cnt]) => (
                                <div
                                  key={sev}
                                  className="analytics-day-segment"
                                  style={{ ["--seg-height" as string]: `${(Number(cnt) / total) * 100}%`, ["--seg-bg" as string]: SEVERITY_COLORS[sev] || "#6b7280" } as React.CSSProperties}
                                />
                              ))}
                            </div>
                            <div className="analytics-day-total">{total.toLocaleString()}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Causes */}
          {activeTab === "causes" && causes && (
            <div>
              <div className="two-col">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Top Accident Causes (All 20)</h3></div>
                  <div className="card-body">
                    <BarChart data={causes.top_causes} />
                  </div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Pedestrian Movement</h3></div>
                  <div className="card-body">
                    <BarChart data={causes.pedestrian_movement} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Drivers */}
          {activeTab === "drivers" && drivers && (
            <div>
              <div className="two-col">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Driver Age Distribution</h3></div>
                  <div className="card-body"><BarChart data={drivers.age_distribution} /></div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Driving Experience</h3></div>
                  <div className="card-body"><BarChart data={drivers.experience_distribution} /></div>
                </div>
              </div>
              <div className="two-col analytics-two-col-mt">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Age Band by Severity</h3></div>
                  <div className="card-body">
                    {Object.entries(drivers.age_by_severity || {}).map(([age, vals]: [string, any]) => (
                      <div key={age} className="analytics-age-row">
                        <div className="analytics-age-label">{age}</div>
                        <div className="analytics-age-bar-row">
                          {Object.entries(vals as Record<string, number>).map(([sev, cnt]) => {
                            const total = Object.values(vals as Record<string, number>).reduce((a, b) => a + Number(b), 0);
                            return (
                              <div
                                key={sev}
                                className="analytics-age-segment"
                                style={{ ["--seg-width" as string]: `${(Number(cnt) / total) * 100}%`, ["--seg-bg" as string]: SEVERITY_COLORS[sev] || "#e5e7eb" } as React.CSSProperties}
                                title={`${sev}: ${cnt}`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    <div className="analytics-legend">
                      {Object.entries(SEVERITY_COLORS).map(([sev, color]) => (
                        <div key={sev} className="analytics-legend-item">
                          <div className="analytics-legend-dot" style={{ ["--legend-color" as string]: color } as React.CSSProperties} />
                          <span className="analytics-legend-label">{sev}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Education Level</h3></div>
                  <div className="card-body"><BarChart data={drivers.education_distribution} /></div>
                </div>
              </div>
            </div>
          )}

          {/* Vehicles */}
          {activeTab === "vehicles" && vehicles && (
            <div>
              <div className="two-col">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Vehicle Types Involved</h3></div>
                  <div className="card-body"><BarChart data={vehicles.vehicle_types} /></div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Vehicle Defects</h3></div>
                  <div className="card-body"><BarChart data={vehicles.defects} /></div>
                </div>
              </div>
              <div className="two-col analytics-two-col-mt">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Vehicle Service Years</h3></div>
                  <div className="card-body"><BarChart data={vehicles.service_years} /></div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Owner Types</h3></div>
                  <div className="card-body"><BarChart data={vehicles.owner_types} /></div>
                </div>
              </div>
            </div>
          )}

          {/* Environment */}
          {activeTab === "environment" && env && (
            <div>
              <div className="two-col">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Weather Conditions</h3></div>
                  <div className="card-body"><BarChart data={env.weather_distribution} /></div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Light Conditions</h3></div>
                  <div className="card-body"><BarChart data={env.light_distribution} /></div>
                </div>
              </div>
              <div className="two-col analytics-two-col-mt">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Road Surface</h3></div>
                  <div className="card-body"><BarChart data={env.road_surface} /></div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Junction Types</h3></div>
                  <div className="card-body"><BarChart data={env.junction_types} /></div>
                </div>
              </div>
              <div className="two-col analytics-two-col-mt">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Collision Types</h3></div>
                  <div className="card-body"><BarChart data={env.collision_types} /></div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Road Alignment</h3></div>
                  <div className="card-body"><BarChart data={env.road_alignment} /></div>
                </div>
              </div>
            </div>
          )}

          {/* Casualties */}
          {activeTab === "casualties" && cas && (
            <div>
              <div className="stats-grid-3 analytics-stats-grid-mb">
                {[
                  { label: "Total Casualties", val: cas.total_casualties?.toLocaleString() },
                  { label: "Avg per Accident", val: cas.avg_casualties_per_accident },
                  { label: "Max in One Accident", val: cas.max_casualties },
                ].map(c => (
                  <div key={c.label} className="mini-stat">
                    <span className="mini-stat-label">{c.label}</span>
                    <span className="mini-stat-value">{c.val}</span>
                  </div>
                ))}
              </div>
              <div className="two-col">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Casualty Class</h3></div>
                  <div className="card-body"><BarChart data={cas.casualty_class} /></div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Casualty Gender</h3></div>
                  <div className="card-body"><BarChart data={cas.casualty_gender} /></div>
                </div>
              </div>
              <div className="two-col analytics-two-col-mt">
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Casualty Age Band</h3></div>
                  <div className="card-body"><BarChart data={cas.casualty_age} /></div>
                </div>
                <div className="card">
                  <div className="card-header"><h3 className="card-title">Vehicles Involved per Accident</h3></div>
                  <div className="card-body"><BarChart data={cas.vehicles_involved} /></div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
