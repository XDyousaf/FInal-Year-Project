// Lead list and form with status and source filters
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import { Link, useSearchParams } from "react-router-dom";
import { IconLink, IconButton, IconFilePlus, IconUserPlus, IconPencil, IconTrash } from "@/components/ActionIcons";
import "@/components/AppLayout.css";
import { exportToCsv } from "@/utils/exportCsv";

const API = "http://localhost:8000";

const LEAD_STATUSES = ["new", "contacted", "qualified", "converted", "failed"] as const;
const LEAD_SOURCES = [
  { value: "web_form", label: "Web form" },
  { value: "referral", label: "Referral" },
  { value: "campaign", label: "Campaign" },
];

interface Lead {
  id: number;
  lead_no: string;
  source: string;
  full_name: string;
  email?: string;
  phone?: string;
  company?: string;
  notes?: string;
  status: string;
  assigned_agent_id?: number;
  created_at?: string;
}

interface Agent {
  id: number;
  agent_code: string;
  full_name: string;
  email?: string;
  phone?: string;
}

const STATUS_COLORS: Record<string, string> = {
  new: "badge-gray",
  contacted: "badge-amber",
  qualified: "badge-blue",
  converted: "badge-green",
  failed: "badge-red",
};

const LEAD_ROW_BG: Record<string, string> = {
  new: "rgba(0, 0, 0, 0.03)",
  contacted: "rgba(251, 191, 36, 0.08)",
  qualified: "rgba(59, 130, 246, 0.08)",
  converted: "rgba(34, 197, 94, 0.08)",
  failed: "rgba(239, 68, 68, 0.06)",
};

