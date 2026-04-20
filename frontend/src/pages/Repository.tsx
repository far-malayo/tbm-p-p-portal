import React, { useState, useEffect } from "react";
import "../design/Global.css";
import "../design/Repository.css";
import Header from "../components/AdminHeader";
import Footer from "../components/Footer";
import vector from "../assets/Vector.svg";
import vectorasc from "../assets/Vector ASE.svg";
import vectordesc from "../assets/Vector DES.svg";
import searchvector from "../assets/search.svg";
import editIcon from "../assets/edit.svg";
import printIcon from "../assets/print.svg";
import deleteRedIcon from "../assets/delete-red.svg";
import exitIcon from "../assets/exit.svg";
import linkIcon from "../assets/link.svg";
import copyIcon from "../assets/copy.svg";
import resendIcon from "../assets/ressend.svg";
import { ToastContainer, toast } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';
import axios from "axios";
import ExcelJS from "exceljs";
import { useNavigate } from "react-router-dom";


interface Application { application: string; permission: string; remarks: string; }
interface Other       { type: string; remarks: string; }

interface ResendRecipient {
  type: 'manager' | 'authorized';
  id: number;
  name: string;
  email: string;
  department?: string;
  position?: string;
  property_employed?: string;
}

interface Request {
  id?: number;
  request_id?: string;
  associate_name: string;
  department: string;
  property_employed?: string;
  position: string;
  created_at: string;
  status: string;
  archived?: boolean;
  applications?: Application[];
  others?: Other[];
  manager?: string;
  manager_comment?: string;
  approval_date?: string;
  approved_by_email?: string;
  approved_by_name?: string;
  mis_name?: string;
  mis_personnel_names?: string[];
  mis_personnel_details?: { name: string; property_employed?: string }[];
  mis_remarks?: string;
  completed_at?: string;
  input_source?: string;
  date_hired?: string;
}

interface ReportRow {
  id: number;
  request_id: string;
  associate_name: string;
  department: string;
  position: string;
  manager: string;
  manager_comment?: string;
  approved_by_name?: string;
  approved_by_email?: string;
  status: string;
  archived: boolean;
  created_at: string;
  approval_date?: string;
  completed_at?: string;
  mis_name?: string;
  mis_remarks?: string;
  application_properties: string[];
  applications: string[];
  properties: string[];
  others: string[];
  associate_remarks: string[];
}

interface ReportOptions {
  departments: string[];
  managers: string[];
  misPersonnel: string[];
  applications: string[];
  properties: string[];
  otherTypes: string[];
  statuses: string[];
}

type ReportColumnKey =
  | "request_id"
  | "associate_name"
  | "department"
  | "position"
  | "manager"
  | "manager_comment"
  | "mis_name"
  | "mis_remarks"
  | "associate_remarks"
  | "applications"
  | "others"
  | "status"
  | "created_at"
  | "approval_date"
  | "completed_at"
  | "archived";

type SortField = "associate_name" | "department" | "position" | "created_at" | "status";
type SortOrder = "asc" | "desc";
type ReportSortField =
  | "created_at"
  | "request_id"
  | "associate_name"
  | "department"
  | "position"
  | "manager"
  | "mis_name"
  | "status"
  | "archived"
  | "approval_date"
  | "completed_at";

