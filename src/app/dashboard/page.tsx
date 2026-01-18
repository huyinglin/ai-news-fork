/**
 * Dashboard Page - SignalRank Dark Theme
 */

'use client';

import { motion, useInView } from 'framer-motion';
import { Activity, Bell, FileText, GitFork, Zap } from 'lucide-react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useEffect, useRef, useState } from 'react';
import { RecentActivityList } from '~/components/dashboard/RecentActivityList';

const stats = [
  { name: '订阅仓库', value: 0, icon: GitFork, href: '/subscriptions' },
  { name: '今日更新', value: 0, icon: Activity, href: '/reports' },
  { name: '历史报告', value: 0, icon: FileText, href: '/reports' },
  { name: '未读通知', value: 0, icon: Bell, href: '/notifications' },
];

const quickLinks = [
  {
    name: '热点新闻',
    description: 'Hacker News 热门技术资讯',
    href: '/hacker-news',
    color: '#f97316',
  },
  {
    name: '热点论文',
    description: 'arXiv AI/ML 领域热门论文',
    href: '/arxiv',
    color: '#00ff88',
  },
  {
    name: 'Trending',
    description: 'GitHub 热门仓库和开发者',
    href: '/trending',
    color: '#a855f7',
  },
];

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      ease: 'easeOut' as const,
    },
  },
};

const glowVariants = {
  initial: { opacity: 0.5 },
  animate: {
    opacity: [0.5, 1, 0.5],
    transition: {
      duration: 3,
      repeat: Infinity,
      ease: 'easeInOut' as const,
    },
  },
};

function CountUp({ value, duration = 2 }: { value: number; duration?: number }) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true });

  useEffect(() => {
    if (!isInView) return;

    let startTime: number;
    let animationFrame: number;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / (duration * 1000), 1);
      setCount(Math.floor(progress * value));

      if (progress < 1) {
        animationFrame = requestAnimationFrame(animate);
      }
    };

    animationFrame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrame);
  }, [value, duration, isInView]);

  return <span ref={ref}>{count}</span>;
}

export default function DashboardPage() {
  const { data: session } = useSession();

  return (
    <div
      className="dashboard-theme relative min-h-[calc(100vh-4rem)]"
      style={{
        background: '#0a0a0a',
        marginLeft: '-1rem',
        marginRight: '-1rem',
        marginTop: '-1.5rem',
        marginBottom: '-1.5rem',
        paddingLeft: '1rem',
        paddingRight: '1rem',
        paddingTop: '3rem',
        paddingBottom: '3rem',
      }}
    >
      {/* Ambient glow effect - cyan tint for dashboard */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(6, 182, 212, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      {/* Content */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="relative z-10 mx-auto max-w-6xl space-y-10"
      >
        {/* Hero Header */}
        <motion.header variants={itemVariants} className="relative">
          {/* Decorative glow */}
          <motion.div
            variants={glowVariants}
            initial="initial"
            animate="animate"
            className="pointer-events-none absolute -left-20 -top-20 size-40 rounded-full blur-[100px]"
            style={{ background: 'rgba(6, 182, 212, 0.3)' }}
          />

          <div className="relative space-y-4">
            {/* Eyebrow */}
            <div className="flex items-center gap-2">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.3, type: 'spring' }}
                className="flex items-center gap-2 rounded-full px-3 py-1"
                style={{
                  background: 'rgba(6, 182, 212, 0.15)',
                  border: '1px solid rgba(6, 182, 212, 0.3)',
                }}
              >
                <Zap className="size-3" style={{ color: '#06b6d4' }} />
                <span
                  className="text-xs font-medium uppercase tracking-wider"
                  style={{ color: '#06b6d4' }}
                >
                  Dashboard
                </span>
              </motion.div>
            </div>

            {/* Main Headline */}
            <h1
              style={{
                fontFamily: 'var(--font-playfair), Georgia, serif',
                color: '#fafafa',
                letterSpacing: '-0.03em',
                fontSize: 'clamp(2.5rem, 5vw, 4rem)',
                lineHeight: 1.1,
                fontWeight: 700,
              }}
            >
              <span className="block">欢迎回来</span>
              <span className="block" style={{ color: '#06b6d4' }}>
                {session?.user?.name ?? session?.user?.email?.split('@')[0] ?? '用户'}
              </span>
            </h1>

            {/* Subtitle */}
            <p
              className="max-w-md text-lg leading-relaxed"
              style={{
                fontFamily: 'var(--font-inter), sans-serif',
                color: '#a1a1aa',
              }}
            >
              查看您的订阅动态和最新技术资讯
            </p>
          </div>
        </motion.header>

        {/* Divider */}
        <motion.div
          variants={itemVariants}
          className="h-px"
          style={{
            background: 'linear-gradient(90deg, transparent, #27272a, transparent)',
          }}
        />

        {/* Stats Grid */}
        <motion.div variants={itemVariants}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((stat, index) => (
              <motion.div
                key={stat.name}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + index * 0.1 }}
              >
                <Link
                  href={stat.href}
                  className="group block cursor-pointer rounded-xl p-5 transition-all duration-300"
                  style={{
                    background: '#111111',
                    border: '1px solid #1a1a1a',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#151515';
                    e.currentTarget.style.borderColor = 'rgba(6, 182, 212, 0.3)';
                    e.currentTarget.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.3)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = '#111111';
                    e.currentTarget.style.borderColor = '#1a1a1a';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div className="flex items-center justify-between pb-2">
                    <span className="text-sm font-medium" style={{ color: '#71717a' }}>
                      {stat.name}
                    </span>
                    <stat.icon className="size-4 transition-colors" style={{ color: '#52525b' }} />
                  </div>
                  <div className="text-3xl font-bold" style={{ color: '#fafafa' }}>
                    <CountUp value={stat.value} />
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Quick Links */}
        <motion.div variants={itemVariants} className="space-y-4">
          <h2 className="text-lg font-semibold" style={{ color: '#fafafa' }}>
            快速访问
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {quickLinks.map((link, index) => (
              <motion.div
                key={link.name}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 + index * 0.1 }}
              >
                <Link
                  href={link.href}
                  className="group block cursor-pointer rounded-xl p-5 transition-all duration-300"
                  style={{
                    background: '#111111',
                    border: '1px solid #1a1a1a',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#151515';
                    e.currentTarget.style.borderColor = `${link.color}50`;
                    e.currentTarget.style.boxShadow = `0 4px 20px rgba(0, 0, 0, 0.3)`;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = '#111111';
                    e.currentTarget.style.borderColor = '#1a1a1a';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex size-10 items-center justify-center rounded-lg"
                      style={{
                        background: `${link.color}20`,
                        border: `1px solid ${link.color}40`,
                      }}
                    >
                      <Zap className="size-5" style={{ color: link.color }} />
                    </div>
                    <div>
                      <h3 className="font-medium transition-colors" style={{ color: '#fafafa' }}>
                        {link.name}
                      </h3>
                      <p className="text-sm" style={{ color: '#71717a' }}>
                        {link.description}
                      </p>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Recent Activity */}
        <motion.div variants={itemVariants}>
          <div
            className="overflow-hidden rounded-xl"
            style={{
              background: '#111111',
              border: '1px solid #27272a',
            }}
          >
            <div className="p-5" style={{ borderBottom: '1px solid #1a1a1a' }}>
              <h2 className="text-lg font-semibold" style={{ color: '#fafafa' }}>
                最近活动
              </h2>
              <p className="text-sm" style={{ color: '#71717a' }}>
                Temporal 任务执行记录
              </p>
            </div>
            <RecentActivityList />
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
