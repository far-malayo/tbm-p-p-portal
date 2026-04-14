import React, { useState, useEffect } from 'react';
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

const AuditLogs: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    totalCount: 0,
    limit: 50,
    offset: 0,
    hasMore: false
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    action: '',
    entityType: '',
    adminId: '',
    startDate: '',
    endDate: ''
  });
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const fetchLogs = async (offset = 0) => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        limit: pagination.limit.toString(),
        offset: offset.toString(),
        ...(filters.action && { action: filters.action }),
        ...(filters.entityType && { entityType: filters.entityType }),
        ...(filters.adminId && { adminId: filters.adminId }),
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

  const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFilters(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleResetFilters = () => {
    setFilters({
      action: '',
      entityType: '',
      adminId: '',
      startDate: '',
      endDate: ''
    });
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
        ...(filters.action && { action: filters.action }),
        ...(filters.entityType && { entityType: filters.entityType }),
        ...(filters.adminId && { adminId: filters.adminId }),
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
              <p>Track view, print, archive, delete, and report actions across records.</p>
            </div>

            <div className="al-filters-grid">
              <div className="al-filter-group">
              <label htmlFor="action">Action</label>
              <select id="action" name="action" value={filters.action} onChange={handleFilterChange}>
                <option value="">All Actions</option>
                <option value="CREATE">Create</option>
                <option value="UPDATE">Update</option>
                <option value="DELETE">Delete</option>
                <option value="LOGIN">Login</option>
                <option value="LOGOUT">Logout</option>
                <option value="APPROVE">Approve</option>
                <option value="DECLINE">Decline</option>
                <option value="COMPLETE">Complete</option>
                <option value="EMAIL_SENT">Email Sent</option>
                <option value="EMAIL_OPENED">Email Opened</option>
                <option value="EMAIL_FAILED">Email Failed</option>
                <option value="EMAIL_SKIPPED">Email Skipped</option>
              </select>
            </div>

            <div className="al-filter-group">
              <label htmlFor="entityType">Entity Type</label>
              <select id="entityType" name="entityType" value={filters.entityType} onChange={handleFilterChange}>
                <option value="">All Entities</option>
                <option value="admin">Admin</option>
                <option value="request">Request</option>
                <option value="manager_email">Manager Email</option>
                <option value="application_request">Application Request</option>
              </select>
            </div>

            <div className="al-filter-group">
              <label htmlFor="adminId">Admin ID</label>
              <input
                id="adminId"
                type="text"
                name="adminId"
                placeholder="Enter admin ID"
                value={filters.adminId}
                onChange={handleFilterChange}
              />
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
              <button onClick={handleResetFilters} className="al-btn secondary">
                Reset Filters
              </button>
              <button
                onClick={() => downloadReport('csv')}
                className="al-btn"
                disabled={reportLoading}
              >
                {reportLoading ? 'Generating...' : 'Export CSV'}
              </button>
              <button
                onClick={() => downloadReport('json')}
                className="al-btn"
                disabled={reportLoading}
              >
                {reportLoading ? 'Generating...' : 'Export JSON'}
              </button>
            </div>
          </div>
          </div>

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
                      <th></th>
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
            <button onClick={handlePrevPage} disabled={pagination.offset === 0} className="al-btn secondary">
              Previous
            </button>
            <span className="al-page-info">Page {Math.floor(pagination.offset / pagination.limit) + 1}</span>
            <button onClick={handleNextPage} disabled={!pagination.hasMore} className="al-btn secondary">
              Next
            </button>
          </div>
        </main>
      </div>
    </AdminLayout>
  );
};

export default AuditLogs;

