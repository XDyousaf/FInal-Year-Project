// Finance and billing with payment register and summary cards
import { useState, useEffect, useRef } from "react";
import AppLayout from "@/components/AppLayout";
import { Link, useSearchParams } from "react-router-dom";
import { IconLink, IconButton, IconDocument, IconUser, IconPencil, IconTrash } from "@/components/ActionIcons";
import "@/components/AppLayout.css";
import { exportToCsv } from "@/utils/exportCsv";
import "./Finance.css";

const API = "http://localhost:8000";

interface Payment {
  id: number; payment_ref: string; policy_id: number | null; customer_id: number | null;
  amount: number; payment_type: string; method: string; status: string;
  due_date: string; paid_date?: string;
}

const STATUS_COLORS: Record<string, string> = {
  Completed: "badge-green", Pending: "badge-amber", Overdue: "badge-red", Failed: "badge-red",
};
const PAYMENT_METHODS = ["Bank Transfer", "CBE Birr", "TeleBirr", "Cash", "Credit Card"];
const PAYMENT_TYPES = ["Premium", "Claim Settlement", "Commission", "Other", "Expense", "Other Income"];

const INCOME_TYPES = ["Premium", "Other Income"];
const EXPENSE_TYPES = ["Claim Settlement", "Expense"];

function getPaymentCategory(paymentType: string): "income" | "expense" | "commission" {
  if (paymentType === "Commission") return "commission";
  if (INCOME_TYPES.includes(paymentType)) return "income";
  return "expense";
}

const CATEGORY_LABELS: Record<"income" | "expense" | "commission", string> = {
  income: "Income",
  expense: "Expense",
  commission: "Commission",
};

function PaymentTypeBadge({ paymentType }: { paymentType: string }) {
  const category = getPaymentCategory(paymentType);
  const label = CATEGORY_LABELS[category];
  const isCommission = category === "commission";
  return (
    <span
      className={`payment-type-badge ${category}`}
      title={`${label}${!isCommission ? ` · ${paymentType}` : ""}`}
    >
      <span className="badge-label">{label}</span>
      {!isCommission && <span className="badge-type">· {paymentType}</span>}
    </span>
  );
}

