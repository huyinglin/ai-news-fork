/**
 * YouTube Sub-Navigation Component
 * Feature: 009-youtube-analysis
 */

'use client';

import { FileText, ListVideo, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '~/lib/utils';

const navItems = [
  {
    href: '/youtube',
    label: '视频列表',
    icon: ListVideo,
    exact: true,
  },
  {
    href: '/youtube/channels',
    label: '频道管理',
    icon: Settings2,
  },
  {
    href: '/youtube/logs',
    label: '处理日志',
    icon: FileText,
  },
];

export function YouTubeNav() {
  const pathname = usePathname();

  const isActive = (href: string, exact?: boolean) => {
    if (exact) {
      return pathname === href;
    }
    return pathname.startsWith(href);
  };

  return (
    <nav className="relative z-20 flex items-center gap-1 border-b border-zinc-800 bg-zinc-950 px-4 py-2">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href, item.exact);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              active
                ? 'bg-emerald-500/10 text-emerald-400'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
