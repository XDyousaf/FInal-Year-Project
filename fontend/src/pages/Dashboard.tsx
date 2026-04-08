// Main dashboard with KPIs finance charts and model stats
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import { useAuth, ROLE_LABELS } from "@/context/AuthContext";
import { Link } from "react-router-dom";
import "@/components/AppLayout.css";
import "./Dashboard.css";

const API = "http://localhost:8000";

interface DashStats {
  total_policies: number;
  active_policies: number;
  total_customers: number;
  total_agents: number;
  open_claims: number;
  total_premium_collected: number;
  total_income?: number;
  total_expense?: number;
  total_pending_payments?: number;
  total_commission_due?: number;
  claims_paid: number;
  loss_ratio: number;
  policy_renewal_rate: number;
  top_products: { name: string; count: number }[];
  by_risk_level?: Record<string, number>;
  fraud_flagged: number;
  leads_to_follow_up?: number;
  policies_expiring_soon?: number;
  claims_awaiting_approval?: number;
  overdue_payments_count?: number;
  overdue_payments_amount?: number;
  monthly_premium?: { month: string; amount: number }[];
  finance_income_by_type?: { type: string; amount: number }[];
  finance_expense_by_type?: { type: string; amount: number }[];
}

interface ModelStatsItem {
  accuracy: number;
  f1_score: number;
  best_params: Record<string, number>;
  feature_importance: { feature: string; importance: number }[];
  thresholds: Record<string, number>;
}
interface ModelsStats {
  xgboost: ModelStatsItem;
  lightgbm: ModelStatsItem;
}