export default function Finance() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlPolicyId = searchParams.get("policy_id");
  const urlCustomerId = searchParams.get("customer_id");
  const urlStatus = searchParams.get("status");
  const urlOpen = searchParams.get("open");
  const urlAmount = searchParams.get("amount");
  const urlPaymentType = searchParams.get("payment_type");
  const hasOpenedFromUrl = useRef(false);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [policies, setPolicies] = useState<{ id: number; policy_number: string; agent_id?: number }[]>([]);
  const [customers, setCustomers] = useState<{ id: number; full_name: string; customer_no: string }[]>([]);
  const [agents, setAgents] = useState<{ id: number; full_name: string; agent_code: string }[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editPayment, setEditPayment] = useState<Payment | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    policy_id: "", customer_id: "", amount: "", payment_type: "Premium", method: "Bank Transfer", status: "Pending", due_date: "", paid_date: "",
  });

  const getPolicyNumber = (policyId: number | null) => policyId == null ? "n/a" : (policies.find(p => p.id === policyId)?.policy_number ?? `#${policyId}`);
  const getCustomerName = (customerId: number | null) => customerId == null ? "n/a" : (customers.find(c => c.id === customerId)?.full_name ?? `#${customerId}`);
  const getAgentName = (agentId: number | null) => agentId == null ? "n/a" : (agents.find(a => a.id === agentId)?.full_name ?? `#${agentId}`);

  const customerPayments = urlCustomerId ? payments.filter(p => p.customer_id === Number(urlCustomerId)) : [];
  const customerTotals = urlCustomerId
    ? {
      paid: customerPayments.filter(p => p.status === "Completed").reduce((s, p) => s + (p.amount || 0), 0),
      pending: customerPayments.filter(p => p.status === "Pending").reduce((s, p) => s + (p.amount || 0), 0),
      overdue: customerPayments.filter(p => p.status === "Overdue").reduce((s, p) => s + (p.amount || 0), 0),
    }
    : null;

  const loadData = () => {
    setLoading(true);
    Promise.all([
      fetch(`${API}/api/finance/payments?limit=500`).then(r => r.json()),
      fetch(`${API}/api/finance/summary`).then(r => r.json()),
      fetch(`${API}/api/policies/?limit=500`).then(r => r.json()),
      fetch(`${API}/api/customers/?limit=500`).then(r => r.json()),
      fetch(`${API}/api/agents/?limit=500`).then(r => r.json()),
    ]).then(([p, s, pol, c, a]) => {
      setPayments(Array.isArray(p) ? p : []);
      setSummary(s);
      setPolicies(Array.isArray(pol) ? pol : []);
      setCustomers(Array.isArray(c) ? c : []);
      setAgents(Array.isArray(a) ? a : []);
    }).catch(() => setPayments([])).finally(() => setLoading(false));
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (urlOpen === "add" && !hasOpenedFromUrl.current && (urlPolicyId || urlCustomerId || urlAmount)) {
      hasOpenedFromUrl.current = true;
      const today = new Date().toISOString().slice(0, 10);
      setForm(prev => ({
        ...prev,
        policy_id: urlPolicyId || prev.policy_id,
        customer_id: urlCustomerId || prev.customer_id,
        amount: urlAmount || prev.amount,
        payment_type: urlPaymentType || prev.payment_type,
        status: "Pending",
        due_date: today,
        paid_date: "",
      }));
      setCreateOpen(true);
      setError("");
    }
  }, [urlOpen, urlPolicyId, urlCustomerId, urlAmount, urlPaymentType]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const needsPolicyCustomer = ["Premium", "Commission", "Claim Settlement"].includes(form.payment_type);
    if (needsPolicyCustomer && (!form.policy_id || !form.customer_id)) {
      setError("Policy and customer are required for this payment type.");
      return;
    }
    if (!form.amount || !form.due_date) {
      setError("Amount and due date are required.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch(`${API}/api/finance/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          policy_id: form.policy_id ? Number(form.policy_id) : null,
          customer_id: form.customer_id ? Number(form.customer_id) : null,
          amount: parseFloat(form.amount),
          payment_type: form.payment_type,
          method: form.method,
          status: form.status,
          due_date: form.due_date,
          paid_date: form.paid_date || undefined,
        }),
      });
      if (!r.ok) throw new Error("Create failed");
      setCreateOpen(false);
      setForm({ policy_id: "", customer_id: "", amount: "", payment_type: "Premium", method: "Bank Transfer", status: "Pending", due_date: "", paid_date: "" });
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(p: Payment) {
    setEditPayment(p);
    setForm({
      policy_id: p.policy_id != null ? String(p.policy_id) : "",
      customer_id: p.customer_id != null ? String(p.customer_id) : "",
      amount: String(p.amount),
      payment_type: p.payment_type,
      method: p.method,
      status: p.status,
      due_date: String(p.due_date).slice(0, 10),
      paid_date: p.paid_date ? String(p.paid_date).slice(0, 10) : "",
    });
    setError("");
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editPayment) return;
    setSubmitting(true);
    try {
      const r = await fetch(`${API}/api/finance/payments/${editPayment.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(form.amount),
          payment_type: form.payment_type,
          method: form.method,
          status: form.status,
          due_date: form.due_date,
          paid_date: form.paid_date || undefined,
        }),
      });
      if (!r.ok) throw new Error("Update failed");
      setEditPayment(null);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(p: Payment) {
    if (!window.confirm(`Delete payment ${p.payment_ref}?`)) return;
    try {
      const r = await fetch(`${API}/api/finance/payments/${p.id}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Delete failed");
      loadData();
    } catch (_) { }
  }

  const [payingId, setPayingId] = useState<number | null>(null);
  async function handleMarkCommissionPaid(p: Payment) {
    if (p.payment_type !== "Commission" || p.status !== "Pending") return;
    setPayingId(p.id);
    setError("");
    try {
      const today = new Date().toISOString().slice(0, 10);
      const dueDateStr = typeof p.due_date === "string" ? p.due_date.slice(0, 10) : String(p.due_date).slice(0, 10);
      const r = await fetch(`${API}/api/finance/payments/${p.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(p.amount),
          payment_type: p.payment_type,
          method: p.method,
          status: "Completed",
          due_date: dueDateStr,
          paid_date: today,
        }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err.detail || "Update failed");
      }
      setError("");
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to mark as paid");
    } finally {
      setPayingId(null);
    }
  }

  const filtered = payments.filter(p => {
    const m = filter.toLowerCase();
    const matchText = !m || p.payment_ref.toLowerCase().includes(m) || p.method.toLowerCase().includes(m);
    const matchPolicy = !urlPolicyId || (p.policy_id != null && p.policy_id === Number(urlPolicyId));
    const matchCustomer = !urlCustomerId || (p.customer_id != null && p.customer_id === Number(urlCustomerId));
    const matchStatus = !urlStatus || p.status === urlStatus;
    const matchPaymentType = !urlPaymentType || p.payment_type === urlPaymentType;
    return matchText && matchPolicy && matchCustomer && matchStatus && matchPaymentType;
  });

  function handleExportCsv() {
    exportToCsv(
      filtered.map(p => ({
        payment_ref: p.payment_ref,
        policy_id: p.policy_id,
        customer_id: p.customer_id,
        amount: p.amount,
        payment_type: p.payment_type,
        method: p.method,
        status: p.status,
        due_date: typeof p.due_date === "string" ? p.due_date.slice(0, 10) : p.due_date,
        paid_date: p.paid_date ? (typeof p.paid_date === "string" ? p.paid_date.slice(0, 10) : String(p.paid_date)) : "",
      })),
      [
        { key: "payment_ref", label: "Payment Ref" },
        { key: "policy_id", label: "Policy ID" },
        { key: "customer_id", label: "Customer ID" },
        { key: "amount", label: "Amount" },
        { key: "payment_type", label: "Type" },
        { key: "method", label: "Method" },
        { key: "status", label: "Status" },
        { key: "due_date", label: "Due Date" },
        { key: "paid_date", label: "Paid Date" },
      ],
      "payments.csv"
    );
  }

  return (
    <AppLayout>
      <div className="page-header">
        <nav className="finance-breadcrumb">
          <Link to="/dashboard" className="finance-breadcrumb-link">Dashboard</Link>
          <span className="finance-breadcrumb-sep">/</span>
          <span className="finance-breadcrumb-current">Finance & Billing</span>
        </nav>
        <h1>Finance & Billing Management</h1>
      </div>

      <div className="quick-links finance-quick-links">
        <Link to="/dashboard" className="btn btn-ghost">← Dashboard</Link>
        <Link to="/policy-payments" className="btn btn-outline">Policy Payments</Link>
        <Link to="/policies" className="btn btn-outline">Policies</Link>
        <Link to="/customers" className="btn btn-outline">Customers</Link>
        <Link to="/agents" className="btn btn-outline">Agents</Link>
        <Link to="/claims" className="btn btn-outline">Claims</Link>
      </div>

      {/* All payments for this customer (convenient shortcut from customer side) */}
      {urlCustomerId && customerTotals != null && (
        <div className="card card-border-primary">
          <div className="card-header card-header-flex">
            <h3 className="card-title card-title-small">
              All payments for <strong>{getCustomerName(Number(urlCustomerId))}</strong>
            </h3>
            <Link to={`/customers?customer_id=${urlCustomerId}`} className="btn btn-ghost btn-view-sm">View customer →</Link>
          </div>
          <div className="card-body card-customer-body">
            <div className="stats-grid-3 stats-grid-no-mb">
              <div className="mini-stat mini-stat-card">
                <span className="mini-stat-label">Paid</span>
                <span className="mini-stat-value mini-stat-value-success">ETB {customerTotals.paid.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
              </div>
              <div className="mini-stat mini-stat-card">
                <span className="mini-stat-label">Pending</span>
                <span className="mini-stat-value mini-stat-value-warning">ETB {customerTotals.pending.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
              </div>
              <div className="mini-stat mini-stat-card">
                <span className="mini-stat-label">Overdue</span>
                <span className="mini-stat-value mini-stat-value-danger">ETB {customerTotals.overdue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
              </div>
            </div>
            <p className="customer-note">
              {customerPayments.length} payment{customerPayments.length !== 1 ? "s" : ""} total. Opened from Customers → Payments for this customer.
            </p>
          </div>
        </div>
      )}

      {summary && (
        <>
          <div className="stats-grid-4 stats-mb-1">
            {(() => {
              const fmt = (n: number) => (n >= 1000 ? `ETB ${(n / 1000).toFixed(1).replace(/\.0$/, "")}K` : `ETB ${Math.round(n).toLocaleString()}`);
              const n = (key: string) => typeof summary[key] === "number" ? summary[key] as number : 0;
              return [
                { label: "Total Income", val: fmt(n("total_income")), sub: "Completed Premium + Other Income", cls: "icon-green", to: "/finance" },
                { label: "Total Expense", val: fmt(n("total_expense")), sub: "Completed Claim Settlement, Expense, Commission", cls: "icon-red", to: "/finance?payment_type=Expense" },
                { label: "Pending Payments", val: fmt(n("total_pending")), sub: "Pending/Overdue premium or other income", cls: "icon-amber", to: "/finance?status=Pending" },
                { label: "Claims Paid", val: fmt(n("total_claims_paid")), sub: "Completed Claim Settlement payments", cls: "icon-red", to: "/claims" },
              ];
            })().map(c => (
              <Link key={c.label} to={c.to} className="link-plain">
                <div className="mini-stat">
                  <div className={`mini-stat-icon ${c.cls}`}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                    </svg>
                  </div>
                  <span className="mini-stat-label">{c.label}</span>
                  <span className="mini-stat-value">{c.val}</span>
                  {"sub" in c && (c as { sub?: string }).sub && (
                    <span className="mini-stat-sub mini-stat-sub-small">{(c as { sub: string }).sub}</span>
                  )}
                </div>
              </Link>
            ))}
          </div>

          <div className="stats-grid-4 stats-mb-1">
            {(() => {
              const fmt = (n: number) => (n >= 1000 ? `ETB ${(n / 1000).toFixed(1).replace(/\.0$/, "")}K` : `ETB ${Math.round(n).toLocaleString()}`);
              const n = (key: string) => typeof summary[key] === "number" ? summary[key] as number : 0;
              return [
                { label: "Total Premium Due", val: fmt(n("total_premium_due")), sub: "Sum of premium on Active policies" },
                { label: "Commission Due", val: fmt(n("total_commission")), sub: "10% of active policy premium" },
                { label: "Loss Ratio", val: `${n("loss_ratio_pct")}%`, sub: "Claims paid ÷ Total income" },
                { label: "Collection Rate", val: `${n("collection_rate_pct")}%`, sub: "Collected ÷ (Collected + Pending)" },
              ];
            })().map(c => (
              <div key={c.label} className="mini-stat mini-stat-card">
                <span className="mini-stat-label">{c.label}</span>
                <span className="mini-stat-value">{c.val}</span>
                <span className="mini-stat-sub mini-stat-sub-small">{c.sub}</span>
              </div>
            ))}
          </div>
        </>
      )}


      <div className="card">
        <div className="card-header finance-register-header">
          <div>
            <h3 className="card-title">
              Payment Register
              {(urlStatus || urlPaymentType) && (
                <span className="finance-register-title-extra">
                  {urlStatus && ` · Status: ${urlStatus}`}
                  {urlPaymentType && ` · Type: ${urlPaymentType}`}
                </span>
              )}
            </h3>
            <p className="legend-row">
              <span className="finance-legend-item">
                <span className="legend-dot legend-dot-income" />
                Income (Premium, Other Income)
              </span>
              <span className="finance-legend-item">
                <span className="legend-dot legend-dot-expense" />
                Expense (Claim Settlement, Expense)
              </span>
              <span className="finance-legend-item">
                <span className="legend-dot legend-dot-commission" />
                Commission
              </span>
            </p>
          </div>
          <div className="finance-toolbar">
            <button type="button" className="btn btn-primary" onClick={() => { setForm(f => ({ ...f, payment_type: "Premium" })); setCreateOpen(true); setError(""); }}>Add payment</button>
            <button type="button" className="btn btn-outline" onClick={() => { setForm(f => ({ ...f, payment_type: "Expense", status: "Completed" })); setCreateOpen(true); setError(""); }}>Add expense</button>
            <button type="button" className="btn btn-outline" onClick={() => { setForm(f => ({ ...f, payment_type: "Other Income", status: "Completed" })); setCreateOpen(true); setError(""); }}>Add other income</button>
            <button type="button" className="btn btn-ghost" onClick={handleExportCsv}>Export to CSV</button>
            <select className="filter-select filter-select-w140" value={urlCustomerId || ""} onChange={e => setSearchParams(prev => { const p = new URLSearchParams(prev); if (e.target.value) p.set("customer_id", e.target.value); else p.delete("customer_id"); return p; })}>
              <option value="">All customers</option>
              {customers.map(c => <option key={c.id} value={c.id}>{c.customer_no} {c.full_name}</option>)}
            </select>
            <select className="filter-select filter-select-w140" value={urlPolicyId || ""} onChange={e => setSearchParams(prev => { const p = new URLSearchParams(prev); if (e.target.value) p.set("policy_id", e.target.value); else p.delete("policy_id"); return p; })}>
              <option value="">All policies</option>
              {policies.map(p => <option key={p.id} value={p.id}>{p.policy_number}</option>)}
            </select>
            <select className="filter-select filter-select-w120" value={urlStatus || ""} onChange={e => setSearchParams(prev => { const p = new URLSearchParams(prev); if (e.target.value) p.set("status", e.target.value); else p.delete("status"); return p; })}>
              <option value="">All statuses</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
              <option value="Overdue">Overdue</option>
              <option value="Failed">Failed</option>
            </select>
            <select className="filter-select filter-select-w140" value={urlPaymentType || ""} onChange={e => setSearchParams(prev => { const p = new URLSearchParams(prev); if (e.target.value) p.set("payment_type", e.target.value); else p.delete("payment_type"); return p; })}>
              <option value="">All types</option>
              {PAYMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <input className="search-input search-input-max220" placeholder="Search ref, method…" value={filter} onChange={e => setFilter(e.target.value)} />
          </div>
        </div>
        <div className="card-body card-body-no-pad">
          {loading ? <p className="loading-text">Loading payments…</p> : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Payment Ref</th><th>Policy</th><th>Customer / Agent</th><th>Type</th><th>Method</th>
                    <th>Amount (ETB)</th><th>Status</th><th>Due Date</th><th>Paid Date</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(p => {
                    const isCommission = p.payment_type === "Commission";
                    const policy = p.policy_id != null ? policies.find(pol => pol.id === p.policy_id) : null;
                    const agentId = policy?.agent_id;
                    return (
                      <tr key={p.id}>
                        <td className="table-cell-ref">{p.payment_ref}</td>
                        <td className="table-cell-small">{p.policy_id != null ? <Link to={`/policies?highlight=${p.policy_id}`} className="link-primary" title="View policy">{getPolicyNumber(p.policy_id)}</Link> : "n/a"}</td>
                        <td className="table-cell-small">
                          {isCommission ? (
                            agentId != null ? <Link to={`/agents?agent_id=${agentId}`} className="link-primary">{getAgentName(agentId)}</Link> : "n/a"
                          ) : (
                            p.customer_id != null ? <Link to={`/customers?customer_id=${p.customer_id}`} className="link-primary">{getCustomerName(p.customer_id)}</Link> : "n/a"
                          )}
                        </td>
                        <td><PaymentTypeBadge paymentType={p.payment_type} /></td>
                        <td>{p.method}</td>
                        <td>{p.amount?.toLocaleString()}</td>
                        <td><span className={`badge ${STATUS_COLORS[p.status] || "badge-gray"}`}>{p.status}</span></td>
                        <td className="table-cell-small">{typeof p.due_date === "string" ? p.due_date.slice(0, 10) : p.due_date}</td>
                        <td className="table-cell-small">{p.paid_date ? (typeof p.paid_date === "string" ? p.paid_date.slice(0, 10) : p.paid_date) : "n/a"}</td>
                        <td>
                          {p.policy_id != null && <IconLink to={`/policies?highlight=${p.policy_id}`} title="View policy"><IconDocument /></IconLink>}
                          {p.customer_id != null && <IconLink to={`/customers?customer_id=${p.customer_id}`} title="View customer"><IconUser /></IconLink>}
                          {p.payment_type === "Commission" && p.status === "Pending" && (
                            <button
                              type="button"
                              className="btn btn-primary btn-pay-sm"
                              onClick={() => handleMarkCommissionPaid(p)}
                              disabled={payingId !== null}
                              title="Mark commission as paid"
                            >
                              {payingId === p.id ? "…" : "Pay"}
                            </button>
                          )}
                          <IconButton onClick={() => openEdit(p)} title="Edit"><IconPencil /></IconButton>
                          <IconButton onClick={() => handleDelete(p)} title="Delete" danger><IconTrash /></IconButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {createOpen && (
        <div className="modal-overlay" onClick={() => !submitting && setCreateOpen(false)}>
          <div className="card modal-card" onClick={e => e.stopPropagation()}>
            <div className="card-header card-header-flex">
              <h3 className="card-title">Add payment</h3>
              <button type="button" className="btn btn-ghost btn-close" onClick={() => !submitting && setCreateOpen(false)}>×</button>
            </div>
            <form onSubmit={handleCreate} className="card-body card-body-flex">
              {error && <p className="form-error">{error}</p>}
              <div className="form-group"><label className="label-block">Type</label>
                <select className="filter-select select-full" value={form.payment_type} onChange={e => setForm(f => ({ ...f, payment_type: e.target.value }))}>
                  {PAYMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select></div>
              <div className="form-group"><label className="label-block">Policy {["Premium", "Commission", "Claim Settlement"].includes(form.payment_type) ? "*" : ""}</label>
                <select className="filter-select select-full" value={form.policy_id} onChange={e => setForm(f => ({ ...f, policy_id: e.target.value }))} required={["Premium", "Commission", "Claim Settlement"].includes(form.payment_type)}>
                  <option value="">Select policy (optional for Expense/Other Income)</option>
                  {policies.map(p => <option key={p.id} value={p.id}>{p.policy_number}</option>)}
                </select></div>
              <div className="form-group"><label className="label-block">Customer {["Premium", "Commission", "Claim Settlement"].includes(form.payment_type) ? "*" : ""}</label>
                <select className="filter-select select-full" value={form.customer_id} onChange={e => setForm(f => ({ ...f, customer_id: e.target.value }))} required={["Premium", "Commission", "Claim Settlement"].includes(form.payment_type)}>
                  <option value="">Select customer (optional for Expense/Other Income)</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.customer_no} {c.full_name}</option>)}
                </select></div>
              <div className="form-group"><label className="label-block">Amount (ETB) *</label>
                <input type="number" step="0.01" className="search-input input-full" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required /></div>
              <div className="form-group"><label className="label-block">Method</label>
                <select className="filter-select select-full" value={form.method} onChange={e => setForm(f => ({ ...f, method: e.target.value }))}>
                  {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                </select></div>
              <div className="form-row-2">
                <div className="form-group"><label className="label-block">Status</label>
                  <select className="filter-select select-full" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                    <option value="Pending">Pending</option><option value="Completed">Completed</option><option value="Overdue">Overdue</option><option value="Failed">Failed</option>
                  </select></div>
                <div className="form-group"><label className="label-block">Due date *</label>
                  <input type="date" className="search-input input-full" value={form.due_date} onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))} required /></div>
              </div>
              <div className="form-group"><label className="label-block">Paid date</label>
                <input type="date" className="search-input input-full" value={form.paid_date} onChange={e => setForm(f => ({ ...f, paid_date: e.target.value }))} /></div>
              <div className="form-actions">
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setCreateOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Adding…" : "Add payment"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editPayment && (
        <div className="modal-overlay" onClick={() => !submitting && setEditPayment(null)}>
          <div className="card modal-card" onClick={e => e.stopPropagation()}>
            <div className="card-header card-header-flex">
              <h3 className="card-title">Edit payment {editPayment.payment_ref}</h3>
              <button type="button" className="btn btn-ghost btn-close" onClick={() => !submitting && setEditPayment(null)}>×</button>
            </div>
            <form onSubmit={handleUpdate} className="card-body card-body-flex">
              {error && <p className="form-error">{error}</p>}
              <div className="form-group"><label className="label-block">Amount (ETB) *</label>
                <input type="number" step="0.01" className="search-input input-full" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required /></div>
              <div className="form-row-2">
                <div className="form-group"><label className="label-block">Type</label>
                  <select className="filter-select select-full" value={form.payment_type} onChange={e => setForm(f => ({ ...f, payment_type: e.target.value }))}>
                    {PAYMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select></div>
                <div className="form-group"><label className="label-block">Method</label>
                  <select className="filter-select select-full" value={form.method} onChange={e => setForm(f => ({ ...f, method: e.target.value }))}>
                    {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                  </select></div>
              </div>
              <div className="form-row-2">
                <div className="form-group"><label className="label-block">Status</label>
                  <select className="filter-select select-full" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                    <option value="Pending">Pending</option><option value="Completed">Completed</option><option value="Overdue">Overdue</option><option value="Failed">Failed</option>
                  </select></div>
                <div className="form-group"><label className="label-block">Due date *</label>
                  <input type="date" className="search-input input-full" value={form.due_date} onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))} required /></div>
              </div>
              <div className="form-group"><label className="label-block">Paid date</label>
                <input type="date" className="search-input input-full" value={form.paid_date} onChange={e => setForm(f => ({ ...f, paid_date: e.target.value }))} /></div>
              <div className="form-actions">
                <button type="button" className="btn btn-ghost" onClick={() => !submitting && setEditPayment(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving…" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
