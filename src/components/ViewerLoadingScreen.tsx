import React from 'react';

interface ViewerLoadingScreenProps {
  variant: 'loading' | 'open-error';
  showRetry: boolean;
  retrying: boolean;
  onRetry: () => void;
}

export const ViewerLoadingScreen: React.FC<ViewerLoadingScreenProps> = ({
  variant,
  showRetry,
  retrying,
  onRetry,
}) => {
  if (variant === 'open-error') {
    return (
      <div
        data-color-scheme="light"
        className="min-h-[100dvh] w-full bg-white text-slate-700 flex flex-col items-center justify-center px-6 text-center select-none"
      >
        <button
          type="button"
          disabled={retrying}
          onClick={onRetry}
          className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
        >
          {retrying ? 'Retrying...' : 'Could not load. Tap to retry.'}
        </button>
      </div>
    );
  }

  return (
    <div
      data-color-scheme="light"
      className="min-h-[100dvh] w-full bg-white flex flex-col items-center justify-center px-6 text-center select-none"
      aria-busy="true"
      aria-label="Loading"
    >
      {showRetry && (
        <button
          type="button"
          disabled={retrying}
          onClick={onRetry}
          className="text-xs font-medium text-slate-500 hover:text-slate-800 underline underline-offset-4 transition-colors cursor-pointer disabled:opacity-50"
        >
          {retrying ? 'Retrying...' : 'Retry'}
        </button>
      )}
    </div>
  );
};