function fmt(n: number) {
  if (n >= 1_000_000) return `ETB ${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `ETB ${(n / 1_000).toFixed(0)}K`;
  return `ETB ${n.toFixed(0)}`;
}

const PIE_COLORS = ["#0ea5e9", "#22c55e", "#eab308", "#f97316", "#8b5cf6", "#ec4899", "#14b8a6", "#6366f1"];

function MonthlyPremiumPieChart({ data }: { data: { month: string; amount: number }[] }) {
  const total = data.reduce((s, x) => s + x.amount, 0);
  if (total === 0) return null;
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const r = Math.min(cx, cy) - 10;
  let acc = 0;
  const slices = data.map((d, i) => {
    const startAngle = (acc / total) * 2 * Math.PI - Math.PI / 2;
    acc += d.amount;
    const endAngle = (acc / total) * 2 * Math.PI - Math.PI / 2;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const large = endAngle - startAngle > Math.PI ? 1 : 0;
    const path = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
    return { path, color: PIE_COLORS[i % PIE_COLORS.length] };
  });
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="dashboard-pie-svg" role="img" aria-label="Monthly premium pie chart">
      {slices.map((s, i) => (
        <path key={i} d={s.path} fill={s.color} stroke="var(--card)" strokeWidth="2" />
      ))}
    </svg>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashStats | null>(null);
  const [modelStats, setModelStats] = useState<ModelsStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Load dashboard stats from reports API on mount
  useEffect(() => {
    setFetchError(null);
    fetch(`${API}/api/reports/dashboard`)
      .then((r) => {
        if (!r.ok) throw new Error(`Server error ${r.status}`);
        return r.json();
      })
      .then((data) => {
        setStats(data);
        setFetchError(null);
      })
      .catch((err) => {
        setStats(null);
        setFetchError(err?.message || "Failed to load dashboard. Check that the backend is running.");
      })
      .finally(() => setLoading(false));
  }, []);

  // Load XGBoost & LightGBM model stats
  useEffect(() => {
    fetch(`${API}/api/stats/models`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => data && setModelStats(data))
      .catch(() => setModelStats(null));
  }, []);

  return (
    <AppLayout>
      {/* Header */}
      <div className={`page-header dashboard-page-header role-${user?.role || "customer"}`}>
        <div>
          <h1>Dashboard</h1>
          <p>Welcome back, <strong>{user?.role === "admin" ? "Admin" : user?.full_name}</strong> {user ? ROLE_LABELS[user.role] : ""}</p>
        </div>
        <div className="badge dashboard-role-badge">
          {user ? ROLE_LABELS[user.role] : ""}
        </div>
      </div>

      {loading && <p className="loading-text">Loading dashboard…</p>}

      {!loading && fetchError && (
        <div className="card dashboard-error-card">
          <p className="dashboard-error-p">
            {fetchError}
          </p>
          <p className="dashboard-error-p dashboard-error-p-sub">
            Ensure the backend is running at {API} and try again.
          </p>
        </div>
      )}

      {stats && (
        <>
          {/* KPI Cards core metrics */}
          <div className="stats-grid-4 dashboard-stats-grid">
            {[
              {
                label: "Active Policies", value: stats.active_policies.toLocaleString(),
                sub: `of ${stats.total_policies} total · View all`, icon: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z",
                cls: "icon-blue", to: "/policies",
              },
              {
                label: "Total Customers", value: stats.total_customers.toLocaleString(),
                sub: "Registered customers · View all", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2",
                cls: "icon-green", to: "/customers",
              },
              {
                label: "Open Claims", value: stats.open_claims.toLocaleString(),
                sub: `${stats.fraud_flagged} fraud flagged · View claims`, icon: "m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z",
                cls: "icon-red", to: "/claims",
              },
              {
                label: "Premium Collected", value: fmt(stats.total_premium_collected),
                sub: "Completed payments · Open Finance", icon: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
                cls: "icon-amber", to: "/finance",
              },
            ].map((card) => (
              <Link key={card.label} to={card.to} className="dashboard-link-plain">
                <div className="mini-stat">
                  <div className={`mini-stat-icon ${card.cls}`}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d={card.icon} />
                      {card.to === "/customers" && <circle cx="12" cy="7" r="4" />}
                    </svg>
                  </div>
                  <span className="mini-stat-label">{card.label}</span>
                  <span className="mini-stat-value">{card.value}</span>
                  <span className="mini-stat-sub">{card.sub}</span>
                </div>
              </Link>
            ))}
          </div>

          {/* Finance overview aligned with Finance page */}
          <div className="card dashboard-card-mb">
            <div className="card-header dashboard-card-header-flex">
              <h3 className="card-title dashboard-card-title-with-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="dashboard-card-title-icon">
                  <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                </svg>
                Finance at a glance
              </h3>
              <Link to="/finance" className="btn btn-outline btn-sm">Open Finance & Billing</Link>
            </div>
            <div className="card-body dashboard-card-body-padded">
              <div className="stats-grid-4 dashboard-stats-grid-no-mb">
                {[
                  { label: "Total Income", value: fmt(stats.total_income ?? stats.total_premium_collected), to: "/finance", sub: "Premium + other income" },
                  { label: "Total Expense", value: fmt(stats.total_expense ?? 0), to: "/finance", sub: "Claims, commission, expenses" },
                  { label: "Pending Payments", value: fmt(stats.total_pending_payments ?? 0), to: "/finance?status=Pending", sub: "To be collected" },
                  { label: "Commission Due", value: fmt(stats.total_commission_due ?? 0), to: "/agents", sub: "Agent commissions" },
                ].map((c) => (
                  <Link key={c.label} to={c.to} className="dashboard-link-plain">
                    <div className="mini-stat dashboard-mini-stat-card">
                      <span className="mini-stat-label">{c.label}</span>
                      <span className="mini-stat-value">{c.value}</span>
                      <span className="mini-stat-sub">{c.sub}</span>
                    </div>
                  </Link>
                ))}
              </div>
              <p className="dashboard-finance-footnote">
                Loss ratio: <strong>{stats.loss_ratio}%</strong> · Numbers match Finance & Billing. Use the button above to manage payments and view details.
              </p>
            </div>
          </div>

          {/* Secondary KPIs */}
          <div className="stats-grid-2 dashboard-stats-grid">
            {[
              { label: "Claims Paid", value: fmt(stats.claims_paid), sub: "Total settled", cls: "icon-purple" },
              { label: "Loss Ratio", value: `${stats.loss_ratio}%`, sub: "Claims paid / premium", cls: stats.loss_ratio > 70 ? "icon-red" : "icon-teal" },
            ].map((card) => (
              <div key={card.label} className="mini-stat">
                <div className={`mini-stat-icon ${card.cls}`}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                  </svg>
                </div>
                <span className="mini-stat-label">{card.label}</span>
                <span className="mini-stat-value">{card.value}</span>
                <span className="mini-stat-sub">{card.sub}</span>
              </div>
            ))}
          </div>

          <div className="stats-grid-3 dashboard-stats-grid">
            {[
              { label: "Leads to follow up", value: (stats.leads_to_follow_up ?? 0).toLocaleString(), sub: "New + contacted", cls: "icon-blue", to: "/leads" },
              { label: "Policies expiring soon", value: (stats.policies_expiring_soon ?? 0).toLocaleString(), sub: "Within 30 days", cls: "icon-amber", to: "/policies" },
              { label: "Overdue payments", value: (stats.overdue_payments_count ?? 0).toLocaleString(), sub: stats.overdue_payments_amount != null ? fmt(stats.overdue_payments_amount) : "n/a", cls: "icon-red", to: "/finance?status=Overdue" },
            ].map((card) => (
              <Link key={card.label} to={card.to} className="dashboard-link-plain">
                <div className="mini-stat">
                  <div className={`mini-stat-icon ${card.cls}`}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <span className="mini-stat-label">{card.label}</span>
                  <span className="mini-stat-value">{card.value}</span>
                  <span className="mini-stat-sub">{card.sub}</span>
                </div>
              </Link>
            ))}
          </div>

          <div className="dashboard-single-chart-row">
            {/* Income vs Expense */}
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
                  Income vs Expense
                </h3>
              </div>
              <div className="card-body">
                {((stats.total_income ?? 0) === 0 && (stats.total_expense ?? 0) === 0) ? (
                  <p className="dashboard-chart-empty">No finance data yet. Completed payments will appear here.</p>
                ) : (() => {
                  const income = stats.total_income ?? 0;
                  const expense = stats.total_expense ?? 0;
                  const maxVal = Math.max(income, expense, 1);
                  const incomePct = (income / maxVal) * 100;
                  const expensePct = (expense / maxVal) * 100;
                  return (
                    <div className="dashboard-income-expense-bars">
                      <div className="dashboard-ie-bar-row">
                        <span className="dashboard-ie-label">Income</span>
                        <div className="dashboard-ie-track">
                          <div className="dashboard-ie-fill dashboard-ie-income" style={{ ["--bar-width" as string]: `${incomePct}%` } as React.CSSProperties} />
                        </div>
                        <span className="dashboard-ie-value">{fmt(income)}</span>
                      </div>
                      <div className="dashboard-ie-bar-row">
                        <span className="dashboard-ie-label">Expense</span>
                        <div className="dashboard-ie-track">
                          <div className="dashboard-ie-fill dashboard-ie-expense" style={{ ["--bar-width" as string]: `${expensePct}%` } as React.CSSProperties} />
                        </div>
                        <span className="dashboard-ie-value">{fmt(expense)}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="two-col dashboard-two-col">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
                  Income by Type
                </h3>
              </div>
              <div className="card-body">
                {(!stats.finance_income_by_type || stats.finance_income_by_type.length === 0) ? (
                  <p className="dashboard-chart-empty">No income breakdown yet.</p>
                ) : (
                  <div className="h-bar-chart">
                    {stats.finance_income_by_type.map((item) => {
                      const max = Math.max(...stats.finance_income_by_type!.map((x) => x.amount), 1);
                      const pct = (item.amount / max) * 100;
                      return (
                        <div key={item.type} className="h-bar-row">
                          <span className="h-bar-label">{item.type}</span>
                          <div className="h-bar-track">
                            <div className="h-bar-fill dashboard-ie-income" style={{ ["--bar-width" as string]: `${pct}%` } as React.CSSProperties} />
                          </div>
                          <span className="h-bar-value">{fmt(item.amount)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>
                  Expense by Type
                </h3>
              </div>
              <div className="card-body">
                {(!stats.finance_expense_by_type || stats.finance_expense_by_type.length === 0) ? (
                  <p className="dashboard-chart-empty">No expense breakdown yet.</p>
                ) : (
                  <div className="h-bar-chart">
                    {stats.finance_expense_by_type.map((item) => {
                      const max = Math.max(...stats.finance_expense_by_type!.map((x) => x.amount), 1);
                      const pct = (item.amount / max) * 100;
                      return (
                        <div key={item.type} className="h-bar-row">
                          <span className="h-bar-label">{item.type}</span>
                          <div className="h-bar-track">
                            <div className="h-bar-fill dashboard-ie-expense" style={{ ["--bar-width" as string]: `${pct}%` } as React.CSSProperties} />
                          </div>
                          <span className="h-bar-value">{fmt(item.amount)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {modelStats && (
            <div className="dashboard-model-stats-section">
              <h3 className="dashboard-model-stats-heading">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>
                Severity prediction models
              </h3>
              <div className="two-col dashboard-two-col dashboard-model-stats-grid">
                {(["xgboost", "lightgbm"] as const).map((key) => {
                  const m = modelStats[key];
                  const name = key === "xgboost" ? "XGBoost" : "LightGBM";
                  return (
                    <div key={key} className="card dashboard-model-card">
                      <div className="card-header">
                        <h3 className="card-title">{name}</h3>
                      </div>
                      <div className="card-body">
                        <div className="dashboard-model-metrics">
                          <div className="dashboard-model-metric">
                            <span className="dashboard-model-metric-label">Accuracy</span>
                            <span className="dashboard-model-metric-value">{(m.accuracy * 100).toFixed(1)}%</span>
                            <div className="dashboard-model-bar-track">
                              <div className="dashboard-model-bar-fill dashboard-ie-income" style={{ width: `${m.accuracy * 100}%` }} />
                            </div>
                          </div>
                          <div className="dashboard-model-metric">
                            <span className="dashboard-model-metric-label">F1 score</span>
                            <span className="dashboard-model-metric-value">{(m.f1_score * 100).toFixed(1)}%</span>
                            <div className="dashboard-model-bar-track">
                              <div className="dashboard-model-bar-fill dashboard-ie-expense" style={{ width: `${m.f1_score * 100}%` }} />
                            </div>
                          </div>
                        </div>
                        <p className="dashboard-model-footnote">Severity prediction (Fatal / Serious / Minor). Data from model training.</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick links */}
          <div className="dashboard-quick-links">
            <Link to="/finance" className="btn btn-primary dashboard-quick-link-btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="dashboard-quick-link-icon">
                <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
              Finance & Billing
            </Link>
            <Link to="/predictive-modeling" className="btn btn-outline dashboard-quick-link-btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="dashboard-quick-link-icon">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
              </svg>
              Run Risk Assessment
            </Link>
            <Link to="/analytics" className="btn btn-outline dashboard-quick-link-btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="dashboard-quick-link-icon">
                <path d="M18 20V10M12 20V4M6 20v-6" />
              </svg>
              RTA Analytics
            </Link>
            <Link to="/claims" className="btn btn-outline">New Claim</Link>
            <Link to="/policies" className="btn btn-outline">New Policy</Link>
          </div>
        </>
      )}
    </AppLayout>
  );
}
