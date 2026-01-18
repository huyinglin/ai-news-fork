/**
 * Empty State Component
 * SignalRank Dark Theme
 */

'use client';

import { motion } from 'framer-motion';
import { Code2, Users, Zap } from 'lucide-react';

interface EmptyStateProps {
  type: 'repos' | 'developers';
}

export function EmptyState({ type }: EmptyStateProps) {
  const config = {
    repos: {
      icon: Code2,
      title: '暂无热门仓库',
      description: '点击「立即获取」按钮抓取 GitHub Trending 数据',
    },
    developers: {
      icon: Users,
      title: '暂无热门开发者',
      description: '点击「立即获取」按钮抓取 GitHub Trending 数据',
    },
  };

  const { icon: Icon, title, description } = config[type];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center rounded-2xl py-16"
      style={{
        background: '#111111',
        border: '1px dashed #27272a',
      }}
    >
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.2, type: 'spring' }}
        className="flex size-16 items-center justify-center rounded-2xl"
        style={{
          background: 'rgba(168, 85, 247, 0.1)',
          border: '1px solid rgba(168, 85, 247, 0.2)',
        }}
      >
        <Icon className="size-8" style={{ color: '#a855f7' }} />
      </motion.div>

      <h3
        className="mt-6 text-xl font-semibold"
        style={{
          fontFamily: 'var(--font-playfair), Georgia, serif',
          color: '#fafafa',
        }}
      >
        {title}
      </h3>

      <p
        className="mt-2 text-sm"
        style={{
          color: '#71717a',
          fontFamily: 'var(--font-inter), sans-serif',
        }}
      >
        {description}
      </p>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="mt-6 flex items-center gap-2 text-xs"
        style={{ color: '#52525b' }}
      >
        <Zap className="size-3" />
        <span>每天更新最热门的 GitHub 项目和开发者</span>
      </motion.div>
    </motion.div>
  );
}
