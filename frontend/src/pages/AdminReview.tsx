import { useState, useEffect } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../design/AdminReview.css";
import "../design/Global.css";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useParams, useSearchParams } from "react-router-dom";
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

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
  associate_name: string;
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

  // ── Fetch the MIS request ─────────────────────────────────────────────────
  useEffect(() => {
    if (!token) {
      setErrorMsg("No token provided.");
      setPageState("error");
      return;
    }

    axios.get(`${API_BASE}/api/requests/mis/${token}`)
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
  }, [token]);

  // ── Auto-login when arriving from the repository ──────────────────────────
  // If ?fromAdmin=1 is present, the admin is already authenticated via session
  // cookie. Silently fetch their identity so the login modal is never shown.
  useEffect(() => {
    if (!fromAdmin) return;

    axios.get(`${API_BASE}/api/auth/me`, { withCredentials: true })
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

  const formatDate = (val?: string) => {
    if (!val) return "";
    const d = new Date(val);
    return isNaN(d.getTime())
      ? val
      : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  // ── Page states ───────────────────────────────────────────────────────────

  if (pageState === "loading") {
    return (
      <div className="fullscreen-loader">
        <div className="loader-animation">
          <div></div><div></div><div></div><div></div>
        </div>
        <p>Loading request...</p>
      </div>
    );
  }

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
      <div>
        {/* Keep admin header if arriving from the repository */}
        <Header isAdminMode={fromAdmin} />
        <div className="container">
          <div className="mis-container">
            <div className="mis-card">
              <h2 className="mis-title">ACCESS AUTHORIZATION REQUEST CREATION</h2>

              <section className="mis-associate-info">
                <h3>Associate Information</h3>
                <div className="mis-info-grid">
                  <label>Associate Name</label>
                  <input value={request.associate_name} readOnly />
                  <label>Department</label>
                  <input value={request.department} readOnly />
                  <label>Request Date</label>
                  <input value={formatDate(request.created_at)} readOnly />
                </div>
              </section>

              <section className="mis-completion-section">
                <h3>Request Completed</h3>
                <div className="mis-approval-grid">
                  <label>Completed By</label>
                  <input type="text" value={request.mis_name ?? ""} readOnly />
                  <label>Completion Date</label>
                  <input type="text" value={formatDate(request.completed_at)} readOnly />
                  <label>Remarks</label>
                  <textarea rows={2} value={request.mis_remarks ?? ""} readOnly />
                </div>
              </section>
            </div>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  // ── Active request view ───────────────────────────────────────────────────

  return (
    <div>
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
              <label>Associate Name</label>
              <input value={request.associate_name} readOnly />
              <label>Department</label>
              <input type="text" value={request.department} readOnly />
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
                  <label>Property & Permission | Rights</label>
                  <input type="text" value={app.permission} readOnly />
                </div>
                <div className="mis-remarks-row">
                  <label>Remarks</label>
                  <textarea rows={1} value={app.remarks} readOnly />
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
                      <textarea rows={1} value={item.remarks} readOnly />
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
              <label>Decision</label>
              <span className="mis-approved-badge">APPROVED</span>

              <label>Approval Date</label>
              <input
                className="mis-info-value"
                value={formatDate(request.approval_date ?? request.created_at)}
                readOnly
              />

              <label>Manager Remarks</label>
              <input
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
              {/* Extra details visible after login */}
              <section className="mis-associate-info">
                <h3>Full Associate Details</h3>
                <div className="mis-info-grid">
                  <label>Position</label>
                  <input type="text" value={request.position} readOnly />
                  <label>Date Hired</label>
                  <input type="text" value={formatDate(request.date_hired)} readOnly />
                  <label>Manager Name</label>
                  <input type="text" value={request.manager} readOnly />
                </div>
              </section>

              <div className="mis-btn-row">
                <p className="mis-login-notice">
                  Logged in as <strong>{loggedInAdmin.name}</strong>
                </p>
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
        `${API_BASE}/api/auth/login`,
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
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCredChange = (index: number, field: "username" | "password", value: string) => {
    const next = [...creds];
    next[index] = { ...next[index], [field]: value };
    setCreds(next);
  };

  const handleComplete = async () => {
    if (!remarks.trim()) {
      toast.error("Please enter remarks");
      return;
    }

    setLoading(true);
    try {
      await axios.post(
        `${API_BASE}/api/requests/mis/${token}/complete`,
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
    } catch (err) {
      console.error("Failed to complete request", err);
      toast.error("Failed to complete request");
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
            <p className="app-title">[{app.application.toUpperCase()}]</p>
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
              <input
                type="password"
                placeholder="password"
                maxLength={50}
                value={creds[i].password}
                onChange={e => handleCredChange(i, "password", e.target.value)}
              />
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