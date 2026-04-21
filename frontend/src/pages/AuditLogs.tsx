import React, { useEffect, useRef, useState } from 'react';
import '../design/AuditLogs.css';
import AdminLayout from '../components/AdminLayout';

interface AuditLog {
  id: number;
  admin_id: number | null;
  admin_name: string | null;
  admin_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_values: Record<string, any> | null;
  new_values: Record<string, any> | null;
  ip_address: string | null;
  user_agent: string | null;
  details: string | null;
  created_at: string;
}

interface AdminOption {
  id: number;
  name: string;
  email: string;
}

interface PaginationInfo {
  totalCount: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

interface ApiResponse {
  success: boolean;
  data: AuditLog[];
  pagination: PaginationInfo;
}

interface AuditLogFilters {
  search: string;
  actions: string[];
  entityTypes: string[];
  adminNames: string[];
  startDate: string;
  endDate: string;
}

const ACTION_OPTIONS = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'LOGIN',
  'LOGOUT',
  'APPROVE',
  'DECLINE',
  'COMPLETE',
  'FORWARD',
  'RETURN',
  'VIEW',
  'PRINT',
  'EMAIL_SENT',
  'EMAIL_OPENED',
  'EMAIL_FAILED',
  'EMAIL_SKIPPED',
  'REPORT_GENERATED'
];

const ENTITY_TYPE_OPTIONS = [
  'admin',
  'request',
  'manager_email',
  'repository_report',
  'audit_logs'
];

const ACTION_LABELS: Record<string, string> = ACTION_OPTIONS.reduce((labels, action) => {
  labels[action] = action
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/(^|\s)\S/g, value => value.toUpperCase());
  return labels;
}, {} as Record<string, string>);

const ENTITY_LABELS: Record<string, string> = {
  admin: 'Admin',
  request: 'Request',
  manager_email: 'Manager Email',
  repository_report: 'Repository Report',
  audit_logs: 'Audit Logs'
};

