import { useEffect, useState, type JSX } from 'react';
import { Navigate } from 'react-router-dom';
import { checkAuth } from '../api/auth';
import FullPageLoader from '../components/FullPageLoader';

interface Props {
  children: JSX.Element;
}

export default function ProtectedRoute({ children }: Props) {
  const [isAuth, setIsAuth] = useState<boolean | null>(null);

  useEffect(() => {
    checkAuth()
      .then(() => setIsAuth(true))
      .catch(() => setIsAuth(false));
  }, []);

  if (isAuth === null) return <FullPageLoader message="Checking access..." />;

  return isAuth ? children : <Navigate to="/" />;
}