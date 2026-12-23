import React, { useMemo, useState } from "react";
import "./payments.css";

const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
const dateOf = (v) => (v ? String(v).slice(0, 10) : "");
const withKeys = (rows, prefix) => rows.map((r, i) => ({ ...r, key: prefix + (r.orderId ?? r.id ?? r.sellerId ?? i) }));

function filterRows(rows, { q, from, to, status, statusField, payStatus, payField }) {
  const needle = q.trim().toLowerCase();
  return rows.filter((row) => {
    const d = dateOf(row.date);
    if (needle && !Object.values(row).join(" ").toLowerCase().includes(needle)) return false;
    if (from && d < from) return false;
    if (to && d > to) return false;
    if (status && row[statusField] !== status) return false;
    if (payStatus && row[payField] !== payStatus) return false;
    return true;
  });
}

function Table({ columns, rows, onRow, empty }) {
  if (!rows.length) return <p className="payments-empty">{empty}</p>;
  return (
    <div className="payments-scroll">
      <table className="r3-table">
        <thead><tr>{columns.map((c) => <th key={c.label}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="payments-clickable" onClick={() => onRow(row)}>
              {columns.map((c) => <td key={c.label}>{c.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const productColumns = [
  { label: "Order ID", render: (r) => r.orderId },
  { label: "Transaction ID", render: (r) => r.providerPayment || "—" },
  { label: "Customer", render: (r) => <>{r.customer}<br /><small>{r.customerEmail}</small></> },
  { label: "Product", render: (r) => r.product },
  { label: "Seller", render: (r) => r.seller },
  { label: "Amount", render: (r) => inr(r.gross) },
  { label: "Commission", render: (r) => inr(r.commission) },
  { label: "Seller payable", render: (r) => inr(r.payable) },
  { label: "Payment date", render: (r) => dateOf(r.date) },
  { label: "Method", render: (r) => `${r.paymentMethod} · ${r.paymentMode}` },
  { label: "Payment status", render: (r) => r.paymentStatus },
  { label: "Payout status", render: (r) => r.payoutStatus },
  { label: "Cleared on", render: (r) => (r.clearedAt ? String(r.clearedAt).slice(0, 16).replace("T", " ") + " UTC" : "—") },
  { label: "Settlement", render: (r) => r.settlementMethod || "—" },
];

const SETTLEMENT_METHODS = ["Bank transfer", "UPI", "Cheque", "Cash", "Other"];
const HIDDEN_FIELDS = new Set(["key", "payoutId", "sellerId", "providerOrder", "providerPayment"]);
const FIELD_LABELS = {
  seller: "Seller", gross: "Gross sales", commission: "Commission", payable: "Seller payable",
  pending: "Pending", completed: "Completed", failed: "Failed", onHold: "On hold",
  orderId: "Order ID", transactionId: "Transaction ID", customer: "Customer", customerEmail: "Customer email",
  product: "Product", price: "Price", qty: "Quantity", discount: "Discount", amount: "Amount",
  paymentMethod: "Payment method", paymentMode: "Mode", paymentStatus: "Payment status",
  payoutStatus: "Payout status", subscriptionStatus: "Subscription status", date: "Date",
  clearedAt: "Cleared on", reference: "Reference", settlementMethod: "Settlement method",
  plan: "Plan", start: "Start date", expires: "Expiry date", failureReason: "Reason", id: "ID",
};
const MONEY_FIELDS = new Set(["gross", "commission", "payable", "pending", "completed", "failed", "onHold", "discount", "price", "amount"]);
const DATE_FIELDS = new Set(["clearedAt", "date", "start", "expires"]);
function fieldValue(key, value) {
  if (MONEY_FIELDS.has(key)) return inr(value);
  if (DATE_FIELDS.has(key)) return String(value).slice(0, 16).replace("T", " ") + " UTC";
  return String(value);
}

const attemptColumns = [
  { label: "Razorpay order", render: (r) => r.providerOrder },
  { label: "Customer", render: (r) => <>{r.customer}<br /><small>{r.customerEmail}</small></> },
  { label: "Amount", render: (r) => inr(r.amount) },
  { label: "Status", render: (r) => r.status },
  { label: "Reason", render: (r) => r.failureReason || "—" },
  { label: "Date", render: (r) => dateOf(r.date) },
];

const subscriptionColumns = [
  { label: "Subscription ID", render: (r) => r.id },
  { label: "Transaction ID", render: (r) => r.providerPayment || "—" },
  { label: "Customer", render: (r) => <>{r.customer}<br /><small>{r.customerEmail}</small></> },
  { label: "Plan", render: (r) => r.plan },
  { label: "Amount", render: (r) => inr(r.amount) },
  { label: "Payment date", render: (r) => dateOf(r.paidAt || r.date) },
  { label: "Start date", render: (r) => dateOf(r.start) || "—" },
  { label: "Expiry date", render: (r) => dateOf(r.expires) || "—" },
  { label: "Payment status", render: (r) => r.paymentStatus },
  { label: "Subscription status", render: (r) => r.subscriptionStatus },
  { label: "Mode", render: (r) => r.paymentMode },
];

const payoutColumns = [
  { label: "Seller", render: (r) => r.seller },
  { label: "Gross sales", render: (r) => inr(r.gross) },
  { label: "Commission", render: (r) => inr(r.commission) },
  { label: "Total payable", render: (r) => inr(r.payable) },
  { label: "Pending", render: (r) => inr(r.pending) },
  { label: "Processing", render: (r) => inr(r.processing) },
  { label: "Completed", render: (r) => inr(r.completed) },
  { label: "Failed", render: (r) => inr(r.failed) },
  { label: "On hold", render: (r) => inr(r.onHold) },
];

function PayoutActions({ row, app, onDone }) {
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState(SETTLEMENT_METHODS[0]);
  const [busy, setBusy] = useState(false);
  if (!row.payoutId || row.payoutStatus === "Completed" || !(Number(row.payable) > 0)) return null;
  const run = async (url, payload, message) => {
    setBusy(true);
    try {
      await app.act(url, payload, message);
      onDone();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="payout-actions">
      <h4>Seller payout</h4>
      <p>Amount to transfer: {inr(row.payable)}. Mark it completed only after the bank transfer succeeds.</p>
      {row.payoutStatus === "Pending" && (
        <button className="outline" disabled={busy} onClick={() => run("payout-processing", { id: row.payoutId }, "Payout marked processing")}>Mark processing</button>
      )}
      <label>Settlement method
        <select value={method} onChange={(e) => setMethod(e.target.value)}>
          {SETTLEMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>
      <label>Transfer reference
        <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} placeholder="UTR, UPI ID or receipt number" />
      </label>
      <button className="primary" disabled={busy || !reference.trim()} onClick={() => run("payout-complete", { id: row.payoutId, reference: reference.trim(), method }, "Payout completed and seller notified")}>Mark completed and notify seller</button>
    </div>
  );
}

export default function PaymentsManager({ app }) {
  const data = app.payments || { productLines: [], productAttempts: [], subscriptions: [], sellers: [], stats: {} };
  const stats = data.stats || {};
  const [tab, setTab] = useState("product");
  const blank = { q: "", from: "", to: "", status: "", payStatus: "" };
  const [filters, setFilters] = useState(blank);
  const [detail, setDetail] = useState(null);
  const update = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));
  const switchTab = (next) => { setTab(next); setFilters(blank); setDetail(null); };

  const productRows = useMemo(() => withKeys(filterRows(data.productLines, { ...filters, statusField: "payoutStatus" }), "line-"), [data, filters]);
  const attemptRows = useMemo(() => withKeys(filterRows(data.productAttempts, { ...filters, status: "" }, ), "attempt-"), [data, filters]);
  const subscriptionRows = useMemo(() => withKeys(filterRows(data.subscriptions, { ...filters, statusField: "subscriptionStatus", payField: "paymentStatus" }), "sub-"), [data, filters]);
  const sellerRows = useMemo(() => withKeys(data.sellers.filter((s) => !filters.q || Object.values(s).join(" ").toLowerCase().includes(filters.q.toLowerCase())), "seller-"), [data, filters.q]);

  const cards = tab === "product"
    ? [["Total product sales", inr(stats.productSales)], ["Successful payments", stats.productPaymentsSuccessful], ["Failed payments", stats.productPaymentsFailed], ["Pending payments", stats.productPaymentsPending], ["Seller payable", inr(stats.sellerPayable)], ["Platform commission", inr(stats.platformCommission)], ["Completed payouts", inr(stats.completedPayouts)], ["Pending payouts", inr(stats.pendingPayouts)]]
    : tab === "subscription"
      ? [["Subscription revenue", inr(stats.subscriptionRevenue)], ["Active subscriptions", stats.activeSubscriptions], ["Expired subscriptions", stats.expiredSubscriptions], ["Failed payments", stats.failedSubscriptions], ["Pending payments", stats.pendingSubscriptions]]
      : [];

  return (
    <section className="payments-manager">
      <div className="payments-tabs" role="tablist">
        {[["product", "Product payments"], ["subscription", "Subscription payments"], ["payouts", "Seller payouts"]].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "primary" : "outline"} onClick={() => switchTab(id)}>{label}</button>
        ))}
      </div>

      {cards.length > 0 && (
        <div className="payments-cards">
          {cards.map(([label, value]) => <article key={label}><small>{label}</small><strong>{value}</strong></article>)}
        </div>
      )}

      {tab !== "payouts" && (
        <div className="payments-filters">
          <label>Search<input value={filters.q} onChange={update("q")} placeholder="Order, transaction, name, email" /></label>
          <label>From<input type="date" value={filters.from} onChange={update("from")} /></label>
          <label>To<input type="date" value={filters.to} onChange={update("to")} /></label>
          {tab === "product" && (
            <label>Payout status
              <select value={filters.status} onChange={update("status")}>
                <option value="">All</option>
                {["Pending", "Processing", "Completed", "Failed", "On Hold"].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          )}
          {tab === "subscription" && (
            <>
              <label>Subscription status
                <select value={filters.status} onChange={update("status")}>
                  <option value="">All</option>
                  {["Active", "Pending", "Expired", "Cancelled", "Failed"].map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label>Payment status
                <select value={filters.payStatus} onChange={update("payStatus")}>
                  <option value="">All</option>
                  {["Paid", "Created", "Failed", "Cancelled"].map((s) => <option key={s} value={s}>{s === "Created" ? "Pending" : s}</option>)}
                </select>
              </label>
            </>
          )}
          <button className="outline" onClick={() => setFilters(blank)}>Clear</button>
        </div>
      )}

      {tab === "product" && (
        <>
          <Table columns={productColumns} rows={productRows} onRow={setDetail} empty="No product payments match these filters." />
          <h3 className="payments-subhead">Unpaid, failed and cancelled checkouts</h3>
          <p className="payments-note">These checkouts did not create paid orders. Reserved stock is released when they close.</p>
          <Table columns={attemptColumns} rows={attemptRows} onRow={setDetail} empty="No unpaid or failed checkouts." />
        </>
      )}

      {tab === "subscription" && (
        <>
          <p className="payments-note">Totals include test and demo records. The Mode column shows which.</p>
          <Table columns={subscriptionColumns} rows={subscriptionRows} onRow={setDetail} empty="No subscription payments match these filters." />
        </>
      )}

      {tab === "payouts" && (
        <>
          <p className="payments-note">Open a product payment to move its payout to Processing, then Completed with the bank transfer reference. Completed payouts drop out of the seller's payable amount and the seller is notified with the clearing date and time.</p>
          <div className="payments-filters"><label>Search<input value={filters.q} onChange={update("q")} placeholder="Seller" /></label></div>
          <Table columns={payoutColumns} rows={sellerRows} onRow={r=>{setDetail(r);requestAnimationFrame(()=>document.querySelector(".payout-detail")?.scrollIntoView({behavior:"smooth",block:"start"}))}} empty="No seller payments yet." />
        </>
      )}

      {detail && tab === "payouts" && (
        <section className="payments-detail payout-detail" aria-label="Seller payout details">
          <div className="payments-detail-head"><h3>{detail.seller} · Seller payouts</h3><button className="outline" onClick={()=>setDetail(null)}>Close</button></div>
          <h4>Seller bank account</h4>
          <dl className="payments-detail-list">
            {[["Email",detail.sellerEmail],["Mobile",detail.sellerPhone],["Account holder",detail.holder],["Bank",detail.bankName],["Account number",detail.accountNumber],["IFSC",detail.ifsc],["Outstanding payable",inr(detail.payable)]].map(([label,value])=><React.Fragment key={label}><dt>{label}</dt><dd>{value||"Not provided"}</dd></React.Fragment>)}
          </dl>
          <h4>Order payouts</h4>
          <p>Transfer manually using the seller's bank details. Record the reference only after the transfer succeeds.</p>
          {data.productLines.filter(r=>r.sellerId===detail.sellerId).map(r=><section className="payout-order" key={r.payoutId||r.orderId}>
            <b>Order #{r.orderId} · {r.product}</b><p>{inr(r.payable)} · {r.payoutStatus}</p>
            {r.payoutStatus==="Completed"?<small>Cleared {r.clearedAt} · {r.reference}</small>:<PayoutActions row={r} app={app} onDone={()=>setDetail(null)}/>}
          </section>)}
        </section>
      )}
      {detail && tab !== "payouts" && (
        <section className="payments-detail" aria-label="Payment details">
          <div className="payments-detail-head"><h3>Payment details</h3><button className="primary" onClick={() => setDetail(null)}>Close</button></div>
          <dl className="payments-detail-list">
            {Object.entries(detail).filter(([k, v]) => !HIDDEN_FIELDS.has(k) && v !== null && v !== undefined && v !== "").map(([k, v]) => (
              <React.Fragment key={k}><dt>{FIELD_LABELS[k] || k}</dt><dd>{fieldValue(k, v)}</dd></React.Fragment>
            ))}
          </dl>
          {tab === "product" && <PayoutActions row={detail} app={app} onDone={() => setDetail(null)} />}
        </section>
      )}
    </section>
  );
}
