import { useState, useEffect } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../design/PublicRequest.css";
import "../design/AdminReview.css";
import "../design/Global.css";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useParams } from "react-router-dom";
import axios from "axios";


interface Application {
  id?: number;
  application: string;
  permission: string;
  remarks: string;
}

interface Other {
  id?: number;
  type: string;
  remarks: string;
}

interface Admin {
  id: number;
  name: string;
  email: string;
  role?: string;
  property_employed?: string;
}

interface ForwardingInfo {
  id: number;
  status?: string;
  from_admin_id: number;
  from_admin_name: string;
  from_admin_property?: string;
  to_admin_id: number;
  to_admin_name: string;
  to_admin_property?: string;
  returned_by_admin_name?: string;
  forward_scope: "whole" | "selected";
  selected_applications?: string[];
  selected_others?: string[];
  forward_message?: string;
  return_message?: string;
  created_at?: string;
  returned_at?: string;
  returned_by_property?: string;
}

interface MISRequest {
  request_id?: string;
  associate_name: string;
  requester_email?: string;
  department: string;
  property_employed?: string;
  position: string;
  date_hired: string;
  manager: string;
  created_at: string;
  approval_date?: string;
  manager_comment?: string;
  applications: Application[];
  others?: Other[];
  status?: string;
  mis_name?: string;
  completed_at?: string;
  mis_remarks?: string;
  adminList?: Admin[];
  currentAdmin?: Admin;
  activeForwarding?: ForwardingInfo | null;
  latestForwarding?: ForwardingInfo | null;
  isForwardedView?: boolean;
  canReturn?: boolean;
  canForward?: boolean;
  canComplete?: boolean;
  waitingForReturn?: boolean;
  isForwardSourcePropertyPeer?: boolean;
  isReturnedPropertyPeer?: boolean;
  returnTargetAdminId?: number | null;
  returnTargetName?: string;
  returnTargetProperty?: string;
}

type PageState = "loading" | "loaded" | "error";

const formatParty = (name?: string, property?: string) =>
  name ? `${name}${property ? ` (${property})` : ""}` : "-";

const getForwardScopeLabel = (scope?: "whole" | "selected") =>
  scope === "whole" ? "Whole request" : "Selected items";

const samePropertyLabel = (left?: string, right?: string) =>
  String(left || "").trim().toLowerCase() === String(right || "").trim().toLowerCase();

