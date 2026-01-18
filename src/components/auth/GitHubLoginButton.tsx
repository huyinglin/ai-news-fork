/**
 * GitHubLoginButton Component
 * Minimalist OAuth button with shadcn/ui
 */

'use client';

import { Button } from 'antd';
import { Github } from 'lucide-react';
import { signIn } from 'next-auth/react';
import { useState } from 'react';
import { cn } from '~/lib/utils';

interface GitHubLoginButtonProps {
  callbackUrl?: string;
  className?: string;
  disabled?: boolean;
  loading?: boolean;
}

export function GitHubLoginButton({
  callbackUrl = '/dashboard',
  className,
  disabled = false,
  loading = false,
}: GitHubLoginButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  const isButtonLoading = loading || isLoading;

  const handleClick = async () => {
    setIsLoading(true);
    try {
      await signIn('github', { callbackUrl });
    } catch {
      setIsLoading(false);
    }
  };

  return (
    <Button
      type="default"
      onClick={handleClick}
      disabled={disabled || isButtonLoading}
      loading={isButtonLoading}
      icon={!isButtonLoading ? <Github className="size-4" /> : undefined}
      className={cn('w-full', className)}
      aria-label="使用 GitHub 登录"
    >
      {isButtonLoading ? '登录中...' : '使用 GitHub 登录'}
    </Button>
  );
}
