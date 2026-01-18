/**
 * Main Layout with Navigation
 * SignalRank Dark Theme
 */

'use client';

import { LogOut, Menu, Settings, X, Zap } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { useState } from 'react';
import { NotificationBell } from './NotificationBell';

interface MainLayoutProps {
  children: React.ReactNode;
}

const navigation = [
  { name: '新闻', href: '/hacker-news' },
  { name: 'RSS', href: '/rss' },
  { name: '论文', href: '/arxiv' },
  { name: 'GitHub', href: '/github' },
  { name: '推文', href: '/twitter' },
  { name: '视频', href: '/youtube' },
  { name: '订阅管理', href: '/subscriptions' },
  { name: '仪表盘', href: '/dashboard' },
];

function UserAvatar({
  user,
}: {
  user: { name?: string | null; email?: string | null; image?: string | null };
}) {
  const initials = user.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : (user.email?.[0]?.toUpperCase() ?? '?');

  return (
    <div
      className="flex size-8 items-center justify-center overflow-hidden rounded-full"
      style={{
        background: '#1a1a1a',
        border: '2px solid #27272a',
      }}
    >
      {user.image ? (
        <Image
          src={user.image}
          alt={user.name ?? 'User avatar'}
          width={40}
          height={40}
          className="size-full object-cover"
          referrerPolicy="no-referrer"
          unoptimized
        />
      ) : (
        <span className="text-xs font-medium" style={{ color: '#a1a1aa' }}>
          {initials}
        </span>
      )}
    </div>
  );
}

