import { useState, useEffect, useRef } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../design/PublicRequest.css";
import "../design/AdminReview.css";
import "../design/Global.css";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useParams, useSearchParams } from "react-router-dom";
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

interface Admin {
  id: number;
  name: string;
  email: string;
}

interface MISRequest {
  request_id?: string;
  associate_name: string;
  requester_email?: string;
  department: string;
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
  expiresAt?: string | null;
}

type PageState = "loading" | "loaded" | "error";

export default function MISReview() {
  const { token } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const fromAdmin = searchParams.get("fromAdmin") === "1";

  const [request, setRequest]     = useState<MISRequest | null>(null);
  const [pageState, setPageState] = useState<PageState>("loading");
  const [errorMsg, setErrorMsg]   = useState("");

  // Auth state — kept only in memory, never persisted
  const [loggedInAdmin, setLoggedInAdmin] = useState<Admin | null>(null);
  const [authToken, setAuthToken]         = useState<string>("");

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showPopup, setShowPopup]           = useState(false);
  const alreadyCreatedToastShown            = useRef(false);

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
        setRequest(requestData);
        setPageState("loaded");
      })
      .catch(err => {
        console.error("Failed to fetch MIS request:", err);
        setErrorMsg(err.response?.data?.error || err.message || "Unknown error");
        setPageState("error");
      });
  }, [token, fromAdmin]);

  // ── Auto-login when arriving from the repository ──────────────────────────
  // If ?fromAdmin=1 is present, the admin is already authenticated via session
  // cookie. Silently fetch their identity so the login modal is never shown.
  useEffect(() => {
    if (!fromAdmin) return;

    axios.get(`/api/auth/me`, { withCredentials: true })
      .then(res => {
        setLoggedInAdmin(res.data);
        // authToken stays empty — the session cookie is used instead for /complete
        setAuthToken("");
      })
      .catch(() => {
        // Session expired or cookie missing — fall back to manual login
        toast.info("Session expired. Please log in to continue.");
      });
  }, [fromAdmin]);

  useEffect(() => {
    if (
      pageState !== "loaded" ||
      !fromAdmin ||
      request?.status !== "completed" ||
      alreadyCreatedToastShown.current
    ) {
      return;
    }

    toast.info("Access has already been created for this request.");
    alreadyCreatedToastShown.current = true;
  }, [pageState, fromAdmin, request?.status]);

  const formatDate = (val?: string) => {
    if (!val) return "";
    const d = new Date(val);
    return isNaN(d.getTime())
      ? val
      : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  const statusLabel = (request?.status ?? "approved").toUpperCase();
  const statusClass = (request?.status ?? "approved").toLowerCase();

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
    return (
      <div className="public-request-shell">
        <Header isAdminMode={fromAdmin} />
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
                <strong>Position</strong>
                <span>{request.position}</span>
                <strong>Date Hired</strong>
                <span>{formatDate(request.date_hired)}</span>
                <strong>Manager Name</strong>
                <span>{request.manager}</span>
                
              </div>
            </section>

            <section className="admin-review-section">
              <h3>Request Completed</h3>
              <div className="admin-review-grid">
                <strong>Completed By</strong>
                <span>{request.mis_name ?? ""}</span>
                <strong>Completion Date</strong>
                <span>{formatDate(request.completed_at)}</span>
                {request.expiresAt ? (
                  <>
                    
                  </>
                ) : null}
                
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
    <div className="mis-main">
      <Header isAdminMode={!!loggedInAdmin} />

      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      <div className="mis-container">
        <div className="mis-card">
          <h2 className="mis-title">ACCESS AUTHORIZATION REQUEST CREATION</h2>

          {/* Always visible: basic associate info */}
          <section className="mis-associate-info">
            <h3>Associate Information</h3>
            <div className="mis-info-grid">
              {loggedInAdmin ? (
                <>
                  <label>Request ID</label>
                  <input type="text" value={request.request_id ?? ""} readOnly />
                </>
              ) : null}
              <label>Associate Name</label>
              <input value={request.associate_name} readOnly />
              {loggedInAdmin ? (
                <>
                  <label>Requester Email</label>
                  <input type="text" value={request.requester_email?.trim() || "Not provided"} readOnly />
                </>
              ) : null}
              <label>Department</label>
              <input type="text" value={request.department} readOnly />
              {loggedInAdmin ? (
                <>
                  <label>Position</label>
                  <input type="text" value={request.position} readOnly />
                  <label>Date Hired</label>
                  <input type="text" value={formatDate(request.date_hired)} readOnly />
                </>
              ) : null}
              <label>Request Date</label>
              <input type="text" value={formatDate(request.created_at)} readOnly />
            </div>
          </section>

          {/* Always visible: access requests */}
          <section className="mis-access-requests">
            <h3>Access Requests</h3>

            {request.applications.map((app, i) => (
              <div className="mis-request-entry" key={i}>
                <div className="mis-app-row">
                  <label>Application</label>
                  <input type="text" value={app.application} readOnly />
                  <label>Property</label>
                  <input type="text" value={app.permission} readOnly />
                </div>
                <div className="mis-remarks-row">
                  <label>Remarks</label>
                  <textarea value={app.remarks} readOnly />
                </div>
              </div>
            ))}

            {request.others?.length ? (
              <div className="mis-other-req">
                {request.others.map((item, i) => (
                  <div className="mis-request-entry" key={i}>
                    <div className="mis-other-row">
                      <label>Others</label>
                      <input type="text" value={item.type} readOnly />
                      <label>Remarks</label>
                      <textarea value={item.remarks} readOnly />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          {/* Always visible: manager approval */}
          <section className="mis-approval-section">
            <h3>Manager Approval Information</h3>
            <div className="mis-approval-grid">
              <label>Manager Name</label>
              <input
                className="mis-info-value"
                value={request.manager}
                readOnly
              />

              <label>Decision</label>
              <span className="mis-approved-badge">APPROVED</span>

              <label>Approval Date</label>
              <input
                className="mis-info-value"
                value={formatDate(request.approval_date ?? request.created_at)}
                readOnly
              />

              <label>Manager Remarks</label>
              <textarea
                className="mis-info-value"
                value={request.manager_comment ?? ""}
                readOnly
              />
            </div>
          </section>

          {/* Auth-gated section */}
          {!loggedInAdmin ? (
            <div className="mis-btn-row">
              <button className="mis-create-btn" onClick={() => setShowLoginModal(true)}>
                Log In to Create Access
              </button>
            </div>
          ) : (
            <>
              <div className="mis-auth-banner">
                <span className="mis-auth-label">Logged in as</span>
                <strong>{loggedInAdmin.name}</strong>
              </div>

              <div className="mis-btn-row">
                <button className="mis-create-btn" onClick={() => setShowPopup(true)}>
                  Create Access
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Login modal — only shown when NOT arriving from the repository */}
      {showLoginModal && (
        <LoginModal
          onClose={() => setShowLoginModal(false)}
          onSuccess={(admin, token) => {
            setLoggedInAdmin(admin);
            setAuthToken(token);
            setShowLoginModal(false);
            toast.success(`Welcome, ${admin.name}`);
          }}
        />
      )}

      {/* Account creation popup */}
      {showPopup && loggedInAdmin && (
        <AccountCreationPopup
          token={token!}
          authToken={authToken}
          applications={request.applications}
          loggedInAdmin={loggedInAdmin}
          onClose={() => setShowPopup(false)}
          onComplete={(remarks) => {
            setRequest(prev => prev ? {
              ...prev,
              status: "completed",
              mis_name: loggedInAdmin.name,
              completed_at: new Date().toISOString(),
              mis_remarks: remarks,
            } : null);
          }}
        />
      )}

      <Footer />
    </div>
  );
}

// ── Login Modal ───────────────────────────────────────────────────────────────

function LoginModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: (admin: Admin, token: string) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading]   = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      toast.error("Please enter username and password");
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(
        `/api/auth/login`,
        { username, password },
        { withCredentials: true }
      );

      const { token, user } = res.data;
      onSuccess(user, token);
    } catch (err: any) {
      console.error("Login failed:", err);
      toast.error(err.response?.data?.message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="confirm-overlay">
      <div className="confirm-modal">
        <h3>MIS Login</h3>
        <p>Log in to proceed with access creation.</p>

        <div className="mis-modal-row">
          <label className="me-label">Username</label>
          <input
            type="text"
            placeholder="Enter username"
            value={username}
            onChange={e => setUsername(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleLogin()}
          />
        </div>

        <div className="mis-modal-row">
          <label className="me-label">Password</label>
          <input
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleLogin()}
          />
        </div>

        <div className="confirm-actions">
          <button className="confirm-yes" onClick={handleLogin} disabled={loading}>
            {loading ? "Logging in..." : "Log In"}
          </button>
          <button className="confirm-no" onClick={onClose} disabled={loading}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Account Creation Popup ────────────────────────────────────────────────────

function AccountCreationPopup({
  token,
  authToken,
  applications,
  loggedInAdmin,
  onClose,
  onComplete,
}: {
  token: string;
  authToken: string;
  applications: Application[];
  loggedInAdmin: Admin;
  onClose: () => void;
  onComplete: (remarks: string) => void;
}) {
  const [creds, setCreds] = useState<{ username: string; password: string }[]>(
    applications.map(() => ({ username: "", password: "" }))
  );
  const [showPasswords, setShowPasswords] = useState<boolean[]>(
    applications.map(() => false)
  );
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCredChange = (index: number, field: "username" | "password", value: string) => {
    const next = [...creds];
    next[index] = { ...next[index], [field]: value };
    setCreds(next);
  };

  const togglePasswordVisibility = (index: number) => {
    setShowPasswords(prev => prev.map((visible, i) => (i === index ? !visible : visible)));
  };

  const handleComplete = async () => {
    if (!remarks.trim()) {
      toast.error("Please enter remarks");
      return;
    }

    setLoading(true);
    try {
      await axios.post(
        `/api/requests/mis/${token}/complete`,
        {
          misPersonnel: loggedInAdmin.id,
          remarks,
          credentials: applications.map((app, i) => ({
            application: app.application,
            username: creds[i].username,
            password: creds[i].password,
          })),
        },
        {
          // Send Bearer token if available (email link flow),
          // otherwise rely on the session cookie (repository flow).
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
          withCredentials: true,
        }
      );

      toast.success("Request successfully completed");
      onComplete(remarks);
      onClose();
    } catch (err: any) {
      console.error("Failed to complete request", err);
      const statusCode = err?.response?.status;
      const serverMessage = err?.response?.data?.error || err?.response?.data?.message;

      if (statusCode === 409 || /already|completed/i.test(serverMessage || "")) {
        toast.info(serverMessage || "Access has already been created for this request.");
      } else {
        toast.error(serverMessage || "Failed to complete request");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mis-overlay">
      <div className="mis-modal">
        <h3 className="me-modal-title">Account Creation</h3>

        <div className="mis-modal-row">
          <label className="me-label">MIS In-charge</label>
          <input type="text" value={loggedInAdmin.name} readOnly />
        </div>

        {applications.map((app, i) => (
          <div key={i}>
            <p className="app-title">
              {app.application.toUpperCase()}
              {app.permission ? ` - ${app.permission}` : " - Property not set"}
            </p>
            <div className="mis-modal-row">
              <label className="me-label">Username</label>
              <input
                placeholder="username"
                maxLength={50}
                value={creds[i].username}
                onChange={e => handleCredChange(i, "username", e.target.value)}
              />
            </div>
            <div className="mis-modal-row">
              <label className="me-label">Password</label>
              <div className="mis-pw-wrap">
                <input
                  type={showPasswords[i] ? "text" : "password"}
                  placeholder="password"
                  maxLength={50}
                  value={creds[i].password}
                  onChange={e => handleCredChange(i, "password", e.target.value)}
                />
                <button
                  type="button"
                  className="mis-pw-toggle"
                  onClick={() => togglePasswordVisibility(i)}
                >
                  {showPasswords[i] ? "Hide" : "Show"}
                </button>
              </div>
            </div>
          </div>
        ))}

        <div className="mis-modal-row mis-remarks">
          <label className="me-label">MIS In-charge Remarks</label>
          <textarea
            placeholder="Add remarks"
            value={remarks}
            maxLength={250}
            onChange={e => setRemarks(e.target.value)}
          />
        </div>

        <div className="modal-action-button">
          <button className="mark-complete" onClick={handleComplete} disabled={loading}>
            {loading ? "Processing..." : "Mark as Complete"}
          </button>
          <button className="complete-cancel" onClick={onClose} disabled={loading}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
