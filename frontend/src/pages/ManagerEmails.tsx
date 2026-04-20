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
  position: string;
  department: string;
  managername: string;
  email: string;
  property_employed?: string;
}

interface AuthorizedAccessEmail {
  id?: number;
  name: string;
  department: string;
  position: string;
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

const EMPTY_MANAGER: ManagerEmail = { position: '', department: '', managername: '', email: '', property_employed: '' };
const EMPTY_AUTHORIZED: AuthorizedAccessEmail = { name: '', department: '', position: '', email: '', property_employed: '' };

type SortField = 'position' | 'managername' | 'email';
type SortOrder = 'asc' | 'desc';

export default function ManagerEmails() {
  const [managers, setManagers] = useState<ManagerEmail[]>([]);
  const [departments, setDepartments] = useState<string[]>(FALLBACK_DEPARTMENTS);
  const [properties, setProperties] = useState<string[]>(FALLBACK_PROPERTIES);
  const [defaultProperty, setDefaultProperty] = useState(FALLBACK_PROPERTIES[0] ?? '');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [sortField, setSortField] = useState<SortField>('position');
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
  const [authorizedEmails, setAuthorizedEmails] = useState<AuthorizedAccessEmail[]>([]);
  const [showAddAuthorizedModal, setShowAddAuthorizedModal] = useState(false);
  const [showEditAuthorizedModal, setShowEditAuthorizedModal] = useState(false);
  const [newAuthorized, setNewAuthorized] = useState<AuthorizedAccessEmail>({ ...EMPTY_AUTHORIZED });
  const [selectedAuthorized, setSelectedAuthorized] = useState<AuthorizedAccessEmail | null>(null);
  const [authorizedToDelete, setAuthorizedToDelete] = useState<AuthorizedAccessEmail | null>(null);
  const [authorizedOpenDropdown, setAuthorizedOpenDropdown] = useState<number | null>(null);
  const [authorizedDropdownPosition, setAuthorizedDropdownPosition] = useState({ top: 0, left: 0 });
  const [authorizedDropdownItem, setAuthorizedDropdownItem] = useState<AuthorizedAccessEmail | null>(null);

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

  const fetchAuthorizedEmails = async () => {
    try {
      const res = await axios.get(`/api/managers/authorized-access-emails`, {
        params: { page: 1, limit: 200, search, sortField: 'name', sortOrder: 'asc' },
        withCredentials: true,
      });
      setAuthorizedEmails(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      toast.error('Failed to load authorized access emails');
    }
  };

  useEffect(() => {
    fetchManagers();
  }, [currentPage, search, sortField, sortOrder]);

  useEffect(() => {
    fetchAuthorizedEmails();
  }, [search]);

  useEffect(() => {
    axios
      .get(`/api/dropdowns`)
      .then((res) => {
        const departmentValues = Array.isArray(res.data?.department)
          ? res.data.department.map((item: { value: string }) => item.value)
          : [];
        const propertyOptions = Array.isArray(res.data?.property)
          ? res.data.property.map((item: { value: string; is_default?: boolean }) => ({
              value: item.value,
              is_default: Boolean(item.is_default),
            }))
          : [];
        const propertyValues = propertyOptions.map((item: { value: string; is_default?: boolean }) => item.value);
        const defaultPropertyValue = propertyOptions.find((item: { value: string; is_default?: boolean }) => item.is_default)?.value || propertyValues[0] || FALLBACK_PROPERTIES[0] || '';

        if (departmentValues.length) {
          setDepartments(departmentValues);
        }
        if (propertyValues.length) {
          setProperties(propertyValues);
        }
        setDefaultProperty(defaultPropertyValue);
        setNewManager((prev) => ({ ...prev, property_employed: prev.property_employed || defaultPropertyValue }));
        setNewAuthorized((prev) => ({ ...prev, property_employed: prev.property_employed || defaultPropertyValue }));
      })
      .catch(() => {
        // Keep fallback dropdown values if dropdown API fails.
        setDefaultProperty(FALLBACK_PROPERTIES[0] ?? '');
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

  useEffect(() => {
    if (authorizedOpenDropdown === null) return;

    const closeDropdown = () => {
      setAuthorizedOpenDropdown(null);
      setAuthorizedDropdownItem(null);
    };

    window.addEventListener('scroll', closeDropdown, true);
    window.addEventListener('resize', closeDropdown);

    return () => {
      window.removeEventListener('scroll', closeDropdown, true);
      window.removeEventListener('resize', closeDropdown);
    };
  }, [authorizedOpenDropdown]);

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

  const handleAuthorizedDropdownToggle = (e: React.MouseEvent<HTMLSpanElement>, item: AuthorizedAccessEmail) => {
    e.stopPropagation();

    if (authorizedOpenDropdown === item.id) {
      setAuthorizedOpenDropdown(null);
      setAuthorizedDropdownItem(null);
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

    setAuthorizedDropdownPosition({ top, left });
    setAuthorizedDropdownItem(item);
    setAuthorizedOpenDropdown(item.id ?? null);
  };

  const handleAdd = async () => {
    if (!newManager.position || !newManager.managername || !newManager.email || !newManager.property_employed) {
      toast.warning('Please fill in all fields.');
      return;
    }

    try {
      await axios.post(
        `/api/managers/manager-emails`,
        {
          position: newManager.position,
          department: newManager.department,
          managername: newManager.managername,
          email: newManager.email,
          property_employed: newManager.property_employed,
        },
        { withCredentials: true }
      );
      toast.success('Manager email added');
      setShowAddModal(false);
      setNewManager({ ...EMPTY_MANAGER, property_employed: defaultProperty });
      setCurrentPage(1);
      fetchManagers();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add manager email');
    }
  };

  const handleEdit = async () => {
    if (!selectedManager) return;
    if (!selectedManager.position || !selectedManager.managername || !selectedManager.email || !selectedManager.property_employed) {
      toast.warning('Please fill in all fields.');
      return;
    }

    try {
      await axios.put(
        `/api/managers/manager-emails/${selectedManager.id}`,
        {
          position: selectedManager.position,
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

  const handleAddAuthorized = async () => {
    if (!newAuthorized.name || !newAuthorized.position || !newAuthorized.email || !newAuthorized.property_employed) {
      toast.warning('Please fill in all required authorized personnel fields.');
      return;
    }

    try {
      await axios.post(
        `/api/managers/authorized-access-emails`,
        {
          name: newAuthorized.name,
          department: newAuthorized.department,
          position: newAuthorized.position,
          email: newAuthorized.email,
          property_employed: newAuthorized.property_employed,
        },
        { withCredentials: true }
      );

      toast.success('Authorized access email added');
      setShowAddAuthorizedModal(false);
      setNewAuthorized({ ...EMPTY_AUTHORIZED, property_employed: defaultProperty });
      fetchAuthorizedEmails();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add authorized access email');
    }
  };

  const handleEditAuthorized = async () => {
    if (!selectedAuthorized?.id) return;
    if (!selectedAuthorized.name || !selectedAuthorized.position || !selectedAuthorized.email || !selectedAuthorized.property_employed) {
      toast.warning('Please fill in all required authorized personnel fields.');
      return;
    }

    try {
      await axios.put(
        `/api/managers/authorized-access-emails/${selectedAuthorized.id}`,
        {
          name: selectedAuthorized.name,
          department: selectedAuthorized.department,
          position: selectedAuthorized.position,
          email: selectedAuthorized.email,
          property_employed: selectedAuthorized.property_employed,
        },
        { withCredentials: true }
      );

      toast.success('Authorized access email updated');
      setShowEditAuthorizedModal(false);
      setSelectedAuthorized(null);
      fetchAuthorizedEmails();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update authorized access email');
    }
  };

  const handleDeleteAuthorized = async () => {
    if (!authorizedToDelete?.id) return;

    try {
      await axios.delete(`/api/managers/authorized-access-emails/${authorizedToDelete.id}`, { withCredentials: true });
      toast.success('Authorized access email deleted');
      setAuthorizedToDelete(null);
      fetchAuthorizedEmails();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete authorized access email');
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
          <h2>Manager Emails</h2>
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
              placeholder="Search by position, department, property, name, or email"
              value={search}
              onChange={handleSearch}
              maxLength={50}
            />
          </div>
          <button
            className="me-add-button"
            onClick={() => {
              setNewManager({ ...EMPTY_MANAGER, property_employed: defaultProperty });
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
                  <th onClick={() => handleSort('position')}>Position <SortIcon field="position" /></th>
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
                      <td>{mgr.position}</td>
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

      {authorizedOpenDropdown !== null && authorizedDropdownItem && (
        <div
          className="me-dropdown-layer"
          onClick={() => {
            setAuthorizedOpenDropdown(null);
            setAuthorizedDropdownItem(null);
          }}
        >
          <div
            className="me-dropdown-menu"
            style={{ top: authorizedDropdownPosition.top, left: authorizedDropdownPosition.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="me-dropdown-item"
              onClick={() => {
                setSelectedAuthorized({ ...authorizedDropdownItem });
                setShowEditAuthorizedModal(true);
                setAuthorizedOpenDropdown(null);
                setAuthorizedDropdownItem(null);
              }}
            >
              Edit
            </span>
            <span
              className="me-dropdown-item delete"
              onClick={() => {
                setAuthorizedToDelete(authorizedDropdownItem);
                setAuthorizedOpenDropdown(null);
                setAuthorizedDropdownItem(null);
              }}
            >
              Delete
            </span>
          </div>
        </div>
      )}

      {authorizedOpenDropdown !== null && authorizedDropdownItem && (
        <div
          className="me-dropdown-layer"
          onClick={() => {
            setAuthorizedOpenDropdown(null);
            setAuthorizedDropdownItem(null);
          }}
        >
          <div
            className="me-dropdown-menu"
            style={{ top: authorizedDropdownPosition.top, left: authorizedDropdownPosition.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="me-dropdown-item"
              onClick={() => {
                setSelectedAuthorized({ ...authorizedDropdownItem });
                setShowEditAuthorizedModal(true);
                setAuthorizedOpenDropdown(null);
                setAuthorizedDropdownItem(null);
              }}
            >
              Edit
            </span>
            <span
              className="me-dropdown-item delete"
              onClick={() => {
                setAuthorizedToDelete(authorizedDropdownItem);
                setAuthorizedOpenDropdown(null);
                setAuthorizedDropdownItem(null);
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

            <label className="me-label">Position</label>
            <input className="me-input" placeholder="e.g. Front Office Manager"
              value={newManager.position} maxLength={80}
              onChange={(e) => setNewManager({ ...newManager, position: e.target.value })} />

            <label className="me-label">Department (optional)</label>
            <select className="me-input" value={newManager.department}
              onChange={(e) => setNewManager({ ...newManager, department: e.target.value })}>
              <option value="">Select Department</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            <label className="me-label">Property Employed</label>
            <select className="me-input" value={newManager.property_employed ?? defaultProperty}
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

            <label className="me-label">Position</label>
            <input className="me-input" value={selectedManager.position} maxLength={80}
              onChange={(e) => setSelectedManager({ ...selectedManager, position: e.target.value })} />

            <label className="me-label">Department (optional)</label>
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

      <main className="me-main">
        <div className="me-section-head">
          <h2>Authorizing Access Emails</h2>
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
              placeholder="Search by name, department, position, or email"
              value={search}
              onChange={handleSearch}
              maxLength={50}
            />
          </div>
          <button
            className="me-add-button"
            onClick={() => {
              setNewAuthorized({ ...EMPTY_AUTHORIZED, property_employed: defaultProperty });
              setShowAddAuthorizedModal(true);
            }}
          >
            + Add Authorized
          </button>
        </div>

        <div className="me-table-card">
          <div className="me-table-scroll">
            <table className="me-table">
              <thead>
                <tr>
                  <th></th>
                  <th>Name</th>
                  <th>Department</th>
                  <th>Position</th>
                  <th>Property Employed</th>
                  <th>Email Address</th>
                </tr>
              </thead>
              <tbody>
                {authorizedEmails.length === 0 ? (
                  <tr><td colSpan={6} className="me-empty-row">No records found.</td></tr>
                ) : (
                  authorizedEmails.map((item) => (
                    <tr key={item.id}>
                      <td className="me-actions-cell">
                        <span
                          className="me-ellipsis"
                          onClick={(e) => handleAuthorizedDropdownToggle(e, item)}
                        >•••</span>
                      </td>
                      <td>{item.name}</td>
                      <td>{item.department || '-'}</td>
                      <td>{item.position || '-'}</td>
                      <td>{item.property_employed || '-'}</td>
                      <td>{item.email}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {showAddAuthorizedModal && (
        <div className="me-modal-overlay" onClick={() => setShowAddAuthorizedModal(false)}>
          <div className="me-modal" onClick={(e) => e.stopPropagation()}>
            <p className="me-modal-title">Add Authorizing Access Email</p>

            <label className="me-label">Name</label>
            <input className="me-input" value={newAuthorized.name} maxLength={80}
              onChange={(e) => setNewAuthorized({ ...newAuthorized, name: e.target.value })} />

            <label className="me-label">Department (optional)</label>
            <select className="me-input" value={newAuthorized.department}
              onChange={(e) => setNewAuthorized({ ...newAuthorized, department: e.target.value })}>
              <option value="">Select Department</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            <label className="me-label">Position</label>
            <input className="me-input" value={newAuthorized.position} maxLength={80}
              onChange={(e) => setNewAuthorized({ ...newAuthorized, position: e.target.value })} />

            <label className="me-label">Property Employed</label>
            <select className="me-input" value={newAuthorized.property_employed ?? defaultProperty}
              onChange={(e) => setNewAuthorized({ ...newAuthorized, property_employed: e.target.value })}>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>

            <label className="me-label">Email Address</label>
            <input className="me-input" type="email" value={newAuthorized.email} maxLength={100}
              onChange={(e) => setNewAuthorized({ ...newAuthorized, email: e.target.value })} />

            <div className="me-modal-actions">
              <button className="me-save-btn" onClick={handleAddAuthorized}>Save</button>
              <button className="me-cancel-btn" onClick={() => setShowAddAuthorizedModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showEditAuthorizedModal && selectedAuthorized && (
        <div className="me-modal-overlay" onClick={() => setShowEditAuthorizedModal(false)}>
          <div className="me-modal" onClick={(e) => e.stopPropagation()}>
            <p className="me-modal-title">Edit Authorizing Access Email</p>

            <label className="me-label">Name</label>
            <input className="me-input" value={selectedAuthorized.name} maxLength={80}
              onChange={(e) => setSelectedAuthorized({ ...selectedAuthorized, name: e.target.value })} />

            <label className="me-label">Department (optional)</label>
            <select className="me-input" value={selectedAuthorized.department}
              onChange={(e) => setSelectedAuthorized({ ...selectedAuthorized, department: e.target.value })}>
              <option value="">Select Department</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            <label className="me-label">Position</label>
            <input className="me-input" value={selectedAuthorized.position} maxLength={80}
              onChange={(e) => setSelectedAuthorized({ ...selectedAuthorized, position: e.target.value })} />

            <label className="me-label">Property Employed</label>
            <select className="me-input" value={selectedAuthorized.property_employed ?? defaultProperty}
              onChange={(e) => setSelectedAuthorized({ ...selectedAuthorized, property_employed: e.target.value })}>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>

            <label className="me-label">Email Address</label>
            <input className="me-input" type="email" value={selectedAuthorized.email} maxLength={100}
              onChange={(e) => setSelectedAuthorized({ ...selectedAuthorized, email: e.target.value })} />

            <div className="me-modal-actions">
              <button className="me-save-btn" onClick={handleEditAuthorized}>Save</button>
              <button className="me-cancel-btn" onClick={() => setShowEditAuthorizedModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {authorizedToDelete && (
        <div className="me-modal-overlay" onClick={() => setAuthorizedToDelete(null)}>
          <div className="me-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Confirm Delete</h3>
            <p>
              Are you sure you want to delete <strong>{authorizedToDelete.name}</strong> ({authorizedToDelete.email})?
            </p>
            <div className="me-confirm-actions">
              <button className="me-confirm-delete" onClick={handleDeleteAuthorized}>Delete</button>
              <button className="me-confirm-cancel" onClick={() => setAuthorizedToDelete(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showDeleteModal && managerToDelete && (
        <div className="me-modal-overlay" onClick={() => { setShowDeleteModal(false); setManagerToDelete(null); }}>
          <div className="me-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Confirm Delete</h3>
            <p>
              Are you sure you want to delete <strong>{managerToDelete.managername}</strong> ({managerToDelete.position || '-'})?
              This action cannot be undone.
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