export function MainLayout({ children }: MainLayoutProps) {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const isLoading = status === 'loading';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  return (
    <div className="min-h-screen" style={{ background: '#0a0a0a' }}>
      {/* Navigation - SignalRank Dark Theme */}
      <header
        className="sticky top-0 z-50 w-full backdrop-blur-md"
        style={{
          background: 'rgba(10, 10, 10, 0.8)',
          borderBottom: '1px solid #1a1a1a',
        }}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          {/* Top Bar */}
          <div className="flex h-16 items-center justify-between">
            {/* Logo */}
            <Link href="/dashboard" className="group flex items-center gap-3">
              <div
                className="flex size-9 items-center justify-center rounded-xl transition-all group-hover:shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, #00ff88 0%, #00cc6a 100%)',
                  boxShadow: '0 0 20px rgba(0, 255, 136, 0.2)',
                }}
              >
                <Zap className="size-5" style={{ color: '#0a0a0a' }} />
              </div>
              <span
                className="text-lg font-semibold tracking-tight"
                style={{
                  color: '#fafafa',
                  fontFamily: 'var(--font-inter), ui-sans-serif, system-ui, sans-serif',
                }}
              >
                GitHub Sentinel
              </span>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden items-center gap-1 md:flex">
              {navigation.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className="rounded-lg px-3 py-2 text-sm font-medium transition-all"
                    style={{
                      color: isActive ? '#fafafa' : '#71717a',
                      background: isActive ? 'rgba(255, 255, 255, 0.05)' : 'transparent',
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.color = '#a1a1aa';
                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.color = '#71717a';
                        e.currentTarget.style.background = 'transparent';
                      }
                    }}
                  >
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            {/* User Menu & Mobile Toggle */}
            <div className="flex items-center gap-3">
              {/* Notification Bell - Only show when logged in */}
              {session?.user && <NotificationBell />}

              {session?.user ? (
                <div className="relative">
                  <button
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    className="rounded-full p-0.5 transition-all"
                    style={{
                      background: userMenuOpen ? 'rgba(0, 255, 136, 0.1)' : 'transparent',
                      border: userMenuOpen
                        ? '1px solid rgba(0, 255, 136, 0.3)'
                        : '1px solid transparent',
                    }}
                  >
                    <UserAvatar user={session.user} />
                  </button>

                  {/* Dropdown Menu */}
                  {userMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                      <div
                        className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-xl"
                        style={{
                          background: '#111111',
                          border: '1px solid #27272a',
                          boxShadow: '0 10px 40px rgba(0, 0, 0, 0.5)',
                        }}
                      >
                        {/* User Info */}
                        <div className="px-4 py-3" style={{ borderBottom: '1px solid #1a1a1a' }}>
                          <p className="text-sm font-medium" style={{ color: '#fafafa' }}>
                            {session.user.name ?? '用户'}
                          </p>
                          <p className="mt-0.5 text-xs" style={{ color: '#71717a' }}>
                            {session.user.email}
                          </p>
                        </div>

                        {/* Menu Items */}
                        <div className="py-1">
                          <Link
                            href="/settings"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2 px-4 py-2.5 text-sm transition-colors"
                            style={{ color: '#a1a1aa' }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)';
                              e.currentTarget.style.color = '#fafafa';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'transparent';
                              e.currentTarget.style.color = '#a1a1aa';
                            }}
                          >
                            <Settings className="size-4" />
                            设置
                          </Link>
                        </div>

                        <div style={{ borderTop: '1px solid #1a1a1a' }}>
                          <button
                            onClick={() => {
                              setUserMenuOpen(false);
                              signOut({ callbackUrl: '/login' });
                            }}
                            className="flex w-full items-center gap-2 px-4 py-2.5 text-sm transition-colors"
                            style={{ color: '#f87171' }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = 'rgba(248, 113, 113, 0.1)';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'transparent';
                            }}
                          >
                            <LogOut className="size-4" />
                            退出登录
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : isLoading ? (
                <div
                  className="size-8 animate-pulse rounded-full"
                  style={{ background: '#1a1a1a' }}
                />
              ) : (
                <div className="hidden items-center gap-2 sm:flex">
                  <Link
                    href="/login"
                    className="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
                    style={{ color: '#a1a1aa' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = '#fafafa';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = '#a1a1aa';
                    }}
                  >
                    登录
                  </Link>
                  <Link
                    href="/register"
                    className="rounded-lg px-4 py-2 text-sm font-medium transition-all"
                    style={{
                      background: 'linear-gradient(135deg, #00ff88 0%, #00cc6a 100%)',
                      color: '#0a0a0a',
                      boxShadow: '0 0 20px rgba(0, 255, 136, 0.2)',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.boxShadow = '0 0 30px rgba(0, 255, 136, 0.4)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.boxShadow = '0 0 20px rgba(0, 255, 136, 0.2)';
                    }}
                  >
                    注册
                  </Link>
                </div>
              )}

              {/* Mobile Menu Toggle */}
              <button
                className="rounded-lg p-2 transition-colors md:hidden"
                style={{ color: '#71717a' }}
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
                  e.currentTarget.style.color = '#fafafa';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = '#71717a';
                }}
              >
                {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Navigation */}
          {mobileMenuOpen && (
            <nav className="py-4 md:hidden" style={{ borderTop: '1px solid #1a1a1a' }}>
              <div className="flex flex-col gap-1">
                {navigation.map((item) => {
                  const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-lg px-3 py-2.5 text-sm font-medium transition-colors"
                      style={{
                        color: isActive ? '#fafafa' : '#71717a',
                        background: isActive ? 'rgba(255, 255, 255, 0.05)' : 'transparent',
                      }}
                    >
                      {item.name}
                    </Link>
                  );
                })}
                {!session?.user && !isLoading && (
                  <>
                    <div className="my-2" style={{ borderTop: '1px solid #1a1a1a' }} />
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-lg px-3 py-2.5 text-sm font-medium"
                      style={{ color: '#a1a1aa' }}
                    >
                      登录
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className="mt-1 rounded-lg px-3 py-2.5 text-center text-sm font-medium"
                      style={{
                        background: 'linear-gradient(135deg, #00ff88 0%, #00cc6a 100%)',
                        color: '#0a0a0a',
                      }}
                    >
                      注册
                    </Link>
                  </>
                )}
              </div>
            </nav>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>

      {/* Footer */}
      <footer style={{ borderTop: '1px solid #1a1a1a' }}>
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <p className="text-center text-sm" style={{ color: '#52525b' }}>
            GitHub Sentinel - 开发者资讯聚合平台
          </p>
        </div>
      </footer>
    </div>
  );
}
