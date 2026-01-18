/**
 * Empty State Component
 * SignalRank Dark Theme
 */

'use client';

import { motion } from 'framer-motion';
import { FileText, Zap } from 'lucide-react';

export function EmptyState() {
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
          background: 'rgba(0, 255, 136, 0.1)',
          border: '1px solid rgba(0, 255, 136, 0.2)',
        }}
      >
        <FileText className="size-8" style={{ color: '#00ff88' }} />
      </motion.div>

      <h3
        className="mt-6 text-xl font-semibold"
        style={{
          fontFamily: 'var(--font-playfair), Georgia, serif',
          color: '#fafafa',
        }}
      >
        暂无论文
      </h3>

      <p
        className="mt-2 text-sm"
        style={{
          color: '#71717a',
          fontFamily: 'var(--font-inter), sans-serif',
        }}
      >
        点击「立即获取」按钮抓取最新热门论文
      </p>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="mt-6 flex items-center gap-2 text-xs"
        style={{ color: '#52525b' }}
      >
        <Zap className="size-3" />
        <span>每周自动更新 AI/ML 领域热门研究</span>
      </motion.div>
    </motion.div>
  );
}
