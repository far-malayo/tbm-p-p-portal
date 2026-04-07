import React, { useState, useEffect } from "react";
import "../design/Global.css";
import "../design/Repository.css";
import Header from "../components/AdminHeader";
import Footer from "../components/Footer";
import vector from "../assets/Vector.svg";
import vectorasc from "../assets/Vector ASE.svg";
import vectordesc from "../assets/Vector DES.svg";
import searchvector from "../assets/search.svg";
import { ToastContainer, toast } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';
import axios from "axios";

<<<<<<< HEAD
const API_BASE = '';
=======
const API_BASE = "";
>>>>>>> 5d2fed5c6c03dca735b0161f362e6254e6e742a8

interface Application { application: string; permission: string; remarks: string; }
interface Other       { type: string; remarks: string; }
interface Credential  { application: string; username: string; password: string; }

interface Request {
  id?: number;
  associate_name: string;
  department: string;
  position: string;
  created_at: string;
  status: string;
  archived?: boolean;
  applications?: Application[];
  others?: Other[];
  manager?: string;
  manager_comment?: string;
  approval_date?: string;
  mis_name?: string;
  mis_remarks?: string;
  completed_at?: string;
  credentials?: Credential[];
}

type SortField = "associate_name" | "department" | "position" | "created_at" | "status";
type SortOrder = "asc" | "desc";

