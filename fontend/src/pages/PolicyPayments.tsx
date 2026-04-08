// Policy payments by policy with due and paid dates
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import { Link } from "react-router-dom";
import "@/components/AppLayout.css";

const API = "http://localhost:8000";

interface Policy {
  id: number;
  policy_number: string;
  customer_id: number;
  start_date: string;
  end_date: string;
  premium_amount: number;
  status: string;
}

interface Payment {
  id: number;
  policy_id: number;
  customer_id: number;
  amount: number;
  payment_type: string;
  status: string;
  due_date: string;
  paid_date?: string;
}

interface PeriodRow {
  policyId: number;
  policyNumber: string;
  customerId: number;
  customerName: string;
  periodLabel: string;
  periodYm: string;
  periodDate: string;
  amount: number;
  status: "Paid" | "Overdue" | "Pending";
  paidDate?: string;
}

function toDateOnly(s: string | undefined | null): string {
  if (s == null || s === "") return "";
  const str = typeof s === "string" ? s.trim() : String(s);
  if (str.includes("T")) return str.slice(0, 10);
  return str.slice(0, 10);
}

function getPolicyMonthCount(start: string, end: string): number {
  const startStr = toDateOnly(start);
  const endStr = toDateOnly(end);
  if (!startStr || !endStr) return 12;
  const d = new Date(startStr + "T00:00:00");
  const endDate = new Date(endStr + "T00:00:00");
  if (d > endDate) return 12;
  let count = 0;
  while (d <= endDate) {
    count++;
    d.setMonth(d.getMonth() + 1);
  }
  return count < 1 ? 12 : count;
}

/**
 * Generate month keys ("YYYY-MM") from policy start to the EARLIER of:
 *  - policy end date, OR
 *  - current month
 * so we never show or demand payment for future months.
 */
