// Claims list with filters documents and approval flow
import { useState, useEffect, useRef } from "react";
import AppLayout from "@/components/AppLayout";
import { Link, useSearchParams } from "react-router-dom";
import { IconLink, IconButton, IconEye, IconDocument, IconUser, IconBank, IconPencil, IconTrash } from "@/components/ActionIcons";
import "@/components/AppLayout.css";
import { exportToCsv } from "@/utils/exportCsv";

const API = "http://localhost:8000";

interface ClaimDocument {
  type: string;
  path: string;
  name: string;
}

interface Claim {
  id: number; claim_number: string; policy_id: number; customer_id: number;
  claim_type: string; status: string; incident_date: string; reported_date?: string;
  description: string; claimed_amount: number; approved_amount?: number;
  settled_amount?: number; fraud_flag: boolean; fraud_score: number; severity?: string;
  documents?: ClaimDocument[];
  approval_signature?: string | null;
  approved_at?: string | null;
}

// Display labels for each document type in forms and tables
const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  claim_form: "Claim form (signed)",
  police_report: "Police report",
  medical_reports: "Medical reports and bills",
  repair_estimates: "Repair estimates or invoices",
  photos_or_videos: "Photos or videos of damage",
  id_and_bank_details: "ID and bank details",
  other: "Other",
};

// Canvas component for capturing approval signature
function SignaturePad({ onSave, savedDataUrl }: { onSave: (dataUrl: string) => void; savedDataUrl: string | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawing, setDrawing] = useState(false);

  const getCtx = () => canvasRef.current?.getContext("2d");
  const getPos = (e: React.MouseEvent<HTMLCanvasElement>) => ({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });

  const start = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setDrawing(true);
    const ctx = getCtx();
    const { x, y } = getPos(e);
    ctx?.beginPath();
    ctx?.moveTo(x, y);
  };
  const move = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const ctx = getCtx();
    const { x, y } = getPos(e);
    if (ctx) { ctx.lineTo(x, y); ctx.stroke(); }
  };
  const end = () => setDrawing(false);

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = getCtx();
    if (canvas && ctx) { ctx.clearRect(0, 0, canvas.width, canvas.height); onSave(""); }
  };

  const save = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onSave(canvas.toDataURL("image/png"));
  };

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
  }, []);

  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden", background: "#fff" }}>
      <canvas
        ref={canvasRef} width={400} height={160}
        onMouseDown={start} onMouseMove={move} onMouseUp={end} onMouseLeave={end}
        style={{ display: "block", cursor: "crosshair", touchAction: "none" }}
      />
      <div style={{ display: "flex", gap: "0.5rem", padding: "0.5rem" }}>
        <button type="button" className="btn btn-ghost" onClick={clear}>Clear</button>
        <button type="button" className="btn btn-primary" onClick={save}>Save signature</button>
      </div>
      {savedDataUrl && (
        <p style={{ fontSize: "0.8rem", color: "var(--muted-foreground)", margin: "0 0 0.5rem 0.5rem" }}>
          Signature saved ✓
        </p>
      )}
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  Submitted: "badge-blue", "Under Review": "badge-amber", Approved: "badge-green",
  Rejected: "badge-red", Settled: "badge-purple", Closed: "badge-gray",
};
const SEV_COLORS: Record<string, string> = {
  "Slight Injury": "badge-green", "Serious Injury": "badge-amber", "Fatal injury": "badge-red",
};
const CLAIM_TYPES = [
  "Road Traffic Accident", "Vehicle Collision", "Third Party Liability (RTA)",
  "Hit and Run", "Pedestrian Accident",
];
const SEVERITIES = ["Slight Injury", "Serious Injury", "Fatal injury"];
const CLAIM_STATUSES = ["Submitted", "Under Review", "Approved", "Rejected"];
const CLAIM_STATUSES_ALL = ["Submitted", "Under Review", "Approved", "Rejected", "Settled", "Closed"];

