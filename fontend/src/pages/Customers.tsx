// Customer list and KYC with create edit and document upload
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import "@/components/AppLayout.css";
import { exportToCsv } from "@/utils/exportCsv";

const API = "http://localhost:8000";
const MAX_FILE_SIZE = 2 * 1024 * 1024;
const ALLOWED_TYPES = ".pdf,.jpeg,.jpg,.png";
const REQUEST_TIMEOUT_MS = 25000;

interface Customer {
  id: number; customer_no: string; full_name: string; gender?: string;
  email?: string; phone?: string; city?: string; region?: string;
  occupation?: string; kyc_status: string; created_at?: string;
  kyc_done?: boolean;
  cid_or_card?: string; passport_doc_path?: string; emirates_id_doc_path?: string; registered_mobile?: string;
}

const KYC_COLORS: Record<string, string> = {
  Verified: "badge-green", Pending: "badge-amber", Rejected: "badge-red",
};

// Initial values for the create or edit customer form
const emptyBasicForm = {
  full_name: "",
  gender: "",
  email: "",
  phone: "",
  address: "",
  city: "Addis Ababa",
  region: "",
  occupation: "",
  notes: "",
};

const emptyKycForm = {
  kyc_status: "Pending",
  kyc_done: false,
  cid_or_card: "",
  registered_mobile: "",
  passport_file: null as File | null,
  emirates_id_file: null as File | null,
};

