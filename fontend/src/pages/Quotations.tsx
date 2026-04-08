// Quotation form and premium calculation by product and coverage
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import "@/components/AppLayout.css";
import "./Quotations.css";

const API = "http://localhost:8000";

const PRODUCT_TYPES = ["Motor Vehicle"];
const COVERAGE_TYPES = ["Comprehensive", "Third Party", "Third Party Fire & Theft", "Full Coverage", "Basic"];
const VEHICLE_TYPES = ["Automobile", "Motorcycle", "Bajaj", "Public (12 seats)", "Public (13-45 seats)", "Pick up upto 10Q", "Lorry (11-40Q)"];
const REGIONS = ["Addis Ababa"];

interface QuoteForm {
  customer_id: string;
  customer_name: string; customer_id_no: string; product_type: string;
  coverage_type: string; vehicle_type: string; vehicle_year: number;
  vehicle_plate: string; coverage_amount: number; region: string;
  driver_age: string; driver_experience: string;
}

const BASE_RATES: Record<string, number> = {
  "Motor Vehicle": 0.035, "Property": 0.012, "Health": 0.045, "Life": 0.025,
};
const COVERAGE_MULT: Record<string, number> = {
  "Comprehensive": 1.40, "Third Party Fire & Theft": 1.20, "Third Party": 1.0,
  "Full Coverage": 1.60, "Basic": 0.90,
};
const AGE_MULT: Record<string, number> = {
  "18-30": 1.25, "31-50": 1.0, "Over 51": 1.10, "Under 18": 1.50,
};
const EXP_MULT: Record<string, number> = {
  "Below 1yr": 1.40, "1-2yr": 1.25, "2-5yr": 1.05, "5-10yr": 0.95, "Above 10yr": 0.85, "No Licence": 2.0,
};

