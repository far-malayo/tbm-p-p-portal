import '../design/Loader.css';

interface Props {
  message?: string;
}

export default function FullPageLoader({ message = 'Loading...' }: Props) {
  return (
    <div className="fullpage-loader">
      <div className="loader-content">
        <div className="spinner"></div>
        <p>{message}</p>
      </div>
    </div>
  );
}
