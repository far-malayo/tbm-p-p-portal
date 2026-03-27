import { useState, useEffect } from "react";
import { ToastContainer, toast } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';
import "../design/Global.css";
import "../design/ManagerReview.css"
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useParams } from "react-router-dom";
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';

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
}

export default function ManagerReview() {
  const { token } = useParams<{ token: string }>();
  const [request, setRequest] = useState<Request | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [decisionType, setDecisionType] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (!token) return;

    axios.get(`${API_BASE}/api/requests/request/${token}`)
      .then(res => setRequest(res.data))
      .catch(err => {
        console.error("Failed to fetch request:", err);
        toast.error("Invalid or expired link");
        setNotFound(true);
      });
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
    setLoading(true);

    try {
      await axios.post(`${API_BASE}/api/requests/request/${token}/decision`, {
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
      setLoading(false);
    }
  };

  const confirmDecision = async () => {
    if (decisionType === null) return;
    await handleDecision(decisionType);
    setShowConfirm(false);
  };

  // Error state
  if (notFound || (!request && !loading)) {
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
  if (!request) {
    return (
      <div className="fullscreen-loader">
        <div className="loader-animation">
          <div></div><div></div><div></div><div></div>
        </div>
        <p>Loading request...</p>
      </div>
    );
  }

  // Already reviewed
  if (
  request.status === 'approved' ||
  request.status === 'declined' ||
  request.status === 'completed'
  ) {
    return (
      <div className="decision-page">
        <Header />
        <div className="decision-container">
          <div className={`decision-card ${request.status}`}>
            <div className="mgr-id-tag">
              REQ # {request.request_id}
            </div>

            <div className='decision-status-title'>
              <p className="decision-status">
                <strong>{request.status.toUpperCase()}</strong>
              </p>
              <h2 className="decision-title">Request has been reviewed</h2>
            </div>
            
            <div>
              <p>
                Associate Name: {request.associate_name}
              </p>
              <p>
                Department: {request.department}
              </p>
              <p className="decision-comment">
                Remarks: <em>{request.manager_comment || "No remarks provided."}</em>
              </p>
              
            </div>

            <p className="decision-date"><em>Approval Date: {formatDate(request.approval_date)}</em></p>
          
          </div>
        </div>
        <footer className="mgr-footer">
          © 2026 The Bellevue Manila - Access Authorization Form
        </footer>
      </div>
    );
  }

  return (
    <div>
      <Header />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      {loading && (
        <div className="fullscreen-loader">
          <div className="loader-animation">
            <div></div><div></div><div></div><div></div>
          </div>
          <p>Processing request...</p>
        </div>
      )}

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
              />
            </div>
          </section>

          <div className="mgr-action-buttons">
            <button
              className="mgr-approve-btn"
              onClick={() => { setDecisionType(true); setShowConfirm(true); }}
            >
              APPROVE REQUEST
            </button>
            <button
              className="mgr-decline-btn"
              onClick={() => { setDecisionType(false); setShowConfirm(true); }}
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
              <button className="confirm-yes" onClick={confirmDecision} disabled={loading}>
                {loading ? "Processing..." : "Yes, Continue"}
              </button>
              <button className="cancel-btn" onClick={() => setShowConfirm(false)} disabled={loading}>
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