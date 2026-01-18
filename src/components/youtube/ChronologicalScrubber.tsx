/**
 * Chronological Scrubber Component
 * A minimal vertical timeline-based navigation bar for "time travel" scrolling
 * Feature: 009-youtube-analysis
 */

'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Calendar } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// ============================================
// Types
// ============================================

export interface TimeSection {
  /** Anchor ID to scroll to */
  id: string;
  /** Display label (e.g., "Today", "Yesterday", "Jan 12") */
  label: string;
  /** Pixel offset from top of scrollable container */
  offset: number;
}

export interface ChronologicalScrubberProps {
  /** Data points for the timeline */
  sections: TimeSection[];
  /** Currently visible section ID */
  activeSectionId?: string;
  /** Scroll container ref (defaults to window) */
  containerRef?: React.RefObject<HTMLElement>;
  /** Callback when section changes */
  onSectionChange?: (sectionId: string) => void;
}

// ============================================
// Component
// ============================================

export function ChronologicalScrubber({
  sections,
  activeSectionId,
  containerRef,
  onSectionChange,
}: ChronologicalScrubberProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [currentLabel, setCurrentLabel] = useState('');
  const trackRef = useRef<HTMLDivElement>(null);

  // Calculate track height (responsive)
  const trackHeight = 200;

  // Reduce marker density - only show every Nth section based on total count
  const visibleSections = useMemo(() => {
    if (sections.length <= 5) return sections;
    // Show max 5 markers for cleaner look
    const step = Math.ceil(sections.length / 5);
    return sections.filter((_, index) => index % step === 0);
  }, [sections]);

  // Get scroll container
  const getScrollContainer = useCallback(() => {
    if (containerRef?.current) return containerRef.current;
    return typeof window !== 'undefined' ? document.documentElement : null;
  }, [containerRef]);

  // Update scroll progress on scroll
  useEffect(() => {
    const container = getScrollContainer();
    if (!container) return;

    const handleScroll = () => {
      const scrollTop = containerRef?.current?.scrollTop ?? window.scrollY;
      const scrollHeight =
        (containerRef?.current?.scrollHeight ?? document.documentElement.scrollHeight) -
        (containerRef?.current?.clientHeight ?? window.innerHeight);

      const progress = scrollHeight > 0 ? Math.min(1, Math.max(0, scrollTop / scrollHeight)) : 0;
      setScrollProgress(progress);

      // Find current section based on scroll position
      if (sections.length > 0) {
        let currentSection = sections[0];
        for (const section of sections) {
          if (scrollTop >= section.offset) {
            currentSection = section;
          } else {
            break;
          }
        }
        if (currentSection) {
          setCurrentLabel(currentSection.label);
          onSectionChange?.(currentSection.id);
        }
      }
    };

    const target = containerRef?.current ?? window;
    target.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll(); // Initial calculation

    return () => {
      target.removeEventListener('scroll', handleScroll);
    };
  }, [containerRef, getScrollContainer, sections, onSectionChange]);

  // Handle track click
  const handleTrackClick = useCallback(
    (event: React.MouseEvent) => {
      if (!trackRef.current) return;

      const trackRect = trackRef.current.getBoundingClientRect();
      const relativeY = event.clientY - trackRect.top;
      const progress = Math.min(1, Math.max(0, relativeY / trackHeight));

      // Calculate target scroll position
      const scrollHeight =
        (containerRef?.current?.scrollHeight ?? document.documentElement.scrollHeight) -
        (containerRef?.current?.clientHeight ?? window.innerHeight);
      const targetScroll = progress * scrollHeight;

      // Smooth scroll
      if (containerRef?.current) {
        containerRef.current.scrollTo({ top: targetScroll, behavior: 'smooth' });
      } else {
        window.scrollTo({ top: targetScroll, behavior: 'smooth' });
      }
    },
    [containerRef]
  );

  // Handle thumb drag
  const handleThumbDrag = useCallback(
    (event: React.MouseEvent) => {
      if (!trackRef.current) return;
      event.preventDefault();

      const trackRect = trackRef.current.getBoundingClientRect();

      const handleMouseMove = (e: MouseEvent) => {
        const relativeY = e.clientY - trackRect.top;
        const progress = Math.min(1, Math.max(0, relativeY / trackHeight));

        const scrollHeight =
          (containerRef?.current?.scrollHeight ?? document.documentElement.scrollHeight) -
          (containerRef?.current?.clientHeight ?? window.innerHeight);
        const targetScroll = progress * scrollHeight;

        if (containerRef?.current) {
          containerRef.current.scrollTop = targetScroll;
        } else {
          window.scrollTo({ top: targetScroll, behavior: 'auto' });
        }
      };

      const handleMouseUp = () => {
        setIsDragging(false);
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };

      setIsDragging(true);
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [containerRef]
  );

  // Don't render if no sections
  if (sections.length === 0) return null;

  const thumbY = scrollProgress * (trackHeight - 20); // 20px is thumb height

  return (
    <motion.div
      className="fixed right-3 top-1/2 z-50 -translate-y-1/2"
      initial={{ opacity: 0, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => !isDragging && setIsHovered(false)}
    >
      {/* Track Container */}
      <div
        ref={trackRef}
        className="relative cursor-pointer px-2"
        style={{ height: trackHeight }}
        onClick={handleTrackClick}
      >
        {/* Transparent Gradient Track */}
        <motion.div
          className="absolute left-1/2 -translate-x-1/2 rounded-full"
          style={{
            height: trackHeight,
            background: `linear-gradient(to bottom,
              transparent 0%,
              rgba(255,255,255,0.08) 20%,
              rgba(255,255,255,0.12) 50%,
              rgba(255,255,255,0.08) 80%,
              transparent 100%)`,
          }}
          animate={{
            width: isHovered || isDragging ? 3 : 2,
            opacity: isHovered || isDragging ? 1 : 0.6,
          }}
          transition={{ duration: 0.2 }}
        />

        {/* Minimal Section Markers - only show a few key points */}
        {visibleSections.map((section) => {
          // Find the original index to calculate position
          const originalIndex = sections.findIndex((s) => s.id === section.id);
          const markerY = (originalIndex / Math.max(1, sections.length - 1)) * (trackHeight - 4);
          const isActive = section.id === activeSectionId;

          return (
            <motion.div
              key={section.id}
              className="absolute left-1/2 -translate-x-1/2"
              style={{ top: markerY }}
              initial={false}
              animate={{
                scale: isActive ? 1.3 : 1,
                opacity: isHovered || isDragging ? (isActive ? 1 : 0.5) : isActive ? 0.8 : 0.3,
              }}
              transition={{ duration: 0.15 }}
            >
              <div
                className={`h-1 w-1 rounded-full transition-all duration-200 ${
                  isActive ? 'bg-white shadow-[0_0_6px_rgba(255,255,255,0.5)]' : 'bg-white/40'
                }`}
              />
            </motion.div>
          );
        })}

        {/* Draggable Thumb */}
        <motion.div
          className="absolute left-1/2 -translate-x-1/2 cursor-grab active:cursor-grabbing"
          style={{ top: thumbY }}
          onMouseDown={handleThumbDrag}
          animate={{
            scale: isDragging ? 1.1 : 1,
          }}
          transition={{ duration: 0.1 }}
        >
          {/* Thumb - subtle pill shape */}
          <div
            className={`relative h-5 w-2 rounded-full transition-all duration-200 ${
              isHovered || isDragging
                ? 'bg-white/90 shadow-[0_0_12px_rgba(255,255,255,0.4)]'
                : 'bg-white/60 shadow-[0_0_6px_rgba(255,255,255,0.2)]'
            }`}
          />
        </motion.div>
      </div>

      {/* Time Label Tooltip - positioned relative to thumb */}
      <AnimatePresence>
        {(isHovered || isDragging) && currentLabel && (
          <motion.div
            className="pointer-events-none absolute right-6"
            style={{ top: thumbY + (trackHeight - 200) / 2 + 2 }}
            initial={{ opacity: 0, x: 8, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 8, scale: 0.95 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <div className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-white/10 bg-zinc-900/95 px-2.5 py-1 shadow-lg backdrop-blur-sm">
              <Calendar className="h-3 w-3 text-white/60" />
              <span className="text-xs font-medium text-white/90">{currentLabel}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
