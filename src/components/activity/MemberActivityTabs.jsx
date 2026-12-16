"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import CloudinaryUploader from "@/components/CloudinaryUploader";
import inventoryService from "@/lib/inventory";
import reimbursementService from "@/lib/reimbursements";
import { formatDate, titleCase } from "@/lib/labUi";

const CHECKOUT_STATUS_LABEL = {
  requested: "Requested",
  approved: "Approved",
  rejected: "Rejected",
  checked_out: "Issued",
  overdue: "Overdue",
  returned: "Returned",
  damaged: "Damaged",
  lost: "Lost",
};

const REIMBURSEMENT_STATUS_LABEL = {
  submitted: "Submitted",
  manager_approved: "Manager approved",
  finance_approved: "Finance approved",
  paid: "Paid",
  rejected: "Rejected",
};

function daysOpenOf(item) {
  if (typeof item?.daysOpen === "number") return item.daysOpen;
  if (!item?.createdAt) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(item.createdAt).getTime()) / (24 * 60 * 60 * 1000)));
}

export default function MemberActivityTabs({ projectRequests = [] }) {
  const [activeTab, setActiveTab] = useState("checkouts");

  // Checkouts state
  const [checkouts, setCheckouts] = useState([]);
  const [checkoutsLoading, setCheckoutsLoading] = useState(true);
  const [checkoutsError, setCheckoutsError] = useState("");
  const [extensionModal, setExtensionModal] = useState(null);
  const [extensionForm, setExtensionForm] = useState({ requestedReturnDate: "", reason: "" });
  const [damageModal, setDamageModal] = useState(null);
  const [damageForm, setDamageForm] = useState({
    type: "damaged",
    cause: "",
    incidentDate: new Date().toISOString().split("T")[0],
    recoveryAction: "",
  });
  const [checkoutNotice, setCheckoutNotice] = useState("");
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);

  // Reimbursements state
  const [reimbursements, setReimbursements] = useState([]);
  const [reimbLoading, setReimbLoading] = useState(false);
  const [reimbError, setReimbError] = useState("");
  const [reimbNotice, setReimbNotice] = useState("");
  const [showReimbForm, setShowReimbForm] = useState(false);
  const [editingReimb, setEditingReimb] = useState(null);
  const [resubmittingReimb, setResubmittingReimb] = useState(null);
  const [reimbSubmitting, setReimbSubmitting] = useState(false);
  const [reimbForm, setReimbForm] = useState({
    projectOrEventName: "",
    area: "project",
    amount: "",
    purchaseDate: new Date().toISOString().split("T")[0],
    description: "",
    billUrl: "",
  });

  const loadCheckouts = useCallback(async () => {
    try {
      setCheckoutsLoading(true);
      setCheckoutsError("");
      const data = await inventoryService.listMyCheckouts({ limit: 50 });
      const list = Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.checkouts)
          ? data.checkouts
          : [];
      setCheckouts(list);
    } catch (err) {
      setCheckoutsError(err.message || "Failed to load checkouts");
    } finally {
      setCheckoutsLoading(false);
    }
  }, []);

  const loadReimbursements = useCallback(async () => {
    try {
      setReimbLoading(true);
      setReimbError("");
      const items = await reimbursementService.listMyReimbursements();
      setReimbursements(items);
    } catch (err) {
      setReimbError(err.message || "Failed to load reimbursements");
    } finally {
      setReimbLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCheckouts();
    loadReimbursements();
  }, [loadCheckouts, loadReimbursements]);

  const handleSubmitExtension = async (e) => {
    e.preventDefault();
    if (!extensionModal) return;
    setCheckoutSubmitting(true);
    setCheckoutsError("");
    try {
      await inventoryService.requestCheckoutExtension(extensionModal._id, {
        requestedReturnDate: extensionForm.requestedReturnDate,
        reason: extensionForm.reason,
      });
      setExtensionModal(null);
      setCheckoutNotice("Extension request submitted.");
      await loadCheckouts();
    } catch (err) {
      setCheckoutsError(err.message || "Failed to submit extension request");
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  const handleSubmitDamageLoss = async (e) => {
    e.preventDefault();
    if (!damageModal) return;
    setCheckoutSubmitting(true);
    setCheckoutsError("");
    try {
      await inventoryService.reportCheckoutDamageLoss(damageModal._id, damageForm);
      setDamageModal(null);
      setCheckoutNotice("Damage/loss report submitted. Inventory Manager has been notified.");
      await loadCheckouts();
    } catch (err) {
      setCheckoutsError(err.message || "Failed to report damage or loss");
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  const openNewReimb = () => {
    setEditingReimb(null);
    setResubmittingReimb(null);
    setReimbForm({
      projectOrEventName: "",
      area: "project",
      amount: "",
      purchaseDate: new Date().toISOString().split("T")[0],
      description: "",
      billUrl: "",
    });
    setReimbError("");
    setShowReimbForm(true);
  };

  const openEditReimb = (item) => {
    setEditingReimb(item);
    setResubmittingReimb(null);
    setReimbForm({
      projectOrEventName: item.projectOrEventName || "",
      area: item.area || "project",
      amount: String(item.amount ?? ""),
      purchaseDate: item.purchaseDate ? String(item.purchaseDate).split("T")[0] : "",
      description: item.description || "",
      billUrl: item.billUrl || "",
    });
    setReimbError("");
    setShowReimbForm(true);
  };

  const openResubmitReimb = (item) => {
    setEditingReimb(null);
    setResubmittingReimb(item);
    setReimbForm({
      projectOrEventName: item.projectOrEventName || "",
      area: item.area || "project",
      amount: String(item.amount ?? ""),
      purchaseDate: item.purchaseDate ? String(item.purchaseDate).split("T")[0] : "",
      description: item.description || "",
      billUrl: item.billUrl || "",
    });
    setReimbError("");
    setShowReimbForm(true);
  };

  const handleSubmitReimb = async (e) => {
    e.preventDefault();
    setReimbError("");
    const numericAmount = Number(reimbForm.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setReimbError("Please enter a valid positive amount.");
      return;
    }
    if (!reimbForm.billUrl.trim()) {
      setReimbError("Bill upload is mandatory.");
      return;
    }
    setReimbSubmitting(true);
    try {
      const payload = {
        areaType: reimbForm.area,
        amount: numericAmount,
        purchaseDate: reimbForm.purchaseDate,
        description: reimbForm.projectOrEventName.trim()
          ? `[${reimbForm.projectOrEventName.trim()}] ${reimbForm.description.trim()}`
          : reimbForm.description.trim(),
        billUrl: reimbForm.billUrl.trim(),
      };
      if (editingReimb) {
        await reimbursementService.updateReimbursement(editingReimb._id, payload);
        setReimbNotice("Reimbursement request updated.");
      } else if (resubmittingReimb) {
        await reimbursementService.resubmitReimbursement(resubmittingReimb._id, payload);
        setReimbNotice("Reimbursement request resubmitted.");
      } else {
        await reimbursementService.createReimbursement(payload);
        setReimbNotice("Reimbursement request submitted.");
      }
      setShowReimbForm(false);
      setEditingReimb(null);
      setResubmittingReimb(null);
      await loadReimbursements();
    } catch (err) {
      setReimbError(err.message || "Failed to submit reimbursement request");
    } finally {
      setReimbSubmitting(false);
    }
  };

  const handleWithdrawReimb = async (item) => {
    setReimbError("");
    try {
      await reimbursementService.withdrawReimbursement(item._id);
      setReimbNotice("Reimbursement request withdrawn.");
      await loadReimbursements();
    } catch (err) {
      setReimbError(err.message || "Failed to withdraw request");
    }
  };

  const tabs = [
    { id: "checkouts", label: `Checkouts (${checkouts.length})` },
    { id: "projects", label: `Projects (${projectRequests.length})` },
    { id: "reimbursements", label: `Reimbursements (${reimbursements.length})` },
  ];

  return (
    <section className="nb-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-6 py-3">
        <div role="tablist" aria-label="My activity sections" className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`nb-btn nb-btn-sm ${
                activeTab === tab.id ? "nb-btn-primary" : "nb-btn-secondary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {activeTab === "reimbursements" && (
          <button type="button" onClick={openNewReimb} className="nb-btn nb-btn-accent nb-btn-sm">
            New reimbursement
          </button>
        )}
      </div>

      {/* CHECKOUTS TAB */}
      {activeTab === "checkouts" && (
        <div className="p-6">
          {checkoutNotice && (
            <div className="mb-4 rounded-md border border-green-300 bg-green-50 px-4 py-2.5 text-sm text-green-900">
              {checkoutNotice}
            </div>
          )}
          {checkoutsError && (
            <div className="mb-4 rounded-md border border-[#F3C4C4] bg-[#FBE4E4] px-4 py-2.5 text-sm text-[#991B1B]">
              {checkoutsError}
            </div>
          )}
          {checkoutsLoading ? (
            <p className="m-0 text-sm text-ink-muted">Loading your checkouts…</p>
          ) : checkouts.length === 0 ? (
            <p className="m-0 text-sm text-ink-muted">
              No inventory checkouts yet. Browse{" "}
              <Link href="/Inventory" className="nb-link">Lab inventory</Link> to request an item.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line-soft font-mono text-xs uppercase text-ink-muted">
                    <th className="py-2 pr-4">Item</th>
                    <th className="py-2 pr-4">Project</th>
                    <th className="py-2 pr-4">Date out</th>
                    <th className="py-2 pr-4">Due date</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {checkouts.map((c) => {
                    const isOverdue =
                      c.status === "overdue" ||
                      ((c.status === "checked_out") && c.expectedReturnDate && new Date(c.expectedReturnDate) < new Date());
                    const label = isOverdue ? "Overdue" : (CHECKOUT_STATUS_LABEL[c.status] || titleCase(c.status));
                    const canAct = c.status === "checked_out" || c.status === "overdue";
                    return (
                      <tr
                        key={c._id}
                        className={`border-b border-line-soft ${
                          isOverdue ? "bg-[#FBE4E4]/70 text-[#7F1D1D]" : ""
                        }`}
                      >
                        <td className="py-3 pr-4 font-semibold">
                          {c.equipmentId?.name || c.equipmentName || "Equipment"}
                          <span className="ml-1 font-mono text-xs font-normal text-ink-muted">
                            ×{c.quantity}
                          </span>
                        </td>
                        <td className="py-3 pr-4">{c.projectName || "—"}</td>
                        <td className="py-3 pr-4 font-mono text-xs">
                          {c.checkedOutAt ? formatDate(c.checkedOutAt) : "Pending issue"}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs">
                          {c.expectedReturnDate ? formatDate(c.expectedReturnDate) : "—"}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`nb-chip ${
                              isOverdue
                                ? "nb-chip-red"
                                : c.status === "returned"
                                  ? "nb-chip-green"
                                  : c.status === "checked_out"
                                    ? "nb-chip-blue"
                                    : "nb-chip-amber"
                            }`}
                          >
                            {label}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          {canAct ? (
                            <div className="flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                className="nb-btn nb-btn-secondary nb-btn-sm"
                                onClick={() => {
                                  setExtensionModal(c);
                                  setExtensionForm({ requestedReturnDate: "", reason: "" });
                                }}
                              >
                                Request extension
                              </button>
                              <button
                                type="button"
                                className="nb-btn nb-btn-ghost nb-btn-sm text-[#991B1B]"
                                onClick={() => {
                                  setDamageModal(c);
                                  setDamageForm({
                                    type: "damaged",
                                    cause: "",
                                    incidentDate: new Date().toISOString().split("T")[0],
                                    recoveryAction: "",
                                  });
                                }}
                              >
                                Report damage/loss
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-ink-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PROJECTS TAB */}
      {activeTab === "projects" && (
        <div className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <p className="m-0 text-sm text-ink-muted">Your submitted project proposals and review statuses.</p>
            <Link href="/projectRequest" className="nb-btn nb-btn-secondary nb-btn-sm">
              Pitch a project
            </Link>
          </div>
          {projectRequests.length === 0 ? (
            <p className="m-0 text-sm text-ink-muted">No project proposals submitted yet.</p>
          ) : (
            <div className="divide-y divide-line-soft">
              {projectRequests.map((r) => (
                <div key={r.id || r._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-semibold text-ink">{r.title}</div>
                    <div className="text-xs text-ink-muted">
                      {r.requestType === "startup" ? "Startup" : "Project"}
                      {r.category ? ` · ${r.category}` : ""}
                      {Array.isArray(r.bomItems) && r.bomItems.length > 0
                        ? ` · ${r.bomItems.length} BoM components`
                        : ""}
                    </div>
                  </div>
                  <span className="nb-chip nb-chip-outline">{titleCase((r.status || "pending").replace(/_/g, " "))}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REIMBURSEMENTS TAB */}
      {activeTab === "reimbursements" && (
        <div className="p-6 space-y-5">
          <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-950">
            Keep the original bill until the request is closed.
          </div>

          {reimbNotice && (
            <div className="rounded-md border border-green-300 bg-green-50 px-4 py-2.5 text-sm text-green-900">
              {reimbNotice}
            </div>
          )}
          {reimbError && (
            <div className="rounded-md border border-[#F3C4C4] bg-[#FBE4E4] px-4 py-2.5 text-sm text-[#991B1B]">
              {reimbError}
            </div>
          )}

          {showReimbForm && (
            <form onSubmit={handleSubmitReimb} className="rounded-lg border border-line p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="m-0 font-display text-base font-semibold">
                  {editingReimb
                    ? `Edit ${editingReimb.requestId}`
                    : resubmittingReimb
                      ? `Resubmit ${resubmittingReimb.requestId}`
                      : "New Reimbursement Request"}
                </h3>
                <button
                  type="button"
                  className="nb-btn nb-btn-ghost nb-btn-sm"
                  onClick={() => setShowReimbForm(false)}
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reimb-project" className="nb-label mb-1 block">Project or Event *</label>
                  <input
                    id="reimb-project"
                    type="text"
                    className="nb-input"
                    value={reimbForm.projectOrEventName}
                    onChange={(e) => setReimbForm({ ...reimbForm, projectOrEventName: e.target.value })}
                    placeholder="e.g., Robocon Chassis / TechFest Workshop"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="reimb-area" className="nb-label mb-1 block">Category / Area</label>
                  <select
                    id="reimb-area"
                    className="nb-input"
                    value={reimbForm.area}
                    onChange={(e) => setReimbForm({ ...reimbForm, area: e.target.value })}
                  >
                    <option value="project">Project</option>
                    <option value="event">Event</option>
                    <option value="general">General Lab</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="reimb-amount" className="nb-label mb-1 block">Amount (₹) *</label>
                  <input
                    id="reimb-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    className="nb-input"
                    value={reimbForm.amount}
                    onChange={(e) => setReimbForm({ ...reimbForm, amount: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="reimb-date" className="nb-label mb-1 block">Date of Purchase *</label>
                  <input
                    id="reimb-date"
                    type="date"
                    className="nb-input"
                    value={reimbForm.purchaseDate}
                    onChange={(e) => setReimbForm({ ...reimbForm, purchaseDate: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div>
                <label htmlFor="reimb-desc" className="nb-label mb-1 block">Description *</label>
                <textarea
                  id="reimb-desc"
                  className="nb-textarea"
                  rows={2}
                  value={reimbForm.description}
                  onChange={(e) => setReimbForm({ ...reimbForm, description: e.target.value })}
                  placeholder="Items purchased and purpose"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="nb-label block">Bill Upload (Mandatory) *</label>
                <div className="flex flex-wrap items-center gap-3">
                  <CloudinaryUploader
                    folder="newtonbotics/reimbursements"
                    resourceType="image"
                    label={reimbForm.billUrl ? "Replace Bill Image" : "Upload Bill Image"}
                    showPreview={false}
                    onUploadComplete={(res) => {
                      if (res?.url) setReimbForm((prev) => ({ ...prev, billUrl: res.url }));
                    }}
                  />
                  {reimbForm.billUrl && (
                    <a
                      href={reimbForm.billUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="nb-link text-xs"
                    >
                      View uploaded bill
                    </a>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="submit" className="nb-btn nb-btn-primary nb-btn-sm" disabled={reimbSubmitting}>
                  {reimbSubmitting ? "Submitting…" : editingReimb ? "Save Changes" : resubmittingReimb ? "Resubmit Request" : "Submit Request"}
                </button>
              </div>
            </form>
          )}

          {reimbLoading ? (
            <p className="m-0 text-sm text-ink-muted">Loading reimbursements…</p>
          ) : reimbursements.length === 0 ? (
            <p className="m-0 text-sm text-ink-muted">No reimbursement requests submitted yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line-soft font-mono text-xs uppercase text-ink-muted">
                    <th className="py-2 pr-4">Request ID</th>
                    <th className="py-2 pr-4">Project / Event</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Days open</th>
                    <th className="py-2 pr-4">Remarks</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reimbursements.map((item) => (
                    <tr key={item._id} className="border-b border-line-soft">
                      <td className="py-3 pr-4 font-mono text-xs font-semibold">{item.requestId}</td>
                      <td className="py-3 pr-4">{item.projectOrEventName}</td>
                      <td className="py-3 pr-4 font-mono">₹{Number(item.amount || 0).toLocaleString("en-IN")}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`nb-chip ${
                            item.status === "paid" || item.status === "finance_approved"
                              ? "nb-chip-green"
                              : item.status === "rejected"
                                ? "nb-chip-red"
                                : "nb-chip-amber"
                          }`}
                        >
                          {REIMBURSEMENT_STATUS_LABEL[item.status] || titleCase(item.status)}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">{daysOpenOf(item)}d</td>
                      <td className="py-3 pr-4 text-xs text-ink-muted">
                        {item.status === "rejected" && item.rejectionReason
                          ? `Rejected: ${item.rejectionReason}`
                          : item.remarks || (item.paymentReference ? `Ref: ${item.paymentReference}` : "—")}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          {item.status === "submitted" && (
                            <>
                              <button
                                type="button"
                                className="nb-btn nb-btn-secondary nb-btn-sm"
                                onClick={() => openEditReimb(item)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="nb-btn nb-btn-ghost nb-btn-sm text-[#991B1B]"
                                onClick={() => handleWithdrawReimb(item)}
                              >
                                Withdraw
                              </button>
                            </>
                          )}
                          {item.status === "rejected" && (
                            <button
                              type="button"
                              className="nb-btn nb-btn-primary nb-btn-sm"
                              onClick={() => openResubmitReimb(item)}
                            >
                              Resubmit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Extension Request Modal */}
      {extensionModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Request checkout extension"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form onSubmit={handleSubmitExtension} className="nb-card w-full max-w-md p-6 space-y-4 bg-paper">
            <h3 className="m-0 font-display text-lg font-semibold">Request Extension</h3>
            <p className="m-0 text-sm text-ink-muted">
              Item: <strong className="text-ink">{extensionModal.equipmentId?.name || "Equipment"}</strong>
            </p>
            <div>
              <label htmlFor="ext-date" className="nb-label mb-1 block">New Expected Return Date *</label>
              <input
                id="ext-date"
                type="date"
                className="nb-input"
                min={new Date().toISOString().split("T")[0]}
                value={extensionForm.requestedReturnDate}
                onChange={(e) => setExtensionForm({ ...extensionForm, requestedReturnDate: e.target.value })}
                required
              />
            </div>
            <div>
              <label htmlFor="ext-reason" className="nb-label mb-1 block">Reason *</label>
              <textarea
                id="ext-reason"
                className="nb-textarea"
                rows={3}
                value={extensionForm.reason}
                onChange={(e) => setExtensionForm({ ...extensionForm, reason: e.target.value })}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="nb-btn nb-btn-secondary nb-btn-sm"
                onClick={() => setExtensionModal(null)}
                disabled={checkoutSubmitting}
              >
                Cancel
              </button>
              <button type="submit" className="nb-btn nb-btn-primary nb-btn-sm" disabled={checkoutSubmitting}>
                {checkoutSubmitting ? "Submitting…" : "Submit Extension"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Damage / Loss Report Modal */}
      {damageModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report damage or loss"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form onSubmit={handleSubmitDamageLoss} className="nb-card w-full max-w-md p-6 space-y-4 bg-paper">
            <h3 className="m-0 font-display text-lg font-semibold">Report Damage or Loss</h3>
            <p className="m-0 text-sm text-ink-muted">
              Item: <strong className="text-ink">{damageModal.equipmentId?.name || "Equipment"}</strong>
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="dmg-type" className="nb-label mb-1 block">Incident Type *</label>
                <select
                  id="dmg-type"
                  className="nb-input"
                  value={damageForm.type}
                  onChange={(e) => setDamageForm({ ...damageForm, type: e.target.value })}
                >
                  <option value="damaged">Damaged</option>
                  <option value="lost">Lost</option>
                </select>
              </div>
              <div>
                <label htmlFor="dmg-date" className="nb-label mb-1 block">Incident Date *</label>
                <input
                  id="dmg-date"
                  type="date"
                  className="nb-input"
                  value={damageForm.incidentDate}
                  onChange={(e) => setDamageForm({ ...damageForm, incidentDate: e.target.value })}
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="dmg-cause" className="nb-label mb-1 block">Cause / Details *</label>
              <textarea
                id="dmg-cause"
                className="nb-textarea"
                rows={3}
                value={damageForm.cause}
                onChange={(e) => setDamageForm({ ...damageForm, cause: e.target.value })}
                placeholder="Describe what happened"
                required
              />
            </div>
            <div>
              <label htmlFor="dmg-recovery" className="nb-label mb-1 block">Suggested Recovery Action</label>
              <input
                id="dmg-recovery"
                type="text"
                className="nb-input"
                value={damageForm.recoveryAction}
                onChange={(e) => setDamageForm({ ...damageForm, recoveryAction: e.target.value })}
                placeholder="Optional (e.g., replacement ordered)"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="nb-btn nb-btn-secondary nb-btn-sm"
                onClick={() => setDamageModal(null)}
                disabled={checkoutSubmitting}
              >
                Cancel
              </button>
              <button type="submit" className="nb-btn nb-btn-primary nb-btn-sm" disabled={checkoutSubmitting}>
                {checkoutSubmitting ? "Submitting…" : "Submit Report"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
