// Policy list with create edit filter and export
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import { Link, useSearchParams } from "react-router-dom";
import { IconLink, IconButton, IconUser, IconDocumentPlus, IconCurrency, IconPencil, IconTrash } from "@/components/ActionIcons";
import "@/components/AppLayout.css";
import { exportToCsv } from "@/utils/exportCsv";

const API = "http://localhost:8000";

interface Policy {
  id: number; policy_number: string; customer_id: number; agent_id?: number; product_type: string;
  coverage_type: string; status: string; start_date: string; end_date: string;
  premium_amount: number; coverage_amount: number; deductible?: number; vehicle_make?: string;
  vehicle_model?: string; vehicle_year?: number; vehicle_plate?: string; risk_level: string; notes?: string;
}

const STATUS_COLORS: Record<string, string> = {
  Active: "badge-green", Pending: "badge-blue", Expired: "badge-gray",
  Cancelled: "badge-red", "Under Review": "badge-amber",
};
const RISK_COLORS: Record<string, string> = {
  Low: "badge-green", Medium: "badge-amber", High: "badge-red",
};

const PRODUCT_TYPES = ["Motor Vehicle"];
const COVERAGE_TYPES = ["Comprehensive", "Third Party", "Third Party Fire & Theft", "Full Coverage", "Basic"];

const emptyForm = {
  customer_id: "", agent_id: "", product_type: "Motor Vehicle", coverage_type: "Comprehensive",
  start_date: "", end_date: "", premium_amount: "", coverage_amount: "", deductible: "",
  vehicle_make: "", vehicle_model: "", vehicle_year: "", vehicle_plate: "", risk_level: "Medium", notes: "",
};

