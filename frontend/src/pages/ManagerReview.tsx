import { useState, useEffect } from "react";
import { ToastContainer, toast } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';
import "../design/Global.css";
import "../design/ManagerReview.css"
import "../design/PublicRequest.css";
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
  position: string;
  date_hired: string;
  manager: string;
  created_at: string;
  applications: Application[];
  others?: Other[];
  status?: 'approved' | 'declined' | 'completed' | null;
  manager_comment?: string;
  approval_date: string;
  reviewExpiresAt?: string | null;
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
      await axios.post(`/api/requests/request/${token}/decision`, {
        approved,
        comment,
      });

      toast.success(approved
        ? "Request approved. MIS team has been notified."
        : "Request declined."
      );

      setRequest(prev => prev
        ? { ...prev, status: approved ? 'approved' : 'declined', manager_comment: comment }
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

  // Already reviewed
  if (
  request.status === 'approved' ||
  request.status === 'declined' ||
  request.status === 'completed'
  ) {
    const reviewedCallout =
      request.status === 'approved'
        ? 'This request has been approved and is waiting for MIS completion.'
        : request.status === 'declined'
          ? 'This request was declined by the manager.'
          : 'This request has been completed by MIS.';

    return (
      <div className="public-request-shell">
        <Header />
        <main className="public-request-main">
          <div className="public-request-card">
            <div className="public-request-head">
              <div>
                <div className="public-request-kicker">Manager review summary</div>
                <h1 className="public-request-title">Request has been reviewed</h1>
              </div>
              <div className={`public-status-pill ${request.status.toLowerCase()}`}>{request.status}</div>
            </div>

            <div className="public-status-card">
              <div className="public-status-meta">
                <span><strong>Reference:</strong> {request.request_id}</span>
                <span><strong>Associate:</strong> {request.associate_name}</span>
                <span><strong>Department:</strong> {request.department}</span>
                <span><strong>Approval Date:</strong> {formatDate(request.approval_date)}</span>
              </div>

              <div className="public-callout">{reviewedCallout}</div>

              <p>
                <strong>Manager remarks:</strong> <em>{request.manager_comment || "No remarks provided."}</em>
              </p>
              {request.reviewExpiresAt && (
                <p>
                  
                </p>
              )}
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="mgr-main">
      <Header />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      <div className="mgr-container">
        <div className="mgr-card">
          {/* Database Request ID Display */}
          <div className="mgr-request-tag">
            REQ # {request.request_id}
          </div>

          <h2 className="mgr-title">ACCESS AUTHORIZATION REQUEST REVIEW</h2>

          <section className="mgr-associate-info">
            <h3>Associate Information</h3>
            <div className="mgr-info-grid">
              <label>Associate Name</label>
              <input type="text" value={request.associate_name} readOnly />

              <label>Department</label>
              <input type="text" value={request.department} readOnly />

              <label>Position</label>
              <input type="text" value={request.position} readOnly />

              <label>Date Hired</label>
              <input type="text" value={formatDate(request.date_hired)} readOnly />

              <label>Manager Name</label>
              <input type="text" value={request.manager} readOnly />

              <label>Request Date</label>
              <input type="text" value={formatDate(request.created_at)} readOnly />
            </div>
          </section>

          <section className="mgr-access-requests">
            <h3>Access Requests</h3>
            {request.applications.map((app, index) => (
              <div className="mgr-request-entry" key={index}>
                <div className="mgr-app-row">
                  <label>Application</label>
                  <input type="text" value={app.application} readOnly />

                  <label>Property & Permission | Rights</label>
                  <input type="text" value={app.permission} readOnly />
                </div>
                <div className="mgr-remarks-row">
                  <label>Remarks</label>
                  <textarea rows={1} value={app.remarks} readOnly />
                </div>
              </div>
            ))}

            {request.others?.length ? (
              <div className="mgr-other-req">
                {request.others.map((item, index) => (
                  <div className="mgr-request-entry" key={index}>
                    <div className="mgr-other-row">
                      <label>Others</label>
                      <input type="text" value={item.type} readOnly />

                      <label>Remarks</label>
                      <textarea rows={1} value={item.remarks} readOnly />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          <section className="mgr-decision-section">
            <h3>Manager Decision</h3>
            <div className="mgr-decision-row">
              <label>Remarks <span style={{ color: 'red' }}>*</span></label>
              <textarea
                rows={2}
                maxLength={250}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Enter your remarks here..."
                disabled={isSubmitting}
              />
            </div>
          </section>

          <div className="mgr-action-buttons">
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
        </div>
      </div>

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
