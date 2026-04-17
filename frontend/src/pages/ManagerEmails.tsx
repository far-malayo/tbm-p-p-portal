import React, { useState, useEffect } from 'react';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import '../design/ManagerEmails.css';
import '../design/Global.css';
import Header from '../components/AdminHeader';
import Footer from '../components/Footer';
import vector from '../assets/Vector.svg';
import vectorasc from '../assets/Vector ASE.svg';
import vectordesc from '../assets/Vector DES.svg';
import axios from 'axios';

interface ManagerEmail {
  id?: number;
  department: string;
  managername: string;
  email: string;
  property_employed?: string;
}

const FALLBACK_DEPARTMENTS = [
  'Housekeeping', 'Front Office', 'Security', 'Human Resources', 'Reservations',
  'Executive Office', 'Room Sales', 'Event Sales', 'Engineering', 'F&B Service',
  'F&B Kitchen', 'Qsina', 'Phoenix Court', 'IRD', 'Poolside', 'JSG', 'Vuebar',
  'Banquet', 'Bellesoft', 'Marcomm', 'Finance', 'RPJ Audit', 'Purchasing', 'MIS'
];

const FALLBACK_PROPERTIES = [
  'Bellevue Manila', 'Bellevue Bohol', 'B Hotel Alabang', 'B Hotel QC'
];

const EMPTY_MANAGER: ManagerEmail = { department: '', managername: '', email: '', property_employed: '' };

type SortField = 'department' | 'managername' | 'email';
type SortOrder = 'asc' | 'desc';