export default function LeadManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlAgentId = searchParams.get("assigned_agent_id");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editLead, setEditLead] = useState<Lead | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    source: "web_form",
    full_name: "",
    email: "",
    phone: "",
    company: "",
    notes: "",
  });
  const [editForm, setEditForm] = useState({
    source: "web_form", full_name: "", email: "", phone: "",
    company: "", notes: "", status: "new",
  });
  const [convertLead, setConvertLead] = useState<Lead | null>(null);
  const [convertForm, setConvertForm] = useState({
    full_name: "",
    gender: "",
    email: "",
    phone: "",
    address: "",
    city: "Addis Ababa",
    region: "",
    occupation: "",
    notes: "",
  });

  const loadData = () => {
    setLoading(true);
    setFetchError("");
    Promise.all([
      fetch(`${API}/api/leads?limit=500`)
        .then(async (r) => {
          if (!r.ok) throw new Error(`Leads fetch failed (${r.status})`);
          const data = await r.json();
          return Array.isArray(data) ? data : [];
        }),
      fetch(`${API}/api/agents?limit=500`)
        .then(async (r) => {
          if (!r.ok) throw new Error(`Agents fetch failed (${r.status})`);
          const data = await r.json();
          return Array.isArray(data) ? data : [];
        }),
      fetch(`${API}/api/leads/stats/summary`)
        .then(async (r) => {
          if (!r.ok) return {};
          return r.json();
        })
        .catch(() => ({})),
    ])
      .then(([leadsData, agentsData, statsData]) => {
        setLeads(leadsData);
        setAgents(agentsData);
        setStats(statsData);
      })
      .catch((err) => {
        console.error("Failed to load data:", err);
        setFetchError(err.message || "Failed to load data. Is the backend running?");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadData(); }, []);

  async function handleCreateLead(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.full_name.trim()) { setError("Full name is required."); return; }
    setSubmitting(true);
    try {
      const r = await fetch(`${API}/api/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: form.source,
          full_name: form.full_name.trim(),
          email: form.email.trim() || undefined,
          phone: form.phone.trim() || undefined,
          company: form.company.trim() || undefined,
          notes: form.notes.trim() || undefined,
        }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({ detail: "Create failed" }));
        throw new Error(typeof err.detail === "string" ? err.detail : "Create failed");
      }
      setFormOpen(false);
      setForm({ source: "web_form", full_name: "", email: "", phone: "", company: "", notes: "" });
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  async function setLeadStatus(leadId: number, status: string) {
    try {
      const r = await fetch(`${API}/api/leads/${leadId}/status?status=${encodeURIComponent(status)}`, { method: "PUT" });
      if (!r.ok) throw new Error("Failed to update status");
      loadData();
    } catch (err) {
      console.error("Status update error:", err);
    }
  }

  function openEdit(l: Lead) {
    setEditLead(l);
    setEditForm({
      source: l.source || "web_form",
      full_name: l.full_name,
      email: l.email || "",
      phone: l.phone || "",
      company: l.company || "",
      notes: l.notes || "",
      status: l.status || "new",
    });
    setError("");
  }

  async function handleUpdateLead(e: React.FormEvent) {
    e.preventDefault();
    if (!editLead) return;
    setError("");
    setSubmitting(true);
    try {
      const r = await fetch(`${API}/api/leads/${editLead.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: editForm.source,
          full_name: editForm.full_name.trim(),
          email: editForm.email.trim() || undefined,
          phone: editForm.phone.trim() || undefined,
          company: editForm.company.trim() || undefined,
          notes: editForm.notes.trim() || undefined,
          status: editForm.status,
        }),
      });
      if (!r.ok) throw new Error("Update failed");
      setEditLead(null);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteLead(l: Lead) {
    if (!window.confirm(`Delete lead "${l.full_name}" (${l.lead_no})?`)) return;
    try {
      const r = await fetch(`${API}/api/leads/${l.id}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Delete failed");
      loadData();
    } catch (err) {
      console.error("Delete error:", err);
    }
  }

  async function assignLead(leadId: number, agentId: number | "") {
    try {
      const r = await fetch(`${API}/api/leads/${leadId}/assign`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assigned_agent_id: agentId === "" ? null : agentId }),
      });
      if (!r.ok) throw new Error("Failed to assign");
      loadData();
    } catch (err) {
      console.error("Assign error:", err);
    }
  }

  function openConvertToCustomer(l: Lead) {
    setConvertLead(l);
    setConvertForm({
      full_name: l.full_name,
      gender: "",
      email: l.email || "",
      phone: l.phone || "",
      address: "",
      city: "Addis Ababa",
      region: "",
      occupation: l.company || "",
      notes: l.notes || "",
    });
    setError("");
  }

  async function handleConvertToCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!convertLead) return;
    setError("");
    if (!convertForm.full_name.trim()) { setError("Full name is required."); return; }
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        full_name: convertForm.full_name.trim(),
        gender: convertForm.gender || undefined,
        email: convertForm.email.trim() || undefined,
        phone: convertForm.phone.trim() || undefined,
        address: convertForm.address.trim() || undefined,
        city: convertForm.city.trim() || "Addis Ababa",
        region: convertForm.region.trim() || undefined,
        occupation: convertForm.occupation.trim() || undefined,
        notes: convertForm.notes.trim() || undefined,
      };
      if (convertLead.assigned_agent_id != null) {
        body.closing_agent_id = convertLead.assigned_agent_id;
      }
      const r = await fetch(`${API}/api/customers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({ detail: "Create failed" }));
        throw new Error(typeof err.detail === "string" ? err.detail : "Create failed");
      }
      await fetch(`${API}/api/leads/${convertLead.id}`, { method: "DELETE" }).catch(console.warn);
      setConvertLead(null);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = leads.filter(l => {
    const m = filter.toLowerCase();
    const matchText = !m || l.full_name.toLowerCase().includes(m) || l.lead_no.toLowerCase().includes(m) || l.email?.toLowerCase().includes(m);
    const matchStatus = !statusFilter || l.status === statusFilter;
    const matchAgent = !urlAgentId || l.assigned_agent_id === Number(urlAgentId);
    return matchText && matchStatus && matchAgent;
  });

  function handleExportCsv() {
    exportToCsv(
      filtered.map(l => ({
        lead_no: l.lead_no,
        full_name: l.full_name,
        source: LEAD_SOURCES.find(s => s.value === l.source)?.label ?? l.source,
        email: l.email ?? "",
        phone: l.phone ?? "",
        company: l.company ?? "",
        status: l.status,
        created_at: l.created_at?.slice?.(0, 10) ?? "",
      })),
      [
        { key: "lead_no", label: "Lead No" },
        { key: "full_name", label: "Name" },
        { key: "source", label: "Source" },
        { key: "email", label: "Email" },
        { key: "phone", label: "Phone" },
        { key: "company", label: "Company" },
        { key: "status", label: "Status" },
        { key: "created_at", label: "Created" },
      ],
      "leads.csv"
    );
  }

  const modalStyle: React.CSSProperties = {
    position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
    display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000,
  };

  return (
    <AppLayout>
      <div className="page-header">
        <h1>Lead Management</h1>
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
            { label: "Total Leads", val: stats.total ?? 0, cls: "icon-blue" },
            { label: "New", val: stats.status_distribution?.new ?? 0, cls: "icon-gray" },
            { label: "Contacted", val: stats.status_distribution?.contacted ?? 0, cls: "icon-amber" },
            { label: "Converted", val: stats.status_distribution?.converted ?? 0, cls: "icon-green" },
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

      <div className="card" style={{ marginBottom: "1.25rem" }}>
        <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
          <h3 className="card-title">Capture leads</h3>
          <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>Add lead</button>
        </div>
        <div className="card-body">
          <p style={{ margin: 0, color: "var(--muted-foreground)", fontSize: "0.9rem" }}>
            Add leads from <strong>web forms</strong>, <strong>referrals</strong>, or <strong>campaigns</strong>. Then assign them to agents and update status in the table below.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
          <h3 className="card-title">
            Lead directory {!loading && <span style={{ fontWeight: 400, fontSize: "0.85rem", color: "var(--muted-foreground)" }}>({filtered.length} of {leads.length})</span>}
          </h3>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-ghost" onClick={handleExportCsv}>Export to CSV</button>
            <div className="search-bar" style={{ margin: 0 }}>
              <select
                className="filter-select"
                value={urlAgentId || ""}
                onChange={e => {
                  const p = new URLSearchParams(searchParams);
                  if (e.target.value) p.set("assigned_agent_id", e.target.value);
                  else p.delete("assigned_agent_id");
                  setSearchParams(p);
                }}
                style={{ minWidth: 140 }}
              >
                <option value="">All agents</option>
                {agents.map(a => (
                  <option key={a.id} value={a.id}>{a.full_name} ({a.agent_code})</option>
                ))}
              </select>
              <input
                className="search-input"
                placeholder="Search name, lead no…"
                value={filter}
                onChange={e => setFilter(e.target.value)}
                style={{ minWidth: 160 }}
              />
              <select className="filter-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                {LEAD_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          {loading ? (
            <p className="loading-text">Loading leads…</p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Lead No.</th><th>Name</th><th>Source</th><th>Contact</th>
                    <th>Status</th><th>Assigned agent</th><th>Change status</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--muted-foreground)", padding: "1.5rem" }}>No leads found.</td></tr>
                  ) : filtered.map(l => (
                    <tr key={l.id} style={LEAD_ROW_BG[l.status] ? { background: LEAD_ROW_BG[l.status] } : undefined}>
                      <td style={{ fontWeight: 600 }}>{l.lead_no}</td>
                      <td>{l.full_name}</td>
                      <td>{LEAD_SOURCES.find(s => s.value === l.source)?.label ?? l.source}</td>
                      <td style={{ fontSize: "0.78rem" }}>{l.email || l.phone || "n/a"}</td>
                      <td><span className={`badge ${STATUS_COLORS[l.status] || "badge-gray"}`}>{l.status}</span></td>
                      <td style={{ fontSize: "0.85rem" }}>
                        {l.assigned_agent_id != null ? (() => {
                          const agent = agents.find(a => a.id === l.assigned_agent_id);
                          return (
                            <span style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                              {agent ? (
                                <>
                                  <Link to="/agents" style={{ color: "var(--primary)", fontWeight: 500 }}>{agent.full_name}</Link>
                                  {(agent.email || agent.phone) && (
                                    <span style={{ fontSize: "0.75rem" }}>
                                      {agent.email && <a href={`mailto:${agent.email}`} style={{ color: "var(--primary)", marginRight: "0.35rem" }} title="Email agent">Email</a>}
                                      {agent.phone && <a href={`tel:${agent.phone}`} style={{ color: "var(--primary)" }} title="Call agent">Call</a>}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span style={{ color: "var(--muted-foreground)" }}>#{l.assigned_agent_id}</span>
                              )}
                              <select
                                className="filter-select"
                                style={{ minWidth: 120, padding: "0.2rem 0.4rem", fontSize: "0.8rem" }}
                                value={l.assigned_agent_id ?? ""}
                                onChange={e => assignLead(l.id, e.target.value === "" ? "" : Number(e.target.value))}
                              >
                                <option value="">Unassigned</option>
                                {agents.map(a => <option key={a.id} value={a.id}>{a.full_name} ({a.agent_code})</option>)}
                              </select>
                            </span>
                          );
                        })() : (
                          <select
                            className="filter-select"
                            style={{ minWidth: 140, padding: "0.25rem 0.5rem" }}
                            value=""
                            onChange={e => assignLead(l.id, e.target.value === "" ? "" : Number(e.target.value))}
                          >
                            <option value="">Unassigned</option>
                            {agents.map(a => <option key={a.id} value={a.id}>{a.full_name} ({a.agent_code})</option>)}
                          </select>
                        )}
                      </td>
                      <td>
                        <select
                          className="filter-select"
                          style={{ minWidth: 120, padding: "0.25rem 0.5rem" }}
                          value={l.status}
                          onChange={e => setLeadStatus(l.id, e.target.value)}
                        >
                          {LEAD_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td>
                        <IconLink to={`/quotations?customer_name=${encodeURIComponent(l.full_name)}`} title="Create quote"><IconFilePlus /></IconLink>
                        {l.status === "converted" && (
                          <IconButton onClick={() => openConvertToCustomer(l)} title="Convert to Customer" primary><IconUserPlus /></IconButton>
                        )}
                        <IconButton onClick={() => openEdit(l)} title="Edit"><IconPencil /></IconButton>
                        <IconButton onClick={() => handleDeleteLead(l)} title="Delete" danger><IconTrash /></IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Edit Lead Modal */}
      {editLead && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && setEditLead(null)}>
          <div className="card" style={{ maxWidth: 480, width: "100%", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Edit lead {editLead.lead_no}</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setEditLead(null)}>×</button>
            </div>
            <form onSubmit={handleUpdateLead} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {error && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{error}</p>}
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Source</label>
                <select className="filter-select" style={{ width: "100%" }} value={editForm.source} onChange={e => setEditForm(f => ({ ...f, source: e.target.value }))}>
                  {LEAD_SOURCES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Full name *</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={editForm.full_name} onChange={e => setEditForm(f => ({ ...f, full_name: e.target.value }))} required />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Email</label>
                <input type="email" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Phone</label>
                <input type="tel" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Company</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={editForm.company} onChange={e => setEditForm(f => ({ ...f, company: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Status</label>
                <select className="filter-select" style={{ width: "100%" }} value={editForm.status} onChange={e => setEditForm(f => ({ ...f, status: e.target.value }))}>
                  {LEAD_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Notes</label>
                <textarea className="search-input" style={{ width: "100%", boxSizing: "border-box", minHeight: 60 }} value={editForm.notes} onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))} />
              </div>
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setEditLead(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving…" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Lead Modal */}
      {formOpen && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && setFormOpen(false)}>
          <div className="card" style={{ maxWidth: 480, width: "100%", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Add lead</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setFormOpen(false)}>×</button>
            </div>
            <form onSubmit={handleCreateLead} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {error && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{error}</p>}
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Source *</label>
                <select className="filter-select" style={{ width: "100%" }} value={form.source} onChange={e => setForm(f => ({ ...f, source: e.target.value }))}>
                  {LEAD_SOURCES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Full name *</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} required />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Email</label>
                <input type="email" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Phone</label>
                <input type="tel" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Company</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.company} onChange={e => setForm(f => ({ ...f, company: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Notes</label>
                <textarea className="search-input" style={{ width: "100%", boxSizing: "border-box", minHeight: 60 }} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
              </div>
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setFormOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Adding…" : "Add lead"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert to Customer Modal */}
      {convertLead && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && setConvertLead(null)}>
          <div className="card" style={{ maxWidth: 520, width: "100%", maxHeight: "90vh", overflow: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Convert to Customer {convertLead.lead_no}</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setConvertLead(null)} aria-label="Close">×</button>
            </div>
            <form onSubmit={handleConvertToCustomer} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {error && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{error}</p>}
              <p style={{ fontSize: "0.9rem", color: "var(--muted-foreground)", margin: 0 }}>
                Review the details below, then submit to register this lead as a customer and remove them from the lead list.
              </p>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Full name *</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={convertForm.full_name} onChange={e => setConvertForm(f => ({ ...f, full_name: e.target.value }))} required />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Gender</label>
                  <select className="filter-select" style={{ width: "100%" }} value={convertForm.gender} onChange={e => setConvertForm(f => ({ ...f, gender: e.target.value }))}>
                    <option value="">Select</option><option value="Male">Male</option><option value="Female">Female</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>City</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={convertForm.city} onChange={e => setConvertForm(f => ({ ...f, city: e.target.value }))} />
                </div>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Email</label>
                <input type="email" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={convertForm.email} onChange={e => setConvertForm(f => ({ ...f, email: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Phone</label>
                <input type="tel" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={convertForm.phone} onChange={e => setConvertForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Address</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={convertForm.address} onChange={e => setConvertForm(f => ({ ...f, address: e.target.value }))} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Region</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={convertForm.region} onChange={e => setConvertForm(f => ({ ...f, region: e.target.value }))} />
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Occupation</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={convertForm.occupation} onChange={e => setConvertForm(f => ({ ...f, occupation: e.target.value }))} />
                </div>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Notes</label>
                <textarea className="search-input" style={{ width: "100%", boxSizing: "border-box", minHeight: 60 }} value={convertForm.notes} onChange={e => setConvertForm(f => ({ ...f, notes: e.target.value }))} />
              </div>
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setConvertLead(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Converting…" : "Register as Customer"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}