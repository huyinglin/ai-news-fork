/**
 * Trending Repository Card Component
 * SignalRank Dark Theme - Bento Grid with Depth
 */

'use client';

import { motion } from 'framer-motion';
import { ArrowUpRight, GitFork, Star, TrendingUp } from 'lucide-react';
import { memo } from 'react';
import { cn } from '~/lib/utils';

interface LanguageStat {
  name: string;
  percentage: number;
  color: string;
  bytes: number;
}

interface RepoCardProps {
  id: string;
  repoFullName: string;
  repoUrl: string;
  description: string | null;
  descriptionCn: string | null;
  language: string | null;
  languageColor: string | null;
  languages: LanguageStat[] | null;
  stars: number;
  forks: number;
  starsToday: number;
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

function RepoCardComponent({
  repoFullName,
  repoUrl,
  description,
  descriptionCn,
  language,
  languageColor,
  languages,
  stars,
  forks,
  starsToday,
  index = 0,
  variant = 'default',
}: RepoCardProps) {
  const handleCardClick = () => {
    window.open(repoUrl, '_blank', 'noopener,noreferrer');
  };

  const handleExternalClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const displayDescription = descriptionCn || description;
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
          0 0 80px rgba(168, 85, 247, 0.02),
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
            'radial-gradient(600px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(168, 85, 247, 0.06), transparent 40%)',
        }}
      />

      {/* Content */}
      <div className={cn('relative p-6', isFeatured && 'p-8')}>
        {/* Top row - Stars Today Badge */}
        <div className="mb-4 flex items-start justify-between gap-4">
          {/* Stars Today */}
          {starsToday > 0 && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
              style={{
                background: 'rgba(168, 85, 247, 0.15)',
                border: '1px solid rgba(168, 85, 247, 0.3)',
                color: '#a855f7',
              }}
            >
              <TrendingUp className="size-3" />+{formatNumber(starsToday)} today
            </span>
          )}

          {/* External link */}
          <a
            href={repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleExternalClick}
            className="ml-auto shrink-0 rounded-lg p-2 transition-all opacity-0 group-hover:opacity-100"
            style={{
              background: 'rgba(168, 85, 247, 0.1)',
              border: '1px solid rgba(168, 85, 247, 0.2)',
            }}
            title="访问仓库"
          >
            <ArrowUpRight className="size-4" style={{ color: '#a855f7' }} />
          </a>
        </div>

        {/* Repo Name */}
        <h3
          className={cn(
            'mb-3 font-semibold leading-tight transition-colors',
            isFeatured ? 'text-xl' : 'text-base'
          )}
          style={{
            fontFamily: 'var(--font-inter), sans-serif',
            color: '#fafafa',
          }}
        >
          <span className="group-hover:text-[#a855f7] transition-colors duration-300">
            {repoFullName}
          </span>
        </h3>

        {/* Description */}
        {displayDescription && (
          <p
            className={cn(
              'mb-5 leading-relaxed',
              isFeatured ? 'line-clamp-4 text-sm' : 'line-clamp-2 text-sm'
            )}
            style={{
              color: '#a1a1aa',
              fontFamily: 'var(--font-inter), sans-serif',
            }}
          >
            {displayDescription}
          </p>
        )}

        {/* Language Breakdown Bar */}
        {languages && languages.length > 0 && (
          <div className="mb-5 space-y-2">
            {/* Progress Bar */}
            <div
              className="flex h-1.5 w-full overflow-hidden rounded-full"
              style={{ background: '#1a1a1a' }}
            >
              {languages.map((lang) => (
                <div
                  key={lang.name}
                  className="h-full"
                  style={{
                    width: `${lang.percentage}%`,
                    backgroundColor: lang.color,
                  }}
                  title={`${lang.name}: ${lang.percentage.toFixed(1)}%`}
                />
              ))}
            </div>
            {/* Language Labels */}
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {languages.slice(0, 4).map((lang) => (
                <span
                  key={lang.name}
                  className="inline-flex items-center gap-1.5 text-xs"
                  style={{ color: '#71717a' }}
                >
                  <span className="size-2 rounded-full" style={{ backgroundColor: lang.color }} />
                  <span className="font-medium" style={{ color: '#a1a1aa' }}>
                    {lang.name}
                  </span>
                  <span style={{ color: '#52525b' }}>{lang.percentage.toFixed(1)}%</span>
                </span>
              ))}
              {languages.length > 4 && (
                <span className="text-xs" style={{ color: '#52525b' }}>
                  +{languages.length - 4} more
                </span>
              )}
            </div>
          </div>
        )}

        {/* Meta Row */}
        <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: '#71717a' }}>
          {/* Language (only show if no language breakdown) */}
          {language && (!languages || languages.length === 0) && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: languageColor || '#52525b' }}
              />
              {language}
            </span>
          )}

          {/* Stars */}
          <span className="inline-flex items-center gap-1.5">
            <Star className="size-3.5" />
            <span className="font-medium" style={{ color: '#fafafa' }}>
              {formatNumber(stars)}
            </span>
          </span>

          {/* Forks */}
          <span className="inline-flex items-center gap-1.5">
            <GitFork className="size-3.5" />
            <span>{formatNumber(forks)}</span>
          </span>
        </div>
      </div>

      {/* Bottom gradient line on hover */}
      <div
        className="absolute inset-x-0 bottom-0 h-px opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{
          background: 'linear-gradient(90deg, transparent, #a855f7, transparent)',
        }}
      />
    </motion.article>
  );
}

function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
}

export const RepoCard = memo(RepoCardComponent);
export default memo(RepoCardComponent);
