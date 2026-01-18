/**
 * Twitter Settings Page
 */

import { ArrowLeft, Twitter } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { SettingsForm } from '~/components/twitter/SettingsForm';
import { auth } from '~/server/auth';

export default async function TwitterSettingsPage() {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  return (
    <div
      className="twitter-theme relative min-h-[calc(100vh-4rem)]"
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
      {/* Ambient glow effect */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(29, 161, 242, 0.08), transparent)',
          zIndex: 0,
        }}
      />

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-2xl space-y-8">
        {/* Back link */}
        <Link
          href="/twitter"
          className="inline-flex items-center gap-2 text-sm text-zinc-500 transition-colors hover:text-[#1DA1F2]"
        >
          <ArrowLeft className="size-4" />
          返回推文列表
        </Link>

        {/* Header */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-2 rounded-full px-3 py-1"
              style={{
                background: 'rgba(29, 161, 242, 0.15)',
                border: '1px solid rgba(29, 161, 242, 0.3)',
              }}
            >
              <Twitter className="size-3" style={{ color: '#1DA1F2' }} />
              <span
                className="text-xs font-medium uppercase tracking-wider"
                style={{ color: '#1DA1F2' }}
              >
                设置
              </span>
            </div>
          </div>

          <h1
            className="text-3xl font-bold"
            style={{
              fontFamily: 'var(--font-playfair), Georgia, serif',
              color: '#fafafa',
              letterSpacing: '-0.02em',
            }}
          >
            Twitter 设置
          </h1>

          <p style={{ color: '#a1a1aa' }}>配置 Twitter 推文抓取的相关参数</p>
        </div>

        {/* Divider */}
        <div
          className="h-px"
          style={{
            background: 'linear-gradient(90deg, transparent, #27272a, transparent)',
          }}
        />

        {/* Settings Form */}
        <div
          className="rounded-xl p-6"
          style={{
            background: '#111111',
            border: '1px solid #1a1a1a',
          }}
        >
          <SettingsForm />
        </div>
      </div>
    </div>
  );
}