export default function Repository() {
  const [requests, setRequests]         = useState<Request[]>([]);
  const [search, setSearch]             = useState("");
  const [currentPage, setCurrentPage]   = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [sortField, setSortField]       = useState<SortField>("created_at");
  const [sortOrder, setSortOrder]       = useState<SortOrder>("desc");

  const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
  const [showModal, setShowModal]             = useState(false);
  const [loadingDetail, setLoadingDetail]     = useState(false);

  const [filterAccess, setFilterAccess]           = useState("");
  const [filterDepartment, setFilterDepartment]   = useState("");
  const [filterDate, setFilterDate]               = useState("");
  const [filterArchived, setFilterArchived]       = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);

  const [accessOptions, setAccessOptions]         = useState<string[]>([]);
  const [departmentOptions, setDepartmentOptions] = useState<string[]>([]);
  const [dateOptions, setDateOptions]             = useState<string[]>([]);

  const [openDropdown, setOpenDropdown]         = useState<number | null>(null);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0 });
  const [dropdownRequest, setDropdownRequest]   = useState<Request | null>(null);
  const [showDeleteModal, setShowDeleteModal]   = useState(false);
  const [requestToDelete, setRequestToDelete]   = useState<Request | null>(null);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [requestToArchive, setRequestToArchive] = useState<Request | null>(null);

  // Track loading state for the "Review Request" button individually
  const [generatingToken, setGeneratingToken] = useState(false);

  const recordsPerPage = 10;

  const formatDate = (val?: string) => {
    if (!val) return "";
    const d = new Date(val);
    return isNaN(d.getTime()) ? val
      : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  const totalPages  = Math.ceil(totalRecords / recordsPerPage);
  const startRecord = totalRecords === 0 ? 0 : (currentPage - 1) * recordsPerPage + 1;
  const endRecord   = Math.min(currentPage * recordsPerPage, totalRecords);

  // ── Fetch list ─────────────────────────────────────────────
  const fetchRequests = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/requests/requests`, {
        params: {
          page: currentPage, limit: recordsPerPage,
          search, sortField, sortOrder,
          filterAccess, filterDepartment, filterDate,
          archived: filterArchived,
        },
        withCredentials: true,
      });
      setRequests(res.data.data);
      setTotalRecords(res.data.total);
    } catch {
      toast.error("Failed to load requests");
    }
  };

  // ── Fetch filter options ────────────────────────────────────
  const fetchFilterOptions = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/requests/requests/filter-options`, {
        withCredentials: true,
      });
      setAccessOptions(res.data.accessTypes);
      setDepartmentOptions(res.data.departments);
      setDateOptions(res.data.dates);
    } catch {
      /* silent */
    }
  };

  useEffect(() => { fetchRequests(); },
    [currentPage, search, sortField, sortOrder, filterAccess, filterDepartment, filterDate, filterArchived]);

  useEffect(() => { fetchFilterOptions(); }, []);

  useEffect(() => {
    if (openDropdown === null) return;

    const closeDropdown = () => {
      setOpenDropdown(null);
      setDropdownRequest(null);
    };

    window.addEventListener("scroll", closeDropdown, true);
    window.addEventListener("resize", closeDropdown);

    return () => {
      window.removeEventListener("scroll", closeDropdown, true);
      window.removeEventListener("resize", closeDropdown);
    };
  }, [openDropdown]);

  // ── View detail ─────────────────────────────────────────────
  const handleView = async (req: Request) => {
    setLoadingDetail(true);
    setShowModal(true);
    try {
      const res = await axios.get(`${API_BASE}/api/requests/requests/${req.id}/details`, {
        withCredentials: true,
      });
      setSelectedRequest(res.data);
    } catch {
      toast.error("Failed to load request details");
      setShowModal(false);
    } finally {
      setLoadingDetail(false);
    }
  };

 // ── Open MIS Review in new tab ──────────────────────────────
  const handleOpenMISReview = async () => {
    if (!selectedRequest?.id) return;
    setGeneratingToken(true);
    try {
      const res = await axios.get(
        `${API_BASE}/api/requests/requests/${selectedRequest.id}/mis-token`,
        { withCredentials: true }
      );
      const { token } = res.data;
      // ?fromAdmin=1 tells the MIS page to skip the login modal and use the session cookie
      window.open(`/mis/${token}?fromAdmin=1`, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to generate review link");
    } finally {
      setGeneratingToken(false);
    }
  };

  // ── Archive ──────────────────────────────────────────────────
  const handleArchive = async () => {
    if (!requestToArchive) return;
    const newArchived = !requestToArchive.archived;
    try {
      await axios.put(
        `${API_BASE}/api/requests/requests/${requestToArchive.id}/archive`,
        { archived: newArchived },
        { withCredentials: true }
      );
      toast.success(`Request ${newArchived ? "archived" : "unarchived"} successfully`);
      setShowArchiveModal(false);
      setRequestToArchive(null);
      fetchRequests();
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to archive request");
    }
  };

  // ── Delete ───────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!requestToDelete) return;
    try {
      await axios.delete(
        `${API_BASE}/api/requests/requests/${requestToDelete.id}`,
        { withCredentials: true }
      );
      toast.success("Request deleted successfully");
      setShowDeleteModal(false);
      setRequestToDelete(null);
      if (requests.length === 1 && currentPage > 1) setCurrentPage(p => p - 1);
      else fetchRequests();
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to delete request");
    }
  };

  // ── Helpers ──────────────────────────────────────────────────
  const handleSort = (field: SortField) => {
    if (sortField === field) setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortOrder("asc"); }
    setCurrentPage(1);
  };

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setCurrentPage(1);
  };

  const handleDropdownToggle = (e: React.MouseEvent<HTMLSpanElement>, req: Request) => {
    e.stopPropagation();

    if (openDropdown === req.id) {
      setOpenDropdown(null);
      setDropdownRequest(null);
      return;
    }

    const triggerRect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 140;
    const menuHeight = 136;
    const edgePadding = 8;

    const left = Math.min(
      window.innerWidth - menuWidth - edgePadding,
      Math.max(edgePadding, triggerRect.left)
    );

    const top = triggerRect.bottom + 6 + menuHeight > window.innerHeight - edgePadding
      ? Math.max(edgePadding, triggerRect.top - menuHeight - 6)
      : triggerRect.bottom + 6;

    setDropdownPosition({ top, left });
    setDropdownRequest(req);
    setOpenDropdown(req.id ?? null);
  };

  const handleFilterChange = (setter: React.Dispatch<React.SetStateAction<string>>) =>
    (e: React.ChangeEvent<HTMLSelectElement>) => { setter(e.target.value); setCurrentPage(1); };

  const clearSearch     = () => { setSearch(""); setCurrentPage(1); };
  const clearAllFilters = () => {
    setSearch(""); setFilterAccess(""); setFilterDepartment("");
    setFilterDate(""); setFilterArchived(false); setCurrentPage(1);
  };
  const clearFilter = (field: "access" | "department" | "date" | "archived") => {
    if (field === "access")     setFilterAccess("");
    if (field === "department") setFilterDepartment("");
    if (field === "date")       setFilterDate("");
    if (field === "archived")   setFilterArchived(false);
    setCurrentPage(1);
  };

  const activeFilters = [
    ...(search.trim()    ? [{ key: "search",     label: "Search",           value: search,           clearAction: clearSearch }]                     : []),
    ...(filterAccess     ? [{ key: "access",      label: "Requested Access", value: filterAccess,     clearAction: () => clearFilter("access") }]     : []),
    ...(filterDepartment ? [{ key: "department",  label: "Department",       value: filterDepartment, clearAction: () => clearFilter("department") }] : []),
    ...(filterDate       ? [{ key: "date",        label: "Request Date",     value: filterDate,       clearAction: () => clearFilter("date") }]       : []),
    ...(filterArchived   ? [{ key: "archived",    label: "Status",           value: "Archived",       clearAction: () => clearFilter("archived") }]   : []),
  ];

  const SortIcon = ({ field }: { field: SortField }) => (
    <img
      src={sortField === field ? (sortOrder === "asc" ? vectorasc : vectordesc) : vector}
      width={10} height={13} alt="sort"
    />
  );

  const hasFilters = !!(search || filterAccess || filterDepartment || filterDate || filterArchived);

  /* ──────────────── RENDER ──────────────── */
  return (
    <div className="rp-page">
      <Header activePage="repository" />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      <main className="rp-main">

        {/* Section heading */}
        <div className="rp-section-head">
          <h2>Access Requests</h2>
          <span className="rp-section-rule" />
        </div>

        {/* ── Toolbar ── */}
        <div className="rp-toolbar">
          <div className="rp-toolbar-top">
            <div className="rp-search-wrapper">
              <img src={searchvector} alt="Search" />
              <input
                className="rp-search-input"
                placeholder="Search by name, department, or request details"
                value={search}
                onChange={handleSearch}
                maxLength={100}
              />
            </div>
            <div className="rp-toolbar-actions">
              <button className="rp-btn secondary" onClick={clearSearch} disabled={!search}>
                Clear Search
              </button>
              <button className="rp-btn secondary" onClick={clearAllFilters} disabled={!hasFilters}>
                Clear All
              </button>
              <button className="rp-btn" onClick={() => setShowAdvancedFilters(v => !v)}>
                {showAdvancedFilters ? "Hide Filters" : "Show Filters"}
              </button>
            </div>
          </div>

          {activeFilters.length > 0 && (
            <div className="rp-active-filters">
              <span className="rp-active-filters-label">Active Filters:</span>
              {activeFilters.map(f => (
                <button key={f.key} className="rp-filter-chip" onClick={f.clearAction}>
                  {f.label}: {f.value} ✕
                </button>
              ))}
            </div>
          )}

          {showAdvancedFilters && (
            <div className="rp-filters">
              <div className="rp-filter-group">
                <label>Requested Access</label>
                <select className="rp-filter-select" value={filterAccess} onChange={handleFilterChange(setFilterAccess)}>
                  <option value="">All</option>
                  {accessOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  <option value="Others">Others</option>
                </select>
              </div>
              <div className="rp-filter-group">
                <label>Department</label>
                <select className="rp-filter-select" value={filterDepartment} onChange={handleFilterChange(setFilterDepartment)}>
                  <option value="">All</option>
                  {departmentOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </div>
              <div className="rp-filter-group">
                <label>Request Date</label>
                <select className="rp-filter-select" value={filterDate} onChange={handleFilterChange(setFilterDate)}>
                  <option value="">All</option>
                  {dateOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </div>
              <div className="rp-filter-group">
                <label>Status</label>
                <select
                  className="rp-filter-select"
                  value={filterArchived ? "archived" : "active"}
                  onChange={e => { setFilterArchived(e.target.value === "archived"); setCurrentPage(1); }}
                >
                  <option value="active">Active Requests</option>
                  <option value="archived">Archived Requests</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* ── Table ── */}
        <div className="rp-table-card">
          <div className="rp-table-scroll">
            <table className="rp-table">
              <thead>
                <tr>
                  <th className="rp-actions-cell"></th>
                  <th onClick={() => handleSort("associate_name")}>Associate Name <SortIcon field="associate_name" /></th>
                  <th onClick={() => handleSort("department")}>Department <SortIcon field="department" /></th>
                  <th onClick={() => handleSort("position")}>Position <SortIcon field="position" /></th>
                  <th>Requested Access</th>
                  <th onClick={() => handleSort("created_at")}>Date Submitted <SortIcon field="created_at" /></th>
                  <th onClick={() => handleSort("status")}>Status <SortIcon field="status" /></th>
                </tr>
              </thead>
              <tbody>
                {requests.length === 0 ? (
                  <tr><td colSpan={7} className="rp-empty-row">No records found.</td></tr>
                ) : (
                  requests.map(req => (
                    <tr key={req.id}>
                      <td className="rp-actions-cell">
                        <span
                          className="rp-ellipsis"
                          onClick={(e) => handleDropdownToggle(e, req)}
                        >•••</span>
                      </td>
                      <td>{req.associate_name}</td>
                      <td>{req.department}</td>
                      <td>{req.position}</td>
                      <td>
                        {[
                          ...(req.applications?.map(a => `${a.application} (${a.permission})`) ?? []),
                          ...(req.others?.map(o => `Other: ${o.type}`) ?? []),
                        ].join(", ")}
                      </td>
                      <td>{formatDate(req.created_at)}</td>
                      <td>
                        <span className={`rp-status-pill ${req.status.toLowerCase()}`}>
                          {req.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="rp-table-footer">
            <span className="rp-record-count">
              {totalRecords === 0
                ? "0 records"
                : `${startRecord}–${endRecord} of ${totalRecords} records`}
            </span>
            <div className="rp-pagination">
              <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => Math.max(1, p - 1))}>‹</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                <button
                  key={page}
                  className={currentPage === page ? "active" : ""}
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              ))}
              <button
                disabled={currentPage === totalPages || totalPages === 0}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              >›</button>
            </div>
          </div>
        </div>
      </main>

      {openDropdown !== null && dropdownRequest && (
        <div
          className="rp-dropdown-layer"
          onClick={() => {
            setOpenDropdown(null);
            setDropdownRequest(null);
          }}
        >
          <div
            className="rp-dropdown-menu"
            style={{ top: dropdownPosition.top, left: dropdownPosition.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="rp-dropdown-item"
              onClick={() => {
                handleView(dropdownRequest);
                setOpenDropdown(null);
                setDropdownRequest(null);
              }}
            >
              View
            </span>
            <span
              className="rp-dropdown-item"
              onClick={() => {
                setRequestToArchive(dropdownRequest);
                setShowArchiveModal(true);
                setOpenDropdown(null);
                setDropdownRequest(null);
              }}
            >
              {dropdownRequest.archived ? "Unarchive" : "Archive"}
            </span>
            <span
              className="rp-dropdown-item delete"
              onClick={() => {
                setRequestToDelete(dropdownRequest);
                setShowDeleteModal(true);
                setOpenDropdown(null);
                setDropdownRequest(null);
              }}
            >
              Delete
            </span>
          </div>
        </div>
      )}

      {/* ── Details Modal ── */}
      {showModal && (
        <div className="rp-modal-overlay" onClick={() => { setShowModal(false); setSelectedRequest(null); }}>
          <div className="rp-modal" onClick={e => e.stopPropagation()}>
            {loadingDetail ? (
              <p style={{ color: "rgba(184,150,62,0.5)", fontStyle: "italic" }}>Loading…</p>
            ) : selectedRequest ? (
              <>
                <h2 className="rp-modal-title">Request Details</h2>
                <div className="rp-modal-grid">
                  <div><strong>Associate Name</strong><p>{selectedRequest.associate_name}</p></div>
                  <div><strong>Department</strong><p>{selectedRequest.department}</p></div>
                  <div><strong>Position</strong><p>{selectedRequest.position}</p></div>
                  <div><strong>Date Submitted</strong><p>{formatDate(selectedRequest.created_at)}</p></div>
                  <div><strong>Status</strong>
                    <p><span className={`rp-status-pill ${selectedRequest.status.toLowerCase()}`}>{selectedRequest.status}</span></p>
                  </div>
                  {selectedRequest.manager       && <div><strong>Manager</strong><p>{selectedRequest.manager}</p></div>}
                  {selectedRequest.manager_comment && <div><strong>Manager Comment</strong><p>{selectedRequest.manager_comment}</p></div>}
                  {selectedRequest.approval_date && <div><strong>Manager Decision Date</strong><p>{formatDate(selectedRequest.approval_date)}</p></div>}
                  {selectedRequest.mis_name      && <div><strong>MIS Personnel</strong><p>{selectedRequest.mis_name}</p></div>}
                  {selectedRequest.mis_remarks   && <div><strong>MIS Remarks</strong><p>{selectedRequest.mis_remarks}</p></div>}
                  {selectedRequest.completed_at  && <div><strong>Completed At</strong><p>{formatDate(selectedRequest.completed_at)}</p></div>}
                </div>

                {selectedRequest.applications && selectedRequest.applications.length > 0 && (
                  <>
                    <h3 className="rp-modal-sub">Applications</h3>
                    <table className="rp-modal-table">
                      <thead><tr><th>Application</th><th>Property</th><th>Remarks</th></tr></thead>
                      <tbody>
                        {selectedRequest.applications.map((app, i) => (
                          <tr key={i}><td>{app.application}</td><td>{app.permission}</td><td>{app.remarks}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}

                {selectedRequest.others && selectedRequest.others.length > 0 && (
                  <>
                    <h3 className="rp-modal-sub">Other Requests</h3>
                    <table className="rp-modal-table">
                      <thead><tr><th>Type</th><th>Remarks</th></tr></thead>
                      <tbody>
                        {selectedRequest.others.map((o, i) => (
                          <tr key={i}><td>{o.type}</td><td>{o.remarks}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}

                {selectedRequest.credentials && selectedRequest.credentials.length > 0 && (
                  <>
                    <h3 className="rp-modal-sub">Application Credentials</h3>
                    <table className="rp-modal-table">
                      <thead><tr><th>Application</th><th>Username</th><th>Password</th></tr></thead>
                      <tbody>
                        {selectedRequest.credentials.map((c, i) => (
                          <tr key={i}><td>{c.application}</td><td>{c.username}</td><td>{c.password}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </>
            ) : null}

            <div className="rp-modal-actions">
              {/* Review Request button — only for approved requests */}
              {selectedRequest?.status === "approved" && (
                <button
                  className="rp-modal-review"
                  onClick={handleOpenMISReview}
                  disabled={generatingToken}
                >
                  {generatingToken ? "Opening…" : "Review Request ↗"}
                </button>
              )}
              <button
                className="rp-modal-close"
                onClick={() => { setShowModal(false); setSelectedRequest(null); }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirm Modal ── */}
      {showDeleteModal && requestToDelete && (
        <div className="rp-confirm-overlay" onClick={() => setShowDeleteModal(false)}>
          <div className="rp-confirm-modal" onClick={e => e.stopPropagation()}>
            <h3>Confirm Delete</h3>
            <p>
              Are you sure you want to delete the request for{" "}
              <strong>{requestToDelete.associate_name}</strong>?
              This action cannot be undone.
            </p>
            <div className="rp-confirm-actions">
              <button className="rp-confirm-yes danger" onClick={handleDelete}>Delete</button>
              <button className="rp-confirm-no" onClick={() => { setShowDeleteModal(false); setRequestToDelete(null); }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Archive Confirm Modal ── */}
      {showArchiveModal && requestToArchive && (
        <div className="rp-confirm-overlay" onClick={() => setShowArchiveModal(false)}>
          <div className="rp-confirm-modal" onClick={e => e.stopPropagation()}>
            <h3>Confirm {requestToArchive.archived ? "Unarchive" : "Archive"}</h3>
            <p>
              Are you sure you want to {requestToArchive.archived ? "unarchive" : "archive"} the request for{" "}
              <strong>{requestToArchive.associate_name}</strong>?
            </p>
            <div className="rp-confirm-actions">
              <button className="rp-confirm-yes" onClick={handleArchive}>
                {requestToArchive.archived ? "Unarchive" : "Archive"}
              </button>
              <button className="rp-confirm-no" onClick={() => { setShowArchiveModal(false); setRequestToArchive(null); }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