export default function MISReview() {
  const { token } = useParams<{ token: string }>();

  const [request, setRequest]     = useState<MISRequest | null>(null);
  const [pageState, setPageState] = useState<PageState>("loading");
  const [errorMsg, setErrorMsg]   = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  // ── Fetch the MIS request ─────────────────────────────────────────────────
  useEffect(() => {
    if (!token) {
      setErrorMsg("No token provided.");
      setPageState("error");
      return;
    }

    axios.get(`/api/requests/mis/${token}`)
      .then(res => {
        const { adminList, ...requestData } = res.data;
        setRequest({ ...requestData, adminList });
        setPageState("loaded");
      })
      .catch(err => {
        console.error("Failed to fetch MIS request:", err);
        setErrorMsg(err.response?.data?.error || err.message || "Unknown error");
        setPageState("error");
      });
  }, [token, reloadKey]);

  const formatDate = (val?: string) => {
    if (!val) return "";
    const d = new Date(val);
    return isNaN(d.getTime())
      ? val
      : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  const statusLabel = (request?.status ?? "approved").toUpperCase();
  const statusClass = (request?.status ?? "approved").toLowerCase();
  const activeForwarding = request?.activeForwarding || null;
  const latestForwarding = request?.latestForwarding || null;
  const isSourcePropertyAdminView = Boolean(
    activeForwarding &&
    request?.currentAdmin &&
    (
      Number(activeForwarding.from_admin_id) === Number(request.currentAdmin.id) ||
      request?.isForwardSourcePropertyPeer
    )
  );
  const isReturnedSourcePropertyView = Boolean(
    !activeForwarding &&
    latestForwarding?.status === "returned" &&
    request?.currentAdmin &&
    samePropertyLabel(
      request.currentAdmin.property_employed,
      latestForwarding.from_admin_property || request.property_employed || ""
    )
  );
  const stateBadgeSource = isSourcePropertyAdminView
    ? activeForwarding
    : isReturnedSourcePropertyView
      ? latestForwarding
      : null;
  const showStateBadge = Boolean(stateBadgeSource);
  const forwardedStateLabel = stateBadgeSource?.status === "returned" ? "Received" : "Forwarded";
  const normalizedForwardedAppSet = new Set(
    (stateBadgeSource?.selected_applications || [])
      .map((value) => String(value || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const normalizedForwardedOtherSet = new Set(
    (stateBadgeSource?.selected_others || [])
      .map((value) => String(value || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const isForwardedApplication = (app: Application, index: number) => {
    if (!showStateBadge) return false;
    if (stateBadgeSource?.forward_scope === "whole") return true;
    const idKey = String(app.id ?? index + 1).trim().toLowerCase();
    const nameKey = String(app.application || "").trim().toLowerCase();
    return normalizedForwardedAppSet.has(idKey) || normalizedForwardedAppSet.has(nameKey);
  };
  const isForwardedOther = (item: Other, index: number) => {
    if (!showStateBadge) return false;
    if (stateBadgeSource?.forward_scope === "whole") return true;
    const idKey = String(item.id ?? index + 1).trim().toLowerCase();
    const typeKey = String(item.type || "").trim().toLowerCase();
    return normalizedForwardedOtherSet.has(idKey) || normalizedForwardedOtherSet.has(typeKey);
  };
  // ── Page states ───────────────────────────────────────────────────────────

  if (pageState === "loading") return null;

  if (pageState === "error" || !request) {
    return (
      <div className="error-container">
        <div className="error-card">
          <h2>⚠️ Invalid Request</h2>
          <p>{errorMsg || "This request could not be found or is no longer valid."}</p>
          <p>Please contact MIS for assistance.</p>
        </div>
      </div>
    );
  }

  // ── Completed view ────────────────────────────────────────────────────────

  if (request.status === "completed") {
    const latestForwarding = request.latestForwarding || null;
    const completedByProperty = request.currentAdmin?.property_employed || request.property_employed;
    const processSteps = [] as Array<{
      key: string;
      label: string;
      title: string;
      description: string;
      detail?: string;
      tone?: "forward" | "return" | "complete" | "manager";
    }>;

    if (request.manager_comment) {
      processSteps.push({
        key: "manager",
        label: "Manager",
        title: "Manager approved the request",
        description: request.manager_comment,
        detail: `${request.manager} · ${formatDate(request.approval_date ?? request.created_at)}`,
        tone: "manager",
      });
    }

    if (latestForwarding) {
      processSteps.push({
        key: "forward",
        label: "Forward",
        title: `Forwarded to ${latestForwarding.to_admin_property || "another property"}`,
        description: latestForwarding.forward_message || "No forwarding message provided.",
        detail: `${latestForwarding.from_admin_name}${latestForwarding.from_admin_property ? ` (${latestForwarding.from_admin_property})` : ""} · ${formatDate(latestForwarding.created_at)}`,
        tone: "forward",
      });

      if (latestForwarding.status === "returned") {
        const returnedByLabel = latestForwarding.returned_by_admin_name
          ? `${latestForwarding.returned_by_admin_name}${latestForwarding.returned_by_property ? ` (${latestForwarding.returned_by_property})` : ""}`
          : (latestForwarding.returned_by_property || latestForwarding.to_admin_property || "the receiver property");
        processSteps.push({
          key: "return",
          label: "Return",
          title: `Returned to ${latestForwarding.from_admin_property || "the originalproperty"}`,
          description: latestForwarding.return_message || "No return message provided.",
          detail: `${returnedByLabel} · ${formatDate(latestForwarding.returned_at)}`,
          tone: "return",
        });
      }
    }

    processSteps.push({
      key: "complete",
      label: "Complete",
      title: `Completed by ${request.mis_name || "MIS"}${completedByProperty ? ` (${completedByProperty})` : ""}`,
      description: request.mis_remarks || "Request completed successfully.",
      detail: formatDate(request.completed_at),
      tone: "complete",
    });

    return (
      <div className="public-request-shell">
        <Header />
        <ToastContainer
          position="top-right"
          autoClose={3000}
          hideProgressBar={true}
          toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
        />
        <main className="public-request-main">
          <div className="public-request-card admin-review-card">
            <div className="public-request-head">
              <div>
                <div className="public-request-kicker">MIS completed request</div>
                <h1 className="public-request-title">Access Authorization Review</h1>
              </div>
              <div className={`public-status-pill ${statusClass}`}>{statusLabel}</div>
            </div>

            <section className="admin-review-section">
              <h3>Associate Information</h3>
              <div className="admin-review-grid">
                <strong>Request ID</strong>
                <span>{request.request_id ?? ""}</span>
                <strong>Request Date</strong>
                <span>{formatDate(request.created_at)}</span>
                <strong>Associate Name</strong>
                <span>{request.associate_name}</span>
                <strong>Department</strong>
                <span>{request.department}</span>
                <strong>Property Employed</strong>
                <span>{request.property_employed || '-'}</span>
                <strong>Position</strong>
                <span>{request.position}</span>
                <strong>Date Hired</strong>
                <span>{formatDate(request.date_hired)}</span>
                <strong>Manager Name</strong>
                <span>{request.manager}</span>
                
              </div>
            </section>

            <section className="admin-review-section">
              <h3>Process History</h3>
              <div className="mis-history-timeline">
                {processSteps.map((step) => (
                  <div key={step.key} className={`mis-history-step mis-history-step--${step.tone || "complete"}`}>
                    <div className="mis-history-marker" aria-hidden="true" />
                    <div className="mis-history-card">
                      <div className="mis-history-head">
                        <span className="mis-history-label">{step.label}</span>
                        {step.detail ? <span className="mis-history-detail">{step.detail}</span> : null}
                      </div>
                      <h4>{step.title}</h4>
                      <p>{step.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // ── Active request view ───────────────────────────────────────────────────

  return (
    <div className="mis-page">
      <Header />

      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      <main className="mis-review-shell">
        <div className="mis-review-hero">
          <div className="mis-review-hero-copy">
            <div className="mis-section-kicker">Access authorization</div>
            <h1>Review Request</h1>
            <p>
              Review the associate details, check the request scope, and complete or forward the request below.
            </p>
          </div>
          <div className="mis-review-hero-status">
            <span className={`public-status-pill ${statusClass}`}>{statusLabel}</span>
            <div className="mis-review-hero-meta">
              <div>
                <span>Request ID</span>
                <strong>{request.request_id ?? "-"}</strong>
              </div>
              <div>
                <span>Request Date</span>
                <strong>{formatDate(request.created_at)}</strong>
              </div>
              <div>
                <span>Property</span>
                <strong>{request.property_employed || "-"}</strong>
              </div>
            </div>
          </div>
        </div>

        <div className="mis-review-layout">
          <div className="mis-review-main">
            <section className="mis-review-card mis-associate-info mis-review-card--details">
              <div className="mis-card-head">
                <div>
                  <div className="mis-section-title">Associate Profile</div>
                </div>
              </div>
              <div className="mis-review-grid">
                <strong>Associate Name</strong>
                <span>{request.associate_name}</span>
                <strong>Department</strong>
                <span>{request.department}</span>
                <strong>Position</strong>
                <span>{request.position}</span>
                <strong>Date Hired</strong>
                <span>{formatDate(request.date_hired)}</span>
                <strong>Associate Email</strong>
                <span>{request.requester_email?.trim() || "Not provided"}</span>
              </div>
            </section>

            <section className="mis-review-card mis-access-requests mis-review-card--access">
              <div className="mis-card-head">
                <div>
                  <div className="mis-section-title">Requested Access</div>
                </div>
              </div>

              <div className="mis-request-list">
                {request.applications.map((app, i) => (
                  <div className="mis-request-entry" key={i}>
                    <div className="mis-request-entry-head">
                      <div className="mis-request-entry-title">Application Request {i + 1}</div>
                      {showStateBadge && (
                        <span className={`mis-item-state ${isForwardedApplication(app, i) ? "is-forwarded" : "is-created"}`}>
                          {isForwardedApplication(app, i) ? forwardedStateLabel : "Created"}
                        </span>
                      )}
                    </div>
                    <div className="mis-review-grid mis-review-grid--request">
                      <strong>Application</strong>
                      <span>{app.application}</span>
                      <strong>Property</strong>
                      <span>{app.permission}</span>
                      <strong>Permission & Rights</strong>
                      <span>{app.remarks || "No remarks provided."}</span>
                    </div>
                  </div>
                ))}

                {request.others?.length ? (
                  <div className="mis-other-req">
                    {request.others.map((item, i) => (
                      <div className="mis-request-entry" key={i}>
                        <div className="mis-request-entry-head">
                          <div className="mis-request-entry-title">Other Request {i + 1}</div>
                          {showStateBadge && (
                            <span className={`mis-item-state ${isForwardedOther(item, i) ? "is-forwarded" : "is-created"}`}>
                              {isForwardedOther(item, i) ? forwardedStateLabel : "Created"}
                            </span>
                          )}
                        </div>
                        <div className="mis-review-grid mis-review-grid--request">
                          <strong>Type</strong>
                          <span>{item.type}</span>
                          <strong>Remarks</strong>
                          <span>{item.remarks || "No remarks provided."}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>

            <section className="mis-review-card mis-approval-section mis-review-card--approval">
              <div className="mis-card-head">
                <div>
                  <div className="mis-section-title">Manager Decision</div>
                </div>
              </div>
              <div className="mis-review-grid">
                <strong>Manager Name</strong>
                <span>{request.manager}</span>
                
                <strong>Approval Date</strong>
                <span>{formatDate(request.approval_date ?? request.created_at)}</span>
                <strong>Manager Remarks</strong>
                <span>{request.manager_comment ?? "No remarks provided."}</span>
              </div>
            </section>

            {request.activeForwarding && (
              <section className="mis-review-card mis-forwarding-section">
                <div className="mis-section-heading">
                  <div>
                    <div className="mis-section-kicker">Property route</div>
                    <h3>Active Forwarding</h3>
                  </div>
                  <span className="mis-forwarding-pill">
                    {getForwardScopeLabel(request.activeForwarding.forward_scope)}
                  </span>
                </div>

                <div className="mis-forwarding-route">
                  <div className="mis-forwarding-node">
                    <span>From</span>
                    <strong>{formatParty(request.activeForwarding.from_admin_name)}</strong>
                    <small>{request.activeForwarding.from_admin_property || "Unknown property"}</small>
                  </div>

                  <div className="mis-forwarding-arrow" aria-hidden="true">→</div>

                  <div className="mis-forwarding-node mis-forwarding-node--target">
                    <span>To</span>
                    <strong>{formatParty(request.activeForwarding.to_admin_property)}</strong>
                    <small>
                      {request.activeForwarding.selected_applications?.length || 0} applications, {request.activeForwarding.selected_others?.length || 0} other items
                    </small>
                  </div>
                </div>

                <div className="mis-forwarding-message-card">
                  <div className="mis-forwarding-label">Forward Message</div>
                  <p>{request.activeForwarding.forward_message || "No forwarding message provided."}</p>
                </div>
              </section>
            )}

          </div>

          <aside className="mis-review-sidebar">
            <ActionPanel
          token={token!}
          request={request}
          onComplete={(updatedStatus, selectedAdminName, remarks, selectedProperty) => {
            setRequest(prev => prev ? {
              ...prev,
              status: updatedStatus,
              mis_name: selectedAdminName,
              property_employed: selectedProperty,
              completed_at: updatedStatus === "completed" ? new Date().toISOString() : prev.completed_at,
              mis_remarks: remarks,
            } : null);
            setReloadKey((prev) => prev + 1);
          }}
        />
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}

function ActionPanel({
  token,
  request,
  onComplete,
}: {
  token: string;
  request: MISRequest;
  onComplete: (status: string, adminName: string, remarks: string, selectedProperty: string) => void;
}) {
  const [action, setAction] = useState<"complete" | "forward" | "return">(request.canReturn ? "return" : "complete");
  const [forwardToProperty, setForwardToProperty] = useState("");
  const [forwardScope, setForwardScope] = useState<"whole" | "selected">("whole");
  const [selectedApplications, setSelectedApplications] = useState<number[]>([]);
  const [selectedOthers, setSelectedOthers] = useState<number[]>([]);
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const formatLocalDate = (val?: string) => {
    if (!val) return "";
    const d = new Date(val);
    return isNaN(d.getTime())
      ? val
      : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  const selectedAdmin = request.currentAdmin || null;
  const activeForwarding = request.activeForwarding || null;
  const isWaitingForReturn = Boolean(
    request.waitingForReturn ||
    (
      activeForwarding &&
      selectedAdmin &&
      Number(activeForwarding.from_admin_id) === Number(selectedAdmin.id) &&
      !request.canReturn
    )
  );
  const selectedApplicationsCount = selectedApplications.length;
  const selectedOthersCount = selectedOthers.length;
  const currentAdminProperty = (request.currentAdmin?.property_employed || "").trim();
  const latestForwarding = request.latestForwarding || null;
  const isSamePropertyPeerForwarded = Boolean(
    activeForwarding &&
    selectedAdmin &&
    Number(activeForwarding.from_admin_id) !== Number(selectedAdmin.id) &&
    samePropertyLabel(currentAdminProperty, activeForwarding.from_admin_property || "")
  );
  const isReturnedPropertyPeer = Boolean(
    request.isReturnedPropertyPeer ||
    (
      latestForwarding?.status === "returned" &&
      selectedAdmin &&
      samePropertyLabel(currentAdminProperty, latestForwarding.to_admin_property || request.returnTargetProperty || "")
    )
  );
  const isOriginalAdminReturnTarget = Boolean(
    latestForwarding?.status === "returned" &&
    selectedAdmin &&
    (
      Number(request.returnTargetAdminId || 0) === Number(selectedAdmin.id) ||
      Number(latestForwarding.from_admin_id || 0) === Number(selectedAdmin.id)
    )
  );
  const isOriginalPropertyReturnPeer = Boolean(
    latestForwarding?.status === "returned" &&
    selectedAdmin &&
    samePropertyLabel(currentAdminProperty, latestForwarding.from_admin_property || request.property_employed || "")
  );
  const showReturnDetailsBelow = isReturnedPropertyPeer || isOriginalAdminReturnTarget || isOriginalPropertyReturnPeer;
  const isActionCenterLocked = isWaitingForReturn || isSamePropertyPeerForwarded || isReturnedPropertyPeer;
  const actionCenterLabel = isReturnedPropertyPeer
    ? "Returned"
    : isSamePropertyPeerForwarded
    ? "Forwarded"
    : isWaitingForReturn
      ? "Waiting for return"
      : (action === "forward" ? "Forward" : action === "return" ? "Return" : "Complete");

  const availableForwardProperties = Array.from(new Set((request.adminList || []).map((admin) => String(admin.property_employed || '').trim()).filter(Boolean))).filter((property) => {
    if (!request.currentAdmin) return false;
    const currentProperty = String(request.currentAdmin.property_employed || '').trim().toLowerCase();
    return property.toLowerCase() !== currentProperty;
  });

  const validateSubmission = () => {
    if (isSamePropertyPeerForwarded || isWaitingForReturn) {
      toast.info("This request is waiting to be returned before it can be processed again.");
      return false;
    }
    if (!remarks.trim()) {
      toast.error("Please enter remarks.");
      return false;
    }
    if (action === "forward" && !forwardToProperty) {
      toast.error("Please choose the property to forward this request to.");
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await axios.post(`/api/requests/mis/${token}/complete`, {
        remarks,
        action,
        forwardToProperty: action === "forward" ? forwardToProperty : null,
        forwardScope,
        selectedApplications: selectedApplications.map((id) => String(id)),
        selectedOthers: selectedOthers.map((id) => String(id)),
      }, { withCredentials: true });

      toast.success(action === "forward" ? "Request forwarded successfully" : action === "return" ? "Request returned successfully" : "Request completed successfully");
      onComplete(
        action === "complete" ? "completed" : "approved",
        selectedAdmin?.name || "",
        remarks,
        currentAdminProperty || request.property_employed || ""
      );
    } catch (err: any) {
      console.error("Failed to process request", err);
      toast.error(err.response?.data?.error || "Failed to process request");
    } finally {
      setLoading(false);
    }
  };

  const handleRequestSubmit = () => {
    if (!validateSubmission()) return;
    setShowConfirm(true);
  };

  const confirmSubmit = async () => {
    setShowConfirm(false);
    await handleSubmit();
  };

  const confirmationTitle = action === "forward"
    ? "Confirm Forward Request"
    : action === "return"
      ? "Confirm Return Request"
      : "Confirm Complete Request";
  const confirmationText = action === "forward"
    ? `You are about to forward this request to ${forwardToProperty}. ${forwardScope === "selected" ? `This includes ${selectedApplicationsCount} application(s) and ${selectedOthersCount} other item(s).` : "The whole request will be forwarded."}`
    : action === "return"
      ? `You are about to return this request to ${request.returnTargetProperty || activeForwarding?.to_admin_property || "the previous property"}.`
      : "You are about to complete this request for the current property.";

  return (
    <>
      <section className={`mis-review-card mis-action-panel ${isActionCenterLocked ? "is-disabled" : ""}`}>
        <div className="mis-card-head">
          <div>
            <div className="mis-card-kicker">Action center</div>
            <h3>Process Request</h3>
          </div>
          <span className={`mis-action-badge ${isWaitingForReturn ? "is-warning" : ""}`}>
            {actionCenterLabel}
          </span>
        </div>

        {isReturnedPropertyPeer && request.latestForwarding && (
          <div className="mis-action-alert">
            <strong>Returned</strong>
            <p>
              This request was returned from {request.latestForwarding.to_admin_property || "the receiver property"} back to the original property.
              You can still review the forwarded items here, but the process request section is disabled.
            </p>
          </div>
        )}

        {!isReturnedPropertyPeer && isSamePropertyPeerForwarded && activeForwarding && (
          <div className="mis-action-alert">
            <strong>Already forwarded by your property</strong>
            <p>
              {activeForwarding.from_admin_name} already forwarded this request from your property to {activeForwarding.to_admin_property || "another property"}.
              You can still review the request details here while waiting for it to return.
            </p>
          </div>
        )}

        {!isReturnedPropertyPeer && !isSamePropertyPeerForwarded && isWaitingForReturn && activeForwarding && (
          <div className="mis-action-alert">
            <strong>Waiting for return</strong>
            <p>
              This request is currently with {activeForwarding.to_admin_property || "the forwarded property"} and waiting to be returned before it can be processed again.
            </p>
          </div>
        )}

        {!isActionCenterLocked && (
          <>
            <div className="mis-action-summary-grid">
              {request.currentAdmin && (
                <div className="mis-summary-card">
                  <span>Current Admin</span>
                  <strong>{formatParty(request.currentAdmin.name, request.currentAdmin.property_employed)}</strong>
                </div>
              )}
            </div>

            <fieldset className="mis-action-fieldset" disabled={isActionCenterLocked}>
              <div className="mis-action-grid">
          <div className="mis-modal-row">
            <label className="me-label">Action</label>
            <div className="mis-scope-toggle mis-scope-toggle--action" role="tablist" aria-label="Action">
            {request.canComplete && (
              <button type="button" className={`mis-scope-option ${action === "complete" ? "is-active" : ""}`} onClick={() => setAction("complete")}>
                <strong>Complete</strong>
                <span>Finish the request for this property</span>
              </button>
            )}
            {request.canForward && (
              <button type="button" className={`mis-scope-option ${action === "forward" ? "is-active" : ""}`} onClick={() => setAction("forward")}>
                <strong>Forward</strong>
                <span>Send the request to another property</span>
              </button>
            )}
            {request.canReturn && (
              <button type="button" className={`mis-scope-option ${action === "return" ? "is-active" : ""}`} onClick={() => setAction("return")}>
                <strong>Return</strong>
                <span>Send it back to the previous admin</span>
              </button>
            )}
          </div>
          </div>

          {action === "forward" && (
            <div className="mis-modal-row">
              <label className="me-label">Forward Scope</label>
              <div className="mis-scope-toggle" role="tablist" aria-label="Forward scope">
                <button type="button" className={`mis-scope-option ${forwardScope === "whole" ? "is-active" : ""}`} onClick={() => setForwardScope("whole")}>
                  <strong>Whole request</strong>
                  <span>Send every application and other item</span>
                </button>
                <button type="button" className={`mis-scope-option ${forwardScope === "selected" ? "is-active" : ""}`} onClick={() => setForwardScope("selected")}>
                  <strong>Selected items</strong>
                  <span>Forward only the checked records</span>
                </button>
              </div>
              <div className="mis-field-hint">
                {forwardScope === "whole"
                  ? "The next admin receives the entire request."
                  : `You are forwarding ${selectedApplicationsCount} application(s) and ${selectedOthersCount} other item(s).`}
              </div>
            </div>
          )}

          {action === "forward" && forwardScope === "selected" && (
            <div className="mis-selection-grid">
              <div className="mis-selection-card">
                <div className="mis-selection-head">
                  <label className="me-label">Applications</label>
                  <span>{selectedApplicationsCount}/{request.applications.length} selected</span>
                </div>
                <div className="mis-selection-list">
                  {request.applications.map((app, index) => (
                    <label key={`${app.id ?? app.application}-${index}`} className="mis-select-row">
                      <input type="checkbox" checked={selectedApplications.includes(Number(app.id ?? index + 1))} onChange={(e) => {
                        const appId = Number(app.id ?? index + 1);
                        setSelectedApplications((prev) => e.target.checked ? [...prev, appId] : prev.filter((item) => item !== appId));
                      }} />
                      <span>{app.application}{app.permission ? ` - ${app.permission}` : ""}</span>
                    </label>
                  ))}
                </div>
              </div>

              {(request.others || []).length > 0 && (
                <div className="mis-selection-card">
                  <div className="mis-selection-head">
                    <label className="me-label">Other Requests</label>
                    <span>{selectedOthersCount}/{request.others?.length || 0} selected</span>
                  </div>
                  <div className="mis-selection-list">
                    {(request.others || []).map((item, index) => (
                      <label key={`${item.id ?? item.type}-${index}`} className="mis-select-row">
                        <input type="checkbox" checked={selectedOthers.includes(Number(item.id ?? index + 1))} onChange={(e) => {
                          const otherId = Number(item.id ?? index + 1);
                          setSelectedOthers((prev) => e.target.checked ? [...prev, otherId] : prev.filter((itemIndex) => itemIndex !== otherId));
                        }} />
                        <span>{item.type}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {action === "forward" && (
            <div className="mis-modal-row">
              <label className="me-label">Forward To Property</label>
              <select value={forwardToProperty} onChange={(e) => setForwardToProperty(e.target.value)}>
                <option value="">Select property</option>
                {availableForwardProperties.map((property) => (
                  <option key={property} value={property}>{property}</option>
                ))}
              </select>
              <div className="mis-field-hint">All admins under the selected property will receive and see this forwarded request.</div>
            </div>
          )}

          {action === "return" && activeForwarding && (
            <div className="mis-return-card">
              <div className="mis-return-label">Returning to</div>
              <div className="mis-return-name">
                {request.returnTargetProperty
                  ? `${request.returnTargetProperty}`
                  : activeForwarding.to_admin_property
                    ? `${activeForwarding.to_admin_property}`
                    : "All admins"}
              </div>
            </div>
          )}

          <div className="mis-modal-row mis-remarks">
            <label className="me-label">
              {action === "forward" ? "Forwarding Message" : action === "return" ? "Return Message" : "Remarks"}
            </label>
            <textarea
              placeholder={
                action === "forward"
                  ? "Add forwarding message"
                  : action === "return"
                    ? "Write the return message for the original admin"
                    : "Add remarks"
              }
              value={remarks}
              maxLength={250}
              onChange={e => setRemarks(e.target.value)}
            />
          </div>
          <div className="modal-action-button modal-action-button--inline">
            <button className="mark-complete" onClick={handleRequestSubmit} disabled={loading || isWaitingForReturn}>
              {loading ? "Processing..." : isActionCenterLocked ? "Waiting for Return" : action === "forward" ? "Forward Request" : action === "return" ? "Return Request" : "Complete Request"}
            </button>
          </div>
              </div>
            </fieldset>
          </>
        )}
      </section>

      {showConfirm && (
        <div className="confirm-overlay">
          <div className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
            <h3 id="confirm-modal-title">{confirmationTitle}</h3>
            <p>{confirmationText}</p>
            <div className="confirm-actions">
              <button className="confirm-yes" onClick={confirmSubmit} disabled={loading}>
                {loading ? "Processing..." : "Yes, Continue"}
              </button>
              <button className="confirm-no" onClick={() => setShowConfirm(false)} disabled={loading}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {showReturnDetailsBelow && latestForwarding?.status === "returned" && (
        <section className="mis-review-card mis-return-card">
          <div className="mis-card-head">
            <div>
              <div className="mis-card-kicker">Return details</div>
              <h3>Returned Request Info</h3>
            </div>
          </div>
          <div className="mis-return-meta">
            <div>
              <span>Returned By Admin</span>
              <strong>{latestForwarding.returned_by_admin_name || "Unknown admin"}</strong>
            </div>
            <div>
              <span>Returned By Property</span>
              <strong>{latestForwarding.returned_by_property || latestForwarding.to_admin_property || "Unknown property"}</strong>
            </div>
            <div>
              <span>Returned At</span>
              <strong>{formatLocalDate(latestForwarding.returned_at)}</strong>
            </div>
          </div>
          <div className="mis-forwarding-message-card mis-return-message-card">
            <div className="mis-forwarding-label">Return Message</div>
            <p>{latestForwarding.return_message || "No return message provided."}</p>
          </div>
        </section>
      )}
    </>
  );
}