export default function Policies() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlCustomerId = searchParams.get("customer_id");
  const urlAgentId = searchParams.get("agent_id");
  const highlightId = searchParams.get("highlight");

  const [policies, setPolicies] = useState<Policy[]>([]);
  const [customers, setCustomers] = useState<{ id: number; full_name: string; customer_no: string; kyc_status?: string; kyc_done?: boolean }[]>([]);
  const [agents, setAgents] = useState<{ id: number; full_name: string; agent_code: string; email?: string; phone?: string; is_active?: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [stats, setStats] = useState<any>(null);
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editPolicy, setEditPolicy] = useState<Policy | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);

  const loadData = () => {
    setLoading(true);
    setFetchError("");
    Promise.all([
      fetch(`${API}/api/policies?limit=500`).then(async r => {
        if (!r.ok) throw new Error(`Policies fetch failed (${r.status})`);
        return r.json();
      }),
      fetch(`${API}/api/policies/stats/summary`).then(async r => {
        if (!r.ok) return null;
        return r.json();
      }).catch(() => null),
      fetch(`${API}/api/customers?limit=500`).then(async r => {
        if (!r.ok) return [];
        return r.json();
      }).catch(() => []),
      fetch(`${API}/api/agents?limit=200`).then(async r => {
        if (!r.ok) return [];
        return r.json();
      }).catch(() => []),
    ])
      .then(([p, s, c, a]) => {
        setPolicies(Array.isArray(p) ? p : []);
        setStats(s);
        setCustomers(Array.isArray(c) ? c : []);
        setAgents(Array.isArray(a) ? a : []);
      })
      .catch(err => {
        console.error("Policies load error:", err);
        setFetchError(err.message || "Failed to load policies. Is the backend running?");
        setPolicies([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    const openAdd = searchParams.get("open") === "add";
    const custId = searchParams.get("customer_id");
    if (openAdd && custId) {
      setCreateOpen(true);
      setForm(prev => ({ ...prev, customer_id: custId }));
      setError("");
    }
  }, [searchParams]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.customer_id || !form.start_date || !form.end_date || !form.premium_amount || !form.coverage_amount) {
      setError("Customer, dates, premium and coverage are required.");
      return;
    }
    const premium = parseFloat(form.premium_amount);
    const coverage = parseFloat(form.coverage_amount);
    if (Number.isNaN(premium) || Number.isNaN(coverage) || premium <= 0 || coverage <= 0) {
      setError("Premium and coverage must be valid positive numbers.");
      return;
    }
    if (form.start_date >= form.end_date) {
      setError("End date must be after start date.");
      return;
    }
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        customer_id: Number(form.customer_id),
        product_type: form.product_type || "Motor Vehicle",
        coverage_type: form.coverage_type,
        start_date: form.start_date.slice(0, 10),
        end_date: form.end_date.slice(0, 10),
        premium_amount: premium,
        coverage_amount: coverage,
        risk_level: form.risk_level || "Medium",
      };
      if (form.agent_id) body.agent_id = Number(form.agent_id);
      if (form.deductible) { const d = parseFloat(form.deductible); if (!Number.isNaN(d)) body.deductible = d; }
      if (form.vehicle_make) body.vehicle_make = form.vehicle_make;
      if (form.vehicle_model) body.vehicle_model = form.vehicle_model;
      if (form.vehicle_year) { const y = parseInt(form.vehicle_year, 10); if (!Number.isNaN(y)) body.vehicle_year = y; }
      if (form.vehicle_plate) body.vehicle_plate = form.vehicle_plate;
      if (form.notes) body.notes = form.notes;

      const r = await fetch(`${API}/api/policies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const errData = await r.json().catch(() => ({}));
        const msg = typeof errData?.detail === "string" ? errData.detail
          : Array.isArray(errData?.detail) ? "Invalid data. Check all fields." : "Create failed.";
        throw new Error(msg);
      }
      setCreateOpen(false);
      setForm(emptyForm);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(p: Policy) {
    setEditPolicy(p);
    setForm({
      customer_id: String(p.customer_id),
      agent_id: p.agent_id != null ? String(p.agent_id) : "",
      product_type: p.product_type,
      coverage_type: p.coverage_type,
      start_date: String(p.start_date).slice(0, 10),
      end_date: String(p.end_date).slice(0, 10),
      premium_amount: String(p.premium_amount),
      coverage_amount: String(p.coverage_amount),
      deductible: p.deductible != null ? String(p.deductible) : "",
      vehicle_make: p.vehicle_make || "",
      vehicle_model: p.vehicle_model || "",
      vehicle_year: p.vehicle_year != null ? String(p.vehicle_year) : "",
      vehicle_plate: p.vehicle_plate || "",
      risk_level: p.risk_level || "Medium",
      notes: p.notes || "",
    });
    setError("");
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editPolicy) return;
    setError("");
    const premium = parseFloat(form.premium_amount);
    const coverage = parseFloat(form.coverage_amount);
    if (Number.isNaN(premium) || Number.isNaN(coverage) || premium <= 0 || coverage <= 0) {
      setError("Premium and coverage must be valid positive numbers.");
      return;
    }
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        customer_id: Number(form.customer_id),
        product_type: form.product_type || "Motor Vehicle",
        coverage_type: form.coverage_type,
        status: editPolicy.status,
        start_date: form.start_date.slice(0, 10),
        end_date: form.end_date.slice(0, 10),
        premium_amount: premium,
        coverage_amount: coverage,
        risk_level: form.risk_level || "Medium",
      };
      if (form.agent_id) body.agent_id = Number(form.agent_id);
      if (form.deductible) { const d = parseFloat(form.deductible); if (!Number.isNaN(d)) body.deductible = d; }
      if (form.vehicle_make) body.vehicle_make = form.vehicle_make;
      if (form.vehicle_model) body.vehicle_model = form.vehicle_model;
      if (form.vehicle_year) { const y = parseInt(form.vehicle_year, 10); if (!Number.isNaN(y)) body.vehicle_year = y; }
      if (form.vehicle_plate) body.vehicle_plate = form.vehicle_plate;
      if (form.notes) body.notes = form.notes;

      const r = await fetch(`${API}/api/policies/${editPolicy.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const errData = await r.json().catch(() => ({}));
        const msg = typeof errData?.detail === "string" ? errData.detail
          : Array.isArray(errData?.detail) ? "Invalid data. Check all fields." : "Update failed.";
        throw new Error(msg);
      }
      setEditPolicy(null);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(p: Policy) {
    if (!window.confirm(`Delete policy ${p.policy_number}?`)) return;
    try {
      const r = await fetch(`${API}/api/policies/${p.id}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Delete failed");
      loadData();
    } catch (err) {
      console.error("Delete error:", err);
    }
  }

  const filtered = policies.filter(p => {
    const m = filter.toLowerCase();
    const matchText = !m || p.policy_number.toLowerCase().includes(m) ||
      p.product_type.toLowerCase().includes(m) || p.vehicle_plate?.toLowerCase().includes(m);
    const matchStatus = !statusFilter || p.status === statusFilter;
    const matchCustomer = !urlCustomerId || p.customer_id === Number(urlCustomerId);
    const matchAgent = !urlAgentId || p.agent_id === Number(urlAgentId);
    return matchText && matchStatus && matchCustomer && matchAgent;
  });

  const getCustomerName = (customerId: number) =>
    customers.find(c => c.id === customerId)?.full_name ?? `#${customerId}`;
  const getAgent = (agentId: number) => agents.find(a => a.id === agentId);

  function handleExportCsv() {
    exportToCsv(
      filtered.map(p => ({
        policy_number: p.policy_number,
        customer_id: p.customer_id,
        product_type: p.product_type,
        coverage_type: p.coverage_type,
        status: p.status,
        risk_level: p.risk_level,
        premium_amount: p.premium_amount,
        coverage_amount: p.coverage_amount,
        start_date: String(p.start_date).slice(0, 10),
        end_date: String(p.end_date).slice(0, 10),
        vehicle_plate: p.vehicle_plate ?? "",
      })),
      [
        { key: "policy_number", label: "Policy No" },
        { key: "customer_id", label: "Customer ID" },
        { key: "product_type", label: "Product" },
        { key: "coverage_type", label: "Coverage" },
        { key: "status", label: "Status" },
        { key: "risk_level", label: "Risk" },
        { key: "premium_amount", label: "Premium" },
        { key: "coverage_amount", label: "Coverage Amt" },
        { key: "start_date", label: "Start" },
        { key: "end_date", label: "End" },
        { key: "vehicle_plate", label: "Vehicle" },
      ],
      "policies.csv"
    );
  }

  const modalStyle: React.CSSProperties = {
    position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
    display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000,
  };

  const formFieldsJsx = (
    <>
      {error && <p style={{ color: "var(--danger, #dc2626)", margin: 0, fontSize: "0.9rem" }}>{error}</p>}
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Customer *</label>
        {(() => {
          const kycVerifiedCustomers = customers.filter(c => c.kyc_done === true && (c.kyc_status || "").trim() === "Verified");
          const selectedVerified = form.customer_id && kycVerifiedCustomers.some(c => String(c.id) === String(form.customer_id));
          return (
            <>
              <select className="filter-select" style={{ width: "100%", boxSizing: "border-box" }} value={selectedVerified ? form.customer_id : ""} onChange={e => setForm(f => ({ ...f, customer_id: e.target.value }))} required>
                <option value="">Select customer (KYC verified only)</option>
                {kycVerifiedCustomers.map(c => (
                  <option key={c.id} value={c.id}>{c.customer_no} {c.full_name}</option>
                ))}
              </select>
              <p style={{ fontSize: "0.75rem", color: "var(--muted-foreground)", margin: "0.25rem 0 0" }}>
                Only customers with verified KYC can have policies. Complete KYC in Customers first if needed.
              </p>
            </>
          );
        })()}
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Agent</label>
        <select className="filter-select" style={{ width: "100%", boxSizing: "border-box" }} value={form.agent_id} onChange={e => setForm(f => ({ ...f, agent_id: e.target.value }))}>
          <option value="">Select</option>
          {agents.filter(a => a.is_active !== false).map(a => (
            <option key={a.id} value={a.id}>{a.agent_code} {a.full_name}</option>
          ))}
        </select>
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Product type</label>
        <select className="filter-select" style={{ width: "100%", boxSizing: "border-box" }} value={form.product_type} onChange={e => setForm(f => ({ ...f, product_type: e.target.value }))}>
          {PRODUCT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Coverage</label>
        <select className="filter-select" style={{ width: "100%", boxSizing: "border-box" }} value={form.coverage_type} onChange={e => setForm(f => ({ ...f, coverage_type: e.target.value }))}>
          {COVERAGE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Start date *</label>
          <input type="date" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} required />
        </div>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>End date *</label>
          <input type="date" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} required />
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Premium (ETB) *</label>
          <input type="number" step="0.01" min="0" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.premium_amount} onChange={e => setForm(f => ({ ...f, premium_amount: e.target.value }))} required />
        </div>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Coverage amt *</label>
          <input type="number" step="0.01" min="0" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.coverage_amount} onChange={e => setForm(f => ({ ...f, coverage_amount: e.target.value }))} required />
        </div>
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Deductible (ETB)</label>
        <input type="number" step="0.01" min="0" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.deductible} onChange={e => setForm(f => ({ ...f, deductible: e.target.value }))} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Vehicle make</label>
          <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.vehicle_make} onChange={e => setForm(f => ({ ...f, vehicle_make: e.target.value }))} placeholder="e.g. Toyota" />
        </div>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Vehicle model</label>
          <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.vehicle_model} onChange={e => setForm(f => ({ ...f, vehicle_model: e.target.value }))} placeholder="e.g. Corolla" />
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Vehicle year</label>
          <input type="number" min={1990} max={2030} className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.vehicle_year} onChange={e => setForm(f => ({ ...f, vehicle_year: e.target.value }))} placeholder="2020" />
        </div>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Plate</label>
          <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.vehicle_plate} onChange={e => setForm(f => ({ ...f, vehicle_plate: e.target.value }))} placeholder="AA-12345" />
        </div>
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Risk level</label>
        <select className="filter-select" style={{ width: "100%", boxSizing: "border-box" }} value={form.risk_level} onChange={e => setForm(f => ({ ...f, risk_level: e.target.value }))}>
          {["Low", "Medium", "High"].map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Notes</label>
        <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Optional" />
      </div>
    </>
  );

  return (
    <AppLayout>
      <div className="page-header">
        <h1>Policy Management</h1>
      </div>

      {fetchError && (
        <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 8, padding: "0.75rem 1rem", marginBottom: "1rem", color: "#dc2626", fontSize: "0.9rem" }}>
          ⚠ {fetchError}
          <button type="button" className="btn btn-ghost" style={{ marginLeft: "1rem", padding: "0.2rem 0.6rem", fontSize: "0.8rem" }} onClick={loadData}>Retry</button>
        </div>
      )}

      {stats && (
        <div className="stats-grid-4" style={{ marginBottom: "1.5rem" }}>
          {[
            { label: "Total Policies", val: stats.total, cls: "icon-blue" },
            { label: "Active", val: stats.by_status?.Active || 0, cls: "icon-green" },
            { label: "Pending", val: stats.by_status?.Pending || 0, cls: "icon-amber" },
            { label: "Total Premium", val: `ETB ${((stats.total_premium || 0) / 1000).toFixed(0)}K`, cls: "icon-purple" },
          ].map(c => (
            <div key={c.label} className="mini-stat">
              <div className={`mini-stat-icon ${c.cls}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                </svg>
              </div>
              <span className="mini-stat-label">{c.label}</span>
              <span className="mini-stat-value">{c.val}</span>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
          <h3 className="card-title">
            All Policies
            {!loading && <span style={{ fontWeight: 400, fontSize: "0.85rem", color: "var(--muted-foreground)", marginLeft: "0.5rem" }}>({filtered.length} of {policies.length})</span>}
          </h3>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={() => { setCreateOpen(true); setForm(emptyForm); setError(""); }}>Add policy</button>
            <button type="button" className="btn btn-ghost" onClick={handleExportCsv}>Export to CSV</button>
            <select className="filter-select" value={urlCustomerId || ""} onChange={e => { const p = new URLSearchParams(searchParams); const v = e.target.value; if (v) p.set("customer_id", v); else p.delete("customer_id"); setSearchParams(p); }} style={{ minWidth: 140 }}>
              <option value="">All customers</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.customer_no} {c.full_name}</option>)}
            </select>
            <select className="filter-select" value={urlAgentId || ""} onChange={e => { const p = new URLSearchParams(searchParams); const v = e.target.value; if (v) p.set("agent_id", v); else p.delete("agent_id"); setSearchParams(p); }} style={{ minWidth: 140 }}>
              <option value="">All agents</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.agent_code} {a.full_name}</option>)}
            </select>
            <input className="search-input" placeholder="Search policy #, product…" value={filter} onChange={e => setFilter(e.target.value)} style={{ minWidth: 160 }} />
            <select className="filter-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              {["Active", "Pending", "Expired", "Cancelled"].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          {loading ? (
            <p className="loading-text">Loading policies…</p>
          ) : filtered.length === 0 ? (
            <p style={{ padding: "1rem 1.25rem", margin: 0, color: "var(--muted-foreground)" }}>No policies found.</p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Policy No.</th><th>Customer</th><th>Agent</th><th>Product</th><th>Coverage</th>
                    <th>Status</th><th>Risk</th><th>Vehicle</th>
                    <th>Premium (ETB)</th><th>Expires</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(p => (
                    <tr key={p.id} style={highlightId === String(p.id) ? { background: "rgba(2,132,199,0.12)" } : {}}>
                      <td style={{ fontWeight: 600 }}>{p.policy_number}</td>
                      <td style={{ fontSize: "0.78rem" }}>
                        <Link to={`/customers?customer_id=${p.customer_id}`} style={{ color: "var(--primary)" }}>{getCustomerName(p.customer_id)}</Link>
                      </td>
                      <td style={{ fontSize: "0.78rem" }}>
                        {p.agent_id != null ? (() => {
                          const agent = getAgent(p.agent_id);
                          if (!agent) return <span style={{ color: "var(--muted-foreground)" }}>#{p.agent_id}</span>;
                          return (
                            <span style={{ display: "flex", flexDirection: "column", gap: "0.15rem" }}>
                              <Link to="/agents" style={{ color: "var(--primary)", fontWeight: 500 }}>{agent.full_name}</Link>
                              {(agent.email || agent.phone) && (
                                <span style={{ fontSize: "0.7rem" }}>
                                  {agent.email && <a href={`mailto:${agent.email}`} style={{ color: "var(--primary)", marginRight: "0.35rem" }}>Email</a>}
                                  {agent.phone && <a href={`tel:${agent.phone}`} style={{ color: "var(--primary)" }}>Call</a>}
                                </span>
                              )}
                            </span>
                          );
                        })() : "n/a"}
                      </td>
                      <td>{p.product_type}</td>
                      <td style={{ fontSize: "0.78rem" }}>{p.coverage_type}</td>
                      <td><span className={`badge ${STATUS_COLORS[p.status] || "badge-gray"}`}>{p.status}</span></td>
                      <td><span className={`badge ${RISK_COLORS[p.risk_level] || "badge-gray"}`}>{p.risk_level}</span></td>
                      <td style={{ fontSize: "0.78rem" }}>{p.vehicle_plate || "n/a"}</td>
                      <td>{p.premium_amount?.toLocaleString()}</td>
                      <td style={{ fontSize: "0.78rem" }}>{String(p.end_date).slice(0, 10)}</td>
                      <td>
                        <IconLink to={`/customers?customer_id=${p.customer_id}`} title="View customer"><IconUser /></IconLink>
                        <IconLink to={`/claims?policy_id=${p.id}&customer_id=${p.customer_id}`} title="New claim"><IconDocumentPlus /></IconLink>
                        <IconLink to={`/finance?policy_id=${p.id}&customer_id=${p.customer_id}&open=add`} title="Record payment"><IconCurrency /></IconLink>
                        <IconButton onClick={() => openEdit(p)} title="Edit"><IconPencil /></IconButton>
                        <IconButton onClick={() => handleDelete(p)} title="Delete" danger><IconTrash /></IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {stats && (
        <div className="two-col" style={{ marginTop: "1.25rem" }}>
          <div className="card">
            <div className="card-header"><h3 className="card-title">By Product Type</h3></div>
            <div className="card-body">
              <div className="h-bar-chart">
                {Object.entries(stats.by_product || {}).map(([prod, cnt]) => {
                  const max = Math.max(...Object.values(stats.by_product || {}).map(Number));
                  return (
                    <div key={prod} className="h-bar-row">
                      <span className="h-bar-label">{prod}</span>
                      <div className="h-bar-track"><div className="h-bar-fill" style={{ width: `${(Number(cnt) / max) * 100}%` }} /></div>
                      <span className="h-bar-value">{Number(cnt)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-header"><h3 className="card-title">By Risk Level</h3></div>
            <div className="card-body">
              <div className="h-bar-chart">
                {Object.entries(stats.by_risk_level || {}).map(([risk, cnt]) => {
                  const max = Math.max(...Object.values(stats.by_risk_level || {}).map(Number));
                  const color = risk === "High" ? "#dc2626" : risk === "Medium" ? "#d97706" : "#16a34a";
                  return (
                    <div key={risk} className="h-bar-row">
                      <span className="h-bar-label">{risk} Risk</span>
                      <div className="h-bar-track"><div className="h-bar-fill" style={{ width: `${(Number(cnt) / max) * 100}%`, background: color }} /></div>
                      <span className="h-bar-value">{Number(cnt)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {createOpen && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && setCreateOpen(false)}>
          <div className="card" style={{ maxWidth: 420, width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Add policy</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setCreateOpen(false)}>×</button>
            </div>
            <form onSubmit={handleCreate} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {formFieldsJsx}
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setCreateOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Adding…" : "Add policy"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editPolicy && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && setEditPolicy(null)}>
          <div className="card" style={{ maxWidth: 420, width: "100%", maxHeight: "90vh", overflowY: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Edit policy {editPolicy.policy_number}</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setEditPolicy(null)}>×</button>
            </div>
            <form onSubmit={handleUpdate} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {formFieldsJsx}
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setEditPolicy(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving…" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}