const AuditLogs: React.FC = () => {
  const dropdownRefs = useRef<Array<HTMLDetailsElement | null>>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [admins, setAdmins] = useState<AdminOption[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    totalCount: 0,
    limit: 50,
    offset: 0,
    hasMore: false
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<AuditLogFilters>({
    search: '',
    actions: [],
    entityTypes: [],
    adminNames: [],
    startDate: '',
    endDate: ''
  });
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const loadAdmins = async () => {
    try {
      const response = await fetch('/api/admins', {
        credentials: 'include'
      });

      if (!response.ok) {
        return;
      }

      const data: AdminOption[] = await response.json();
      setAdmins(data.sort((left, right) => left.name.localeCompare(right.name)));
    } catch {
      // Keep the filter usable even if the admin list cannot be loaded.
    }
  };

  const fetchLogs = async (offset = 0) => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        limit: pagination.limit.toString(),
        offset: offset.toString(),
        ...(filters.search.trim() && { search: filters.search.trim() }),
        ...(filters.actions.length && { action: filters.actions.join(',') }),
        ...(filters.entityTypes.length && { entityType: filters.entityTypes.join(',') }),
        ...(filters.adminNames.length && { adminName: filters.adminNames.join(',') }),
        ...(filters.startDate && { startDate: filters.startDate }),
        ...(filters.endDate && { endDate: filters.endDate })
      });

      const response = await fetch(`/api/audit-logs?${params}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data: ApiResponse = await response.json();
      setLogs(data.data);
      setPagination(data.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs(0);
  }, [filters]);

  useEffect(() => {
    void loadAdmins();
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }

      const clickedInsideDropdown = dropdownRefs.current.some(dropdown => dropdown?.contains(target));
      if (clickedInsideDropdown) {
        return;
      }

      closeAllDropdowns();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFilters(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleResetFilters = () => {
    setFilters({
      search: '',
      actions: [],
      entityTypes: [],
      adminNames: [],
      startDate: '',
      endDate: ''
    });
    closeAllDropdowns();
  };

  const handleNextPage = () => {
    const nextOffset = pagination.offset + pagination.limit;
    fetchLogs(nextOffset);
  };

  const handlePrevPage = () => {
    const prevOffset = Math.max(0, pagination.offset - pagination.limit);
    fetchLogs(prevOffset);
  };

  const downloadReport = async (format: 'csv' | 'json') => {
    setReportLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        format,
        ...(filters.search.trim() && { search: filters.search.trim() }),
        ...(filters.actions.length && { action: filters.actions.join(',') }),
        ...(filters.entityTypes.length && { entityType: filters.entityTypes.join(',') }),
        ...(filters.adminNames.length && { adminName: filters.adminNames.join(',') }),
        ...(filters.startDate && { startDate: filters.startDate }),
        ...(filters.endDate && { endDate: filters.endDate })
      });

      const response = await fetch(`/api/audit-logs/report/export?${params}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`Failed to generate report (${response.status})`);
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get('content-disposition') || '';
      const nameMatch = contentDisposition.match(/filename="?([^\"]+)"?/i);
      const fileName = nameMatch?.[1] || `audit-report.${format}`;

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate report');
    } finally {
      setReportLoading(false);
    }
  };

  const formatDate = (dateString: string) => new Date(dateString).toLocaleString();

  const getActionBadgeClass = (action: string) => {
    switch (action) {
      case 'CREATE':
        return 'badge-create';
      case 'UPDATE':
        return 'badge-update';
      case 'DELETE':
        return 'badge-delete';
      case 'LOGIN':
        return 'badge-login';
      case 'LOGOUT':
        return 'badge-logout';
      case 'APPROVE':
        return 'badge-approve';
      case 'DECLINE':
        return 'badge-decline';
      case 'COMPLETE':
        return 'badge-complete';
      case 'EMAIL_SENT':
        return 'badge-email-sent';
      case 'EMAIL_OPENED':
        return 'badge-email-opened';
      case 'EMAIL_FAILED':
        return 'badge-email-failed';
      case 'EMAIL_SKIPPED':
        return 'badge-email-skipped';
      case 'FORWARD':
        return 'badge-forward';
      case 'RETURN':
        return 'badge-return';
      case 'VIEW':
        return 'badge-view';
      case 'PRINT':
        return 'badge-print';
      case 'REPORT_GENERATED':
        return 'badge-report-generated';
      default:
        return 'badge-default';
    }
  };

  const renderValueChange = (oldValue: any, newValue: any): string => {
    if (oldValue === null || oldValue === undefined) {
      return `-> ${JSON.stringify(newValue)}`;
    }
    if (newValue === null || newValue === undefined) {
      return `${JSON.stringify(oldValue)} ->`;
    }
    return `${JSON.stringify(oldValue)} -> ${JSON.stringify(newValue)}`;
  };

  const toggleMultiFilterOption = (key: 'actions' | 'entityTypes' | 'adminNames', value: string) => {
    setFilters(prev => ({
      ...prev,
      [key]: prev[key].includes(value)
        ? prev[key].filter(item => item !== value)
        : [...prev[key], value]
    }));
  };

  const getMultiFilterLabel = (selected: string[], labelMap?: Record<string, string>) => {
    if (!selected.length) {
      return 'All';
    }

    const values = selected.map(value => labelMap?.[value] ?? value);
    if (values.length === 1) {
      return values[0];
    }

    return `${values.length} selected`;
  };

  const closeAllDropdowns = () => {
    document.querySelectorAll<HTMLDetailsElement>('.al-multi-dropdown[open]').forEach(dropdown => {
      dropdown.removeAttribute('open');
    });
  };

  const activeFilters = [
    ...(filters.search.trim() ? [{ key: 'search', label: 'Search', value: filters.search.trim(), clearAction: () => setFilters(prev => ({ ...prev, search: '' })) }] : []),
    ...(filters.actions.length ? [{ key: 'actions', label: 'Action', value: filters.actions.map(value => ACTION_LABELS[value] ?? value).join(', '), clearAction: () => setFilters(prev => ({ ...prev, actions: [] })) }] : []),
    ...(filters.entityTypes.length ? [{ key: 'entityTypes', label: 'Entity Type', value: filters.entityTypes.map(value => ENTITY_LABELS[value] ?? value).join(', '), clearAction: () => setFilters(prev => ({ ...prev, entityTypes: [] })) }] : []),
    ...(filters.adminNames.length ? [{ key: 'adminNames', label: 'Admin Name', value: filters.adminNames.join(', '), clearAction: () => setFilters(prev => ({ ...prev, adminNames: [] })) }] : []),
    ...(filters.startDate ? [{ key: 'startDate', label: 'Start Date', value: filters.startDate, clearAction: () => setFilters(prev => ({ ...prev, startDate: '' })) }] : []),
    ...(filters.endDate ? [{ key: 'endDate', label: 'End Date', value: filters.endDate, clearAction: () => setFilters(prev => ({ ...prev, endDate: '' })) }] : [])
  ];

  return (
    <AdminLayout activePage="audit-logs">
      <div className="al-page">
        <main className="al-main">
          <div className="al-section-head">
            <h2>System Audit Logs</h2>
            <span className="al-section-rule" />
          </div>

          {error && <div className="al-error-alert">{error}</div>}

          <div className="al-toolbar">
            <div className="al-toolbar-head">
              <h3>Filter Activity</h3>
              <p>Search audit activity and combine multiple actions, entities, and admins.</p>
            </div>

            <div className="al-toolbar-top">
              <div className="al-search-wrapper">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
                  <path d="M20 20L16.5 16.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                <input
                  className="al-search-input"
                  name="search"
                  placeholder="Search by action, entity, details, admin, or IP address"
                  value={filters.search}
                  onChange={handleFilterChange}
                  maxLength={120}
                />
              </div>
            </div>

            <div className="al-filters-grid">
              <div className="al-filter-group">
                <label>Action</label>
                <details ref={el => { dropdownRefs.current[0] = el; }} className="al-multi-dropdown">
                  <summary className="al-filter-select al-multi-dropdown-summary">
                    {getMultiFilterLabel(filters.actions, ACTION_LABELS)}
                  </summary>
                  <div className="al-multi-check-list">
                    {ACTION_OPTIONS.map(option => (
                      <label key={option} className="al-multi-check-item">
                        <input
                          type="checkbox"
                          checked={filters.actions.includes(option)}
                          onChange={() => toggleMultiFilterOption('actions', option)}
                        />
                        <span>{ACTION_LABELS[option] ?? option}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>

              <div className="al-filter-group">
                <label>Entity Type</label>
                <details ref={el => { dropdownRefs.current[1] = el; }} className="al-multi-dropdown">
                  <summary className="al-filter-select al-multi-dropdown-summary">
                    {getMultiFilterLabel(filters.entityTypes, ENTITY_LABELS)}
                  </summary>
                  <div className="al-multi-check-list">
                    {ENTITY_TYPE_OPTIONS.map(option => (
                      <label key={option} className="al-multi-check-item">
                        <input
                          type="checkbox"
                          checked={filters.entityTypes.includes(option)}
                          onChange={() => toggleMultiFilterOption('entityTypes', option)}
                        />
                        <span>{ENTITY_LABELS[option] ?? option}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>

              <div className="al-filter-group">
                <label>Admin Name</label>
                <details ref={el => { dropdownRefs.current[2] = el; }} className="al-multi-dropdown">
                  <summary className="al-filter-select al-multi-dropdown-summary">
                    {getMultiFilterLabel(filters.adminNames, { System: 'System' })}
                  </summary>
                  <div className="al-multi-check-list">
                    <label className="al-multi-check-item">
                      <input
                        type="checkbox"
                        checked={filters.adminNames.includes('System')}
                        onChange={() => toggleMultiFilterOption('adminNames', 'System')}
                      />
                      <span>System</span>
                    </label>
                    {admins.map(admin => (
                      <label key={admin.id} className="al-multi-check-item">
                        <input
                          type="checkbox"
                          checked={filters.adminNames.includes(admin.name)}
                          onChange={() => toggleMultiFilterOption('adminNames', admin.name)}
                        />
                        <span>{admin.name} ({admin.email})</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>

              <div className="al-filter-group">
                <label htmlFor="startDate">Start Date</label>
                <input
                  id="startDate"
                  type="datetime-local"
                  name="startDate"
                  value={filters.startDate}
                  onChange={handleFilterChange}
                />
              </div>

              <div className="al-filter-group">
                <label htmlFor="endDate">End Date</label>
                <input
                  id="endDate"
                  type="datetime-local"
                  name="endDate"
                  value={filters.endDate}
                  onChange={handleFilterChange}
                />
              </div>

              <div className="al-filter-actions">
                <button onClick={handleResetFilters} className="al-btn secondary" type="button">
                  Reset Filters
                </button>
                <button
                  onClick={() => downloadReport('csv')}
                  className="al-btn"
                  disabled={reportLoading}
                  type="button"
                >
                  {reportLoading ? 'Generating...' : 'Export CSV'}
                </button>
                <button
                  onClick={() => downloadReport('json')}
                  className="al-btn"
                  disabled={reportLoading}
                  type="button"
                >
                  {reportLoading ? 'Generating...' : 'Export JSON'}
                </button>
              </div>
            </div>
          </div>

          {activeFilters.length > 0 && (
            <div className="al-active-filters">
              <span className="al-active-filters-label">Active Filters</span>
              {activeFilters.map(filter => (
                <button key={filter.key} className="al-filter-chip" onClick={filter.clearAction} type="button">
                  <strong>{filter.label}:</strong> {filter.value}
                </button>
              ))}
            </div>
          )}

          <div className="al-results-info">
            <p>
              Showing {logs.length} of {pagination.totalCount} results
              {pagination.offset > 0 && ` (Page ${Math.floor(pagination.offset / pagination.limit) + 1})`}
            </p>
          </div>

          {loading ? (
            <div className="al-loading-spinner">Loading audit logs...</div>
          ) : logs.length === 0 ? (
            <div className="al-no-results">
              <p>No audit logs found matching your filters.</p>
            </div>
          ) : (
            <div className="al-table-card">
              <div className="al-table-scroll">
                <table className="al-table">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Admin</th>
                      <th>Action</th>
                      <th>Entity</th>
                      <th>Details</th>
                      <th>IP Address</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map(log => (
                      <React.Fragment key={log.id}>
                        <tr className="al-log-row" onClick={() => setExpandedId(expandedId === log.id ? null : log.id)}>
                          <td className="al-timestamp">{formatDate(log.created_at)}</td>
                          <td className="al-admin">
                            {log.admin_name ? (
                              <>
                                <strong>{log.admin_name}</strong>
                                <br />
                                <small>{log.admin_email}</small>
                              </>
                            ) : (
                              <em>System</em>
                            )}
                          </td>
                          <td className="al-action">
                            <span className={`action-badge ${getActionBadgeClass(log.action)}`}>{log.action}</span>
                          </td>
                          <td className="al-entity">
                            <strong>{log.entity_type}</strong>
                            {log.entity_id && <br />}
                            {log.entity_id && <small>ID: {log.entity_id}</small>}
                          </td>
                          <td className="al-details">{log.details || '-'}</td>
                          <td className="al-ip-address">{log.ip_address || '-'}</td>
                          <td className="al-expand-icon">
                            <span>{expandedId === log.id ? 'v' : '>'}</span>
                          </td>
                        </tr>
                        {expandedId === log.id && (
                          <tr className="al-log-details">
                            <td colSpan={7}>
                              <div className="al-details-content">
                                {log.user_agent && (
                                  <div className="al-detail-section">
                                    <h4>User Agent</h4>
                                    <p className="al-user-agent">{log.user_agent}</p>
                                  </div>
                                )}

                                {log.old_values && (
                                  <div className="al-detail-section">
                                    <h4>Previous Values</h4>
                                    <div className="al-json-display">
                                      {Object.entries(log.old_values).map(([key, value]) => (
                                        <div key={key} className="al-json-item">
                                          <span className="al-json-key">{key}:</span>
                                          <span className="al-json-value">{JSON.stringify(value)}</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {log.new_values && (
                                  <div className="al-detail-section">
                                    <h4>New Values</h4>
                                    <div className="al-json-display">
                                      {Object.entries(log.new_values).map(([key, value]) => (
                                        <div key={key} className="al-json-item">
                                          <span className="al-json-key">{key}:</span>
                                          <span className="al-json-value">{JSON.stringify(value)}</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {log.old_values && log.new_values && (
                                  <div className="al-detail-section">
                                    <h4>Changes</h4>
                                    <div className="al-json-display">
                                      {Object.keys(log.new_values).map(key => {
                                        if (JSON.stringify(log.old_values?.[key]) !== JSON.stringify(log.new_values?.[key])) {
                                          return (
                                            <div key={key} className="al-json-item change">
                                              <span className="al-json-key">{key}:</span>
                                              <span className="al-json-value">
                                                {renderValueChange(log.old_values?.[key], log.new_values?.[key])}
                                              </span>
                                            </div>
                                          );
                                        }
                                        return null;
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="al-pagination">
            <button onClick={handlePrevPage} disabled={pagination.offset === 0} className="al-btn secondary" type="button">
              Previous
            </button>
            <span className="al-page-info">Page {Math.floor(pagination.offset / pagination.limit) + 1}</span>
            <button onClick={handleNextPage} disabled={!pagination.hasMore} className="al-btn secondary" type="button">
              Next
            </button>
          </div>
        </main>
      </div>
    </AdminLayout>
  );
};

export default AuditLogs;
