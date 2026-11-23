import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { formatSundayBulletinDate } from '../lib/bulletinHelpers';
import { normalizePastorsHeartFocus } from '../lib/brandingCache';
import { PastorsHeartImageFocus } from '../types';
import { ViewerSectionHeader } from './ViewerSectionHeader';

const FOCUS_OBJECT_CLASS: Record<PastorsHeartImageFocus, string> = {
  top: 'object-top',
  center: 'object-center',
  bottom: 'object-bottom',
};

const DEFAULT_FALLBACK_COLLAPSED_HEIGHT = 320;

export const ViewerPastorsHeartSection: React.FC = () => {
  const { publicBranding } = useAuth();
  const { portalPastorsHeart, pastorsHeartImage, settings } = useData();
  const [expanded, setExpanded] = useState(false);
  const [isClamped, setIsClamped] = useState(false);
  const [collapsedMaxHeight, setCollapsedMaxHeight] = useState<number>(
    DEFAULT_FALLBACK_COLLAPSED_HEIGHT
  );

  const imageBoxRef = useRef<HTMLDivElement | null>(null);
  const metaRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const latestEntry = useMemo(() => {
    if (!portalPastorsHeart || portalPastorsHeart.length === 0) return null;
    const sorted = [...portalPastorsHeart].sort((a, b) =>
      (b.sundayDate || b.id || '').localeCompare(a.sundayDate || a.id || '')
    );
    return sorted[0] || null;
  }, [portalPastorsHeart]);

  const paragraphs = useMemo(() => {
    const raw = (latestEntry?.body || '').replace(/\r\n/g, '\n').trim();
    if (!raw) return [];
    return raw
      .split(/\n+/)
      .map(p => p.trim())
      .filter(Boolean);
  }, [latestEntry?.body]);

  useEffect(() => {
    setExpanded(false);
  }, [latestEntry?.id]);

  useEffect(() => {
    if (!latestEntry) return undefined;

    const measure = () => {
      const bodyEl = bodyRef.current;
      if (!bodyEl) return;

      const isSideBySide =
        Boolean(pastorsHeartImage) &&
        typeof window !== 'undefined' &&
        window.innerWidth >= 768;

      const imgHeight = imageBoxRef.current?.clientHeight || 0;
      const metaHeight = metaRef.current?.clientHeight || 0;

      const rawTargetHeight =
        isSideBySide && imgHeight > 0
          ? Math.max(168, imgHeight - metaHeight - 44)
          : DEFAULT_FALLBACK_COLLAPSED_HEIGHT;

      const firstPara = bodyEl.querySelector('p');
      const computedLineHeight = firstPara
        ? parseFloat(window.getComputedStyle(firstPara).lineHeight) || 28
        : 28;
      const snappedLines = Math.max(4, Math.floor(rawTargetHeight / computedLineHeight));
      const snappedHeight = Math.round(snappedLines * computedLineHeight);

      setCollapsedMaxHeight(snappedHeight);
      setIsClamped(bodyEl.scrollHeight > snappedHeight + 6);
    };

    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      if (imageBoxRef.current) observer.observe(imageBoxRef.current);
      if (metaRef.current) observer.observe(metaRef.current);
      if (bodyRef.current) observer.observe(bodyRef.current);
      return () => observer.disconnect();
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', measure, { passive: true });
      return () => window.removeEventListener('resize', measure);
    }

    return undefined;
  }, [latestEntry?.id, latestEntry?.body, pastorsHeartImage, expanded]);

  if (!latestEntry) {
    return null;
  }

  const formattedSunday = formatSundayBulletinDate(latestEntry.sundayDate);
  const lessonPassage = (latestEntry.lessonPassage || '').trim();
  const imageFocus = normalizePastorsHeartFocus(
    settings.pastorsHeartImageFocus ?? publicBranding.pastorsHeartImageFocus
  );

  const renderMessageColumn = () => (
    <div className="min-w-0 w-full space-y-4">
      <div ref={metaRef} className="flex items-center justify-between flex-wrap gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-main">
          <Calendar className="w-4 h-4 text-accent shrink-0" />
          <time dateTime={latestEntry.sundayDate}>{formattedSunday}</time>
        </div>

        {lessonPassage && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-accent-tint/70 border border-accent/20 text-xs font-semibold text-accent">
            Lesson: {lessonPassage}
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        <div
          ref={bodyRef}
          className="space-y-4 overflow-hidden"
          style={
            !expanded && isClamped
              ? { maxHeight: `${collapsedMaxHeight}px` }
              : undefined
          }
        >
          {paragraphs.map((para, idx) => {
            if (idx === 0) {
              const firstCharMatch = para.match(/^([^\s])([\s\S]*)$/);
              if (firstCharMatch) {
                return (
                  <p
                    key={idx}
                    className="flow-root text-[15px] sm:text-base text-sec leading-[1.75] break-words"
                  >
                    <span className="float-left text-[3.1rem] sm:text-[3.5rem] leading-[0.82] font-bold text-accent pr-2.5 pt-1 select-none">
                      {firstCharMatch[1]}
                    </span>
                    {firstCharMatch[2]}
                  </p>
                );
              }
            }

            return (
              <p
                key={idx}
                className="text-[15px] sm:text-base text-sec leading-[1.75] break-words"
              >
                {para}
              </p>
            );
          })}
        </div>

        {(isClamped || expanded) && (
          <button
            type="button"
            onClick={() => setExpanded(prev => !prev)}
            className="text-xs sm:text-sm font-semibold text-accent hover:underline py-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 rounded-md"
          >
            {expanded ? 'Show less' : 'Read more'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <section
      className="space-y-7 sm:space-y-8 viewer-home-section viewer-home-s5"
      aria-label="From the Pastor's Heart"
    >
      <ViewerSectionHeader
        title="From the Pastor's Heart"
        subtitle="Weekly Sunday reflection from our pastor"
      />

      {pastorsHeartImage ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-10 items-start">
          <div
            ref={imageBoxRef}
            className="viewer-card overflow-hidden aspect-square w-full bg-subtle"
          >
            <img
              src={pastorsHeartImage}
              alt="From the Pastor's Heart"
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover ${FOCUS_OBJECT_CLASS[imageFocus]}`}
            />
          </div>

          {renderMessageColumn()}
        </div>
      ) : (
        <div className="max-w-[720px] mx-auto">
          {renderMessageColumn()}
        </div>
      )}
    </section>
  );
};
