/**
 * Trending Developer Card Component
 * SignalRank Dark Theme - Bento Grid with Depth
 */

'use client';

import { motion } from 'framer-motion';
import { ArrowUpRight, Heart, Package } from 'lucide-react';
import Image from 'next/image';

interface DeveloperCardProps {
  id: string;
  username: string;
  profileUrl: string;
  avatarUrl: string | null;
  name: string | null;
  introCn: string | null;
  sponsorable: boolean;
  popularRepo: string | null;
  popularRepoUrl: string | null;
  popularRepoDesc: string | null;
  index?: number;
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

export function DeveloperCard({
  username,
  profileUrl,
  avatarUrl,
  name,
  introCn,
  sponsorable,
  popularRepo,
  popularRepoUrl,
  popularRepoDesc,
  index = 0,
}: DeveloperCardProps) {
  const handleCardClick = () => {
    window.open(profileUrl, '_blank', 'noopener,noreferrer');
  };

  const handleExternalClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const displayName = name || username;
  const initials = displayName
    .split(/[\s-_]+/)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <motion.article
      custom={index}
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      whileHover={{ y: -4 }}
      onClick={handleCardClick}
      className="group relative cursor-pointer overflow-hidden rounded-2xl transition-all duration-300"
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
      <div className="relative p-6">
        <div className="flex gap-4">
          {/* Avatar */}
          <div
            className="size-14 shrink-0 overflow-hidden rounded-xl"
            style={{
              border: '2px solid #27272a',
              background: '#111111',
            }}
          >
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt={displayName}
                width={48}
                height={48}
                className="size-full object-cover"
                unoptimized
              />
            ) : (
              <div
                className="flex size-full items-center justify-center text-sm font-medium"
                style={{ color: '#a1a1aa' }}
              >
                {initials}
              </div>
            )}
          </div>

          {/* Content */}
          <div className="min-w-0 flex-1 space-y-2">
            {/* Name Row */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3
                  className="text-base font-semibold leading-snug transition-colors group-hover:text-[#a855f7]"
                  style={{
                    fontFamily: 'var(--font-inter), sans-serif',
                    color: '#fafafa',
                  }}
                >
                  {displayName}
                </h3>
                <p
                  className="text-sm"
                  style={{
                    fontFamily: 'var(--font-jetbrains), monospace',
                    color: '#52525b',
                  }}
                >
                  @{username}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {sponsorable && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium"
                    style={{
                      background: 'rgba(236, 72, 153, 0.1)',
                      border: '1px solid rgba(236, 72, 153, 0.3)',
                      color: '#ec4899',
                    }}
                  >
                    <Heart className="size-3 fill-current" />
                    Sponsor
                  </span>
                )}
                <a
                  href={profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleExternalClick}
                  className="shrink-0 rounded-lg p-2 transition-all opacity-0 group-hover:opacity-100"
                  style={{
                    background: 'rgba(168, 85, 247, 0.1)',
                    border: '1px solid rgba(168, 85, 247, 0.2)',
                  }}
                  title="访问主页"
                >
                  <ArrowUpRight className="size-4" style={{ color: '#a855f7' }} />
                </a>
              </div>
            </div>

            {/* Chinese Intro */}
            {introCn && (
              <p
                className="text-sm leading-relaxed line-clamp-2"
                style={{
                  color: '#a1a1aa',
                  fontFamily: 'var(--font-inter), sans-serif',
                }}
              >
                {introCn}
              </p>
            )}

            {/* Popular Repo */}
            {popularRepo && (
              <div className="flex items-center gap-2 pt-1" style={{ color: '#71717a' }}>
                <Package className="size-4" />
                <a
                  href={popularRepoUrl || `https://github.com/${username}/${popularRepo}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleExternalClick}
                  className="text-sm font-medium transition-colors hover:text-[#a855f7]"
                  style={{ color: '#a855f7' }}
                >
                  {popularRepo}
                </a>
                {popularRepoDesc && (
                  <span className="truncate text-sm" style={{ color: '#52525b' }}>
                    — {popularRepoDesc}
                  </span>
                )}
              </div>
            )}
          </div>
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