// Customer list with create edit KYC and export
export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [kycFilter, setKycFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null);
  const [kycCustomer, setKycCustomer] = useState<Customer | null>(null);
  const [viewKycCustomer, setViewKycCustomer] = useState<Customer | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState("");
  const [form, setForm] = useState(emptyBasicForm);
  const [kycForm, setKycForm] = useState(emptyKycForm);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      fetch(`${API}/api/customers/?limit=500`)
        .then(async (r) => {
          const data = await r.json();
          if (!r.ok) throw new Error(typeof data?.detail === "string" ? data.detail : "Failed to load customers");
          return Array.isArray(data) ? data : [];
        }),
      fetch(`${API}/api/customers/stats/summary`)
        .then(async (r) => {
          const data = await r.json();
          return r.ok ? data : {};
        }),
    ]).then(([c, s]) => { setCustomers(c); setStats(s || {}); }).catch(() => setCustomers([])).finally(() => setLoading(false));
  };

  useEffect(() => { loadData(); }, []);

  async function uploadDocument(file: File): Promise<string> {
    if (file.size > MAX_FILE_SIZE) throw new Error("File size must not exceed 2 MB");
    const fd = new FormData();
    fd.append("file", file);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
    const r = await fetch(`${API}/api/customers/upload-document`, { method: "POST", body: fd, signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) {
      const err = await r.json().catch(() => ({ detail: r.statusText }));
      throw new Error(err.detail || "Upload failed");
    }
    const data = await r.json();
    return data.path;
  }

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setCreateError("");
    if (!form.full_name.trim()) { setCreateError("Full name is required."); return; }
    setSubmitting(true);
    try {
      const body = {
        full_name: form.full_name.trim(),
        gender: form.gender || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
        city: form.city.trim() || "Addis Ababa",
        region: form.region.trim() || undefined,
        occupation: form.occupation.trim() || undefined,
        notes: form.notes.trim() || undefined,
      };
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
      const r = await fetch(`${API}/api/customers/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (!r.ok) {
        const err = await r.json().catch(() => ({ detail: "Create failed" }));
        throw new Error(err.detail || "Create failed");
      }
      setCreateOpen(false);
      setForm(emptyBasicForm);
      loadData();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(c: Customer) {
    setEditCustomer(c);
    setForm({
      full_name: c.full_name,
      gender: c.gender || "",
      email: c.email || "",
      phone: c.phone || "",
      address: (c as any).address || "",
      city: c.city || "Addis Ababa",
      region: c.region || "",
      occupation: c.occupation || "",
      notes: (c as any).notes || "",
    });
    setCreateError("");
  }

  async function handleUpdateCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!editCustomer) return;
    setCreateError("");
    setSubmitting(true);
    try {
      const body = {
        full_name: form.full_name.trim(),
        gender: form.gender || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
        city: form.city.trim() || undefined,
        region: form.region.trim() || undefined,
        occupation: form.occupation.trim() || undefined,
        notes: form.notes.trim() || undefined,
      };
      const r = await fetch(`${API}/api/customers/${editCustomer.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({ detail: "Update failed" }));
        throw new Error(err.detail || "Update failed");
      }
      setEditCustomer(null);
      loadData();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  function openKyc(c: Customer) {
    setKycCustomer(c);
    setKycForm({
      kyc_status: c.kyc_status || "Pending",
      kyc_done: c.kyc_done ?? false,
      cid_or_card: c.cid_or_card || "",
      registered_mobile: c.registered_mobile || "",
      passport_file: null,
      emirates_id_file: null,
    });
    setCreateError("");
  }

  async function handleDeleteCustomer(c: Customer) {
    if (!window.confirm(`Delete customer "${c.full_name}" (${c.customer_no})? This cannot be undone.`)) return;
    try {
      const r = await fetch(`${API}/api/customers/${c.id}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Delete failed");
      loadData();
    } catch (_) {
      setCreateError("Failed to delete customer.");
    }
  }

  async function handleUpdateKyc(e: React.FormEvent) {
    e.preventDefault();
    if (!kycCustomer) return;
    setCreateError("");
    setSubmitting(true);
    try {
      let passport_doc_path: string | undefined = kycCustomer.passport_doc_path;
      let emirates_id_doc_path: string | undefined = kycCustomer.emirates_id_doc_path;
      if (kycForm.passport_file) passport_doc_path = await uploadDocument(kycForm.passport_file);
      if (kycForm.emirates_id_file) emirates_id_doc_path = await uploadDocument(kycForm.emirates_id_file);
      const body = {
        kyc_status: kycForm.kyc_status,
        kyc_done: kycForm.kyc_done,
        cid_or_card: kycForm.cid_or_card.trim() || undefined,
        registered_mobile: kycForm.registered_mobile.trim() || undefined,
        passport_doc_path: passport_doc_path || undefined,
        emirates_id_doc_path: emirates_id_doc_path || undefined,
      };
      const r = await fetch(`${API}/api/customers/${kycCustomer.id}/kyc-details`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({ detail: "Update failed" }));
        throw new Error(err.detail || "Update failed");
      }
      setKycCustomer(null);
      setKycForm(emptyKycForm);
      loadData();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = customers.filter(c => {
    const m = filter.toLowerCase();
    const matchText = !m || c.full_name.toLowerCase().includes(m) ||
      c.customer_no.toLowerCase().includes(m) || c.email?.toLowerCase().includes(m);
    const matchKyc = !kycFilter || c.kyc_status === kycFilter;
    return matchText && matchKyc;
  });

  function handleExportCsv() {
    exportToCsv(
      filtered.map(c => ({
        customer_no: c.customer_no,
        full_name: c.full_name,
        gender: c.gender ?? "",
        email: c.email ?? "",
        phone: c.phone ?? "",
        city: c.city ?? "",
        region: c.region ?? "",
        occupation: c.occupation ?? "",
        kyc_status: c.kyc_status,
        created_at: c.created_at?.slice?.(0, 10) ?? "",
      })),
      [
        { key: "customer_no", label: "Customer No" },
        { key: "full_name", label: "Full Name" },
        { key: "gender", label: "Gender" },
        { key: "email", label: "Email" },
        { key: "phone", label: "Phone" },
        { key: "city", label: "City" },
        { key: "region", label: "Region" },
        { key: "occupation", label: "Occupation" },
        { key: "kyc_status", label: "KYC Status" },
        { key: "created_at", label: "Joined" },
      ],
      "customers.csv"
    );
  }

  return (
    <AppLayout>
      <div className="page-header">
        <h1>Customer Management (CRM)</h1>
      </div>

      {stats && (
        <div className="stats-grid-4" style={{ marginBottom: "1.5rem" }}>
          {[
            { label: "Total Customers", val: stats.total, cls: "icon-blue" },
            { label: "KYC Verified", val: stats.kyc_distribution?.Verified || 0, cls: "icon-green" },
            { label: "KYC Pending", val: stats.kyc_distribution?.Pending || 0, cls: "icon-amber" },
            { label: "KYC Rejected", val: stats.kyc_distribution?.Rejected || 0, cls: "icon-red" },
          ].map(c => (
            <div key={c.label} className="mini-stat">
              <div className={`mini-stat-icon ${c.cls}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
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
          <h3 className="card-title">Customer Directory</h3>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              Create customer
            </button>
            <button type="button" className="btn btn-ghost" onClick={handleExportCsv}>
              Export to CSV
            </button>
            <div className="search-bar" style={{ margin: 0 }}>
              <input className="search-input" placeholder="Search name, ID…" value={filter} onChange={e => setFilter(e.target.value)} style={{ minWidth: 160 }} />
              <select className="filter-select" value={kycFilter} onChange={e => setKycFilter(e.target.value)}>
                <option value="">All KYC</option>
                {["Verified", "Pending", "Rejected"].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          {loading ? <p className="loading-text">Loading customers…</p> : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Customer No.</th><th>Full Name</th><th>Gender</th>
                    <th>Phone</th><th>City</th><th>Occupation</th><th>KYC</th><th>Joined</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(c => (
                    <tr
                      key={c.id}
                      style={!(c.kyc_done === true) ? { background: "rgba(251, 191, 36, 0.08)" } : undefined}
                    >
                      <td style={{ fontWeight: 600 }}>{c.customer_no}</td>
                      <td>{c.full_name}</td>
                      <td>{c.gender || "n/a"}</td>
                      <td style={{ fontSize: "0.78rem" }}>{c.phone || "n/a"}</td>
                      <td>{c.city || "n/a"}</td>
                      <td style={{ fontSize: "0.78rem" }}>{c.occupation || "n/a"}</td>
                      <td><span className={`badge ${KYC_COLORS[c.kyc_status] || "badge-gray"}`}>{c.kyc_status}</span></td>
                      <td style={{ fontSize: "0.78rem" }}>{c.created_at?.slice?.(0, 10) || "n/a"}</td>
                      <td>
                        <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem", marginRight: "0.25rem" }} onClick={() => setViewKycCustomer(c)}>View</button>
                        <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem", marginRight: "0.25rem" }} onClick={() => openEdit(c)}>Edit</button>
                        <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem", marginRight: "0.25rem" }} onClick={() => openKyc(c)}>KYC</button>
                        <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem", color: "var(--danger, #dc2626)" }} onClick={() => handleDeleteCustomer(c)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create customer modal – basic details only */}
      {createOpen && (
        <div className="modal-overlay" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onClick={() => !submitting && setCreateOpen(false)}>
          <div className="card" style={{ maxWidth: 520, width: "100%", maxHeight: "90vh", overflow: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Create new customer</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setCreateOpen(false)} aria-label="Close">×</button>
            </div>
            <form onSubmit={handleCreateCustomer} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {createError && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{createError}</p>}
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Full name *</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} required />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Gender</label>
                  <select className="filter-select" style={{ width: "100%" }} value={form.gender} onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}>
                    <option value="">Select</option><option value="Male">Male</option><option value="Female">Female</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>City</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} />
                </div>
              </div>
              <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Email</label>
                <input type="email" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} /></div>
              <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Phone</label>
                <input type="tel" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} /></div>
              <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Address</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Region</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.region} onChange={e => setForm(f => ({ ...f, region: e.target.value }))} /></div>
                <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Occupation</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.occupation} onChange={e => setForm(f => ({ ...f, occupation: e.target.value }))} /></div>
              </div>
              <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Notes</label>
                <textarea className="search-input" style={{ width: "100%", boxSizing: "border-box", minHeight: 60 }} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} /></div>
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setCreateOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Creating…" : "Create customer"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit customer modal – basic details only */}
      {editCustomer && (
        <div className="modal-overlay" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onClick={() => !submitting && setEditCustomer(null)}>
          <div className="card" style={{ maxWidth: 520, width: "100%", maxHeight: "90vh", overflow: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Edit customer {editCustomer.customer_no}</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setEditCustomer(null)}>×</button>
            </div>
            <form onSubmit={handleUpdateCustomer} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {createError && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{createError}</p>}
              <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Full name *</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} required /></div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Gender</label>
                  <select className="filter-select" style={{ width: "100%" }} value={form.gender} onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}>
                    <option value="">Select</option><option value="Male">Male</option><option value="Female">Female</option>
                  </select></div>
                <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>City</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.city} onChange={e => setForm(f => ({ ...f, city: e.target.value }))} /></div>
              </div>
              <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Email</label>
                <input type="email" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} /></div>
              <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Phone</label>
                <input type="tel" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} /></div>
              <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Address</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} /></div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Region</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.region} onChange={e => setForm(f => ({ ...f, region: e.target.value }))} /></div>
                <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Occupation</label>
                  <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.occupation} onChange={e => setForm(f => ({ ...f, occupation: e.target.value }))} /></div>
              </div>
              <div><label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Notes</label>
                <textarea className="search-input" style={{ width: "100%", boxSizing: "border-box", minHeight: 60 }} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} /></div>
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setEditCustomer(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving…" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View KYC documents modal */}
      {viewKycCustomer && (
        <div className="modal-overlay" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onClick={() => setViewKycCustomer(null)}>
          <div className="card" style={{ maxWidth: 900, width: "100%", maxHeight: "90vh", overflow: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">KYC documents {viewKycCustomer.full_name} ({viewKycCustomer.customer_no})</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem", fontSize: "1.25rem" }} onClick={() => setViewKycCustomer(null)} aria-label="Close">×</button>
            </div>
            <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", padding: "0.75rem", background: "var(--muted, #f3f4f6)", borderRadius: 8 }}>
                <div><strong style={{ fontSize: "0.8rem", color: "var(--muted-foreground)" }}>KYC Status</strong><div>{viewKycCustomer.kyc_status}</div></div>
                <div><strong style={{ fontSize: "0.8rem", color: "var(--muted-foreground)" }}>CID / Card</strong><div>{viewKycCustomer.cid_or_card || "n/a"}</div></div>
                <div><strong style={{ fontSize: "0.8rem", color: "var(--muted-foreground)" }}>Registered mobile</strong><div>{viewKycCustomer.registered_mobile || "n/a"}</div></div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
                <div className="card" style={{ margin: 0 }}>
                  <div className="card-header"><h4 style={{ margin: 0, fontSize: "1rem" }}>Passport / ID</h4></div>
                  <div className="card-body" style={{ minHeight: 280, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                    {viewKycCustomer.passport_doc_path ? (
                      <>
                        {/\.(pdf)$/i.test(viewKycCustomer.passport_doc_path) ? (
                          <iframe title="Passport" src={`${API}/public/${viewKycCustomer.passport_doc_path}`} style={{ width: "100%", height: 320, border: "1px solid #e5e7eb", borderRadius: 4 }} />
                        ) : (
                          <img src={`${API}/public/${viewKycCustomer.passport_doc_path}`} alt="Passport" style={{ maxWidth: "100%", maxHeight: 320, objectFit: "contain" }} />
                        )}
                        <a href={`${API}/public/${viewKycCustomer.passport_doc_path}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" style={{ marginTop: "0.5rem" }}>Open in new tab</a>
                      </>
                    ) : (
                      <p style={{ color: "var(--muted-foreground)", margin: 0 }}>No document uploaded</p>
                    )}
                  </div>
                </div>
                <div className="card" style={{ margin: 0 }}>
                  <div className="card-header"><h4 style={{ margin: 0, fontSize: "1rem" }}>Emirates ID</h4></div>
                  <div className="card-body" style={{ minHeight: 280, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                    {viewKycCustomer.emirates_id_doc_path ? (
                      <>
                        {/\.(pdf)$/i.test(viewKycCustomer.emirates_id_doc_path) ? (
                          <iframe title="Emirates ID" src={`${API}/public/${viewKycCustomer.emirates_id_doc_path}`} style={{ width: "100%", height: 320, border: "1px solid #e5e7eb", borderRadius: 4 }} />
                        ) : (
                          <img src={`${API}/public/${viewKycCustomer.emirates_id_doc_path}`} alt="Emirates ID" style={{ maxWidth: "100%", maxHeight: 320, objectFit: "contain" }} />
                        )}
                        <a href={`${API}/public/${viewKycCustomer.emirates_id_doc_path}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" style={{ marginTop: "0.5rem" }}>Open in new tab</a>
                      </>
                    ) : (
                      <p style={{ color: "var(--muted-foreground)", margin: 0 }}>No document uploaded</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KYC modal – separate from edit */}
      {kycCustomer && (
        <div className="modal-overlay" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onClick={() => !submitting && setKycCustomer(null)}>
          <div className="card" style={{ maxWidth: 520, width: "100%", maxHeight: "90vh", overflow: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">KYC {kycCustomer.full_name} ({kycCustomer.customer_no})</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setKycCustomer(null)}>×</button>
            </div>
            <form onSubmit={handleUpdateKyc} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {createError && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{createError}</p>}
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>KYC status</label>
                <select className="filter-select" style={{ width: "100%" }} value={kycForm.kyc_status} onChange={e => setKycForm(f => ({ ...f, kyc_status: e.target.value }))}>
                  <option value="Pending">Pending</option><option value="Verified">Verified</option><option value="Rejected">Rejected</option>
                </select>
              </div>
              <div>
                <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
                  <input type="checkbox" checked={kycForm.kyc_done} onChange={e => setKycForm(f => ({ ...f, kyc_done: e.target.checked }))} />
                  KYC done
                </label>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>CID Number or Credit / Debit Card Number</label>
                <input className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={kycForm.cid_or_card} onChange={e => setKycForm(f => ({ ...f, cid_or_card: e.target.value }))} placeholder="CID or card number" />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Registered mobile number</label>
                <input type="tel" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={kycForm.registered_mobile} onChange={e => setKycForm(f => ({ ...f, registered_mobile: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Passport or passport copy</label>
                <p style={{ fontSize: "0.8rem", color: "#6b7280", margin: "0 0 0.25rem 0" }}>PDF, JPEG, JPG or PNG (max 2 MB). Leave empty to keep existing.</p>
                <input type="file" accept={ALLOWED_TYPES} onChange={e => setKycForm(f => ({ ...f, passport_file: e.target.files?.[0] ?? null }))} />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Emirates ID</label>
                <p style={{ fontSize: "0.8rem", color: "#6b7280", margin: "0 0 0.25rem 0" }}>PDF, JPEG, JPG or PNG (max 2 MB). Leave empty to keep existing.</p>
                <input type="file" accept={ALLOWED_TYPES} onChange={e => setKycForm(f => ({ ...f, emirates_id_file: e.target.files?.[0] ?? null }))} />
              </div>
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setKycCustomer(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving…" : "Save KYC"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {stats && (
        <div className="two-col" style={{ marginTop: "1.25rem" }}>
          <div className="card">
            <div className="card-header"><h3 className="card-title">Gender Distribution</h3></div>
            <div className="card-body">
              <div className="h-bar-chart">
                {Object.entries(stats.gender_distribution || {}).map(([g, cnt]) => {
                  const max = Math.max(...Object.values(stats.gender_distribution || {}).map(Number), 1);
                  return (
                    <div key={g} className="h-bar-row">
                      <span className="h-bar-label">{g}</span>
                      <div className="h-bar-track"><div className="h-bar-fill" style={{ width: `${(Number(cnt) / max) * 100}%` }} /></div>
                      <span className="h-bar-value">{Number(cnt)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-header"><h3 className="card-title">KYC Status Breakdown</h3></div>
            <div className="card-body">
              <div className="h-bar-chart">
                {Object.entries(stats.kyc_distribution || {}).map(([k, cnt]) => {
                  const max = Math.max(...Object.values(stats.kyc_distribution || {}).map(Number), 1);
                  const color = k === "Verified" ? "#16a34a" : k === "Pending" ? "#d97706" : "#dc2626";
                  return (
                    <div key={k} className="h-bar-row">
                      <span className="h-bar-label">{k}</span>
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
    </AppLayout>
  );
}