export default function Repository() {
  const navigate = useNavigate();
  const [requests, setRequests]         = useState<Request[]>([]);
  const [search, setSearch]             = useState("");
  const [currentPage, setCurrentPage]   = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [sortField, setSortField]       = useState<SortField>("created_at");
  const [sortOrder, setSortOrder]       = useState<SortOrder>("desc");

  const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
  const [showModal, setShowModal]             = useState(false);
  const [loadingDetail, setLoadingDetail]     = useState(false);

  const [filterAccess, setFilterAccess]           = useState<string[]>([]);
  const [filterDepartment, setFilterDepartment]   = useState<string[]>([]);
  const [filterDate, setFilterDate]               = useState<string[]>([]);
  const [filterSource, setFilterSource]           = useState<"" | "manual" | "form">("");
  const [filterMISPersonnel, setFilterMISPersonnel] = useState<string[]>([]);
  const [filterStatus, setFilterStatus]           = useState<string[]>([]);
  const [filterArchived, setFilterArchived]       = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);

  const [accessOptions, setAccessOptions]         = useState<string[]>([]);
  const [departmentOptions, setDepartmentOptions] = useState<string[]>([]);
  const [dateOptions, setDateOptions]             = useState<string[]>([]);
  const [misPersonnelOptions, setMisPersonnelOptions] = useState<string[]>([]);
  const [statusOptions, setStatusOptions]         = useState<string[]>([]);

  const [showReportBuilder, setShowReportBuilder] = useState(false);
  const [reportRows, setReportRows]               = useState<ReportRow[]>([]);
  const [reportLoading, setReportLoading]         = useState(false);

  const [reportOptions, setReportOptions] = useState<ReportOptions>({
    departments: [], managers: [], misPersonnel: [], applications: [], properties: [], otherTypes: [], statuses: [],
  });

  const [reportDepartments, setReportDepartments] = useState<string[]>([]);
  const [reportManagers, setReportManagers]       = useState<string[]>([]);
  const [reportMISPersonnel, setReportMISPersonnel] = useState<string[]>([]);
  const [reportDateFrom, setReportDateFrom]     = useState("");
  const [reportDateTo, setReportDateTo]         = useState("");
  const [reportApplications, setReportApplications] = useState<string[]>([]);
  const [reportProperties, setReportProperties]   = useState<string[]>([]);
  const [reportOtherTypes, setReportOtherTypes]   = useState<string[]>([]);
  const [reportRemarks, setReportRemarks]       = useState("");
  const [reportStatuses, setReportStatuses]       = useState<string[]>([]);
  const [reportArchived, setReportArchived]     = useState<"all" | "true" | "false">("false");
  const [reportSortField, setReportSortField]   = useState<ReportSortField>("created_at");
  const [reportSortOrder, setReportSortOrder]   = useState<SortOrder>("desc");

  const reportSortFieldLabels: Record<ReportSortField, string> = {
    created_at: "Date Submitted",
    request_id: "Request ID",
    associate_name: "Associate",
    department: "Department",
    position: "Position",
    manager: "Manager",
    mis_name: "MIS Personnel",
    status: "Status",
    archived: "Archived",
    approval_date: "Approval Date",
    completed_at: "Completed Date",
  };

  const reportSortOrderLabels: Record<SortOrder, string> = {
    asc: "Ascending",
    desc: "Descending",
  };

  const [selectedReportColumns, setSelectedReportColumns] = useState<ReportColumnKey[]>([
    "request_id",
    "associate_name",
    "department",
    "manager",
    "manager_comment",
    "applications",
    "others",
    "associate_remarks",
    "status",
    "archived",
    "created_at",
    "mis_name",
    "mis_remarks",
  ]);

  const [openDropdown, setOpenDropdown]         = useState<number | null>(null);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0 });
  const [dropdownRequest, setDropdownRequest]   = useState<Request | null>(null);
  const [showDeleteModal, setShowDeleteModal]   = useState(false);
  const [requestToDelete, setRequestToDelete]   = useState<Request | null>(null);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [requestToArchive, setRequestToArchive] = useState<Request | null>(null);

  // Track loading state for the "Review Request" button individually
  const [generatingToken, setGeneratingToken] = useState(false);
  const [copyingManagerLink, setCopyingManagerLink] = useState(false);
  const [resendingManagerLink, setResendingManagerLink] = useState(false);
  const [showResendRecipientModal, setShowResendRecipientModal] = useState(false);
  const [loadingResendRecipients, setLoadingResendRecipients] = useState(false);
  const [resendRecipients, setResendRecipients] = useState<ResendRecipient[]>([]);
  const [resendRecipientSearch, setResendRecipientSearch] = useState('');
  const [selectedResendRecipientEmail, setSelectedResendRecipientEmail] = useState('');

  const recordsPerPage = 10;

  const formatDate = (val?: string) => {
    if (!val) return "";
    const d = new Date(val);
    return isNaN(d.getTime()) ? val
      : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  const getSubmittedViaLabel = (source?: string) => {
    const normalized = String(source || '').trim().toLowerCase();

    if (normalized === 'manual' || normalized === 'manual input') {
      return 'Manual Input';
    }

    if (normalized === 'form' || normalized === 'system' || normalized === 'public' || normalized === 'public form' || normalized === '') {
      return 'Public Form';
    }

    return source || 'Public Form';
  };

  const getStatusLabel = (status?: string) => {
    const normalized = String(status || '').trim().toLowerCase();
    if (normalized === 'pending') return 'Pending';
    if (normalized === 'approved') return 'Approved';
    if (normalized === 'declined') return 'Declined';
    if (normalized === 'completed') return 'Completed';
    return status || '';
  };

  

  const getEffectiveManagerForReport = (row: ReportRow) => {
    const approver = String(row.approved_by_name || '').trim();
    const managerName = String(row.manager || '').trim();
    if (approver && managerName && approver.toLowerCase() !== managerName.toLowerCase()) {
      return approver;
    }
    return managerName || '-';
  };

  const formatMisPersonnelDisplay = (request?: Request | null) => {
    if (!request) return '';

    const details = request.mis_personnel_details;
    if (Array.isArray(details) && details.length) {
      return details
        .map((personnel) => {
          const name = String(personnel.name || '').trim();
          if (!name) return '';

          const property = String(personnel.property_employed || '').trim();
          return property ? `${name} (${property})` : name;
        })
        .filter(Boolean)
        .join(', ');
    }

    return (request.mis_personnel_names?.length
      ? request.mis_personnel_names
      : (request.mis_name ? [request.mis_name] : [])
    ).join(', ');
  };

  const effectiveStatusOptions = statusOptions.length
    ? statusOptions
    : ['pending', 'approved', 'declined', 'completed'];

  const totalPages  = Math.ceil(totalRecords / recordsPerPage);
  const startRecord = totalRecords === 0 ? 0 : (currentPage - 1) * recordsPerPage + 1;
  const endRecord   = Math.min(currentPage * recordsPerPage, totalRecords);

  // ── Fetch list ─────────────────────────────────────────────
  const fetchRequests = async () => {
    try {
      const res = await axios.get(`/api/requests/requests`, {
        params: {
          page: currentPage, limit: recordsPerPage,
          search, sortField, sortOrder,
          filterAccess: filterAccess.join(","),
          filterDepartment: filterDepartment.join(","),
          filterDate: filterDate.join(","),
          filterMISPersonnel: filterMISPersonnel.join(","),
          filterStatus: filterStatus.join(","),
          filterSource,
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
      const res = await axios.get(`/api/requests/requests/filter-options`, {
        withCredentials: true,
      });
      setAccessOptions(res.data.accessTypes);
      setDepartmentOptions(res.data.departments);
      setDateOptions(res.data.dates);
      setMisPersonnelOptions(Array.isArray(res.data?.misPersonnel) ? res.data.misPersonnel : []);
      setStatusOptions(Array.isArray(res.data?.statuses) ? res.data.statuses : []);
    } catch {
      /* silent */
    }
  };

  const fetchReportOptions = async () => {
    try {
      const res = await axios.get(`/api/requests/requests/report/options`, {
        withCredentials: true,
      });
      setReportOptions(res.data);
    } catch {
      toast.error("Failed to load report filters");
    }
  };

  useEffect(() => { fetchRequests(); },
    [currentPage, search, sortField, sortOrder, filterAccess, filterDepartment, filterDate, filterMISPersonnel, filterStatus, filterSource, filterArchived]);

  useEffect(() => {
    fetchFilterOptions();
    fetchReportOptions();
  }, []);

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

  useEffect(() => {
    if (!showReportBuilder) return;

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAllReportDropdowns();
        setShowReportBuilder(false);
      }
    };

    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const openDropdowns = Array.from(
        document.querySelectorAll<HTMLDetailsElement>(".rp-report-modal .rp-multi-dropdown[open]")
      );
      if (!openDropdowns.length) return;

      const clickedInsideOpenDropdown = openDropdowns.some((dropdown) => dropdown.contains(target));
      if (!clickedInsideOpenDropdown) {
        closeAllReportDropdowns();
      }
    };

    window.addEventListener("keydown", onEscape);
    window.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onEscape);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [showReportBuilder]);

  // ── View detail ─────────────────────────────────────────────
  const handleView = async (req: Request) => {
    setLoadingDetail(true);
    setShowModal(true);
    try {
      const res = await axios.get(`/api/requests/requests/${req.id}/details`, {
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
        `/api/requests/requests/${selectedRequest.id}/mis-token`,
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

  const copyTextToClipboard = async (value: string) => {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }

    const textArea = document.createElement('textarea');
    textArea.value = value;
    textArea.setAttribute('readonly', '');
    textArea.style.position = 'absolute';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
  };

  const handleCopyManagerReviewLink = async () => {
    if (!selectedRequest?.id) return;

    setCopyingManagerLink(true);
    try {
      const res = await axios.get(
        `/api/requests/requests/${selectedRequest.id}/manager-review-link`,
        { withCredentials: true }
      );

      const link = String(res.data?.managerReviewLink || '').trim();
      if (!link) {
        throw new Error('Manager review link is empty');
      }

      await copyTextToClipboard(link);
      toast.success('Manager review link copied');
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || 'Failed to copy manager review link');
    } finally {
      setCopyingManagerLink(false);
    }
  };

  const handleOpenResendManagerReviewModal = async () => {
    if (!selectedRequest?.id) return;

    setLoadingResendRecipients(true);
    try {
      const res = await axios.get(
        `/api/requests/requests/${selectedRequest.id}/resend-manager-review-recipients`,
        { withCredentials: true }
      );

      const recipients: ResendRecipient[] = Array.isArray(res.data?.recipients) ? res.data.recipients : [];
      if (!recipients.length) {
        toast.error('No manager or authorized personnel emails are available');
        return;
      }

      const defaultEmail = String(res.data?.defaultRecipientEmail || recipients[0]?.email || '').trim();
      setResendRecipients(recipients);
      setSelectedResendRecipientEmail(defaultEmail);
      setResendRecipientSearch('');
      setShowResendRecipientModal(true);
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || 'Failed to load resend recipients');
    } finally {
      setLoadingResendRecipients(false);
    }
  };

  const handleResendManagerReviewLink = async () => {
    if (!selectedRequest?.id) return;
    if (!selectedResendRecipientEmail.trim()) {
      toast.warning('Please choose a recipient');
      return;
    }

    setResendingManagerLink(true);
    try {
      const res = await axios.post(
        `/api/requests/requests/${selectedRequest.id}/resend-manager-review`,
        { recipientEmail: selectedResendRecipientEmail.trim() },
        { withCredentials: true }
      );

      const recipient = String(res.data?.managerEmail || '').trim();
      toast.success(
        recipient
          ? `Manager review link resent to ${recipient}`
          : 'Manager review link resent successfully'
      );
      setShowResendRecipientModal(false);
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || 'Failed to resend manager review link');
    } finally {
      setResendingManagerLink(false);
    }
  };

  const normalizedResendSearch = resendRecipientSearch.trim().toLowerCase();
  const filteredResendRecipients = normalizedResendSearch
    ? resendRecipients.filter((recipient) => {
        const searchable = [recipient.name, recipient.department, recipient.email, recipient.position]
          .map((value) => String(value || '').toLowerCase());
        return searchable.some((value) => value.includes(normalizedResendSearch));
      })
    : resendRecipients;

  // ── Archive ──────────────────────────────────────────────────
  const handleArchive = async () => {
    if (!requestToArchive) return;
    const newArchived = !requestToArchive.archived;
    try {
      await axios.put(
        `/api/requests/requests/${requestToArchive.id}/archive`,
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
        `/api/requests/requests/${requestToDelete.id}`,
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

  const clearSearch     = () => { setSearch(""); setCurrentPage(1); };
  const clearAllFilters = () => {
    setSearch(""); setFilterAccess([]); setFilterDepartment([]);
    setFilterDate([]); setFilterSource(""); setFilterMISPersonnel([]); setFilterStatus([]); setFilterArchived(false); setCurrentPage(1);
    closeOpenDropdowns(".rp-filters .rp-multi-dropdown[open]");
  };
  const clearFilter = (field: "access" | "department" | "date" | "misPersonnel" | "status" | "source" | "archived") => {
    if (field === "access")     setFilterAccess([]);
    if (field === "department") setFilterDepartment([]);
    if (field === "date")       setFilterDate([]);
    if (field === "misPersonnel") setFilterMISPersonnel([]);
    if (field === "status")     setFilterStatus([]);
    if (field === "source")     setFilterSource("");
    if (field === "archived")   setFilterArchived(false);
    setCurrentPage(1);
  };

  const toggleRepositoryFilterOption = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : [...prev, value]
    );
    setCurrentPage(1);
  };

  const activeFilters = [
    ...(search.trim()    ? [{ key: "search",     label: "Search",           value: search,           clearAction: clearSearch }]                     : []),
    ...(filterAccess.length     ? [{ key: "access",      label: "Requested Access", value: filterAccess.join(", "),     clearAction: () => clearFilter("access") }]     : []),
    ...(filterDepartment.length ? [{ key: "department",  label: "Department",       value: filterDepartment.join(", "), clearAction: () => clearFilter("department") }] : []),
    ...(filterDate.length       ? [{ key: "date",        label: "Request Date",     value: filterDate.join(", "),       clearAction: () => clearFilter("date") }]       : []),
    ...(filterMISPersonnel.length ? [{ key: "misPersonnel", label: "MIS Personnel", value: filterMISPersonnel.join(", "), clearAction: () => clearFilter("misPersonnel") }] : []),
    ...(filterStatus.length     ? [{ key: "status",      label: "Status",           value: filterStatus.map((value) => getStatusLabel(value)).join(", "), clearAction: () => clearFilter("status") }] : []),
    ...(filterSource ? [{ key: "source", label: "Submitted Via", value: getSubmittedViaLabel(filterSource), clearAction: () => clearFilter("source") }] : []),
  ];

  const SortIcon = ({ field }: { field: SortField }) => (
    <img
      src={sortField === field ? (sortOrder === "asc" ? vectorasc : vectordesc) : vector}
      width={10} height={13} alt="sort"
    />
  );

  const hasFilters = !!(search || filterAccess.length || filterDepartment.length || filterDate.length || filterMISPersonnel.length || filterStatus.length || filterSource || filterArchived);

  const reportColumns: { key: ReportColumnKey; label: string; getValue: (row: ReportRow) => string }[] = [
    { key: "request_id", label: "Request ID", getValue: (row) => row.request_id || "-" },
    { key: "associate_name", label: "Associate", getValue: (row) => row.associate_name || "-" },
    { key: "department", label: "Department", getValue: (row) => row.department || "-" },
    { key: "position", label: "Position", getValue: (row) => row.position || "-" },
    { key: "manager", label: "Manager", getValue: (row) => getEffectiveManagerForReport(row) },
    { key: "manager_comment", label: "Manager Remarks", getValue: (row) => row.manager_comment || "-" },
    { key: "mis_name", label: "MIS Personnel", getValue: (row) => row.mis_name || "Unassigned" },
    { key: "mis_remarks", label: "MIS Remarks", getValue: (row) => row.mis_remarks || "-" },
    {
      key: "applications",
      label: "Application / Property",
      getValue: (row) => row.application_properties?.join(", ") || "-",
    },
    { key: "others", label: "Other Requests", getValue: (row) => row.others?.join(", ") || "-" },
    { key: "associate_remarks", label: "Associate Remarks", getValue: (row) => row.associate_remarks?.join(", ") || "-" },
    { key: "status", label: "Status", getValue: (row) => row.status || "-" },
    { key: "created_at", label: "Date Submitted", getValue: (row) => formatDate(row.created_at) || "-" },
    { key: "approval_date", label: "Approval Date", getValue: (row) => formatDate(row.approval_date) || "-" },
    { key: "completed_at", label: "Completed Date", getValue: (row) => formatDate(row.completed_at) || "-" },
    
  ];

  const selectedReportColumnDefs = reportColumns.filter((col) => selectedReportColumns.includes(col.key));

  const activeReportFilters = [
    reportDepartments.length ? `Department: ${reportDepartments.join(", ")}` : "",
    reportManagers.length ? `Manager: ${reportManagers.join(", ")}` : "",
    reportMISPersonnel.length
      ? `MIS: ${reportMISPersonnel.map((value) => (value === "__unassigned__" ? "Unassigned" : value)).join(", ")}`
      : "",
    reportDateFrom ? `From: ${reportDateFrom}` : "",
    reportDateTo ? `To: ${reportDateTo}` : "",
    reportApplications.length ? `Applications: ${reportApplications.join(", ")}` : "",
    reportProperties.length ? `Property: ${reportProperties.join(", ")}` : "",
    reportOtherTypes.length ? `Other Request: ${reportOtherTypes.join(", ")}` : "",
    reportRemarks ? `Remarks: ${reportRemarks}` : "",
    reportStatuses.length ? `Status: ${reportStatuses.join(", ")}` : "",
    reportArchived !== "all" ? `Archived: ${reportArchived === "true" ? "Yes" : "No"}` : "",
    `Sort: ${reportSortFieldLabels[reportSortField]} (${reportSortOrderLabels[reportSortOrder]})`,
  ].filter(Boolean);

  const toggleReportColumn = (col: ReportColumnKey) => {
    setSelectedReportColumns((prev) => {
      if (prev.includes(col)) {
        if (prev.length === 1) return prev;
        return prev.filter((k) => k !== col);
      }
      return [...prev, col];
    });
  };

  const toggleReportApplication = (application: string) => {
    setReportApplications((prev) =>
      prev.includes(application)
        ? prev.filter((item) => item !== application)
        : [...prev, application]
    );
  };

  const toggleReportFilterOption = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : [...prev, value]
    );
  };

  const getMultiFilterLabel = (selected: string[], labelMap?: Record<string, string>) => {
    if (!selected.length) return "All";
    const names = selected.map((value) => labelMap?.[value] ?? value);
    if (names.length === 1) return names[0];
    return `${names.length} selected`;
  };

  const getArchivedFilterLabel = (value: "all" | "true" | "false") => {
    if (value === "true") return "Archived";
    if (value === "false") return "Not Archived";
    return "All";
  };

  const closeOpenDropdowns = (selector: string) => {
    document.querySelectorAll<HTMLDetailsElement>(selector).forEach((dropdown) => {
      dropdown.removeAttribute("open");
    });
  };

  const closeAllReportDropdowns = () => {
    document
      .querySelectorAll<HTMLDetailsElement>(".rp-report-modal .rp-multi-dropdown[open]")
      .forEach((dropdown) => dropdown.removeAttribute("open"));
  };

  const getReportSortFieldLabel = (value: ReportSortField) => reportSortFieldLabels[value];
  const getReportSortOrderLabel = (value: SortOrder) => reportSortOrderLabels[value];

  const generateReport = async () => {
    setReportLoading(true);
    try {
      const res = await axios.get(`/api/requests/requests/report`, {
        params: {
          department: reportDepartments.join(","),
          manager: reportManagers.join(","),
          misPersonnel: reportMISPersonnel.join(","),
          dateFrom: reportDateFrom,
          dateTo: reportDateTo,
          application: reportApplications.join(","),
          property: reportProperties.join(","),
          otherType: reportOtherTypes.join(","),
          remarks: reportRemarks,
          status: reportStatuses.join(","),
          archived: reportArchived,
          sortField: reportSortField,
          sortOrder: reportSortOrder,
        },
        withCredentials: true,
      });

      setReportRows(res.data.data ?? []);
      toast.success("Report generated");
    } catch {
      toast.error("Failed to generate report");
    } finally {
      setReportLoading(false);
    }
  };

  const exportReportAsExcel = async () => {
    if (!reportRows.length) {
      toast.error("Generate report first");
      return;
    }

    try {
      const headers = ["No.", ...selectedReportColumnDefs.map((c) => c.label)];
      const rows = reportRows.map((row, index) => [String(index + 1), ...selectedReportColumnDefs.map((col) => col.getValue(row))]);
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "TBM Access Authorization";
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet("Access Report", {
        views: [{ state: "frozen", ySplit: 5 }],
      });

      const columnCount = Math.max(headers.length, 1);
      const gold = "FFB8963E";
      const dark = "FF2F2F2F";
      const soft = "FFF7F4EA";

      const titleRow = worksheet.addRow(["TBM ACCESS AUTHORIZATION REPORT"]);
      worksheet.mergeCells(1, 1, 1, columnCount);
      titleRow.height = 30;
      titleRow.font = { name: "Cambria", bold: true, size: 15, color: { argb: gold } };
      titleRow.alignment = { horizontal: "center", vertical: "middle" };

      const generatedRow = worksheet.addRow([`Generated: ${new Date().toLocaleString()}`]);
      worksheet.mergeCells(2, 1, 2, columnCount);
      generatedRow.font = { name: "Calibri", size: 11, color: { argb: dark } };
      generatedRow.alignment = { horizontal: "left", vertical: "middle" };

      const filterSummary = activeReportFilters.length ? activeReportFilters.join(" | ") : "No filters applied";
      const filtersRow = worksheet.addRow([`Filters: ${filterSummary}`]);
      worksheet.mergeCells(3, 1, 3, columnCount);
      filtersRow.font = { name: "Calibri", size: 10, color: { argb: "FF6B6B6B" } };
      filtersRow.alignment = { horizontal: "left", vertical: "middle", wrapText: true };

      worksheet.addRow([]);

      const headerRow = worksheet.addRow(headers);
      headerRow.height = 22;
      headerRow.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: gold } };
        cell.font = { name: "Calibri", bold: true, size: 11, color: { argb: "FFFFFFFF" } };
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        cell.border = {
          top: { style: "thin", color: { argb: "FFE7D7A6" } },
          left: { style: "thin", color: { argb: "FFE7D7A6" } },
          bottom: { style: "thin", color: { argb: "FFE7D7A6" } },
          right: { style: "thin", color: { argb: "FFE7D7A6" } },
        };
      });

      rows.forEach((rowData, index) => {
        const row = worksheet.addRow(rowData);
        row.height = 20;
        row.eachCell((cell) => {
          cell.font = { name: "Calibri", size: 10, color: { argb: dark } };
          cell.alignment = { horizontal: "left", vertical: "top", wrapText: true };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: index % 2 === 0 ? "FFFFFFFF" : soft },
          };
          cell.border = {
            top: { style: "thin", color: { argb: "FFE9E1CB" } },
            left: { style: "thin", color: { argb: "FFE9E1CB" } },
            bottom: { style: "thin", color: { argb: "FFE9E1CB" } },
            right: { style: "thin", color: { argb: "FFE9E1CB" } },
          };
        });
      });

      worksheet.getColumn(1).width = 8;
      headers.forEach((header, index) => {
        if (index === 0) return;
        const longest = rows.reduce(
          (max, row) => Math.max(max, String(row[index] ?? "").length),
          header.length
        );
        worksheet.getColumn(index + 1).width = Math.min(Math.max(longest + 4, 14), 52);
      });

      worksheet.autoFilter = {
        from: { row: 5, column: 1 },
        to: { row: 5, column: columnCount },
      };

      const ts = new Date().toISOString().slice(0, 10);
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `access-report-${ts}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to export styled Excel report");
    }
  };

  const escapeHtml = (text: string) =>
    text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const printReport = () => {
    if (!reportRows.length) {
      toast.error("Generate report first");
      return;
    }

    void axios.post(
      '/api/requests/requests/report/print',
      {
        totalRecords: reportRows.length,
        selectedColumns: selectedReportColumns,
        filters: {
          departments: reportDepartments,
          managers: reportManagers,
          misPersonnel: reportMISPersonnel,
          dateFrom: reportDateFrom,
          dateTo: reportDateTo,
          applications: reportApplications,
          properties: reportProperties,
          otherTypes: reportOtherTypes,
          remarks: reportRemarks,
          statuses: reportStatuses,
          archived: reportArchived,
          sortField: reportSortField,
          sortOrder: reportSortOrder,
        },
      },
      { withCredentials: true }
    ).catch(() => {
      // Do not block print if audit write fails.
    });

    const tableHead = ["No.", ...selectedReportColumnDefs.map((col) => col.label)]
      .map((col) => `<th>${escapeHtml(col)}</th>`)
      .join("");

    const tableRows = reportRows
      .map((row, index) =>
        `<tr><td>${index + 1}</td>${selectedReportColumnDefs
          .map((col) => `<td>${escapeHtml(col.getValue(row))}</td>`)
          .join("")}</tr>`
      )
      .join("");

    const filterPills = activeReportFilters.length
      ? `<div class="report-filters">${activeReportFilters.map((f) => `<span>${escapeHtml(f)}</span>`).join("")}</div>`
      : `<p class="report-sub">No filters applied</p>`;

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Access Authorization Request Report</title>
  <style>
    @page { size: A4 landscape; margin: 16mm; }
    body { font-family: 'Josefin Sans', Arial, sans-serif; color: #2f2f2f; margin: 0; }
    .report-wrap { width: 100%; }
    .report-title { font-family: 'Cinzel', serif; letter-spacing: 3px; text-transform: uppercase; color: #967327; margin: 0 0 4px; }
    .report-sub { margin: 0 0 12px; color: #8a8a8a; font-size: 12px; }
    .report-filters { margin-bottom: 12px; display: flex; flex-wrap: wrap; gap: 6px; }
    .report-filters span { border: 1px solid rgba(184,150,62,0.35); color: #967327; border-radius: 999px; padding: 4px 9px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { text-align: left; background: rgba(184,150,62,0.08); color: #967327; letter-spacing: 1px; text-transform: uppercase; font-size: 10px; padding: 8px; border: 1px solid rgba(184,150,62,0.2); }
    td { padding: 8px; border: 1px solid rgba(184,150,62,0.12); vertical-align: top; }
    tr:nth-child(even) td { background: rgba(184,150,62,0.03); }
  </style>
</head>
<body>
  <div class="report-wrap">
    <h1 class="report-title">Access Authorization Request Report</h1>
    <p class="report-sub">Generated ${escapeHtml(new Date().toLocaleString())} | Total records: ${reportRows.length}</p>
    ${filterPills}
    <table>
      <thead><tr>${tableHead}</tr></thead>
      <tbody>${tableRows}</tbody>
    </table>
  </div>
</body>
</html>`;

    const printFrame = document.createElement("iframe");
    printFrame.style.position = "fixed";
    printFrame.style.right = "0";
    printFrame.style.bottom = "0";
    printFrame.style.width = "0";
    printFrame.style.height = "0";
    printFrame.style.border = "0";
    printFrame.setAttribute("aria-hidden", "true");
    document.body.appendChild(printFrame);

    const cleanup = () => {
      setTimeout(() => {
        if (document.body.contains(printFrame)) {
          document.body.removeChild(printFrame);
        }
      }, 1000);
    };

    const frameWindow = printFrame.contentWindow;
    if (!frameWindow) {
      cleanup();
      toast.error("Unable to open print view");
      return;
    }

    frameWindow.document.open();
    frameWindow.document.write(html);
    frameWindow.document.close();

    setTimeout(() => {
      const loadedWindow = printFrame.contentWindow;
      if (!loadedWindow) {
        cleanup();
        return;
      }

      loadedWindow.onafterprint = cleanup;
      loadedWindow.focus();
      loadedWindow.print();
    }, 250);
  };

  const printRequestDetails = () => {
    if (!selectedRequest) {
      toast.error("No request selected");
      return;
    }

    if (selectedRequest.id) {
      void axios.post(
        `/api/requests/requests/${selectedRequest.id}/print`,
        {},
        { withCredentials: true }
      ).catch(() => {
        // Do not block print if audit write fails.
      });
    }

    const requestIdentifier = selectedRequest.request_id || (selectedRequest.id ? `#${selectedRequest.id}` : "-");

    const detailRows: Array<[string, string | null]> = [
      ["Request ID", requestIdentifier],
      ["Associate Name", selectedRequest.associate_name || "-"],
      ["Department", selectedRequest.department || "-"],
      ["Position", selectedRequest.position || "-"],
      ["Status", selectedRequest.status || "-"],
      ["Archived", selectedRequest.archived ? "Yes" : "No"],
      ["Date Submitted", formatDate(selectedRequest.created_at) || "-"],
      ["Manager", selectedRequest.manager || "-"],
      ...(selectedRequest.approved_by_name && selectedRequest.approved_by_name !== selectedRequest.manager
        ? [["Approved By", selectedRequest.approved_by_name] as [string, string]]
        : []
      ),
      ["Manager Remarks", selectedRequest.manager_comment || "-"],
      ["Manager Decision Date", formatDate(selectedRequest.approval_date) || "-"],
      ["MIS Personnel", formatMisPersonnelDisplay(selectedRequest) || "-"],
      ["Completed At", formatDate(selectedRequest.completed_at) || "-"],
    ];

    const detailRowsHtml = detailRows
      .filter(([, value]) => value !== null)
      .map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value || "-")}</td></tr>`)
      .join("");

    const applicationsRows = (selectedRequest.applications ?? []).length
      ? (selectedRequest.applications ?? [])
          .map(
            (app) =>
              `<tr><td>${escapeHtml(app.application || "-")}</td><td>${escapeHtml(app.permission || "-")}</td><td>${escapeHtml(app.remarks || "-")}</td></tr>`
          )
          .join("")
      : `<tr><td colspan="3">No application requests</td></tr>`;

    const otherRows = (selectedRequest.others ?? []).length
      ? (selectedRequest.others ?? [])
          .map(
            (other) =>
              `<tr><td>${escapeHtml(other.type || "-")}</td><td>${escapeHtml(other.remarks || "-")}</td></tr>`
          )
          .join("")
      : `<tr><td colspan="2">No other requests</td></tr>`;

    

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Access Authorization Request</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: 'Josefin Sans', Arial, sans-serif; color: #2f2f2f; margin: 0; }
    .wrap { width: 100%; }
    .title { font-family: 'Cinzel', serif; letter-spacing: 2px; text-transform: uppercase; color: #967327; margin: 0 0 6px; }
    .sub { margin: 0 0 14px; color: #8a8a8a; font-size: 12px; }
    h3 { margin: 16px 0 8px; color: #967327; font-size: 14px; letter-spacing: 0.5px; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 10px; }
    th, td { border: 1px solid rgba(184,150,62,0.2); padding: 8px; vertical-align: top; }
    thead th { background: rgba(184,150,62,0.08); color: #967327; text-transform: uppercase; font-size: 10px; letter-spacing: 1px; text-align: left; }
    .meta th { width: 28%; background: rgba(184,150,62,0.05); color: #6f5322; text-transform: uppercase; font-size: 10px; letter-spacing: 1px; }
    .meta td { width: 72%; }
    tbody tr:nth-child(even) td { background: rgba(184,150,62,0.03); }
  </style>
</head>
<body>
  <div class="wrap">
    <h1 class="title">Access Authorization Request</h1>
    <p class="sub">Generated ${escapeHtml(new Date().toLocaleString())}</p>

    <h3>Request Information</h3>
    <table class="meta">
      <tbody>${detailRowsHtml}</tbody>
    </table>

    <h3>Applications</h3>
    <table>
      <thead><tr><th>Application</th><th>Property</th><th>Remarks</th></tr></thead>
      <tbody>${applicationsRows}</tbody>
    </table>

    <h3>Other Requests</h3>
    <table>
      <thead><tr><th>Type</th><th>Remarks</th></tr></thead>
      <tbody>${otherRows}</tbody>
    </table>

  </div>
</body>
</html>`;

    const printFrame = document.createElement("iframe");
    printFrame.style.position = "fixed";
    printFrame.style.right = "0";
    printFrame.style.bottom = "0";
    printFrame.style.width = "0";
    printFrame.style.height = "0";
    printFrame.style.border = "0";
    printFrame.setAttribute("aria-hidden", "true");
    document.body.appendChild(printFrame);

    const cleanup = () => {
      setTimeout(() => {
        if (document.body.contains(printFrame)) {
          document.body.removeChild(printFrame);
        }
      }, 1000);
    };

    const frameWindow = printFrame.contentWindow;
    if (!frameWindow) {
      cleanup();
      toast.error("Unable to open print view");
      return;
    }

    frameWindow.document.open();
    frameWindow.document.write(html);
    frameWindow.document.close();

    setTimeout(() => {
      const loadedWindow = printFrame.contentWindow;
      if (!loadedWindow) {
        cleanup();
        return;
      }

      loadedWindow.onafterprint = cleanup;
      loadedWindow.focus();
      loadedWindow.print();
    }, 250);
  };

  const handleEditRequestDetails = () => {
    if (!selectedRequest?.id) {
      toast.error("No request selected");
      return;
    }

    const source = String(selectedRequest.input_source || "").trim().toLowerCase();
    if (source === "manual" || source === "manual input") {
      navigate(`/manual-input?editRequestId=${selectedRequest.id}`);
      toast.info("Opened manual input page for editing");
      return;
    }

    toast.info("Edit is currently available for Manual Input requests only");
  };

  const handleDeleteFromDetails = () => {
    if (!selectedRequest) {
      toast.error("No request selected");
      return;
    }

    setRequestToDelete(selectedRequest);
    setShowDeleteModal(true);
    setShowModal(false);
  };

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
              <button className="rp-btn" onClick={() => setShowReportBuilder(v => !v)}>
                {showReportBuilder ? "Hide Reports" : "Create Report"}
              </button>
              <button className="rp-btn secondary" onClick={clearSearch} disabled={!search}>
                Clear Search
              </button>
              <button className="rp-btn secondary" onClick={clearAllFilters} disabled={!hasFilters}>
                Clear All
              </button>
              <button
                className={`rp-btn secondary ${filterArchived ? "is-active" : ""}`}
                onClick={() => {
                  setFilterArchived((prev) => !prev);
                  setCurrentPage(1);
                }}
                aria-pressed={filterArchived}
              >
                Archive: {filterArchived ? "On" : "Off"}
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
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(filterAccess)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {accessOptions.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={filterAccess.includes(opt)}
                          onChange={() => toggleRepositoryFilterOption(opt, setFilterAccess)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                    <label className="rp-multi-check-item">
                      <input
                        type="checkbox"
                        checked={filterAccess.includes("Others")}
                        onChange={() => toggleRepositoryFilterOption("Others", setFilterAccess)}
                      />
                      <span>Others</span>
                    </label>
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Department</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(filterDepartment)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {departmentOptions.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={filterDepartment.includes(opt)}
                          onChange={() => toggleRepositoryFilterOption(opt, setFilterDepartment)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>MIS Personnel</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(filterMISPersonnel)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {misPersonnelOptions.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={filterMISPersonnel.includes(opt)}
                          onChange={() => toggleRepositoryFilterOption(opt, setFilterMISPersonnel)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Request Date</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(filterDate)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {dateOptions.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={filterDate.includes(opt)}
                          onChange={() => toggleRepositoryFilterOption(opt, setFilterDate)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Submitted Via</label>
                <details className="rp-multi-dropdown rp-single-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {filterSource ? getSubmittedViaLabel(filterSource) : "All"}
                  </summary>
                  <div className="rp-single-option-list">
                    <button
                      type="button"
                      className={`rp-single-option ${filterSource === "" ? "active" : ""}`}
                      onClick={() => {
                        setFilterSource("");
                        setCurrentPage(1);
                        closeOpenDropdowns(".rp-filters .rp-single-dropdown[open]");
                      }}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      className={`rp-single-option ${filterSource === "manual" ? "active" : ""}`}
                      onClick={() => {
                        setFilterSource("manual");
                        setCurrentPage(1);
                        closeOpenDropdowns(".rp-filters .rp-single-dropdown[open]");
                      }}
                    >
                      Manual Input
                    </button>
                    <button
                      type="button"
                      className={`rp-single-option ${filterSource === "form" ? "active" : ""}`}
                      onClick={() => {
                        setFilterSource("form");
                        setCurrentPage(1);
                        closeOpenDropdowns(".rp-filters .rp-single-dropdown[open]");
                      }}
                    >
                      Public Form
                    </button>
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Statuses</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(filterStatus, {
                      pending: "Pending",
                      approved: "Approved",
                      declined: "Declined",
                      completed: "Completed",
                    })}
                  </summary>
                  <div className="rp-multi-check-list">
                    {effectiveStatusOptions.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={filterStatus.includes(opt)}
                          onChange={() => toggleRepositoryFilterOption(opt, setFilterStatus)}
                        />
                        <span>{getStatusLabel(opt)}</span>
                      </label>
                    ))}
                  </div>
                </details>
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
                  <th>MIS Personnel</th>
                  <th>Submitted Via</th>
                  <th onClick={() => handleSort("created_at")}>Date Submitted <SortIcon field="created_at" /></th>
                  <th onClick={() => handleSort("status")}>Status <SortIcon field="status" /></th>
                </tr>
              </thead>
              <tbody>
                {requests.length === 0 ? (
                  <tr><td colSpan={9} className="rp-empty-row">No records found.</td></tr>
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
                      <td>{(req.mis_personnel_names?.length ? req.mis_personnel_names : (req.mis_name ? [req.mis_name] : [])).join(", ") || "-"}</td>
                      <td>{getSubmittedViaLabel(req.input_source)}</td>
                      <td>{formatDate(req.created_at)}</td>
                      <td>
                        <span className={`rp-status-pill ${req.status.toLowerCase()}`}>
                          {getStatusLabel(req.status)}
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

      {showReportBuilder && (
        <div className="rp-report-overlay" onClick={() => setShowReportBuilder(false)}>
          <div className="rp-report-modal" onClick={(e) => e.stopPropagation()}>
            <div className="rp-report-head">
              <div>
                <h3>Report Builder</h3>
                <p>Filter by any criteria, choose visible columns, then print or export to Excel.</p>
              </div>
              <button className="rp-report-close" onClick={() => setShowReportBuilder(false)}>
                Close
              </button>
            </div>

            <div className="rp-report-filters-grid">
              <div className="rp-filter-group">
                <label>Department</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(reportDepartments)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {reportOptions.departments.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={reportDepartments.includes(opt)}
                          onChange={() => toggleReportFilterOption(opt, setReportDepartments)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Manager</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(reportManagers)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {reportOptions.managers.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={reportManagers.includes(opt)}
                          onChange={() => toggleReportFilterOption(opt, setReportManagers)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>MIS Personnel</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(reportMISPersonnel, { __unassigned__: "Unassigned" })}
                  </summary>
                  <div className="rp-multi-check-list">
                    <label className="rp-multi-check-item">
                      <input
                        type="checkbox"
                        checked={reportMISPersonnel.includes("__unassigned__")}
                        onChange={() => toggleReportFilterOption("__unassigned__", setReportMISPersonnel)}
                      />
                      <span>Unassigned</span>
                    </label>
                    {reportOptions.misPersonnel.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={reportMISPersonnel.includes(opt)}
                          onChange={() => toggleReportFilterOption(opt, setReportMISPersonnel)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Application</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(reportApplications)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {reportOptions.applications.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={reportApplications.includes(opt)}
                          onChange={() => toggleReportApplication(opt)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Property</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(reportProperties)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {reportOptions.properties.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={reportProperties.includes(opt)}
                          onChange={() => toggleReportFilterOption(opt, setReportProperties)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Other Request</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(reportOtherTypes)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {reportOptions.otherTypes.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={reportOtherTypes.includes(opt)}
                          onChange={() => toggleReportFilterOption(opt, setReportOtherTypes)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              
              <div className="rp-filter-group">
                <label>Status</label>
                <details className="rp-multi-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getMultiFilterLabel(reportStatuses)}
                  </summary>
                  <div className="rp-multi-check-list">
                    {reportOptions.statuses.map((opt) => (
                      <label key={opt} className="rp-multi-check-item">
                        <input
                          type="checkbox"
                          checked={reportStatuses.includes(opt)}
                          onChange={() => toggleReportFilterOption(opt, setReportStatuses)}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Archived</label>
                <details className="rp-multi-dropdown rp-single-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getArchivedFilterLabel(reportArchived)}
                  </summary>
                  <div className="rp-single-option-list">
                    <button
                      type="button"
                      className={`rp-single-option ${reportArchived === "all" ? "active" : ""}`}
                      onClick={() => {
                        setReportArchived("all");
                        closeAllReportDropdowns();
                      }}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      className={`rp-single-option ${reportArchived === "false" ? "active" : ""}`}
                      onClick={() => {
                        setReportArchived("false");
                        closeAllReportDropdowns();
                      }}
                    >
                      Not Archived
                    </button>
                    <button
                      type="button"
                      className={`rp-single-option ${reportArchived === "true" ? "active" : ""}`}
                      onClick={() => {
                        setReportArchived("true");
                        closeAllReportDropdowns();
                      }}
                    >
                      Archived
                    </button>
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Remarks Contains</label>
                <input
                  className="rp-filter-select"
                  type="text"
                  value={reportRemarks}
                  onChange={(e) => setReportRemarks(e.target.value)}
                  placeholder="Search remarks"
                  maxLength={100}
                />
              </div>
              <div className="rp-filter-group">
                <label>Date From</label>
                <input className="rp-filter-select" type="date" value={reportDateFrom} onChange={(e) => setReportDateFrom(e.target.value)} />
              </div>
              <div className="rp-filter-group">
                <label>Date To</label>
                <input className="rp-filter-select" type="date" value={reportDateTo} onChange={(e) => setReportDateTo(e.target.value)} />
              </div>
              <div className="rp-filter-group">
                <label>Sort By</label>
                <details className="rp-multi-dropdown rp-single-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getReportSortFieldLabel(reportSortField)}
                  </summary>
                  <div className="rp-single-option-list">
                    {Object.entries(reportSortFieldLabels).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={`rp-single-option ${reportSortField === value ? "active" : ""}`}
                        onClick={() => {
                          setReportSortField(value as ReportSortField);
                          closeAllReportDropdowns();
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </details>
              </div>
              <div className="rp-filter-group">
                <label>Order</label>
                <details className="rp-multi-dropdown rp-single-dropdown">
                  <summary className="rp-filter-select rp-multi-dropdown-summary">
                    {getReportSortOrderLabel(reportSortOrder)}
                  </summary>
                  <div className="rp-single-option-list">
                    {([
                      ["desc", "Descending"],
                      ["asc", "Ascending"],
                    ] as const).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={`rp-single-option ${reportSortOrder === value ? "active" : ""}`}
                        onClick={() => {
                          setReportSortOrder(value);
                          closeAllReportDropdowns();
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </details>
              </div>
            </div>

            <div className="rp-report-columns">
              {reportColumns.map((col) => (
                <label key={col.key} className="rp-report-col-check">
                  <input
                    type="checkbox"
                    checked={selectedReportColumns.includes(col.key)}
                    onChange={() => toggleReportColumn(col.key)}
                  />
                  <span>{col.label}</span>
                </label>
              ))}
            </div>

            <div className="rp-report-actions">
              <button className="rp-btn" onClick={generateReport} disabled={reportLoading}>
                {reportLoading ? "Generating..." : "Generate Report"}
              </button>
              <button className="rp-btn secondary" onClick={exportReportAsExcel} disabled={!reportRows.length}>
                Export Excel
              </button>
              <button className="rp-btn secondary" onClick={printReport} disabled={!reportRows.length}>
                Print / Save PDF
              </button>
            </div>

            {reportRows.length > 0 && (
              <div className="rp-report-preview">
                <div className="rp-report-preview-meta">
                  <strong>Preview ({reportRows.length} rows)</strong>
                </div>
                <div className="rp-table-scroll">
                  <table className="rp-table">
                    <thead>
                      <tr>
                        <th>No.</th>
                        {selectedReportColumnDefs.map((col) => (
                          <th key={col.key}>{col.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {reportRows.map((row, index) => (
                        <tr key={row.id}>
                          <td>{index + 1}</td>
                          {selectedReportColumnDefs.map((col) => (
                            <td key={`${row.id}-${col.key}`}>{col.getValue(row)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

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
                <div className="rp-modal-head">
                  <h2 className="rp-modal-title">Request Details</h2>
                  <div className="rp-modal-icon-actions">
                    {(() => {
                      const source = String(selectedRequest.input_source || "").trim().toLowerCase();
                      const isManualRequest = source === "manual" || source === "manual input";
                      if (!isManualRequest) return null;

                      return (
                        <button
                          type="button"
                          className="rp-modal-icon-btn"
                          onClick={handleEditRequestDetails}
                          aria-label="Edit request"
                          title="Edit request"
                        >
                          <img src={editIcon} alt="" aria-hidden="true" className="rp-modal-icon-img" />
                        </button>
                      );
                    })()}
                    
                    <button
                      type="button"
                      className="rp-modal-icon-btn danger"
                      onClick={handleDeleteFromDetails}
                      aria-label="Delete request"
                      title="Delete request"
                    >
                      <img src={deleteRedIcon} alt="" aria-hidden="true" className="rp-modal-icon-img" />
                    </button>
                    <button
                      type="button"
                      className="rp-modal-icon-btn"
                      onClick={printRequestDetails}
                      aria-label="Print request details"
                      title="Print request details"
                    >
                      <img src={printIcon} alt="" aria-hidden="true" className="rp-modal-icon-img" />
                    </button>
                    <button
                      type="button"
                      className="rp-modal-icon-btn"
                      onClick={() => { setShowModal(false); setSelectedRequest(null); }}
                      aria-label="Close request details"
                      title="Close"
                    >
                      <img src={exitIcon} alt="" aria-hidden="true" className="rp-modal-icon-img" />
                    </button>
                  </div>
                </div>
                <div className="rp-modal-status-row">
                  <span className={`rp-status-pill ${selectedRequest.status.toLowerCase()}`}>
                    {getStatusLabel(selectedRequest.status)}
                  </span>
                </div>
                <div className="rp-modal-grid">
                  <div><strong>Associate Name</strong><p>{selectedRequest.associate_name}</p></div>
                  <div><strong>Department</strong><p>{selectedRequest.department}</p></div>
                  <div><strong>Position</strong><p>{selectedRequest.position}</p></div>
                  {selectedRequest.date_hired && <div><strong>Date Hired</strong><p>{formatDate(selectedRequest.date_hired)}</p></div>}
                  <div><strong>Date Submitted</strong><p>{formatDate(selectedRequest.created_at)}</p></div>
                  <div><strong>Submitted Via</strong><p>{getSubmittedViaLabel(selectedRequest.input_source)}</p></div>
                  {selectedRequest.manager       && <div><strong>Manager</strong><p>{selectedRequest.manager}</p></div>}
                  {selectedRequest.approved_by_name && selectedRequest.approved_by_name !== selectedRequest.manager && <div><strong>Approved By</strong><p>{selectedRequest.approved_by_name}</p></div>}
                  {selectedRequest.manager_comment && <div><strong>Manager Comment</strong><p>{selectedRequest.manager_comment}</p></div>}
                  {selectedRequest.approval_date && <div><strong>Manager Decision Date</strong><p>{formatDate(selectedRequest.approval_date)}</p></div>}
                  {formatMisPersonnelDisplay(selectedRequest) && <div><strong>MIS Personnel</strong><p>{formatMisPersonnelDisplay(selectedRequest)}</p></div>}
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

              </>
            ) : null}

            <div className="rp-modal-actions">
              {/* Review Request button — only for approved requests */}
              {selectedRequest?.status === "approved" && (
                <button
                  className="rp-modal-review rp-modal-review-link"
                  onClick={handleOpenMISReview}
                  disabled={generatingToken}
                >
                  <img src={linkIcon} alt="" aria-hidden="true" className="rp-modal-review-icon" />
                  {generatingToken ? "Opening…" : "Review Request"}
                </button>
              )}
              {selectedRequest?.status === "pending" && (
                <button
                  className="rp-modal-review rp-modal-review-link"
                  onClick={handleCopyManagerReviewLink}
                  disabled={copyingManagerLink || resendingManagerLink}
                >
                  <img src={copyIcon} alt="" aria-hidden="true" className="rp-modal-review-icon" />
                  {copyingManagerLink ? "Copying…" : "Copy Manager Link"}
                </button>
              )}
              {selectedRequest?.status === "pending" && (
                <button
                  className="rp-modal-review rp-modal-review-link rp-modal-review-resend"
                  onClick={handleOpenResendManagerReviewModal}
                  disabled={resendingManagerLink || copyingManagerLink || loadingResendRecipients}
                >
                  <img src={resendIcon} alt="" aria-hidden="true" className="rp-modal-review-icon" />
                  {loadingResendRecipients ? "Loading Recipients…" : "Resend Manager Link"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showResendRecipientModal && (
        <div className="rp-confirm-overlay" onClick={() => setShowResendRecipientModal(false)}>
          <div className="rp-resend-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Resend Manager Link</h3>
            <p>Select who should receive the manager review link.</p>

            <input
              type="text"
              className="rp-resend-search"
              placeholder="Search name, department, email, or position"
              value={resendRecipientSearch}
              onChange={(e) => setResendRecipientSearch(e.target.value)}
              maxLength={100}
            />

            <div className="rp-resend-table-wrap">
              <table className="rp-resend-table">
                <thead>
                  <tr>
                    <th></th>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Department</th>
                    <th>Position</th>
                    <th>Email</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResendRecipients.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="rp-resend-empty">No matching recipients.</td>
                    </tr>
                  ) : (
                    filteredResendRecipients.map((recipient) => {
                      const email = String(recipient.email || '').trim();
                      const isSelected = selectedResendRecipientEmail === email;
                      return (
                        <tr
                          key={`${recipient.type}-${recipient.id}-${email}`}
                          className={isSelected ? 'is-selected' : ''}
                          onClick={() => setSelectedResendRecipientEmail(email)}
                        >
                          <td>
                            <input
                              type="radio"
                              name="resend-recipient"
                              checked={isSelected}
                              onChange={() => setSelectedResendRecipientEmail(email)}
                            />
                          </td>
                          <td>{recipient.name || '-'}</td>
                          <td>{recipient.type === 'manager' ? 'Manager' : 'Authorized Personnel'}</td>
                          <td>{recipient.department || '-'}</td>
                          <td>{recipient.position || '-'}</td>
                          <td>{email || '-'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="rp-confirm-actions">
              <button className="rp-confirm-yes" onClick={handleResendManagerReviewLink} disabled={resendingManagerLink}>
                {resendingManagerLink ? 'Resending…' : 'Resend Link'}
              </button>
              <button
                className="rp-confirm-no"
                onClick={() => setShowResendRecipientModal(false)}
                disabled={resendingManagerLink}
              >
                Cancel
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
