import { useState, useEffect } from "react";
import { ToastContainer, toast } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';
import axios from "axios";
import "../design/Global.css";
import "../design/AdminAccounts.css";
import Header from "../components/AdminHeader";
import Footer from "../components/Footer";


/* ─── Types ────────────────────────────────────────────────── */
interface AdminRecord {
  id: number;
  name: string;
  email: string;
  username: string;
  role: string;
  property_employed?: string;
  created_at: string;
}

interface AdminForm {
  name: string;
  email: string;
  username: string;
  property_employed: string;
  password: string;
  confirmPassword: string;
  role: string;
}

const EMPTY_FORM: AdminForm = {
  name: "",
  email: "",
  username: "",
  property_employed: "Bellevue Manila",
  password: "",
  confirmPassword: "",
  role: "admin",
};

/* ─── Helpers ───────────────────────────────────────────────── */
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function RoleBadge({ role }: { role: string }) {
  const isSuperAdmin = role === "superadmin";
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 10px",
        borderRadius: "20px",
        fontSize: "0.72rem",
        fontWeight: 700,
        letterSpacing: "1.5px",
        textTransform: "uppercase",
        background: isSuperAdmin
          ? "linear-gradient(90deg,#b8963e,#d4a94a)"
          : "rgba(184,150,62,0.12)",
        color: isSuperAdmin ? "#fff" : "#b8963e",
        border: isSuperAdmin ? "none" : "1px solid rgba(184,150,62,0.35)",
      }}
    >
      {isSuperAdmin ? "Super Admin" : "Admin"}
    </span>
  );
}