function getMonthKeysUpToNow(start: string, end: string, currentYm: string): string[] {
  const keys: string[] = [];
  const startStr = toDateOnly(start);
  const endStr = toDateOnly(end);
  if (!startStr || !endStr) return keys;

  const d = new Date(startStr + "T00:00:00");
  const endPolicy = new Date(endStr + "T00:00:00");
  const [cy, cm] = currentYm.split("-").map(Number);
  // Last day of current month
  const endNow = new Date(cy, cm, 0); // day 0 of next month = last day of current month

  const ceiling = endPolicy < endNow ? endPolicy : endNow;

  while (true) {
    const ym = d.toISOString().slice(0, 7);
    // Stop if we've passed the ceiling month
    const [dy, dm] = ym.split("-").map(Number);
    const [ey, em] = ceiling.toISOString().slice(0, 7).split("-").map(Number);
    if (dy > ey || (dy === ey && dm > em)) break;
    keys.push(ym);
    d.setMonth(d.getMonth() + 1);
  }
  return keys;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatPeriodLabel(ym: string): string {
  const [y, m] = ym.split("-");
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
}

// Policy payments page with period grid and payment actions
export default function PolicyPayments() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [customers, setCustomers] = useState<{ id: number; full_name: string; customer_no: string }[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [filterPolicy, setFilterPolicy] = useState("");
  const [filterCustomer, setFilterCustomer] = useState("");

  const getCustomerName = (id: number) =>
    customers.find(c => c.id === id)?.full_name ?? `#${id}`;

  const loadData = () => {
    setLoading(true);
    setFetchError("");
    Promise.all([
      fetch(`${API}/api/policies?limit=500`).then(async r => {
        if (!r.ok) throw new Error(`Policies fetch failed (${r.status})`);
        return r.json();
      }),
      fetch(`${API}/api/customers?limit=500`).then(async r => {
        if (!r.ok) return [];
        return r.json();
      }),
      fetch(`${API}/api/finance/payments?limit=2000`).then(async r => {
        if (!r.ok) return [];
        return r.json();
      }),
    ])
      .then(([pol, c, p]) => {
        setPolicies(Array.isArray(pol) ? pol : []);
        setCustomers(Array.isArray(c) ? c : []);
        setPayments(Array.isArray(p) ? p.filter((x: Payment) => x.payment_type === "Premium") : []);
      })
      .catch(err => {
        console.error("PolicyPayments load error:", err);
        setFetchError(err.message || "Failed to load data. Is the backend running?");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadData(); }, []);

  const today = new Date().toISOString().slice(0, 10);
  const currentYm = today.slice(0, 7);
  const currentMonthLabel = formatPeriodLabel(currentYm);
  const currentMonthDueDate = currentYm + "-01";

  const rows: PeriodRow[] = [];

  for (const policy of policies) {
    // Show payment schedule for Active and Pending policies (Pending = approved but not yet active)
    if (policy.status !== "Active" && policy.status !== "Pending") continue;
    if (filterCustomer && String(policy.customer_id) !== filterCustomer) continue;
    if (filterPolicy && String(policy.id) !== filterPolicy) continue;

    const totalPremium = Number(policy.premium_amount) || 0;
    const monthCount = getPolicyMonthCount(policy.start_date, policy.end_date);
    const monthly = monthCount > 0
      ? Math.round((totalPremium / monthCount) * 100) / 100
      : totalPremium;
    const months = getMonthKeysUpToNow(policy.start_date, policy.end_date, currentYm);
    const customerName = getCustomerName(policy.customer_id);

    for (const ym of months) {
      const dueDate = ym + "-01";

      const covering = payments.find(p => {
        if (Number(p.policy_id) !== Number(policy.id)) return false;
        if (p.status !== "Completed" || p.payment_type !== "Premium") return false;
        const dueStr = toDateOnly(p.due_date);
        const paidStr = p.paid_date != null ? toDateOnly(p.paid_date) : "";
        const dueMo = dueStr.length >= 7 ? dueStr.slice(0, 7) : "";
        const paidMo = paidStr.length >= 7 ? paidStr.slice(0, 7) : "";
        return dueMo === ym || paidMo === ym;
      });

      let status: "Paid" | "Overdue" | "Pending";
      if (covering) {
        status = "Paid";
      } else if (dueDate < today) {
        status = "Overdue";
      } else {
        status = "Pending";
      }

      rows.push({
        policyId: policy.id,
        policyNumber: policy.policy_number,
        customerId: policy.customer_id,
        customerName,
        periodLabel: formatPeriodLabel(ym),
        periodYm: ym,
        periodDate: dueDate,
        amount: monthly,
        status,
        paidDate: covering?.paid_date ? toDateOnly(covering.paid_date) : undefined,
      });
    }
  }

  const moneyReceived = rows
    .filter(r => r.status === "Paid")
    .reduce((s, r) => s + r.amount, 0);

  const moneyOutstanding = rows
    .filter(r => r.status !== "Paid")
    .reduce((s, r) => s + r.amount, 0);

  const thisMonthRows = rows.filter(r => r.periodYm === currentYm);
  const thisMonthPaidCount = thisMonthRows.filter(r => r.status === "Paid").length;
  const allThisMonthPaid = thisMonthRows.length > 0 && thisMonthPaidCount === thisMonthRows.length;

  const nextDueByPolicy = new Map<number, PeriodRow>();
  for (const r of rows) {
    if (r.status === "Paid") continue;
    const existing = nextDueByPolicy.get(r.policyId);
    if (!existing || r.periodDate < existing.periodDate) {
      nextDueByPolicy.set(r.policyId, r);
    }
  }

  // ── Mark as paid ──────────────────────────────────────────────────────────
  async function markAsPaid(row: PeriodRow) {
    const key = `${row.policyId}-${row.periodYm}`;
    setMarkingId(key);
    try {
      const r = await fetch(`${API}/api/finance/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          policy_id: row.policyId,
          customer_id: row.customerId,
          amount: row.amount,
          payment_type: "Premium",
          method: "Bank Transfer",
          status: "Completed",
          due_date: row.periodDate,
          paid_date: today,
        }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        console.error("Mark as paid failed:", err);
      } else {
        loadData();
      }
    } catch (err) {
      console.error("Mark as paid error:", err);
    } finally {
      setMarkingId(null);
    }
  }

  const isPaying = (row: PeriodRow) => markingId === `${row.policyId}-${row.periodYm}`;

  return (
    <AppLayout>
      <div className="page-header">
        <nav style={{ marginBottom: "0.5rem", fontSize: "0.85rem" }}>
          <Link to="/dashboard" style={{ color: "var(--muted-foreground)", textDecoration: "none" }}>Dashboard</Link>
          <span style={{ color: "var(--muted-foreground)", margin: "0 0.35rem" }}>/</span>
          <Link to="/finance" style={{ color: "var(--muted-foreground)", textDecoration: "none" }}>Finance</Link>
          <span style={{ color: "var(--muted-foreground)", margin: "0 0.35rem" }}>/</span>
          <span style={{ color: "var(--foreground)", fontWeight: 500 }}>Policy Payments</span>
        </nav>
        <h1>Policy Payments</h1>
      </div>

      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1.25rem" }}>
        <Link to="/finance" className="btn btn-ghost" style={{ padding: "0.35rem 0.75rem", fontSize: "0.85rem" }}>← Finance</Link>
        <Link to="/policies" className="btn btn-outline" style={{ padding: "0.35rem 0.75rem", fontSize: "0.85rem" }}>Policies</Link>
      </div>

      {fetchError && (
        <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 8, padding: "0.75rem 1rem", marginBottom: "1rem", color: "#dc2626", fontSize: "0.9rem" }}>
          ⚠ {fetchError}
          <button type="button" className="btn btn-ghost" style={{ marginLeft: "1rem", padding: "0.2rem 0.6rem", fontSize: "0.8rem" }} onClick={loadData}>Retry</button>
        </div>
      )}



      {/* ── Premium Schedule Table ── */}
      <div className="card">
        <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
          <h3 className="card-title">
            Premium Schedule by Policy & Period
            {!loading && (
              <span style={{ fontWeight: 400, fontSize: "0.85rem", color: "var(--muted-foreground)", marginLeft: "0.5rem" }}>
                (months up to {currentMonthLabel})
                {thisMonthRows.length > 0 && (
                  <span className={`badge ${allThisMonthPaid ? "badge-green" : "badge-amber"}`} style={{ marginLeft: "1rem", fontSize: "0.8rem" }}>
                    {currentMonthLabel}: {allThisMonthPaid ? "All paid ✓" : `${thisMonthPaidCount} of ${thisMonthRows.length} paid`}
                  </span>
                )}
              </span>
            )}
          </h3>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
            <select
              className="filter-select"
              value={filterPolicy}
              onChange={e => setFilterPolicy(e.target.value)}
              style={{ minWidth: 160 }}
            >
              <option value="">All policies</option>
              {policies.filter(p => p.status === "Active" || p.status === "Pending").map(p => (
                <option key={p.id} value={p.id}>{p.policy_number}</option>
              ))}
            </select>
            <select
              className="filter-select"
              value={filterCustomer}
              onChange={e => setFilterCustomer(e.target.value)}
              style={{ minWidth: 180 }}
            >
              <option value="">All customers</option>
              {customers.map(c => (
                <option key={c.id} value={c.id}>{c.customer_no} {c.full_name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          {loading ? (
            <p className="loading-text">Loading…</p>
          ) : rows.length === 0 ? (
            <p style={{ padding: "1rem 1.25rem", margin: 0, color: "var(--muted-foreground)" }}>
              No active/pending policies found. Activate a policy to see its payment schedule here.
            </p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Policy</th>
                    <th>Period</th>
                    <th>Due date</th>
                    <th>Amount (ETB)</th>
                    <th>Status</th>
                    <th>Paid date</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .sort((a, b) => {
                      if (b.periodYm !== a.periodYm) {
                        return b.periodYm.localeCompare(a.periodYm);
                      }
                      return a.customerName.localeCompare(b.customerName);
                    })
                    .map((r, i) => (
                      <tr
                        key={`${r.policyId}-${r.periodYm}-${i}`}
                        style={r.status === "Overdue" ? { background: "rgba(220,38,38,0.04)" } : undefined}
                      >
                        <td>
                          <Link to={`/customers?customer_id=${r.customerId}`} style={{ color: "var(--primary)" }}>
                            {r.customerName}
                          </Link>
                        </td>
                        <td>
                          <Link to={`/policies?highlight=${r.policyId}`} style={{ color: "var(--primary)" }}>
                            {r.policyNumber}
                          </Link>
                        </td>
                        <td>
                          {r.periodYm === currentYm ? (
                            <strong>{r.periodLabel}</strong>
                          ) : (
                            r.periodLabel
                          )}
                        </td>
                        <td style={{ fontSize: "0.78rem" }}>{r.periodDate}</td>
                        <td>{r.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                        <td>
                          <span className={`badge ${r.status === "Paid" ? "badge-green"
                            : r.status === "Overdue" ? "badge-red"
                              : "badge-amber"
                            }`}>
                            {r.status === "Paid" ? "Paid"
                              : r.status === "Overdue" ? "Overdue"
                                : "Not paid"}
                          </span>
                        </td>
                        <td style={{ fontSize: "0.78rem" }}>{r.paidDate ?? "n/a"}</td>
                        <td>
                          {r.status !== "Paid" && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ padding: "0.25rem 0.5rem", fontSize: "0.8rem" }}
                              disabled={markingId !== null}
                              onClick={() => markAsPaid(r)}
                            >
                              {isPaying(r) ? "…" : "Mark as paid"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}