export default function ManagerEmails() {
  const [managers, setManagers] = useState<ManagerEmail[]>([]);
  const [departments, setDepartments] = useState<string[]>(FALLBACK_DEPARTMENTS);
  const [properties, setProperties] = useState<string[]>(FALLBACK_PROPERTIES);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [sortField, setSortField] = useState<SortField>('department');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [openDropdown, setOpenDropdown] = useState<number | null>(null);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0 });
  const [dropdownManager, setDropdownManager] = useState<ManagerEmail | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [newManager, setNewManager] = useState<ManagerEmail>({ ...EMPTY_MANAGER });
  const [selectedManager, setSelectedManager] = useState<ManagerEmail | null>(null);
  const [managerToDelete, setManagerToDelete] = useState<ManagerEmail | null>(null);

  const recordsPerPage = 10;
  const totalPages = Math.ceil(totalRecords / recordsPerPage);
  const startRecord = totalRecords === 0 ? 0 : (currentPage - 1) * recordsPerPage + 1;
  const endRecord = Math.min(currentPage * recordsPerPage, totalRecords);

  const fetchManagers = async () => {
    try {
      const res = await axios.get(`/api/managers/manager-emails`, {
        params: { page: currentPage, limit: recordsPerPage, search, sortField, sortOrder },
        withCredentials: true,
      });
      setManagers(res.data.data);
      setTotalRecords(res.data.total);
    } catch {
      toast.error('Failed to load manager emails');
    }
  };

  useEffect(() => {
    fetchManagers();
  }, [currentPage, search, sortField, sortOrder]);

  useEffect(() => {
    axios
      .get(`/api/dropdowns`)
      .then((res) => {
        const departmentValues = Array.isArray(res.data?.department)
          ? res.data.department.map((item: { value: string }) => item.value)
          : [];
        const propertyValues = Array.isArray(res.data?.property)
          ? res.data.property.map((item: { value: string }) => item.value)
          : [];

        if (departmentValues.length) {
          setDepartments(departmentValues);
        }
        if (propertyValues.length) {
          setProperties(propertyValues);
        }
      })
      .catch(() => {
        // Keep fallback dropdown values if dropdown API fails.
      });
  }, []);

  useEffect(() => {
    if (openDropdown === null) return;

    const closeDropdown = () => {
      setOpenDropdown(null);
      setDropdownManager(null);
    };

    window.addEventListener('scroll', closeDropdown, true);
    window.addEventListener('resize', closeDropdown);

    return () => {
      window.removeEventListener('scroll', closeDropdown, true);
      window.removeEventListener('resize', closeDropdown);
    };
  }, [openDropdown]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
    setCurrentPage(1);
  };

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setCurrentPage(1);
  };

  const handleDropdownToggle = (e: React.MouseEvent<HTMLSpanElement>, mgr: ManagerEmail) => {
    e.stopPropagation();

    if (openDropdown === mgr.id) {
      setOpenDropdown(null);
      setDropdownManager(null);
      return;
    }

    const triggerRect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 130;
    const menuHeight = 96;
    const edgePadding = 8;

    const left = Math.min(
      window.innerWidth - menuWidth - edgePadding,
      Math.max(edgePadding, triggerRect.left)
    );

    const top = triggerRect.bottom + 6 + menuHeight > window.innerHeight - edgePadding
      ? Math.max(edgePadding, triggerRect.top - menuHeight - 6)
      : triggerRect.bottom + 6;

    setDropdownPosition({ top, left });
    setDropdownManager(mgr);
    setOpenDropdown(mgr.id ?? null);
  };

  const handleAdd = async () => {
    if (!newManager.department || !newManager.managername || !newManager.email || !newManager.property_employed) {
      toast.warning('Please fill in all fields.');
      return;
    }

    try {
      await axios.post(
        `/api/managers/manager-emails`,
        {
          department: newManager.department,
          managername: newManager.managername,
          email: newManager.email,
          property_employed: newManager.property_employed,
        },
        { withCredentials: true }
      );
      toast.success('Manager email added');
      setShowAddModal(false);
      setNewManager({ ...EMPTY_MANAGER });
      setCurrentPage(1);
      fetchManagers();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add manager email');
    }
  };

  const handleEdit = async () => {
    if (!selectedManager) return;
    if (!selectedManager.department || !selectedManager.managername || !selectedManager.email || !selectedManager.property_employed) {
      toast.warning('Please fill in all fields.');
      return;
    }

    try {
      await axios.put(
        `/api/managers/manager-emails/${selectedManager.id}`,
        {
          department: selectedManager.department,
          managername: selectedManager.managername,
          email: selectedManager.email,
          property_employed: selectedManager.property_employed,
        },
        { withCredentials: true }
      );
      toast.success('Manager email updated');
      setShowEditModal(false);
      setSelectedManager(null);
      fetchManagers();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update manager email');
    }
  };

  const handleDelete = async () => {
    if (!managerToDelete) return;

    try {
      await axios.delete(
        `/api/managers/manager-emails/${managerToDelete.id}`,
        { withCredentials: true }
      );
      toast.success('Manager email deleted');
      setShowDeleteModal(false);
      setManagerToDelete(null);
      if (managers.length === 1 && currentPage > 1) setCurrentPage((p) => p - 1);
      else fetchManagers();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete manager email');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => (
    <img
      src={sortField === field ? (sortOrder === 'asc' ? vectorasc : vectordesc) : vector}
      width={10}
      height={13}
      alt="sort"
    />
  );

  return (
    <div className="me-page">
      <Header activePage="manager-email" />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      <main className="me-main">
        <div className="me-section-head">
          <h2>Department Manager Emails</h2>
          <span className="me-section-rule" />
        </div>

        <div className="me-toolbar-card">
          <div className="me-search-wrapper">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
              stroke="#b8963e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              className="me-search-input"
              placeholder="Search by department, property, name, or email"
              value={search}
              onChange={handleSearch}
              maxLength={50}
            />
          </div>
          <button
            className="me-add-button"
            onClick={() => {
              setNewManager({ ...EMPTY_MANAGER });
              setShowAddModal(true);
            }}
          >
            + Add Manager
          </button>
        </div>

        <div className="me-table-card">
          <div className="me-table-scroll">
            <table className="me-table">
              <thead>
                <tr>
                  <th className="me-actions-cell"></th>
                  <th onClick={() => handleSort('department')}>Department <SortIcon field="department" /></th>
                  <th>Property Employed</th>
                  <th onClick={() => handleSort('managername')}>Manager Name <SortIcon field="managername" /></th>
                  <th onClick={() => handleSort('email')}>Email Address <SortIcon field="email" /></th>
                </tr>
              </thead>
              <tbody>
                {managers.length === 0 ? (
                  <tr><td colSpan={5} className="me-empty-row">No records found.</td></tr>
                ) : (
                  managers.map((mgr) => (
                    <tr key={mgr.id}>
                      <td className="me-actions-cell">
                        <span
                          className="me-ellipsis"
                          onClick={(e) => handleDropdownToggle(e, mgr)}
                        >•••</span>
                      </td>
                      <td>{mgr.department}</td>
                      <td>{mgr.property_employed || '-'}</td>
                      <td>{mgr.managername}</td>
                      <td>{mgr.email}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="me-table-footer">
            <span className="me-record-count">
              {totalRecords === 0 ? '0 records' : `${startRecord}–${endRecord} of ${totalRecords} records`}
            </span>
            <div className="me-pagination">
              <button disabled={currentPage === 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>‹</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  className={currentPage === page ? 'active' : ''}
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              ))}
              <button disabled={currentPage === totalPages || totalPages === 0} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}>›</button>
            </div>
          </div>
        </div>
      </main>

      {openDropdown !== null && dropdownManager && (
        <div
          className="me-dropdown-layer"
          onClick={() => {
            setOpenDropdown(null);
            setDropdownManager(null);
          }}
        >
          <div
            className="me-dropdown-menu"
            style={{ top: dropdownPosition.top, left: dropdownPosition.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="me-dropdown-item"
              onClick={() => {
                setSelectedManager({ ...dropdownManager });
                setShowEditModal(true);
                setOpenDropdown(null);
                setDropdownManager(null);
              }}
            >
              Edit
            </span>
            <span
              className="me-dropdown-item delete"
              onClick={() => {
                setManagerToDelete(dropdownManager);
                setShowDeleteModal(true);
                setOpenDropdown(null);
                setDropdownManager(null);
              }}
            >
              Delete
            </span>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="me-modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="me-modal" onClick={(e) => e.stopPropagation()}>
            <p className="me-modal-title">Add Manager Email</p>

            <label className="me-label">Department</label>
            <select className="me-input" value={newManager.department}
              onChange={(e) => setNewManager({ ...newManager, department: e.target.value })}>
              <option value="">Select Department</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            <label className="me-label">Property Employed</label>
            <select className="me-input" value={newManager.property_employed ?? ''}
              onChange={(e) => setNewManager({ ...newManager, property_employed: e.target.value })}>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>

            <label className="me-label">Manager Name</label>
            <input className="me-input" placeholder="eg. Juan dela Cruz"
              value={newManager.managername} maxLength={50}
              onChange={(e) => setNewManager({ ...newManager, managername: e.target.value })} />

            <label className="me-label">Email Address</label>
            <input className="me-input" type="email" placeholder="e.g. jdelacruz@thebellevue.com"
              value={newManager.email} maxLength={100}
              onChange={(e) => setNewManager({ ...newManager, email: e.target.value })} />

            <div className="me-modal-actions">
              <button className="me-save-btn" onClick={handleAdd}>Save</button>
              <button className="me-cancel-btn" onClick={() => setShowAddModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showEditModal && selectedManager && (
        <div className="me-modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="me-modal" onClick={(e) => e.stopPropagation()}>
            <p className="me-modal-title">Edit Manager Email</p>

            <label className="me-label">Department</label>
            <select className="me-input" value={selectedManager.department}
              onChange={(e) => setSelectedManager({ ...selectedManager, department: e.target.value })}>
              <option value="">Select Department</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            <label className="me-label">Property Employed</label>
            <select className="me-input" value={selectedManager.property_employed ?? ''}
              onChange={(e) => setSelectedManager({ ...selectedManager, property_employed: e.target.value })}>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>

            <label className="me-label">Manager Name</label>
            <input className="me-input" value={selectedManager.managername} maxLength={50}
              onChange={(e) => setSelectedManager({ ...selectedManager, managername: e.target.value })} />

            <label className="me-label">Email Address</label>
            <input className="me-input" type="email" value={selectedManager.email} maxLength={100}
              onChange={(e) => setSelectedManager({ ...selectedManager, email: e.target.value })} />

            <div className="me-modal-actions">
              <button className="me-save-btn" onClick={handleEdit}>Save</button>
              <button className="me-cancel-btn" onClick={() => setShowEditModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showDeleteModal && managerToDelete && (
        <div className="me-modal-overlay" onClick={() => { setShowDeleteModal(false); setManagerToDelete(null); }}>
          <div className="me-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Confirm Delete</h3>
            <p>
              Are you sure you want to delete <strong>{managerToDelete.managername}</strong> from{' '}
              <strong>{managerToDelete.department}</strong>? This action cannot be undone.
            </p>
            <div className="me-confirm-actions">
              <button className="me-confirm-delete" onClick={handleDelete}>Delete</button>
              <button className="me-confirm-cancel" onClick={() => { setShowDeleteModal(false); setManagerToDelete(null); }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
