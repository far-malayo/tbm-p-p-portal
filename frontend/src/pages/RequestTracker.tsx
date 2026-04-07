import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import axios from 'axios';
import Header from '../components/Header';
import Footer from '../components/Footer';
import '../design/Global.css';
import '../design/PublicRequest.css';

const API_BASE = '';

type TrackerStatus = {
  requestId: string;
  status: string;
  completedAt?: string | null;
  expiresAt?: string | null;
  detailsAvailable: boolean;
};

export default function RequestTracker() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<TrackerStatus | null>(null);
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
      .get(`${API_BASE}/api/requests/public/${requestToken}/status`, { signal: controller.signal })
      .then((res) => {
        if (!isCurrent) return;
        setData(res.data);
      })
      .catch((err) => {
        if (!isCurrent || err?.code === 'ERR_CANCELED' || axios.isCancel(err)) return;
        setError(err.response?.data?.error || 'This tracker is unavailable.');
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
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="public-request-shell">
      <Header />
      <main className="public-request-main">
        {loading ? null : error ? (
          <div className="public-request-card">
            <div className="public-error-card">
              <h2>Request Tracker Unavailable</h2>
              <p>{error}</p>
            </div>
          </div>
        ) : data ? (
          <div className="public-request-card">
            <div className="public-request-head">
              <div>
                <div className="public-request-kicker">Personalized status tracker</div>
                <h1 className="public-request-title">Request Status</h1>
              </div>
              <div className={`public-status-pill ${data.status.toLowerCase()}`}>{data.status}</div>
            </div>

            <div className="public-status-card">
              <div className="public-status-meta">
                <span><strong>Reference:</strong> {data.requestId}</span>
                {data.completedAt && <span><strong>Completed:</strong> {formatDate(data.completedAt)}</span>}
                {data.expiresAt && <span><strong>Available until:</strong> {formatDate(data.expiresAt)}</span>}
              </div>

              <div className="public-callout">
                {data.status === 'pending' && 'Your request is waiting for manager review.'}
                {data.status === 'approved' && 'Your request has been approved and is waiting for MIS completion.'}
                {data.status === 'declined' && 'Your request was declined by the manager.'}
                {data.status === 'completed' && 'Your request has been completed by MIS.'}
              </div>

              {data.status === 'completed' && data.detailsAvailable && (
                <div className="public-action-row">
                  <Link className="public-link-button" to={`/request-details/${token}`}>
                    View Completed Request
                  </Link>
                </div>
              )}

              {data.status === 'completed' && data.detailsAvailable && data.expiresAt && (
                <p>
                  This tracker and the completed request details remain available for 7 days.
                </p>
              )}

              {data.status !== 'completed' && (
                <p>
                  Keep this link for live status updates.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}