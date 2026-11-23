import React from 'react';

interface ViewerSectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  size?: 'section' | 'card';
}

export const ViewerSectionHeader: React.FC<ViewerSectionHeaderProps> = ({
  title,
  subtitle,
  action,
  size = 'section',
}) => {
  const titleClasses =
    size === 'card'
      ? 'text-[1.75rem] sm:text-[2rem] font-bold text-main tracking-tight leading-tight text-center text-balance'
      : 'text-[1.75rem] sm:text-[2.125rem] font-bold text-main tracking-tight leading-tight text-center text-balance';

  return (
    <div className="relative flex flex-col items-center text-center">
      {action && (
        <div className="self-end sm:self-auto sm:absolute sm:right-0 sm:top-0.5 mb-1.5 sm:mb-0">
          {action}
        </div>
      )}
      <h2 className={`${titleClasses}${action ? ' sm:px-28' : ''}`}>{title}</h2>
      <div
        aria-hidden="true"
        className="w-16 h-[3px] rounded-full bg-accent mx-auto mt-2.5"
      />
      {subtitle && (
        <p className="text-xs sm:text-sm text-mut text-center mt-2.5 max-w-xl mx-auto">
          {subtitle}
        </p>
      )}
    </div>
  );
};