const CLAIM_ROW_BG: Record<string, string> = {
  Submitted: "rgba(251, 191, 36, 0.08)",
  "Under Review": "rgba(59, 130, 246, 0.08)",
  Approved: "rgba(34, 197, 94, 0.08)",
  Rejected: "rgba(239, 68, 68, 0.06)",
  Settled: "rgba(34, 197, 94, 0.06)",
  Closed: "rgba(0, 0, 0, 0.03)",
};

const emptyForm = {
  policy_id: "", customer_id: "", claim_type: "Road Traffic Accident",
  incident_date: "", description: "", claimed_amount: "", severity: "",
};

// Claims list with create edit documents and approval
export default function Claims() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlPolicyId = searchParams.get("policy_id");
  const urlCustomerId = searchParams.get("customer_id");

  const [claims, setClaims] = useState<Claim[]>([]);
  const [policies, setPolicies] = useState<{ id: number; policy_number: string }[]>([]);
  const [customers, setCustomers] = useState<{ id: number; full_name: string; customer_no: string }[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fraudOnly, setFraudOnly] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createStep, setCreateStep] = useState<1 | 2>(1);
  const [createdClaimId, setCreatedClaimId] = useState<number | null>(null);
  const [docUploads, setDocUploads] = useState<{ type: string; file: File }[]>([]);

  const [editClaim, setEditClaim] = useState<Claim | null>(null);
  const [approveClaim, setApproveClaim] = useState<Claim | null>(null);
  const [approveAmount, setApproveAmount] = useState("");
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [viewClaim, setViewClaim] = useState<Claim | null>(null);
  const [viewDocType, setViewDocType] = useState("claim_form");
  const [viewDocFile, setViewDocFile] = useState<File | null>(null);
  const [viewUploading, setViewUploading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState(emptyForm);

  const getPolicyNumber = (id: number) => policies.find(p => p.id === id)?.policy_number ?? `#${id}`;
  const getCustomerName = (id: number) => customers.find(c => c.id === id)?.full_name ?? `#${id}`;

  const loadData = () => {
    setLoading(true);
    setLoadError("");
    Promise.all([
      fetch(`${API}/api/claims?limit=500`).then(async r => {
        if (!r.ok) throw new Error(`Claims fetch failed (${r.status}): ${await r.text().catch(() => r.statusText)}`);
        const data = await r.json();
        return Array.isArray(data) ? data : [];
      }),
      fetch(`${API}/api/claims/stats/summary`).then(r => r.ok ? r.json() : {}).catch(() => ({})),
      fetch(`${API}/api/policies?limit=500`).then(r => r.ok ? r.json() : []).catch(() => []),
      fetch(`${API}/api/customers?limit=500`).then(r => r.ok ? r.json() : []).catch(() => []),
    ])
      .then(([c, s, p, cust]) => {
        setClaims(Array.isArray(c) ? c : []);
        setStats(s && typeof s === "object" ? s : {});
        setPolicies(Array.isArray(p) ? p : []);
        setCustomers(Array.isArray(cust) ? cust : []);
      })
      .catch(err => {
        console.error("Claims load error:", err);
        setLoadError(err.message || "Failed to load data. Check that the backend is running.");
        setClaims([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadData(); }, []);

  const hasOpenedFromUrl = useRef(false);
  useEffect(() => {
    if (urlPolicyId && urlCustomerId && !hasOpenedFromUrl.current) {
      hasOpenedFromUrl.current = true;
      setForm(prev => ({ ...prev, policy_id: urlPolicyId, customer_id: urlCustomerId }));
      setCreateOpen(true);
      setError("");
    }
  }, [urlPolicyId, urlCustomerId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.policy_id || !form.customer_id || !form.incident_date || !form.description || !form.claimed_amount) {
      setError("Policy, customer, incident date, description and claimed amount are required.");
      return;
    }
    const amount = parseFloat(form.claimed_amount);
    if (Number.isNaN(amount) || amount <= 0) {
      setError("Claimed amount must be a positive number.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API}/api/claims`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          policy_id: Number(form.policy_id),
          customer_id: Number(form.customer_id),
          claim_type: form.claim_type,
          incident_date: form.incident_date,
          description: form.description.trim(),
          claimed_amount: amount,
          severity: form.severity || undefined,
        }),
      });
      if (!r.ok) {
        const errData = await r.json().catch(() => ({}));
        const msg = typeof errData?.detail === "string" ? errData.detail
          : Array.isArray(errData?.detail) ? "Invalid data. Check all fields." : "Create failed.";
        throw new Error(msg);
      }
      const claim = await r.json();
      setCreatedClaimId(claim.id);
      setCreateStep(2);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function uploadClaimDocument(claimId: number, documentType: string, file: File) {
    const fd = new FormData();
    fd.append("document_type", documentType);
    fd.append("file", file);
    const r = await fetch(`${API}/api/claims/${claimId}/documents`, { method: "POST", body: fd });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      throw new Error(d.detail || "Upload failed");
    }
  }

  async function handleUploadAllDocs() {
    if (!createdClaimId || docUploads.length === 0) return;
    setError("");
    setSubmitting(true);
    try {
      for (const { type, file } of docUploads) {
        await uploadClaimDocument(createdClaimId, type, file);
      }
      setDocUploads([]);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  }

  function closeCreateModal() {
    setCreateOpen(false);
    setCreateStep(1);
    setCreatedClaimId(null);
    setDocUploads([]);
    setForm(emptyForm);
    setError("");
    loadData();
  }

  async function handleStatusChange(c: Claim, newStatus: string) {
    if (newStatus === c.status) return;
    if (newStatus === "Approved") {
      setApproveClaim(c);
      setApproveAmount(String(c.approved_amount ?? c.claimed_amount ?? ""));
      setSignatureDataUrl(null);
      setError("");
      return;
    }
    try {
      const r = await fetch(`${API}/api/claims/${c.id}/status?status=${encodeURIComponent(newStatus)}`, { method: "PUT" });
      if (!r.ok) throw new Error("Failed to update status");
      loadData();
    } catch (err) {
      console.error("Status change error:", err);
    }
  }

  async function handleApproveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!approveClaim) return;
    if (!signatureDataUrl) { setError("Please provide your signature before approving."); return; }
    const amount = parseFloat(approveAmount);
    if (Number.isNaN(amount) || amount < 0) { setError("Enter a valid approved amount (ETB)."); return; }
    setError("");
    setSubmitting(true);
    try {
      const r = await fetch(`${API}/api/claims/${approveClaim.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved_amount: amount, signature: signatureDataUrl }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.detail || "Approval failed");
      }
      setApproveClaim(null);
      setSignatureDataUrl(null);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(cl: Claim) {
    setEditClaim(cl);
    setForm({
      policy_id: String(cl.policy_id),
      customer_id: String(cl.customer_id),
      claim_type: cl.claim_type,
      incident_date: String(cl.incident_date).slice(0, 10),
      description: cl.description,
      claimed_amount: String(cl.claimed_amount),
      severity: cl.severity || "",
    });
    setError("");
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editClaim) return;
    setError("");
    setSubmitting(true);
    try {
      const r = await fetch(`${API}/api/claims/${editClaim.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          policy_id: Number(form.policy_id),
          customer_id: Number(form.customer_id),
          claim_type: form.claim_type,
          incident_date: form.incident_date,
          description: form.description.trim(),
          claimed_amount: parseFloat(form.claimed_amount),
          severity: form.severity || undefined,
        }),
      });
      if (!r.ok) throw new Error("Update failed");
      setEditClaim(null);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(cl: Claim) {
    if (!window.confirm(`Delete claim ${cl.claim_number}?`)) return;
    try {
      const r = await fetch(`${API}/api/claims/${cl.id}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Delete failed");
      loadData();
    } catch (err) {
      console.error("Delete error:", err);
    }
  }

  const filtered = claims.filter(c => {
    const m = filter.toLowerCase();
    const matchText = !m || c.claim_number.toLowerCase().includes(m) || c.claim_type.toLowerCase().includes(m);
    const matchStatus = !statusFilter || c.status === statusFilter;
    const matchFraud = !fraudOnly || c.fraud_flag;
    const matchPolicy = !urlPolicyId || c.policy_id === Number(urlPolicyId);
    const matchCustomer = !urlCustomerId || c.customer_id === Number(urlCustomerId);
    return matchText && matchStatus && matchFraud && matchPolicy && matchCustomer;
  });

  function handleExportCsv() {
    exportToCsv(
      filtered.map(c => ({
        claim_number: c.claim_number,
        policy_id: c.policy_id,
        customer_id: c.customer_id,
        claim_type: c.claim_type,
        status: c.status,
        severity: c.severity ?? "",
        incident_date: String(c.incident_date).slice(0, 10),
        claimed_amount: c.claimed_amount,
        approved_amount: c.approved_amount ?? "",
        fraud_score: c.fraud_score,
        fraud_flag: c.fraud_flag ? "Yes" : "No",
      })),
      [
        { key: "claim_number", label: "Claim No" },
        { key: "policy_id", label: "Policy ID" },
        { key: "customer_id", label: "Customer ID" },
        { key: "claim_type", label: "Type" },
        { key: "status", label: "Status" },
        { key: "severity", label: "Severity" },
        { key: "incident_date", label: "Incident Date" },
        { key: "claimed_amount", label: "Claimed" },
        { key: "approved_amount", label: "Approved" },
        { key: "fraud_score", label: "Fraud Score" },
        { key: "fraud_flag", label: "Fraud Flag" },
      ],
      "claims.csv"
    );
  }

  const modalStyle: React.CSSProperties = {
    position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
    display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000,
  };

  const claimFormFieldsJsx = (
    <>
      {error && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{error}</p>}
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Policy *</label>
        <select className="filter-select" style={{ width: "100%" }} value={form.policy_id} onChange={e => setForm(f => ({ ...f, policy_id: e.target.value }))} required>
          <option value="">Select policy</option>
          {policies.map(p => <option key={p.id} value={p.id}>{p.policy_number}</option>)}
        </select>
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Customer *</label>
        <select className="filter-select" style={{ width: "100%" }} value={form.customer_id} onChange={e => setForm(f => ({ ...f, customer_id: e.target.value }))} required>
          <option value="">Select customer</option>
          {customers.map(cu => <option key={cu.id} value={cu.id}>{cu.customer_no} {cu.full_name}</option>)}
        </select>
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Claim type</label>
        <select className="filter-select" style={{ width: "100%" }} value={form.claim_type} onChange={e => setForm(f => ({ ...f, claim_type: e.target.value }))}>
          {CLAIM_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Incident date *</label>
        <input type="date" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.incident_date} onChange={e => setForm(f => ({ ...f, incident_date: e.target.value }))} required />
      </div>
      <div>
        <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Description *</label>
        <textarea className="search-input" style={{ width: "100%", boxSizing: "border-box", minHeight: 60 }} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} required />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Claimed amount (ETB) *</label>
          <input type="number" step="0.01" min="0" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={form.claimed_amount} onChange={e => setForm(f => ({ ...f, claimed_amount: e.target.value }))} required />
        </div>
        <div>
          <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Severity</label>
          <select className="filter-select" style={{ width: "100%" }} value={form.severity} onChange={e => setForm(f => ({ ...f, severity: e.target.value }))}>
            <option value="">Select</option>
            {SEVERITIES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>
    </>
  );

  return (
    <AppLayout>
      <div className="page-header">
        <h1>Claims Management</h1>
      </div>

      {loadError && (
        <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 8, padding: "0.75rem 1rem", marginBottom: "1rem", color: "#dc2626", fontSize: "0.9rem" }}>
          ⚠ {loadError}
          <button type="button" className="btn btn-ghost" style={{ marginLeft: "1rem", padding: "0.2rem 0.6rem", fontSize: "0.8rem" }} onClick={loadData}>Retry</button>
        </div>
      )}

      {stats && (
        <div className="stats-grid-4" style={{ marginBottom: "1.5rem" }}>
          {[
            { label: "Total Claims", val: stats.total ?? 0, cls: "icon-blue" },
            { label: "Open Claims", val: (stats.by_status?.Submitted || 0) + (stats.by_status?.["Under Review"] || 0), cls: "icon-amber" },
            { label: "Fraud Flagged", val: stats.fraud_flagged ?? 0, cls: "icon-red" },
            { label: "Total Settled", val: `ETB ${((stats.total_settled ?? 0) / 1000).toFixed(0)}K`, cls: "icon-purple" },
          ].map(c => (
            <div key={c.label} className="mini-stat">
              <div className={`mini-stat-icon ${c.cls}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                  <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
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
            Claims Register
            {!loading && <span style={{ fontWeight: 400, fontSize: "0.85rem", color: "var(--muted-foreground)", marginLeft: "0.5rem" }}>({filtered.length} of {claims.length})</span>}
          </h3>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={() => { setCreateOpen(true); setForm(emptyForm); setError(""); }}>Add claim</button>
            <button type="button" className="btn btn-ghost" onClick={handleExportCsv}>Export to CSV</button>
            <select className="filter-select" value={urlCustomerId || ""} onChange={e => { const p = new URLSearchParams(searchParams); if (e.target.value) p.set("customer_id", e.target.value); else p.delete("customer_id"); setSearchParams(p); }} style={{ minWidth: 140 }}>
              <option value="">All customers</option>
              {customers.map(cu => <option key={cu.id} value={cu.id}>{cu.customer_no} {cu.full_name}</option>)}
            </select>
            <div className="search-bar" style={{ margin: 0 }}>
              <input className="search-input" placeholder="Search claim #, type…" value={filter} onChange={e => setFilter(e.target.value)} style={{ minWidth: 140 }} />
              <select className="filter-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                {CLAIM_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem", cursor: "pointer" }}>
                <input type="checkbox" checked={fraudOnly} onChange={e => setFraudOnly(e.target.checked)} />
                Fraud Only
              </label>
            </div>
          </div>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          {loading ? (
            <p className="loading-text">Loading claims…</p>
          ) : claims.length === 0 && !loadError ? (
            <p style={{ padding: "1rem 1.25rem", margin: 0, color: "var(--muted-foreground)" }}>No claims found in the database.</p>
          ) : filtered.length === 0 ? (
            <p style={{ padding: "1rem 1.25rem", margin: 0, color: "var(--muted-foreground)" }}>No claims match the current filters.</p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Claim No.</th><th>Policy</th><th>Customer</th><th>Type</th><th>Status</th>
                    <th>Severity</th><th>Claimed (ETB)</th><th>Approved (ETB)</th>
                    <th>Fraud Score</th><th>Incident Date</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(c => (
                    <tr
                      key={c.id}
                      style={
                        c.fraud_flag
                          ? { background: "#fff5f5" }
                          : CLAIM_ROW_BG[c.status]
                            ? { background: CLAIM_ROW_BG[c.status] }
                            : undefined
                      }
                    >
                      <td style={{ fontWeight: 600 }}>{c.claim_number}</td>
                      <td style={{ fontSize: "0.78rem" }}>
                        <Link to={`/policies?customer_id=${c.customer_id}`} style={{ color: "var(--primary)" }}>
                          {getPolicyNumber(c.policy_id)}
                        </Link>
                      </td>
                      <td style={{ fontSize: "0.78rem" }}>
                        <Link to={`/customers?customer_id=${c.customer_id}`} style={{ color: "var(--primary)" }}>
                          {getCustomerName(c.customer_id)}
                        </Link>
                      </td>
                      <td>{c.claim_type}</td>
                      <td>
                        <select
                          className="filter-select"
                          style={{ minWidth: 120, padding: "0.25rem 0.5rem" }}
                          value={c.status}
                          onChange={e => handleStatusChange(c, e.target.value)}
                        >
                          {CLAIM_STATUSES_ALL.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td>
                        {c.severity
                          ? <span className={`badge ${SEV_COLORS[c.severity] || "badge-gray"}`}>{c.severity}</span>
                          : "n/a"}
                      </td>
                      <td>{c.claimed_amount?.toLocaleString()}</td>
                      <td>{c.approved_amount != null ? c.approved_amount.toLocaleString() : "n/a"}</td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                          <div style={{ width: 48, height: 6, background: "#e5e7eb", borderRadius: 3, overflow: "hidden" }}>
                            <div style={{
                              width: `${(c.fraud_score ?? 0) * 100}%`, height: "100%",
                              background: (c.fraud_score ?? 0) > 0.75 ? "#dc2626" : (c.fraud_score ?? 0) > 0.5 ? "#d97706" : "#16a34a",
                            }} />
                          </div>
                          <span style={{ fontSize: "0.75rem", color: c.fraud_flag ? "#dc2626" : "var(--muted-foreground)", fontWeight: c.fraud_flag ? 700 : 400 }}>
                            {((c.fraud_score ?? 0) * 100).toFixed(0)}%{c.fraud_flag ? " ⚠" : ""}
                          </span>
                        </div>
                      </td>
                      <td style={{ fontSize: "0.78rem" }}>{String(c.incident_date).slice(0, 10)}</td>
                      <td>
                        <IconButton onClick={() => setViewClaim(c)} title="View documents"><IconEye /></IconButton>
                        <IconLink to={`/policies?customer_id=${c.customer_id}&highlight=${c.policy_id}`} title="View policy"><IconDocument /></IconLink>
                        <IconLink to={`/customers?customer_id=${c.customer_id}`} title="View customer"><IconUser /></IconLink>
                        {(c.status === "Approved" || c.status === "Settled") && c.approved_amount != null && (
                          <IconLink
                            to={`/finance?claim_id=${c.id}&policy_id=${c.policy_id}&customer_id=${c.customer_id}&amount=${c.approved_amount}&open=add&payment_type=Claim%20Settlement`}
                            title="Record settlement"
                          >
                            <IconBank />
                          </IconLink>
                        )}
                        <IconButton onClick={() => openEdit(c)} title="Edit"><IconPencil /></IconButton>
                        <IconButton onClick={() => handleDelete(c)} title="Delete" danger><IconTrash /></IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {createOpen && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && closeCreateModal()}>
          <div className="card" style={{ maxWidth: 520, width: "100%", maxHeight: "90vh", overflow: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">
                {createStep === 1 ? "1. Claim details" : "2. Upload supporting documents"}
              </h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && closeCreateModal()}>×</button>
            </div>
            {createStep === 1 ? (
              <form onSubmit={handleCreate} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {claimFormFieldsJsx}
                <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                  <button type="button" className="btn btn-ghost" onClick={() => !submitting && closeCreateModal()}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Creating…" : "Create claim →"}</button>
                </div>
              </form>
            ) : (
              <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <p style={{ fontSize: "0.9rem", color: "var(--muted-foreground)", margin: 0 }}>
                  Upload supporting documents. At least one document is required before the claim can be approved.
                  Accepted: claim form, police report, medical reports, repair estimates, photos, ID and bank details.
                </p>
                {error && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{error}</p>}
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "flex-end" }}>
                  <div style={{ flex: "1 1 200px" }}>
                    <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Document type</label>
                    <select id="doc-type-select" className="filter-select" style={{ width: "100%" }}>
                      {Object.entries(DOCUMENT_TYPE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                  </div>
                  <div style={{ flex: "1 1 200px" }}>
                    <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>File (PDF, images, doc; max 10 MB)</label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                      style={{ width: "100%" }}
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const type = (document.getElementById("doc-type-select") as HTMLSelectElement)?.value || "other";
                        setDocUploads(prev => [...prev, { type, file }]);
                        e.target.value = "";
                      }}
                    />
                  </div>
                </div>
                {docUploads.length > 0 && (
                  <ul style={{ margin: 0, paddingLeft: "1.25rem", fontSize: "0.9rem" }}>
                    {docUploads.map((d, i) => (
                      <li key={i} style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <span>{DOCUMENT_TYPE_LABELS[d.type] || d.type}: {d.file.name}</span>
                        <button type="button" className="btn btn-ghost" style={{ padding: "0 0.3rem", fontSize: "0.8rem" }} onClick={() => setDocUploads(prev => prev.filter((_, j) => j !== i))}>✕</button>
                      </li>
                    ))}
                  </ul>
                )}
                <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", flexWrap: "wrap" }}>
                  <button type="button" className="btn btn-ghost" onClick={closeCreateModal}>Done (skip upload)</button>
                  <button type="button" className="btn btn-primary" disabled={submitting || docUploads.length === 0} onClick={handleUploadAllDocs}>
                    {submitting ? "Uploading…" : `Upload ${docUploads.length} file(s)`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Edit claim modal ── */}
      {editClaim && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && setEditClaim(null)}>
          <div className="card" style={{ maxWidth: 480, width: "100%", maxHeight: "90vh", overflow: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Edit claim {editClaim.claim_number}</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setEditClaim(null)}>×</button>
            </div>
            <form onSubmit={handleUpdate} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {claimFormFieldsJsx}
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.5rem" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setEditClaim(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving…" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Approve claim modal ── */}
      {approveClaim && (
        <div className="modal-overlay" style={modalStyle} onClick={() => !submitting && setApproveClaim(null)}>
          <div className="card" style={{ maxWidth: 480, width: "100%", maxHeight: "90vh", overflow: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Approve claim {approveClaim.claim_number}</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => !submitting && setApproveClaim(null)}>×</button>
            </div>
            <form onSubmit={handleApproveSubmit} className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {error && <p style={{ color: "var(--danger, #dc2626)", margin: 0 }}>{error}</p>}
              {(approveClaim.documents?.length ?? 0) === 0 && (
                <div style={{ background: "#fef3c7", color: "#92400e", padding: "0.75rem", borderRadius: 8 }}>
                  ⚠ This claim has no uploaded documents. Upload at least one supporting document before approving.
                </div>
              )}
              <p style={{ fontSize: "0.9rem", margin: 0 }}>
                Claimed amount: <strong>ETB {approveClaim.claimed_amount?.toLocaleString()}</strong>.
                The approved amount can be less or equal.
              </p>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Approved amount (ETB) *</label>
                <input type="number" step="0.01" min="0" className="search-input" style={{ width: "100%", boxSizing: "border-box" }} value={approveAmount} onChange={e => setApproveAmount(e.target.value)} required />
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "0.25rem", fontWeight: 600 }}>Authorising signature (required)</label>
                <SignaturePad onSave={setSignatureDataUrl} savedDataUrl={signatureDataUrl} />
              </div>
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setApproveClaim(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting || (approveClaim.documents?.length ?? 0) === 0}>
                  {submitting ? "Approving…" : "Approve claim"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── View claim / documents modal ── */}
      {viewClaim && (
        <div className="modal-overlay" style={modalStyle} onClick={() => setViewClaim(null)}>
          <div className="card" style={{ maxWidth: 640, width: "100%", maxHeight: "90vh", overflow: "auto", margin: "1rem" }} onClick={e => e.stopPropagation()}>
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="card-title">Claim {viewClaim.claim_number} Documents</h3>
              <button type="button" className="btn btn-ghost" style={{ padding: "0.25rem 0.5rem" }} onClick={() => setViewClaim(null)}>×</button>
            </div>
            <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <div>
                <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem" }}>Uploaded documents</h4>
                {(viewClaim.documents?.length ?? 0) === 0 ? (
                  <p style={{ color: "var(--muted-foreground)", margin: 0, fontSize: "0.9rem" }}>No documents uploaded yet.</p>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: "1.25rem", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                    {viewClaim.documents?.map((d, i) => (
                      <li key={i}>
                        <a
                          href={`${API}/public/${d.path}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: "0.9rem", color: "var(--primary)" }}
                        >
                          {DOCUMENT_TYPE_LABELS[d.type] || d.type}: {d.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem" }}>Add document</h4>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "flex-end" }}>
                  <select className="filter-select" value={viewDocType} onChange={e => setViewDocType(e.target.value)}>
                    {Object.entries(DOCUMENT_TYPE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={e => setViewDocFile(e.target.files?.[0] ?? null)} />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!viewDocFile || viewUploading}
                    onClick={async () => {
                      if (!viewDocFile || !viewClaim) return;
                      setViewUploading(true);
                      try {
                        await uploadClaimDocument(viewClaim.id, viewDocType, viewDocFile);
                        // Refresh the viewClaim so new doc appears immediately
                        const r = await fetch(`${API}/api/claims/${viewClaim.id}`);
                        if (r.ok) setViewClaim(await r.json());
                        setViewDocFile(null);
                        loadData();
                      } catch (err) {
                        console.error("Doc upload error:", err);
                      } finally {
                        setViewUploading(false);
                      }
                    }}
                  >
                    {viewUploading ? "Uploading…" : "Upload"}
                  </button>
                </div>
              </div>
              {viewClaim.approval_signature && (
                <div>
                  <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem" }}>Approval signature</h4>
                  <img
                    src={viewClaim.approval_signature}
                    alt="Approval signature"
                    style={{ maxWidth: "100%", height: "auto", border: "1px solid var(--border)", borderRadius: 8 }}
                  />
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setViewClaim(null)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Charts ── */}
      {stats && (
        <div className="two-col" style={{ marginTop: "1.25rem" }}>
          <div className="card">
            <div className="card-header"><h3 className="card-title">Claims by Type</h3></div>
            <div className="card-body">
              <div className="h-bar-chart">
                {Object.entries(stats.by_type || {}).map(([type, cnt]) => {
                  const max = Math.max(...Object.values(stats.by_type || {}).map(Number));
                  return (
                    <div key={type} className="h-bar-row">
                      <span className="h-bar-label">{type}</span>
                      <div className="h-bar-track"><div className="h-bar-fill" style={{ width: `${(Number(cnt) / max) * 100}%` }} /></div>
                      <span className="h-bar-value">{Number(cnt)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-header"><h3 className="card-title">Financial Summary</h3></div>
            <div className="card-body">
              {[
                { label: "Total Claimed", val: stats.total_claimed ?? 0, color: "#dc2626" },
                { label: "Total Approved", val: stats.total_approved ?? 0, color: "#d97706" },
                { label: "Total Settled", val: stats.total_settled ?? 0, color: "#7c3aed" },
              ].map(item => (
                <div key={item.label} style={{ marginBottom: "1rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.25rem" }}>
                    <span style={{ fontSize: "0.82rem", color: "var(--muted-foreground)" }}>{item.label}</span>
                    <span style={{ fontSize: "0.82rem", fontWeight: 700, color: item.color }}>
                      ETB {(item.val / 1000).toFixed(0)}K
                    </span>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{
                      width: `${Math.min(100, stats.total_claimed > 0 ? (item.val / stats.total_claimed) * 100 : 0)}%`,
                      background: item.color,
                    }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}