import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import Header from '../components/Header';
import Footer from '../components/Footer';
import '../design/Global.css';
import '../design/PublicRequest.css';

const API_BASE = '';

interface Application { application: string; permission: string; remarks: string; }
interface Other { type: string; remarks: string; }
interface Credential { application: string; username: string; password: string; }

interface RequestDetailsData {
  request_id: string;
  associate_name: string;
  requester_email?: string | null;
  department: string;
  position: string;
  date_hired?: string;
  manager: string;
  created_at: string;
  approval_date?: string;
  manager_comment?: string;
  status: string;
  mis_name?: string;
  completed_at?: string;
  mis_remarks?: string;
  applications: Application[];
  others: Other[];
  credentials: Credential[];
  expiresAt?: string | null;
}

export default function RequestDetails() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<RequestDetailsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const requestToken = token?.trim();
    if (!requestToken) {
      setLoading(false);
      setError('No tracker token provided.');
      return;
    }

    let isCurrent = true;
    const controller = new AbortController();

    setLoading(true);
    setError('');
    setData(null);

    axios
      .get(`${API_BASE}/api/requests/public/${requestToken}/details`, { signal: controller.signal })
      .then((res) => {
        if (!isCurrent) return;
        setData(res.data);
      })
      .catch((err) => {
        if (!isCurrent || err?.code === 'ERR_CANCELED' || axios.isCancel(err)) return;
        setError(err.response?.data?.error || 'This completed request is unavailable.');
      })
      .finally(() => {
        if (!isCurrent) return;
        setLoading(false);
      });

    return () => {
      isCurrent = false;
      controller.abort();
    };
  }, [token]);

  const formatDate = (value?: string | null) => {
    if (!value) return '-';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  };

  const misRemarks = data?.mis_remarks?.trim();

  return (
    <div className="public-request-shell">
      <Header />
      <main className="public-request-main">
        {loading ? null : error ? (
          <div className="public-request-card">
            <div className="public-error-card">
              <h2>Request Details Unavailable</h2>
              <p>{error}</p>
              <p>The completed request details can only be viewed for 7 days after MIS completion.</p>
            </div>
          </div>
        ) : data ? (
          <div className="public-request-card">
            <div className="public-request-head">
              <div>
                <div className="public-request-kicker">Completed request record</div>
                <h1 className="public-request-title">Request Details</h1>
              </div>
              <div className={`public-status-pill ${data.status.toLowerCase()}`}>{data.status}</div>
            </div>

            {data.expiresAt && (
              <div className="public-callout" style={{ marginBottom: '18px' }}>
                This completed request is available until {formatDate(data.expiresAt)}.
              </div>
            )}

            

            <div className="public-section-grid">
              <section className="public-section">
                <h3>Associate Information</h3>
                <div className="public-info-list">
                  <strong>Request ID</strong><span>{data.request_id}</span>
                  <strong>Associate Name</strong><span>{data.associate_name}</span>
                  <strong>Email</strong><span>{data.requester_email || '-'}</span>
                  <strong>Department</strong><span>{data.department}</span>
                  <strong>Position</strong><span>{data.position}</span>
                  <strong>Date Hired</strong><span>{formatDate(data.date_hired)}</span>
                  <strong>Manager</strong><span>{data.manager}</span>
                  <strong>Submitted On</strong><span>{formatDate(data.created_at)}</span>
                </div>
              </section>

              <section className="public-section">
                <h3>Workflow</h3>
                <div className="public-info-list">
                  <strong>Status</strong><span>{data.status}</span>
                  <strong>Manager Comment</strong><span>{data.manager_comment || '-'}</span>
                  <strong>Manager Decision</strong><span>{formatDate(data.approval_date)}</span>
                  <strong>MIS Personnel</strong><span>{data.mis_name || '-'}</span>
                  <strong>Completed On</strong><span>{formatDate(data.completed_at)}</span>
                </div>
              </section>
            </div>

            <div className="public-section-grid" style={{ marginTop: '18px' }}>
              <section className="public-section">
                <h3>Application Requests</h3>
                <table className="public-table">
                  <thead>
                    <tr>
                      <th>Application</th>
                      <th>Permission</th>
                      <th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.applications.length ? data.applications.map((item, index) => (
                      <tr key={`${item.application}-${index}`}>
                        <td>{item.application}</td>
                        <td>{item.permission || '-'}</td>
                        <td>{item.remarks || '-'}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan={3}>No application requests</td></tr>
                    )}
                  </tbody>
                </table>
              </section>

              <section className="public-section">
                <h3>Other Requests</h3>
                <table className="public-table">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.others.length ? data.others.map((item, index) => (
                      <tr key={`${item.type}-${index}`}>
                        <td>{item.type}</td>
                        <td>{item.remarks || '-'}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan={2}>No other requests</td></tr>
                    )}
                  </tbody>
                </table>
              </section>
            </div>

            <section className="public-section public-credentials-spotlight" style={{ marginTop: '18px' }}>
              <div className="public-credentials-kicker">Account Access Details</div>
              <h3>Credentials</h3>
              <table className="public-table">
                <thead>
                  <tr>
                    <th>Application</th>
                    <th>Username</th>
                    <th>Password</th>
                  </tr>
                </thead>
                <tbody>
                  {data.credentials.length ? data.credentials.map((item, index) => (
                    <tr key={`${item.application}-${index}`}>
                      <td>{item.application}</td>
                      <td>{item.username || '-'}</td>
                      <td>{item.password || '-'}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan={3}>No credentials recorded</td></tr>
                  )}
                </tbody>
              </table>
              <br/><br/>
              <h3>Remarks</h3>
              <p>{misRemarks || 'No remarks were provided by MIS for this request.'}</p>
            </section>

            

            
          </div>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}