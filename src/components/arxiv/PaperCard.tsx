/**
 * Paper Card Component
 * SignalRank Dark Theme - Bento Grid with Depth
 */

'use client';

import { motion } from 'framer-motion';
import { ArrowUpRight, Calendar, FileText, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { memo } from 'react';
import { cn } from '~/lib/utils';

interface PaperCardProps {
  id: string;
  arxivId: string;
  title: string;
  titleCn: string | null;
  authors: string[];
  abstractCn: string | null;
  conclusions: string | null;
  categories: string[];
  pdfUrl: string;
  arxivUrl: string;
  publishedAt: Date;
  hotRank: number;
  index?: number;
  variant?: 'default' | 'featured' | 'compact';
}

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: i * 0.05,
      duration: 0.5,
      ease: 'easeOut' as const,
    },
  }),
};

function PaperCardComponent({
  id,
  arxivId,
  title,
  titleCn,
  authors,
  abstractCn,
  conclusions,
  categories,
  pdfUrl,
  publishedAt,
  index = 0,
  variant = 'default',
}: PaperCardProps) {
  const router = useRouter();

  const handleCardClick = () => {
    router.push(`/arxiv/${id}`);
  };

  const handleExternalClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  // Display Chinese title if available, otherwise English title
  const displayTitle = titleCn ?? title;
  const isFeatured = variant === 'featured' || index < 2;

  return (
    <motion.article
      custom={index}
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      whileHover={{ y: -4 }}
      onClick={handleCardClick}
      className={cn(
        'group relative cursor-pointer overflow-hidden rounded-2xl',
        'transition-all duration-300',
        isFeatured && 'col-span-6 row-span-2',
        !isFeatured && variant !== 'compact' && 'col-span-6 lg:col-span-4',
        variant === 'compact' && 'col-span-12'
      )}
      style={{
        background: '#151515',
        border: '1px solid #27272a',
        boxShadow: `
          0 0 80px rgba(0, 255, 136, 0.02),
          0 4px 24px rgba(0, 0, 0, 0.4),
          inset 0 1px 0 rgba(255, 255, 255, 0.03)
        `,
      }}
    >
      {/* Hover glow effect */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{
          background:
            'radial-gradient(600px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(0, 255, 136, 0.06), transparent 40%)',
        }}
      />

      {/* Content */}
      <div className={cn('relative p-6', isFeatured && 'p-8')}>
        {/* Top row */}
        <div className="mb-4 flex items-start justify-between gap-4">
          {/* Categories */}
          <div className="flex flex-wrap gap-2">
            {categories.slice(0, 3).map((cat) => (
              <span
                key={cat}
                className="rounded-md px-2 py-1 text-[10px] font-medium uppercase tracking-wider transition-colors"
                style={{
                  background: '#111111',
                  border: '1px solid #27272a',
                  color: '#71717a',
                  fontFamily: 'var(--font-jetbrains), monospace',
                }}
              >
                {cat}
              </span>
            ))}
          </div>

          {/* External link */}
          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleExternalClick}
            className="shrink-0 rounded-lg p-2 transition-all opacity-0 group-hover:opacity-100"
            style={{
              background: 'rgba(0, 255, 136, 0.1)',
              border: '1px solid rgba(0, 255, 136, 0.2)',
            }}
            title="查看 PDF"
          >
            <ArrowUpRight className="size-4" style={{ color: '#00ff88' }} />
          </a>
        </div>

        {/* arXiv ID */}
        <p
          className="mb-2 text-xs"
          style={{
            color: '#52525b',
            fontFamily: 'var(--font-jetbrains), monospace',
          }}
        >
          {arxivId}
        </p>

        {/* Title */}
        <h3
          className={cn(
            'mb-4 font-semibold leading-tight transition-colors',
            isFeatured ? 'text-xl' : 'text-base'
          )}
          style={{
            fontFamily: 'var(--font-inter), sans-serif',
            color: '#fafafa',
          }}
        >
          <span className="group-hover:text-[#00ff88] transition-colors duration-300">
            {displayTitle}
          </span>
        </h3>

        {/* Abstract or Conclusions */}
        {(abstractCn ?? conclusions) && (
          <p
            className={cn(
              'mb-6 leading-relaxed',
              isFeatured ? 'line-clamp-4 text-sm' : 'line-clamp-2 text-sm'
            )}
            style={{
              color: '#a1a1aa',
              fontFamily: 'var(--font-inter), sans-serif',
            }}
          >
            {abstractCn ?? conclusions}
          </p>
        )}

        {/* Meta */}
        <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: '#71717a' }}>
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-3.5" />
            {authors.length > 2 ? `${authors[0]} 等 ${authors.length} 人` : authors.join(', ')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="size-3.5" />
            {formatDate(new Date(publishedAt))}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileText className="size-3.5" />
            论文
          </span>
        </div>
      </div>

      {/* Bottom gradient line on hover */}
      <div
        className="absolute inset-x-0 bottom-0 h-px opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{
          background: 'linear-gradient(90deg, transparent, #00ff88, transparent)',
        }}
      />
    </motion.article>
  );
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const PaperCard = memo(PaperCardComponent);
export default memo(PaperCardComponent);