// Create quotation from form and accept to create policy
export default function Quotations() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [customers, setCustomers] = useState<{ id: number; full_name: string; customer_no: string }[]>([]);
  const [form, setForm] = useState<QuoteForm>({
    customer_id: "",
    customer_name: "", customer_id_no: "", product_type: "Motor Vehicle",
    coverage_type: "Comprehensive", vehicle_type: "Automobile", vehicle_year: 2018,
    vehicle_plate: "", coverage_amount: 500000, region: "Addis Ababa",
    driver_age: "31-50", driver_experience: "2-5yr",
  });
  const [quote, setQuote] = useState<any>(null);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState("");

  useEffect(() => {
    fetch(`${API}/api/customers/?limit=500`)
      .then(r => r.ok ? r.json() : [])
      .then(data => setCustomers(Array.isArray(data) ? data : []));
  }, []);

  useEffect(() => {
    const prefillName = searchParams.get("customer_name");
    const prefillCustomerId = searchParams.get("customer_id");
    if (prefillName) setForm(prev => ({ ...prev, customer_name: prefillName }));
    if (prefillCustomerId) setForm(prev => ({ ...prev, customer_id: prefillCustomerId }));
  }, [searchParams]);

  const set = (k: keyof QuoteForm, v: string | number) => setForm(prev => ({ ...prev, [k]: v }));

  const generate = () => {
    const base = form.coverage_amount * (BASE_RATES[form.product_type] || 0.035);
    const mult = (COVERAGE_MULT[form.coverage_type] || 1) *
      (AGE_MULT[form.driver_age] || 1) *
      (EXP_MULT[form.driver_experience] || 1);
    const vehicleAge = new Date().getFullYear() - form.vehicle_year;
    const ageMult = vehicleAge > 10 ? 1.2 : vehicleAge > 5 ? 1.1 : 1.0;
    const premium = Math.round(base * mult * ageMult / 100) * 100;
    setQuote({
      quote_no: `QT${Date.now().toString().slice(-6)}`,
      customer_name: form.customer_name,
      product_type: form.product_type,
      coverage_type: form.coverage_type,
      coverage_amount: form.coverage_amount,
      annual_premium: premium,
      semi_annual: Math.round(premium * 0.52 / 10) * 10,
      quarterly: Math.round(premium * 0.27 / 10) * 10,
      monthly: Math.round(premium * 0.09 / 10) * 10,
      loading_factors: {
        "Coverage Type Loading": `×${COVERAGE_MULT[form.coverage_type]?.toFixed(2)}`,
        "Driver Age Loading": `×${AGE_MULT[form.driver_age]?.toFixed(2)}`,
        "Experience Loading": `×${EXP_MULT[form.driver_experience]?.toFixed(2)}`,
        "Vehicle Age Loading": `×${ageMult.toFixed(2)}`,
      },
      valid_until: new Date(Date.now() + 30 * 86400000).toLocaleDateString(),
      risk_level: mult * ageMult > 1.4 ? "High" : mult * ageMult > 1.1 ? "Medium" : "Low",
    });
    setAcceptError("");
  };

  async function acceptAndIssuePolicy() {
    if (!quote) return;
    const customerId = form.customer_id ? Number(form.customer_id) : null;
    if (!customerId) {
      setAcceptError("Select a customer to issue the policy. Use the dropdown above or create a customer first.");
      return;
    }
    setAccepting(true);
    setAcceptError("");
    try {
      const start = new Date();
      const end = new Date();
      end.setFullYear(end.getFullYear() + 1);
      const r = await fetch(`${API}/api/policies/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: customerId,
          product_type: quote.product_type || "Motor Vehicle",
          coverage_type: quote.coverage_type,
          start_date: start.toISOString().slice(0, 10),
          end_date: end.toISOString().slice(0, 10),
          premium_amount: quote.annual_premium,
          coverage_amount: quote.coverage_amount,
          vehicle_year: form.vehicle_year,
          vehicle_plate: form.vehicle_plate || undefined,
          risk_level: quote.risk_level || "Medium",
        }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.detail || "Failed to create policy");
      }
      const policy = await r.json();
      navigate(`/policies?highlight=${policy.id}`);
    } catch (e) {
      setAcceptError(e instanceof Error ? e.message : "Failed to issue policy");
    } finally {
      setAccepting(false);
    }
  }

  return (
    <AppLayout>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1>Quotation & Underwriting</h1>
        </div>
        <Link to="/predictive-modeling" className="btn btn-primary" style={{ whiteSpace: "nowrap" }}>
          Run Risk Model
        </Link>
      </div>

      <div className="quotations-grid">
        {/* Form */}
        <div className="card">
          <div className="card-header"><h3 className="card-title">Quote Request Form</h3></div>
          <div className="card-body">
            <div className="quotations-form-grid">
              <div className="pm-field" style={{ gridColumn: "1 / -1" }}>
                <label className="pm-label">Existing customer (required for Accept &amp; Issue Policy)</label>
                <select className="pm-input app-select" value={form.customer_id} onChange={e => set("customer_id", e.target.value)}>
                  <option value="">Select customer</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.customer_no} {c.full_name}</option>)}
                </select>
              </div>
              {[
                { label: "Customer Name", k: "customer_name" as const, type: "text" },
                { label: "National ID", k: "customer_id_no" as const, type: "text" },
              ].map(f => (
                <div key={f.k} className="pm-field">
                  <label className="pm-label">{f.label}</label>
                  <input className="pm-input" type={f.type} value={form[f.k] as string} onChange={e => set(f.k, e.target.value)} />
                </div>
              ))}
              {[
                { label: "Product Type", k: "product_type" as const, opts: PRODUCT_TYPES },
                { label: "Coverage Type", k: "coverage_type" as const, opts: COVERAGE_TYPES },
                { label: "Vehicle Type", k: "vehicle_type" as const, opts: VEHICLE_TYPES },
                { label: "Region", k: "region" as const, opts: REGIONS },
                { label: "Driver Age Band", k: "driver_age" as const, opts: ["Under 18", "18-30", "31-50", "Over 51"] },
                { label: "Driving Experience", k: "driver_experience" as const, opts: ["No Licence", "Below 1yr", "1-2yr", "2-5yr", "5-10yr", "Above 10yr"] },
              ].map(f => (
                <div key={f.k} className="pm-field">
                  <label className="pm-label">{f.label}</label>
                  <select className="pm-input app-select" value={form[f.k] as string} onChange={e => set(f.k, e.target.value)}>
                    {f.opts.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
              ))}
              <div className="pm-field">
                <label className="pm-label">Coverage Amount (ETB)</label>
                <input className="pm-input" type="number" value={form.coverage_amount} onChange={e => set("coverage_amount", Number(e.target.value))} />
              </div>
              <div className="pm-field">
                <label className="pm-label">Vehicle Year</label>
                <input className="pm-input" type="number" min={1990} max={2024} value={form.vehicle_year} onChange={e => set("vehicle_year", Number(e.target.value))} />
              </div>
              <div className="pm-field">
                <label className="pm-label">Vehicle Plate</label>
                <input className="pm-input" type="text" value={form.vehicle_plate} onChange={e => set("vehicle_plate", e.target.value)} placeholder="AA-12345" />
              </div>
            </div>
            <button className="pm-submit" style={{ marginTop: "1.25rem" }} onClick={generate}>
              Generate Quote
            </button>
          </div>
        </div>

        {/* Quote result */}
        <div>
          {!quote && (
            <div className="card" style={{ textAlign: "center", padding: "2.5rem" }}>
              <p style={{ color: "var(--muted-foreground)", fontSize: "0.875rem" }}>
                Fill in the form and click <strong>Generate Quote</strong> to see the premium calculation.
              </p>
            </div>
          )}
          {quote && (
            <div className="card">
              <div className="card-header" style={{ background: "#f0f9ff", borderBottom: "1px solid #bae6fd" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 className="card-title" style={{ color: "#0284c7" }}>Quote #{quote.quote_no}</h3>
                  <span className={`badge ${quote.risk_level === "High" ? "badge-red" : quote.risk_level === "Medium" ? "badge-amber" : "badge-green"}`}>
                    {quote.risk_level} Risk
                  </span>
                </div>
              </div>
              <div className="card-body">
                <div style={{ marginBottom: "1rem" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--muted-foreground)" }}>Annual Premium</div>
                  <div style={{ fontSize: "2rem", fontWeight: 800, color: "#0284c7" }}>
                    ETB {quote.annual_premium.toLocaleString()}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--muted-foreground)" }}>Valid until: {quote.valid_until}</div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem", marginBottom: "1rem" }}>
                  {[
                    { label: "Semi-Annual", val: quote.semi_annual },
                    { label: "Quarterly", val: quote.quarterly },
                    { label: "Monthly", val: quote.monthly },
                  ].map(p => (
                    <div key={p.label} style={{ background: "var(--background)", borderRadius: 8, padding: "0.6rem", textAlign: "center" }}>
                      <div style={{ fontSize: "0.7rem", color: "var(--muted-foreground)" }}>{p.label}</div>
                      <div style={{ fontSize: "0.95rem", fontWeight: 700 }}>ETB {p.val.toLocaleString()}</div>
                    </div>
                  ))}
                </div>

                <div style={{ marginBottom: "1rem" }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, marginBottom: "0.5rem", color: "var(--muted-foreground)", textTransform: "uppercase" }}>Loading Factors</div>
                  {Object.entries(quote.loading_factors).map(([k, v]) => (
                    <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", padding: "0.3rem 0", borderBottom: "1px solid var(--border)" }}>
                      <span>{k}</span>
                      <span style={{ fontWeight: 700 }}>{v as string}</span>
                    </div>
                  ))}
                </div>

                <div style={{ fontSize: "0.78rem", color: "var(--muted-foreground)", background: "var(--background)", borderRadius: 8, padding: "0.75rem" }}>
                  Coverage Amount: <strong>ETB {quote.coverage_amount.toLocaleString()}</strong><br />
                  Product: <strong>{quote.product_type}</strong> <strong>{quote.coverage_type}</strong>
                </div>

                {acceptError && <p style={{ color: "var(--danger, #dc2626)", margin: "0.5rem 0 0", fontSize: "0.875rem" }}>{acceptError}</p>}
                <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", flexWrap: "wrap" }}>
                  <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={acceptAndIssuePolicy} disabled={accepting}>
                    {accepting ? "Creating policy…" : "Accept & Issue Policy"}
                  </button>
                  <Link to="/policies" className="btn btn-outline">View Policies</Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
