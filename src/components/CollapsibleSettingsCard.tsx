import React from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleSettingsCardProps {
  id: string;
  title: string;
  icon: React.ReactNode;
  subtitle?: string;
  headerRight?: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

export const CollapsibleSettingsCard: React.FC<CollapsibleSettingsCardProps> = ({
  id,
  title,
  icon,
  subtitle,
  headerRight,
  isOpen,
  onToggle,
  children,
}) => {
  const headingId = `settings-section-heading-${id}`;
  const panelId = `settings-section-panel-${id}`;

  return (
    <section
      aria-labelledby={headingId}
      className="bg-surface rounded-2xl border border-subtle shadow-card overflow-hidden"
    >
      <button
        type="button"
        id={headingId}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={onToggle}
        className="w-full min-h-[56px] px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-surface-hover/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50"
      >
        <div className="min-w-0 flex items-center gap-2.5">
          <span className="shrink-0 flex items-center justify-center">{icon}</span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-main leading-snug">{title}</h2>
            {subtitle && (
              <p className="text-xs text-sec mt-0.5 leading-snug">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {headerRight && (
            <div className="hidden sm:flex items-center gap-2">{headerRight}</div>
          )}
          <ChevronDown
            aria-hidden="true"
            className={`w-4 h-4 text-sec transition-transform duration-200 ease-out ${
              isOpen ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </div>
      </button>

      <div
        id={panelId}
        role="region"
        aria-labelledby={headingId}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className={`overflow-hidden min-h-0 ${isOpen ? 'visible' : 'invisible pointer-events-none'}`}>
          <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-subtle space-y-6">
            {headerRight && (
              <div className="sm:hidden flex items-center justify-end">{headerRight}</div>
            )}
            {children}
          </div>
        </div>
      </div>
    </section>
  );
};
