import React, { type ReactNode } from 'react';
import AdminHeader from './AdminHeader';

interface AdminLayoutProps {
  children: ReactNode;
  activePage?: string;
  pageTitle?: string;
}

/**
 * Layout wrapper for admin dashboard pages
 * Includes header with navigation
 */
const AdminLayout: React.FC<AdminLayoutProps> = ({ 
  children, 
  activePage = ''
}) => {
  return (
    <div className="admin-layout">
      <AdminHeader activePage={activePage} />
      <main className="admin-layout-content">
        {children}
      </main>
      <style>{`
        .admin-layout {
          display: flex;
          flex-direction: column;
          min-height: 100vh;
          background: var(--bg-color, #fff);
        }

        .admin-layout-content {
          flex: 1;
          background: var(--bg-color, #fff);
        }

        @media (prefers-color-scheme: dark) {
          .admin-layout {
            background: #1a1a1a;
          }

          .admin-layout-content {
            background: #1a1a1a;
          }
        }
      `}</style>
    </div>
  );
};

export default AdminLayout;
