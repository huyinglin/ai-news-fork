/**
 * AuthErrorDisplay Component
 * Minimalist error display with shadcn/ui
 */

'use client';

import { Button } from 'antd';
import { AlertCircle, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useState } from 'react';

interface AuthErrorDisplayProps {
  error?: string | null;
}

interface ErrorConfig {
  message: string;
  showRetry: boolean;
}

const ERROR_CONFIG: Record<string, ErrorConfig> = {
  EmailNotVerified: {
    message: '您的 Google 邮箱未验证。请先在 Google 中验证邮箱后重试。',
    showRetry: true,
  },
  EmailRequired: {
    message: '需要邮箱地址。请在 GitHub 设置中公开您的邮箱或设置主邮箱。',
    showRetry: true,
  },
  OAuthAccountNotLinked: {
    message: '此邮箱已注册。请先使用密码登录，再关联 Google 账号。',
    showRetry: false,
  },
  PhoneLocked: {
    message: '手机号已被锁定，请15分钟后再试',
    showRetry: false,
  },
  CodeExpired: {
    message: '验证码已过期，请重新获取',
    showRetry: false,
  },
  CodeInvalid: {
    message: '验证码错误',
    showRetry: false,
  },
  CodeUsed: {
    message: '验证码已使用，请重新获取',
    showRetry: false,
  },
  TooManyAttempts: {
    message: '验证失败次数过多，请稍后再试',
    showRetry: false,
  },
  RateLimitInterval: {
    message: '请求过于频繁，请稍后再试',
    showRetry: false,
  },
  RateLimitHourly: {
    message: '今日发送次数已达上限',
    showRetry: false,
  },
  CaptchaRequired: {
    message: '请完成人机验证',
    showRetry: false,
  },
  CaptchaInvalid: {
    message: '人机验证失败，请重试',
    showRetry: false,
  },
  SmsSendFailed: {
    message: '短信发送失败，请稍后再试',
    showRetry: false,
  },
  OAuthCallbackError: {
    message: '认证失败，请重试。',
    showRetry: true,
  },
  OAuthSignin: {
    message: '无法启动 Google 登录，请重试。',
    showRetry: true,
  },
  AccessDenied: {
    message: '登录已取消。如需使用 Google 登录，请点击下方按钮重试。',
    showRetry: true,
  },
  Callback: {
    message: '网络连接错误，请检查网络后重试。',
    showRetry: true,
  },
  Default: {
    message: '登录时发生错误，请重试。',
    showRetry: true,
  },
};

export function AuthErrorDisplay({ error }: AuthErrorDisplayProps) {
  const router = useRouter();
  const [isRetrying, setIsRetrying] = useState(false);

  if (!error) return null;

  const config = ERROR_CONFIG[error] ?? ERROR_CONFIG.Default!;

  const handleRetry = async () => {
    setIsRetrying(true);
    router.replace('/login');
    await signIn('google', { callbackUrl: '/dashboard' });
    setIsRetrying(false);
  };

  const handleDismiss = () => {
    router.replace('/login');
  };

  return (
    <div
      className="flex items-start gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4"
      role="alert"
    >
      <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
      <div className="flex-1 space-y-2">
        <p className="text-sm font-medium text-destructive">{config.message}</p>
        <div className="flex gap-2">
          {config.showRetry && (
            <Button
              type="text"
              size="small"
              onClick={handleRetry}
              disabled={isRetrying}
              className="h-auto p-0 text-sm text-destructive underline hover:bg-transparent hover:text-destructive/80"
            >
              {isRetrying ? '重试中...' : '使用 Google 重试'}
            </Button>
          )}
          <Button
            type="text"
            size="small"
            onClick={handleDismiss}
            className="h-auto p-0 text-sm text-muted-foreground hover:bg-transparent hover:text-foreground"
          >
            关闭
          </Button>
        </div>
      </div>
      <Button
        type="text"
        size="small"
        onClick={handleDismiss}
        className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
        icon={<X className="size-4" />}
      />
    </div>
  );
}
