import { useState, useEffect } from "react";
import { ToastContainer, toast } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';
import "../design/Global.css";
import "../design/ManagerReview.css"
import "../design/PublicRequest.css";
import "../design/AdminReview.css";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useParams } from "react-router-dom";
import axios from "axios";


interface Application {
  application: string;
  permission: string;
  remarks: string;
}

interface Other {
  type: string;
  remarks: string;
}

interface Request {
  request_id: string;
  associate_name: string;
  department: string;
  property_employed?: string;
  position: string;
  date_hired: string;
  manager: string;
  approved_by_name?: string;
  approved_by_email?: string;
  created_at: string;
  applications: Application[];
  others?: Other[];
  status?: 'approved' | 'declined' | 'completed' | null;
  manager_comment?: string;
  approval_date: string;
  completed_at?: string;
}

export default function ManagerReview() {
  const { token } = useParams<{ token: string }>();
  const [request, setRequest] = useState<Request | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [decisionType, setDecisionType] = useState<boolean | null>(null);
  const [isFetching, setIsFetching] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [comment, setComment] = useState("");

  useEffect(() => {
    const requestToken = token?.trim();
    if (!requestToken) {
      setNotFound(true);
      setIsFetching(false);
      return;
    }

    let isCurrent = true;
    const controller = new AbortController();

    setIsFetching(true);
    setNotFound(false);
    setRequest(null);

    axios
      .get(`/api/requests/request/${requestToken}`, { signal: controller.signal })
      .then((res) => {
        if (!isCurrent) return;
        setRequest(res.data);
      })
      .catch((err) => {
        if (!isCurrent || err?.code === 'ERR_CANCELED' || axios.isCancel(err)) return;
        console.error("Failed to fetch request:", err);
        toast.error("Invalid or expired link");
        setNotFound(true);
      })
      .finally(() => {
        if (!isCurrent) return;
        setIsFetching(false);
      });

    return () => {
      isCurrent = false;
      controller.abort();
    };
  }, [token]);

  const formatDate = (val?: string) => {
    if (!val) return "";
    const d = new Date(val);
    return isNaN(d.getTime())
      ? val
      : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  const handleDecision = async (approved: boolean) => {
    if (!comment.trim()) {
      toast.error("Please enter a remark.");
      return;
    }

    setShowConfirm(false);
    setIsSubmitting(true);

    try {
      const response = await axios.post(`/api/requests/request/${token}/decision`, {
        approved,
        comment,
      });

      toast.success(approved
        ? "Request approved. MIS team has been notified."
        : "Request declined."
      );

      setRequest(prev => prev
        ? {
            ...prev,
            status: approved ? 'approved' : 'declined',
            manager_comment: comment,
            approved_by_name: response?.data?.approved_by_name || prev.approved_by_name,
            approved_by_email: response?.data?.approved_by_email || prev.approved_by_email,
          }
        : null
      );
    } catch (error) {
      console.error("Failed to submit decision", error);
      toast.error("Failed to submit decision.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmDecision = async () => {
    if (decisionType === null) return;
    await handleDecision(decisionType);
    setShowConfirm(false);
  };

  // Error state
  if (notFound && !isFetching) {
    return (
      <div className="error-container">
        <div className="error-card">
          <h2>⚠️ Invalid Request</h2>
          <p>This request could not be found or is no longer valid.</p>
          <p>Please contact MIS for assistance.</p>
        </div>
      </div>
    );
  }

  // Loading state
  if (isFetching || (!request && !notFound)) return null;

  if (!request) {
    return null;
  }

  const statusLabel = (request.status ?? 'pending').toUpperCase();
  const statusClass = (request.status ?? 'pending').toLowerCase();
  const decisionActor = (() => {
    const approver = String(request.approved_by_name || '').trim();
    const managerName = String(request.manager || '').trim();
    if (approver && managerName && approver.toLowerCase() !== managerName.toLowerCase()) {
      return approver;
    }
    return '';
  })();

  if (request.status === 'approved') {
    const approvedSteps = [
      {
        key: 'next',
        label: 'Next',
        title: 'Waiting for MIS completion',
        description: 'The request is now queued for MIS processing and completion.',
        detail: `Manager approved on ${formatDate(request.approval_date || request.created_at)}`,
        tone: 'forward',
      },
    ];

    return (
      <div className="public-request-shell">
        <Header />
        <main className="public-request-main">
          <div className="public-request-card admin-review-card">
            <div className="public-request-head">
              <div>
                <div className="public-request-kicker">Manager approved request</div>
                <h1 className="public-request-title">Access Authorization Review</h1>
              </div>
              <div className={`public-status-pill ${statusClass}`}>{statusLabel}</div>
            </div>

            <section className="admin-review-section">
              <h3>Associate Information</h3>
              <div className="admin-review-grid">
                <strong>Request ID</strong>
                <span>{request.request_id}</span>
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
                {decisionActor ? (
                  <>
                    <strong>Approved By</strong>
                    <span>{decisionActor}</span>
                  </>
                ) : null}
              </div>
            </section>

            <section className="admin-review-section">
              <h3>Process History</h3>
              <div className="mis-history-timeline">
                {approvedSteps.map((step) => (
                  <div key={step.key} className={`mis-history-step mis-history-step--${step.tone}`}>
                    <div className="mis-history-marker" aria-hidden="true" />
                    <div className="mis-history-card">
                      <div className="mis-history-head">
                        <span className="mis-history-label">{step.label}</span>
                        <span className="mis-history-detail">{step.detail}</span>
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

  if (request.status === 'completed') {
    const completedSteps = [
      {
        key: 'next',
        label: 'Next',
        title: 'Queued for MIS completion',
        description: 'The request proceeded to MIS after manager approval.',
        detail: `Manager approved on ${formatDate(request.approval_date || request.created_at)}`,
        tone: 'forward',
      },
      {
        key: 'complete',
        label: 'Complete',
        title: 'MIS already completed the request',
        description: 'Please coordinate with the associate for final handoff and confirmation.',
        detail: `MIS completed on ${formatDate(request.completed_at)}`,
        tone: 'complete',
      },
    ];

    return (
      <div className="public-request-shell">
        <Header />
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
                <span>{request.request_id}</span>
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
                {decisionActor ? (
                  <>
                    <strong>Approved By</strong>
                    <span>{decisionActor}</span>
                  </>
                ) : null}
              </div>
            </section>

            <section className="admin-review-section">
              <h3>Process History</h3>
              <div className="mis-history-timeline">
                {completedSteps.map((step) => (
                  <div key={step.key} className={`mis-history-step mis-history-step--${step.tone}`}>
                    <div className="mis-history-marker" aria-hidden="true" />
                    <div className="mis-history-card">
                      <div className="mis-history-head">
                        <span className="mis-history-label">{step.label}</span>
                        <span className="mis-history-detail">{step.detail}</span>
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

  // Already reviewed
  if (request.status === 'declined') {
    return (
      <div className="public-request-shell">
        <Header />
        <main className="public-request-main">
          <div className="public-request-card admin-review-card">
            <div className="public-request-head">
              <div>
                <div className="public-request-kicker">Manager declined request</div>
                <h1 className="public-request-title">Access Authorization Review</h1>
              </div>
              <div className={`public-status-pill ${statusClass}`}>{statusLabel}</div>
            </div>

            <section className="admin-review-section">
              <h3>Associate Information</h3>
              <div className="admin-review-grid">
                <strong>Request ID</strong>
                <span>{request.request_id}</span>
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
                {decisionActor ? (
                  <>
                    <strong>Reviewed By</strong>
                    <span>{decisionActor}</span>
                  </>
                ) : null}
              </div>
            </section>

            <section className="admin-review-section">
              <h3>Manager Remarks</h3>
              <p>{request.manager_comment || "No remarks provided."}</p>
            </section>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="mgr-page">
      <Header />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      <main className="mgr-review-shell">
        <div className="mgr-review-hero">
          <div className="mgr-review-hero-copy">
            <div>
              <div className="public-request-kicker">Manager review</div>
              <h1>Access Authorization Review</h1>
              <p>
                Validate associate details and requested access, then complete your decision from the action panel.
              </p>
            </div>
          </div>

          <div className="mgr-review-hero-status">
            <span className={`public-status-pill ${statusClass}`}>{statusLabel}</span>
            <div className="mgr-review-hero-meta">
              <div>
                <span>Request ID</span>
                <strong>{request.request_id}</strong>
              </div>
              <div>
                <span>Date Requested</span>
                <strong>{formatDate(request.created_at)}</strong>
              </div>
            </div>
          </div>
        </div>

        <div className="mgr-review-layout">
          <div className="mgr-review-main">
            <section className="mgr-review-card mgr-review-card--details">
              <div className="mgr-section-head">
                <div>
                  <div className="mgr-section-title">Associate Profile</div>
                </div>
              </div>
              <div className="mgr-review-grid">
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

            <section className="mgr-review-card mgr-review-card--access">
              <div className="mgr-section-head">
                <div>
                  <div className="mgr-section-title">Requested Access</div>
                </div>
              </div>
              <div className="mgr-request-list">
                {request.applications.map((app, index) => (
                  <div className="mgr-request-entry" key={index}>
                    <div className="mgr-request-entry-title">Application Request {index + 1}</div>
                    <div className="mgr-review-grid mgr-review-grid--request">
                      <strong>Application</strong>
                      <span>{app.application}</span>
                      <strong>Property</strong>
                      <span>{app.permission}</span>
                      <strong>Permission & Rights</strong>
                      <span>{app.remarks || 'No remarks provided.'}</span>
                    </div>
                  </div>
                ))}

                {request.others?.length ? (
                  <div className="mgr-other-req">
                    {request.others.map((item, index) => (
                      <div className="mgr-request-entry" key={index}>
                        <div className="mgr-request-entry-title">Other Request {index + 1}</div>
                        <div className="mgr-review-grid mgr-review-grid--request">
                          <strong>Type</strong>
                          <span>{item.type}</span>
                          <strong>Remarks</strong>
                          <span>{item.remarks || 'No remarks provided.'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
          </div>

          <aside className="mgr-review-sidebar">
            <section className="mgr-review-card mgr-action-card">
              <div className="mgr-section-head">
                <div>
                  <div className="mgr-section-kicker">Decision</div>
                  <h3>Manager Review</h3>
                </div>
              </div>
              <div className="mgr-decision-box">
                <label>Remarks <span style={{ color: 'red' }}>*</span></label>
                <textarea
                  rows={3}
                  maxLength={250}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Enter your remarks here..."
                  disabled={isSubmitting}
                />
              </div>

              <div className="mgr-action-buttons mgr-action-buttons--stack">
                <button
                  className="mgr-approve-btn"
                  onClick={() => { setDecisionType(true); setShowConfirm(true); }}
                  disabled={isSubmitting}
                >
                  APPROVE REQUEST
                </button>
                <button
                  className="mgr-decline-btn"
                  onClick={() => { setDecisionType(false); setShowConfirm(true); }}
                  disabled={isSubmitting}
                >
                  DECLINE REQUEST
                </button>
              </div>
            </section>
          </aside>
        </div>
      </main>

      {showConfirm && (
        <div className="confirm-overlay">
          <div className="confirm-modal">
            <h3>Are you sure?</h3>
            <p>
              {decisionType
                ? "You are about to APPROVE this request."
                : "You are about to DECLINE this request."}
            </p>
            <div className="confirm-actions">
              <button className="confirm-yes" onClick={confirmDecision} disabled={isSubmitting}>
                {isSubmitting ? "Processing..." : "Yes, Continue"}
              </button>
              <button className="cancel-btn" onClick={() => setShowConfirm(false)} disabled={isSubmitting}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
