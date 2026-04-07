interface FullPageLoaderProps {
  message?: string;
}

export default function FullPageLoader({ message = 'Loading, please wait...' }: FullPageLoaderProps) {
  return (
    <div className="fullscreen-loader" role="status" aria-live="polite" aria-busy="true">
      <div className="loader-animation" aria-hidden="true">
        <div></div><div></div><div></div><div></div>
      </div>
      <p>{message}</p>
    </div>
  );
}