/* ═══════════════════════════════════════════════════════════════
   COMPONENT
═══════════════════════════════════════════════════════════════ */
export default function AdminAccounts() {
  const [me, setMe] = useState<AdminRecord | null>(null);

  /* My-account edit state */
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<Omit<AdminForm, "role" | "confirmPassword"> & { role: string; confirmPassword: string }>({ ...EMPTY_FORM });
  const [showPw, setShowPw] = useState(false);
  const [showCPw, setShowCPw] = useState(false);
  const [saving, setSaving] = useState(false);

  /* Create admin state (superadmin only) */
  const [createForm, setCreateForm] = useState<AdminForm>({ ...EMPTY_FORM });
  const [showCrPw, setShowCrPw] = useState(false);
  const [showCrCPw, setShowCrCPw] = useState(false);
  const [creating, setCreating] = useState(false);

  /* Admin list (superadmin only) */
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [editingRow, setEditingRow] = useState<number | null>(null);
  const [rowDraft, setRowDraft] = useState<Partial<AdminRecord & { password: string }>>({});
  const [deleteTarget, setDeleteTarget] = useState<AdminRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [properties, setProperties] = useState<string[]>([
    "Bellevue Manila", "Bellevue Bohol", "B Hotel Alabang", "B Hotel QC"
  ]);
  const [defaultProperty, setDefaultProperty] = useState("Bellevue Manila");

  /* ── Fetch current user ── */
  useEffect(() => {
    axios
      .get<AdminRecord>(`/api/auth/me`, { withCredentials: true })
      .then(r => {
        setMe(r.data);
        setEditForm({
          name: r.data.name,
          email: r.data.email,
          username: r.data.username,
          property_employed: r.data.property_employed || defaultProperty,
          role: r.data.role,
          password: "",
          confirmPassword: "",
        });
      })
      .catch(() => toast.error("Could not load your account info"));
  }, []);

  /* ── Fetch all admins if superadmin ── */
  useEffect(() => {
    if (me?.role !== "superadmin") return;
    setListLoading(true);
    axios
      .get<AdminRecord[]>(`/api/admins`, { withCredentials: true })
      .then(r => setAdmins(r.data))
      .catch(() => toast.error("Could not load admin list"))
      .finally(() => setListLoading(false));
  }, [me]);

  useEffect(() => {
    axios
      .get(`/api/dropdowns`)
      .then((res) => {
        const propertyOptions = Array.isArray(res.data?.property)
          ? res.data.property.map((item: { value: string; is_default?: boolean }) => ({
              value: item.value,
              is_default: Boolean(item.is_default),
            }))
          : [];
        const nextProperties = propertyOptions.map((item: { value: string; is_default?: boolean }) => item.value);
        const nextDefaultProperty = propertyOptions.find((item: { value: string; is_default?: boolean }) => item.is_default)?.value ?? nextProperties[0] ?? "Bellevue Manila";

        if (nextProperties.length) {
          setProperties(nextProperties);
        }
        setDefaultProperty(nextDefaultProperty);
        setEditForm((prev) => ({
          ...prev,
          property_employed: prev.property_employed || nextDefaultProperty,
        }));
        setCreateForm((prev) => ({
          ...prev,
          property_employed: prev.property_employed || nextDefaultProperty,
        }));
      })
      .catch(() => {
        // Keep fallback properties if dropdown API fails.
        setDefaultProperty("Bellevue Manila");
      });
  }, []);

  /* ── Helpers ── */
  const updateEdit = (k: keyof typeof editForm, v: string) =>
    setEditForm(p => ({ ...p, [k]: v }));

  const updateCreate = (k: keyof AdminForm, v: string) =>
    setCreateForm(p => ({ ...p, [k]: v }));

  /* ── Validate helpers ── */
  const validateEdit = () => {
    if (!editForm.name.trim() || editForm.name.trim().length < 3) {
      toast.warning("Name must be at least 3 characters"); return false;
    }
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(editForm.email)) {
      toast.warning("Invalid email address"); return false;
    }
    if (!editForm.username.trim() || editForm.username.trim().length < 3) {
      toast.warning("Username must be at least 3 characters"); return false;
    }
    if (!editForm.property_employed.trim()) {
      toast.warning("Property employed is required"); return false;
    }
    if (editForm.password) {
      if (editForm.password.length < 8) {
        toast.warning("Password must be at least 8 characters"); return false;
      }
      if (editForm.password !== editForm.confirmPassword) {
        toast.error("Passwords do not match"); return false;
      }
    }
    return true;
  };

  const validateCreate = () => {
    if (!createForm.name.trim() || createForm.name.trim().length < 3) {
      toast.warning("Name must be at least 3 characters"); return false;
    }
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(createForm.email)) {
      toast.warning("Invalid email address"); return false;
    }
    if (!createForm.username.trim() || createForm.username.trim().length < 3) {
      toast.warning("Username must be at least 3 characters"); return false;
    }
    if (!createForm.property_employed.trim()) {
      toast.warning("Property employed is required"); return false;
    }
    if (!createForm.password || createForm.password.length < 8) {
      toast.warning("Password must be at least 8 characters"); return false;
    }
    if (createForm.password !== createForm.confirmPassword) {
      toast.error("Passwords do not match"); return false;
    }
    return true;
  };

  /* ── Save own account edits ── */
  const handleSaveEdit = async () => {
    if (!validateEdit() || !me) return;
    setSaving(true);
    try {
      const payload: Record<string, string> = {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        username: editForm.username.trim(),
        property_employed: editForm.property_employed.trim(),
        role: editForm.role,
      };
      if (editForm.password) payload.password = editForm.password;

      const { data } = await axios.put<{ admin: AdminRecord }>(
        `/api/admins/${me.id}`,
        payload,
        { withCredentials: true }
      );
      setMe(data.admin);
      setEditForm(p => ({ ...p, password: "", confirmPassword: "" }));
      setEditOpen(false);
      toast.success("Account updated successfully");
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to save changes");
    } finally {
      setSaving(false);
    }
  };

  /* ── Create admin ── */
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCreate()) return;
    setCreating(true);
    try {
      await axios.post(
        `/api/admins`,
        {
          name: createForm.name.trim(),
          email: createForm.email.trim(),
          username: createForm.username.trim(),
          property_employed: createForm.property_employed.trim(),
          password: createForm.password,
          role: createForm.role,
        },
        { withCredentials: true }
      );
      toast.success(`Admin "${createForm.name}" created`);
      setCreateForm({ ...EMPTY_FORM, property_employed: defaultProperty });
      // Refresh list
      const { data } = await axios.get<AdminRecord[]>(
        `/api/admins`,
        { withCredentials: true }
      );
      setAdmins(data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to create admin");
    } finally {
      setCreating(false);
    }
  };

  /* ── Inline row edit (superadmin editing other admins) ── */
  const startRowEdit = (a: AdminRecord) => {
    setEditingRow(a.id);
    setRowDraft({ name: a.name, email: a.email, username: a.username, property_employed: a.property_employed || defaultProperty, role: a.role, password: "" });
  };
  const cancelRowEdit = () => { setEditingRow(null); setRowDraft({}); };

  const saveRowEdit = async (id: number) => {
    setSaving(true);
    try {
      const payload: Record<string, string> = {
        name: rowDraft.name || "",
        email: rowDraft.email || "",
        username: rowDraft.username || "",
        property_employed: rowDraft.property_employed || defaultProperty,
        role: rowDraft.role || "admin",
      };
      if (rowDraft.password) payload.password = rowDraft.password;
      const { data } = await axios.put<{ admin: AdminRecord }>(
        `/api/admins/${id}`,
        payload,
        { withCredentials: true }
      );
      setAdmins(prev => prev.map(a => (a.id === id ? data.admin : a)));
      cancelRowEdit();
      toast.success("Admin updated");
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to update");
    } finally {
      setSaving(false);
    }
  };

  /* ── Delete admin ── */
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await axios.delete(`/api/admins/${deleteTarget.id}`, { withCredentials: true });
      setAdmins(prev => prev.filter(a => a.id !== deleteTarget.id));
      toast.success(`Admin "${deleteTarget.name}" deleted`);
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to delete");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const isSuperAdmin = me?.role === "superadmin";

  /* ─────────────────── RENDER ─────────────────── */
  return (
    <div className="aa">
      <Header activePage="admin-account" />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      <div className="aa-page">

        {/* ── My Account Card ── */}
        <div className="aa-profile-card">
          <h2>My Account</h2>

          {me ? (
            <>
              <div className="aa-profile-grid">
                <div className="aa-profile-field">
                  <label>Full Name</label>
                  <p>{me.name}</p>
                </div>
                <div className="aa-profile-field">
                  <label>Email</label>
                  <p>{me.email}</p>
                </div>
                <div className="aa-profile-field">
                  <label>Username</label>
                  <p>{me.username}</p>
                </div>
                <div className="aa-profile-field">
                  <label>Role</label>
                  <p><RoleBadge role={me.role} /></p>
                </div>
                <div className="aa-profile-field">
                  <label>Property Employed</label>
                  <p>{me.property_employed || "-"}</p>
                </div>
                <div className="aa-profile-field">
                  <label>Member Since</label>
                  <p>{fmtDate(me.created_at)}</p>
                </div>
              </div>

              <button
                className={`aa-edit-toggle${editOpen ? " active" : ""}`}
                onClick={() => setEditOpen(p => !p)}
              >
                {editOpen ? "✕ Cancel Edit" : "✎ Edit My Account"}
              </button>

              <div className={`aa-edit-panel${editOpen ? " open" : ""}`}>
                <div className="aa-edit-form">
                  <div className="aa-row">
                    <div className="aa-field">
                      <label>Full Name</label>
                      <input
                        value={editForm.name}
                        onChange={e => updateEdit("name", e.target.value)}
                        maxLength={100}
                      />
                    </div>
                    <div className="aa-field">
                      <label>Email</label>
                      <input
                        type="email"
                        value={editForm.email}
                        onChange={e => updateEdit("email", e.target.value)}
                        maxLength={100}
                      />
                    </div>
                  </div>
                  <div className="aa-row">
                    <div className="aa-field">
                      <label>Username</label>
                      <input
                        value={editForm.username}
                        onChange={e => updateEdit("username", e.target.value)}
                        maxLength={50}
                      />
                    </div>
                    {isSuperAdmin && (
                      <div className="aa-field">
                        <label>Role</label>
                        <select value={editForm.role} onChange={e => updateEdit("role", e.target.value)}>
                          <option value="admin">Admin</option>
                          <option value="superadmin">Super Admin</option>
                        </select>
                      </div>
                    )}
                  </div>
                  <div className="aa-row">
                    <div className="aa-field">
                      <label>New Password <span style={{ color: "#aaa", fontSize: "0.65rem" }}>(leave blank to keep current)</span></label>
                      <div className="aa-pw-wrap">
                        <input
                          type={showPw ? "text" : "password"}
                          placeholder="Min. 8 characters"
                          value={editForm.password}
                          onChange={e => updateEdit("password", e.target.value)}
                          maxLength={100}
                        />
                        <button type="button" className="aa-pw-toggle" onClick={() => setShowPw(p => !p)}>
                          {showPw ? "Hide" : "Show"}
                        </button>
                      </div>
                    </div>
                    <div className="aa-field">
                      <label>Confirm New Password</label>
                      <div className="aa-pw-wrap">
                        <input
                          type={showCPw ? "text" : "password"}
                          placeholder="Re-enter password"
                          value={editForm.confirmPassword}
                          onChange={e => updateEdit("confirmPassword", e.target.value)}
                          maxLength={100}
                        />
                        <button type="button" className="aa-pw-toggle" onClick={() => setShowCPw(p => !p)}>
                          {showCPw ? "Hide" : "Show"}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="aa-edit-actions">
                    <button className="aa-btn-save" onClick={handleSaveEdit} disabled={saving}>
                      {saving ? "Saving…" : "Save Changes"}
                    </button>
                    <button className="aa-btn-cancel" onClick={() => setEditOpen(false)}>Cancel</button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <p style={{ color: "#aaa", fontStyle: "italic" }}>Loading…</p>
          )}
        </div>

        {/* ── Create Admin + Admin List (superadmin only) ── */}
        {isSuperAdmin && (
          <>
            {/* Create Admin */}
            <div className="aa-section-head">
              <h2>Create Admin Account</h2>
              <span className="aa-section-rule" />
            </div>

            <div className="aa-create-card">
              <form onSubmit={handleCreate}>
                <div className="aa-row">
                  <div className="aa-field">
                    <label>Full Name <span style={{ color: "red" }}>*</span></label>
                    <input
                      placeholder="e.g. Juan dela Cruz"
                      value={createForm.name}
                      onChange={e => updateCreate("name", e.target.value)}
                      maxLength={100}
                    />
                  </div>
                  <div className="aa-field">
                    <label>Email <span style={{ color: "red" }}>*</span></label>
                    <input
                      type="email"
                      placeholder="e.g. jdelacruz@thebellevue.com"
                      value={createForm.email}
                      onChange={e => updateCreate("email", e.target.value)}
                      maxLength={100}
                    />
                  </div>
                </div>
                <div className="aa-row">
                  <div className="aa-field">
                    <label>Username <span style={{ color: "red" }}>*</span></label>
                    <input
                      placeholder="e.g. jdelacruz"
                      value={createForm.username}
                      onChange={e => updateCreate("username", e.target.value)}
                      maxLength={50}
                    />
                  </div>
                  <div className="aa-field">
                    <label>Property Employed <span style={{ color: "red" }}>*</span></label>
                    <select value={createForm.property_employed} onChange={e => updateCreate("property_employed", e.target.value)}>
                      <option value="">Select Property</option>
                      {properties.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                </div>
                <div className="aa-row">
                  <div className="aa-field">
                    <label>Role <span style={{ color: "red" }}>*</span></label>
                    <select value={createForm.role} onChange={e => updateCreate("role", e.target.value)}>
                      <option value="admin">Admin</option>
                      <option value="superadmin">Super Admin</option>
                    </select>
                  </div>
                </div>
                <div className="aa-row">
                  <div className="aa-field">
                    <label>Password <span style={{ color: "red" }}>*</span></label>
                    <div className="aa-pw-wrap">
                      <input
                        type={showCrPw ? "text" : "password"}
                        placeholder="Min. 8 characters"
                        value={createForm.password}
                        onChange={e => updateCreate("password", e.target.value)}
                        maxLength={100}
                      />
                      <button type="button" className="aa-pw-toggle" onClick={() => setShowCrPw(p => !p)}>
                        {showCrPw ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>
                  <div className="aa-field">
                    <label>Confirm Password <span style={{ color: "red" }}>*</span></label>
                    <div className="aa-pw-wrap">
                      <input
                        type={showCrCPw ? "text" : "password"}
                        placeholder="Re-enter password"
                        value={createForm.confirmPassword}
                        onChange={e => updateCreate("confirmPassword", e.target.value)}
                        maxLength={100}
                      />
                      <button type="button" className="aa-pw-toggle" onClick={() => setShowCrCPw(p => !p)}>
                        {showCrCPw ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="aa-edit-actions">
                  <button className="aa-btn-save" type="submit" disabled={creating}>
                    {creating ? "Creating…" : "Create Account"}
                  </button>
                  <button type="button" className="aa-btn-cancel" onClick={() => setCreateForm({ ...EMPTY_FORM })}>
                    Clear
                  </button>
                </div>
              </form>
            </div>

            {/* Admin List */}
            <div className="aa-section-head">
              <h2>All Admins</h2>
              <span className="aa-section-rule" />
            </div>

            <div className="aa-table-card">
              {listLoading ? (
                <p className="aa-empty">Loading…</p>
              ) : admins.length === 0 ? (
                <p className="aa-empty">No admins found.</p>
              ) : (
                <table className="aa-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Username</th>
                      <th>Email</th>
                      <th>Property Employed</th>
                      <th>Role</th>
                      <th>Created</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {admins.map(a => {
                      const isEditing = editingRow === a.id;
                      return (
                        <tr key={a.id}>
                          <td>
                            {isEditing ? (
                              <input className="aa-row-input" value={rowDraft.name ?? ""} onChange={e => setRowDraft(p => ({ ...p, name: e.target.value }))} />
                            ) : a.name}
                          </td>
                          <td>
                            {isEditing ? (
                              <input className="aa-row-input" value={rowDraft.username ?? ""} onChange={e => setRowDraft(p => ({ ...p, username: e.target.value }))} />
                            ) : a.username}
                          </td>
                          <td>
                            {isEditing ? (
                              <input className="aa-row-input" type="email" value={rowDraft.email ?? ""} onChange={e => setRowDraft(p => ({ ...p, email: e.target.value }))} />
                            ) : a.email}
                          </td>
                          <td>
                            {isEditing ? (
                              <select className="aa-row-input" value={rowDraft.property_employed ?? ""} onChange={e => setRowDraft(p => ({ ...p, property_employed: e.target.value }))}>
                                <option value="">Select Property</option>
                                {properties.map(p => <option key={p} value={p}>{p}</option>)}
                              </select>
                            ) : (a.property_employed || "-")}
                          </td>
                          <td>
                            {isEditing ? (
                              <select className="aa-row-input" value={rowDraft.role ?? "admin"} onChange={e => setRowDraft(p => ({ ...p, role: e.target.value }))}>
                                <option value="admin">Admin</option>
                                <option value="superadmin">Super Admin</option>
                              </select>
                            ) : <RoleBadge role={a.role} />}
                          </td>
                          
                          <td style={{ whiteSpace: "nowrap", color: "#888", fontSize: "0.82rem" }}>{fmtDate(a.created_at)}</td>
                          <td>
                            {isEditing ? (
                              <div className="aa-tbl-actions">
                                <button className="aa-tbl-btn edit" onClick={() => saveRowEdit(a.id)} disabled={saving}>Save</button>
                                <button className="aa-tbl-btn" style={{ background: "#f0f0ec", color: "#555" }} onClick={cancelRowEdit}>Cancel</button>
                              </div>
                            ) : (
                              <div className="aa-tbl-actions">
                                <button className="aa-tbl-btn edit" onClick={() => startRowEdit(a)}>Edit</button>
                                <button className="aa-tbl-btn del" onClick={() => setDeleteTarget(a)}>Delete</button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── Delete confirm modal ── */}
      {deleteTarget && (
        <div className="aa-modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="aa-modal" onClick={e => e.stopPropagation()}>
            <h3>Delete Admin</h3>
            <p>
              Are you sure you want to delete <strong>{deleteTarget.name}</strong>?
              This action cannot be undone.
            </p>
            <div className="aa-modal-actions">
              <button className="aa-modal-yes" onClick={confirmDelete} disabled={deleting}>
                {deleting ? "Deleting…" : "Yes, Delete"}
              </button>
              <button className="aa-modal-no" onClick={() => setDeleteTarget(null)} disabled={deleting}>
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
