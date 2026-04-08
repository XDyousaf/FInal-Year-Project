// Agent list and form for creating and editing agents
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import { Link } from "react-router-dom";
import { IconLink, IconButton, IconUsers, IconList, IconPencil, IconTrash } from "@/components/ActionIcons";
import "@/components/AppLayout.css";
import { exportToCsv } from "@/utils/exportCsv";

const API = "http://localhost:8000";

interface Agent {
  id: number; agent_code: string; full_name: string; email: string;
  phone?: string; license_number?: string; license_expiry?: string;
  region?: string; branch?: string; commission_rate: number;
  is_active: boolean; total_policies: number; total_premium: number; joined_date?: string;
}

const emptyForm = {
  full_name: "", email: "", phone: "", license_number: "",
  license_expiry: "", region: "", branch: "", commission_rate: "10",
  is_active: "Active" as "Active" | "Deactivated",
};

export default function Agents() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [filter, setFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editAgent, setEditAgent] = useState<Agent | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadData = () => {
    setLoading(true);
    setFetchError("");
    Promise.all([
      fetch(`${API}/api/agents?limit=500`)
        .then(async (r) => {
          if (!r.ok) {
            const text = await r.text().catch(() => r.statusText);
            throw new Error(`Agents fetch failed (${r.status}): ${text}`);
          }
          const data = await r.json();
          return Array.isArray(data) ? data : [];
        }),
      fetch(`${API}/api/agents/stats/summary`)
        .then(async (r) => {
          if (!r.ok) return null;
          return r.json();
        })
        .catch(() => null),
    ])
      .then(([agentsData, statsData]) => {
        setAgents(agentsData);
        setStats(statsData);
      })
      .catch((err) => {
        console.error("Failed to load agents:", err);
        setFetchError(err.message || "Failed to load agents. Is the backend running?");
        setAgents([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadData(); }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.full_name.trim() || !form.email.trim()) { setError("Name and email required."); return; }
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        license_number: form.license_number.trim() || undefined,
        region: form.region.trim() || undefined,
        branch: form.branch.trim() || undefined,
        commission_rate: parseFloat(form.commission_rate) || 10,
      };
      if (form.license_expiry) {
        const d = String(form.license_expiry).trim();
        body.license_expiry = d.includes("/") ? d.split("/").reverse().join("-") : d.slice(0, 10);
      }
      const r = await fetch(`${API}/api/agents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        const msg =
          typeof data?.detail === "string"
            ? data.detail
            : Array.isArray(data?.detail)
              ? data.detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
              : "Create failed.";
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

  function openEdit(a: Agent) {
    setEditAgent(a);
    setForm({
      full_name: a.full_name,
      email: a.email,
      phone: a.phone || "",
      license_number: a.license_number || "",
      license_expiry: (a.license_expiry && String(a.license_expiry).slice(0, 10)) || "",
      region: a.region || "",
      branch: a.branch || "",
      commission_rate: String(a.commission_rate ?? 10),
      is_active: a.is_active ? "Active" : "Deactivated",
    });
    setError("");
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editAgent) return;
    setSubmitting(true);
    setError("");
    try {
      const body: Record<string, unknown> = {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        license_number: form.license_number.trim() || undefined,
        region: form.region.trim() || undefined,
        branch: form.branch.trim() || undefined,
        commission_rate: parseFloat(form.commission_rate) || 10,
        is_active: form.is_active === "Active",
      };
      if (form.license_expiry) {
        const d = String(form.license_expiry).trim();
        body.license_expiry = d.includes("/") ? d.split("/").reverse().join("-") : d.slice(0, 10);
      }
      const r = await fetch(`${API}/api/agents/${editAgent.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw new Error(typeof data?.detail === "string" ? data.detail : "Update failed");
      }
      setEditAgent(null);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(a: Agent) {
    if (!window.confirm(`Delete agent "${a.full_name}" (${a.agent_code})?`)) return;
    try {
      const r = await fetch(`${API}/api/agents/${a.id}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Delete failed");
      loadData();
    } catch (err) {
      console.error("Delete error:", err);
    }
  }

  const filtered = agents.filter(a => {
    const m = filter.toLowerCase();
    return !m || a.full_name.toLowerCase().includes(m) || a.agent_code.toLowerCase().includes(m) || a.region?.toLowerCase().includes(m);
  });

  function handleExportCsv() {
    exportToCsv(
      filtered.map(a => ({
        agent_code: a.agent_code,
        full_name: a.full_name,
        email: a.email,
        phone: a.phone ?? "",
        region: a.region ?? "",
        branch: a.branch ?? "",
        commission_rate: a.commission_rate,
        total_policies: a.total_policies,
        total_premium: a.total_premium,
        is_active: a.is_active ? "Active" : "Inactive",
        license_expiry: a.license_expiry ?? "",
      })),
      [
        { key: "agent_code", label: "Agent Code" },
        { key: "full_name", label: "Name" },
        { key: "email", label: "Email" },
        { key: "phone", label: "Phone" },
        { key: "region", label: "Region" },
        { key: "branch", label: "Branch" },
        { key: "commission_rate", label: "Commission %" },
        { key: "total_policies", label: "Policies" },
        { key: "total_premium", label: "Premium" },
        { key: "is_active", label: "Status" },
        { key: "license_expiry", label: "License Expiry" },
      ],
      "agents.csv"
    );
  }

  const modalStyle: React.CSSProperties = {
    position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
    display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000,
  };

  return (
    <AppLayout>
      <div className="page-header">
        <h1>Agent & Broker Management</h1>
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
            { label: "Total Agents", val: stats.total, cls: "icon-blue" },
            { label: "Active Agents", val: stats.active, cls: "icon-green" },
            { label: "Total Policies Sold", val: stats.total_policies_sold, cls: "icon-amber" },
            { label: "Premium Generated", val: `ETB ${(stats.total_premium_generated / 1000).toFixed(0)}K`, cls: "icon-purple" },
          ].map(c => (
            <div key={c.label} className="mini-stat">
              <div className={`mini-stat-icon ${c.cls}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <span className="mini-stat-label">{c.label}</span>
              <span className="mini-stat-value">{c.val}</span>
            </div>
          ))}
        </div>
      )}

      <div className="two-col" style={{ marginBottom: "1.25rem" }}>
        {stats && (
          <>
            <div className="card">
              <div className="card-header"><h3 className="card-title">Top Performers</h3></div>
              <div className="card-body">
                {stats.top_performers?.map((a: any, i: number) => (
                  <div key={a.id} style={{ display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.6rem 0", borderBottom: "1px solid var(--border)" }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: "50%",
                      background: i === 0 ? "#fbbf24" : i === 1 ? "#9ca3af" : i === 2 ? "#d97706" : "#e5e7eb",
                      display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.75rem", fontWeight: 700, flexShrink: 0,
                    }}>
                      #{i + 1}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>{a.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--muted-foreground)" }}>{a.total_policies} policies</div>
                    </div>
                    <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--primary)" }}>
                      ETB {(a.total_premium / 1000).toFixed(0)}K
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="card">
              <div className="card-header"><h3 className="card-title">Agents by Region</h3></div>
              <div className="card-body">
                <div className="h-bar-chart">
                  {Object.entries(stats.by_region || {}).map(([region, cnt]) => {
                    const max = Math.max(...Object.values(stats.by_region || {}).map(Number));
                    return (
                      <div key={region} className="h-bar-row">
                        <span className="h-bar-label">{region}</span>
                        <div className="h-bar-track"><div className="h-bar-fill" style={{ width: `${(Number(cnt) / max) * 100}%` }} /></div>
                        <span className="h-bar-value">{Number(cnt)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
          <h3 className="card-title">Agent Directory {!loading && <span style={{ fontWeight: 400, fontSize: "0.85rem", color: "var(--muted-foreground)" }}>({filtered.length} of {agents.length})</span>}</h3>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <button type="button" className="btn btn-primary" onClick={() => { setCreateOpen(true); setForm(emptyForm); setError(""); }}>Add agent</button>
            <button type="button" className="btn btn-ghost" onClick={handleExportCsv}>Export to CSV</button>
            <input className="search-input" style={{ maxWidth: 220 }} placeholder="Search name, code, region…" value={filter} onChange={e => setFilter(e.target.value)} />
          </div>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          {loading ? (
            <p className="loading-text">Loading agents…</p>
          ) : agents.length === 0 && !fetchError ? (
            <p className="loading-text" style={{ color: "var(--muted-foreground)" }}>No agents found in the database.</p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Agent Code</th><th>Name</th><th>Email</th><th>Phone</th><th>Branch</th><th>Region</th>
                    <th>Commission %</th><th>Policies</th><th>Premium (ETB)</th>
                    <th>Status</th><th>License Expiry</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(a => (
                    <tr key={a.id}>
                      <td style={{ fontWeight: 600 }}>{a.agent_code}</td>
                      <td>
                        {a.email ? (
                          <a href={`mailto:${a.email}`} style={{ color: "var(--primary)", textDecoration: "none", fontWeight: 500 }} title={`Email ${a.full_name}`}>{a.full_name}</a>
                        ) : (
                          a.full_name
                        )}
                      </td>
                      <td style={{ fontSize: "0.85rem" }}>
                        {a.email ? (
                          <a href={`mailto:${a.email}`} style={{ color: "var(--primary)" }} title="Send email">{a.email}</a>
                        ) : "n/a"}
                      </td>
                      <td style={{ fontSize: "0.85rem" }}>
                        {a.phone ? (
                          <a href={`tel:${a.phone}`} style={{ color: "var(--primary)" }} title="Call">{a.phone}</a>
                        ) : "n/a"}
                      </td>
                      <td style={{ fontSize: "0.78rem" }}>{a.branch || "n/a"}</td>
                      <td>{a.region || "n/a"}</td>
                      <td>{a.commission_rate}%</td>
                      <td>{a.total_policies}</td>
                      <td>{a.total_premium?.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                      <td>
                        <span className={`badge ${a.is_active ? "badge-green" : "badge-gray"}`}>
                          {a.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td style={{ fontSize: "0.78rem" }}>{a.license_expiry ? String(a.license_expiry).slice(0, 10) : "n/a"}</td>
                      <td>
                        <IconLink to={`/leads?assigned_agent_id=${a.id}`} title="Leads"><IconUsers /></IconLink>
                        <IconLink to={`/policies?agent_id=${a.id}`} title="Policies"><IconList /></IconLink>
                        <IconButton onClick={() => openEdit(a)} title="Edit"><IconPencil /></IconButton>
                        <IconButton onClick={() => handleDelete(a)} title="Delete" danger><IconTrash /></IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create Modal */}
      {createOpen && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && setCreateOpen(false)}>
          <div className="card" style={{ maxWidth: 440, width: "100%", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Add agent</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setCreateOpen(false)}>×</button>
            </div>
            <form onSubmit={handleCreate} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {error && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{error}</p>}
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Full name *</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} required />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Email *</label>
                <input type="email" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Phone</label>
                <input type="tel" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Region</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.region} onChange={e => setForm(f => ({ ...f, region: e.target.value }))} />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Branch</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.branch} onChange={e => setForm(f => ({ ...f, branch: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>License number</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.license_number} onChange={e => setForm(f => ({ ...f, license_number: e.target.value }))} />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>License expiry</label>
                  <input type="date" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.license_expiry} onChange={e => setForm(f => ({ ...f, license_expiry: e.target.value }))} />
                </div>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Commission %</label>
                <input type="number" step="0.5" min="0" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.commission_rate} onChange={e => setForm(f => ({ ...f, commission_rate: e.target.value }))} />
              </div>
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setCreateOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Adding…" : "Add agent"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editAgent && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && setEditAgent(null)}>
          <div className="card" style={{ maxWidth: 440, width: "100%", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Edit agent {editAgent.agent_code}</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setEditAgent(null)}>×</button>
            </div>
            <form onSubmit={handleUpdate} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {error && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{error}</p>}
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Full name *</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} required />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Email *</label>
                <input type="email" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Phone</label>
                <input type="tel" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Region</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.region} onChange={e => setForm(f => ({ ...f, region: e.target.value }))} />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Branch</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.branch} onChange={e => setForm(f => ({ ...f, branch: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>License number</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.license_number} onChange={e => setForm(f => ({ ...f, license_number: e.target.value }))} />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>License expiry</label>
                  <input type="date" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.license_expiry} onChange={e => setForm(f => ({ ...f, license_expiry: e.target.value }))} />
                </div>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Commission %</label>
                <input type="number" step="0.5" min="0" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.commission_rate} onChange={e => setForm(f => ({ ...f, commission_rate: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Status</label>
                <select className="filter-select" style={{ width: "100%", boxSizing: "border-box" }} value={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.value as "Active" | "Deactivated" }))}>
                  <option value="Active">Active</option>
                  <option value="Deactivated">Deactivated</option>
                </select>
              </div>
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setEditAgent(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving…" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}