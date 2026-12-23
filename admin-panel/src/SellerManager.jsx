import React, { useMemo, useState } from "react";
import { api } from "./core";
import "./seller-management.css";

export default function SellerManager({ app, rows, actions }) {
  const [selected, setSelected] = useState(null);
  const [sort, setSort] = useState("new");
  const [page, setPage] = useState(0);
  const [photo, setPhoto] = useState("");
  const [clearPhoto, setClearPhoto] = useState(false);

  const sorted = useMemo(() => [...rows].sort((a, b) =>
    sort === "name"
      ? (a.brand || a.name).localeCompare(b.brand || b.name)
      : b.id - a.id
  ), [rows, sort]);
  const maxPage = Math.max(0, Math.ceil(sorted.length / 10) - 1);
  const currentPage = Math.min(page, maxPage);
  const selectedSeller = rows.find((seller) => seller.id === selected);

  function deleteSeller(seller) {
    const message = [
      `Permanently delete seller “${seller.brand || seller.name}” (${seller.email})?`,
      "The seller login, shop listing and seller account data will be removed.",
      "Order, payout and subscription history will be retained in Admin reports under an archived seller record.",
      "The email address will become available for registration again.",
    ].join("\n\n");
    if (!window.confirm(message)) return;
    app.act(
      "account-delete",
      { id: seller.id },
      "Seller deleted. The email address is available for registration again."
    );
  }

  return (
    <>
      <div className="r3-toolbar seller-admin-toolbar">
        <label>
          Sort by
          <select value={sort} onChange={(event) => { setSort(event.target.value); setPage(0); }}>
            <option value="new">Newest first</option>
            <option value="name">Business name</option>
          </select>
        </label>
        <small>{rows.length} matching sellers</small>
      </div>

      <div className="r3-table-wrap seller-admin-table-wrap">
        <table className="r3-table seller-admin-table">
          <thead>
            <tr>
              <th>Business</th>
              <th>Verification</th>
              <th>Subscription</th>
              <th>Payment</th>
              <th>Status</th>
              <th>Account type</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.slice(currentPage * 10, currentPage * 10 + 10).map((seller) => {
              const isTest = Number(seller.isTest) === 1;
              return (
                <tr key={seller.id}>
                  <td className="seller-admin-business">
                    <b>{seller.brand || seller.name}</b>
                    <small>{seller.name} · {seller.city}</small>
                    <small>{seller.email}</small>
                  </td>
                  <td>{seller.emailVerified || seller.phoneVerified ? "Verified" : "Not recorded"}</td>
                  <td>{seller.subscription?.plan || (seller.subscriptionRequired ? "Not active" : "Legacy")}</td>
                  <td>{seller.subscription
                    ? `${seller.subscription.paymentMode === "demo" ? "Demo " : seller.subscription.paymentMode === "test" ? "Test " : ""}Paid`
                    : seller.pendingPayment?.status || (seller.subscriptionRequired ? "Pending" : "Legacy")}</td>
                  <td><span className="r3-status" data-status={seller.status}>{seller.status}</span></td>
                  <td>
                    {isTest
                      ? <span className="seller-test-badge">TEST ACCOUNT</span>
                      : <span className="seller-live-badge">Live seller</span>}
                  </td>
                  <td className="seller-admin-actions-cell">
                    <div className="seller-admin-actions">
                      <button className="outline" onClick={() => { setPhoto(""); setClearPhoto(false); setSelected(seller.id); }}>Details / Edit</button>
                      {actions(seller, "account", seller.status === "Pending" ? ["Approved", "Rejected"] : ["Approved", "Suspended"])}
                      {seller.status === "Rejected" && (
                        <button className="outline" onClick={() => app.act("account", { id: seller.id, status: "Pending" }, "Seller reopened for review")}>Reopen</button>
                      )}
                      <button
                        className="seller-delete-button"
                        title="Permanently delete this seller account"
                        onClick={() => deleteSeller(seller)}
                      >Delete</button>
                    </div>
                    {seller.subscriptionRequired && (!seller.subscription || Date.parse(seller.subscription.expires) <= Date.now()) && (
                      <small className="seller-admin-hint">Approval needs active verified payment</small>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && <p className="seller-admin-empty">No matching sellers.</p>}
      </div>

      <div className="between seller-admin-pagination">
        <button className="outline" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <small>Page {currentPage + 1} of {maxPage + 1}</small>
        <button className="outline" disabled={currentPage >= maxPage} onClick={() => setPage(currentPage + 1)}>Next</button>
      </div>

      {selectedSeller && (
        <div className="r3-detail-scrim" onClick={() => setSelected(null)}>
          <article className="stack r3-detail" onClick={(event) => event.stopPropagation()}>
            <div className="between">
              <h3>{selectedSeller.brand || selectedSeller.name}</h3>
              <button className="outline" onClick={() => setSelected(null)}>Close</button>
            </div>
            <p>{selectedSeller.email} · {selectedSeller.phone || "No phone"}</p>
            <small>{selectedSeller.category} · {selectedSeller.locality}</small>
            <p>Seller #{selectedSeller.id} · {selectedSeller.created || "Existing record"}</p>
            <form className="stack" onSubmit={async (event) => {
              event.preventDefault();
              const values = Object.fromEntries(new FormData(event.currentTarget));
              if (await app.act("admin-account-edit", { ...values, id: selectedSeller.id, photo, clearPhoto }, "Seller saved")) setSelected(null);
            }}>
              <label>Owner<input name="name" defaultValue={selectedSeller.name} required /></label>
              <label>City<input name="city" defaultValue={selectedSeller.city} required /></label>
              <label>Business story<textarea name="story" defaultValue={selectedSeller.story} /></label>
              <label>Brand logo
                {!clearPhoto && (photo || app.brandProfiles?.find((item) => item.brand === selectedSeller.brand)?.logo) && (
                  <img
                    alt="Brand logo preview"
                    style={{ width: 96, height: 96, objectFit: "contain" }}
                    src={photo || api + app.brandProfiles.find((item) => item.brand === selectedSeller.brand).logo}
                  />
                )}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
                    app.notify("Choose JPG, PNG or WebP up to 5 MB");
                    event.target.value = "";
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = () => { setPhoto(reader.result); setClearPhoto(false); };
                  reader.readAsDataURL(file);
                }} />
              </label>
              <button type="button" className="outline" onClick={() => { setPhoto(""); setClearPhoto(true); }}>Remove logo</button>
              <button className="primary">Save details</button>
            </form>
          </article>
        </div>
      )}
    </>
  );
}
