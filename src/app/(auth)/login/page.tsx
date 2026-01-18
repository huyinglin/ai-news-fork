/**
 * Login Page
 * Minimalist design with Ant Design
 */

'use client';

import { Button, Divider, Form, Input } from 'antd';
import { Github, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { Suspense, useState } from 'react';
import { AuthErrorDisplay } from '~/components/auth/AuthErrorDisplay';
import { GitHubLoginButton } from '~/components/auth/GitHubLoginButton';
import { GoogleLoginButton } from '~/components/auth/GoogleLoginButton';

interface LoginFormValues {
  email: string;
  password: string;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const oauthError = searchParams.get('error');

  const handleSubmit = async (values: LoginFormValues) => {
    setError('');
    setLoading(true);

    try {
      const result = await signIn('credentials', {
        email: values.email,
        password: values.password,
        redirect: false,
      });

      if (result?.error) {
        setError('邮箱或密码错误');
      } else {
        router.push('/activity');
        router.refresh();
      }
    } catch {
      setError('登录失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-radial px-4">
      <div className="w-full max-w-sm space-y-6">
        {/* Header */}
        <div className="space-y-2 text-center">
          <Link href="/" className="inline-flex items-center gap-2">
            <div className="flex size-12 items-center justify-center rounded-xl bg-gradient-primary shadow-lg shadow-primary/25">
              <Github className="size-6 text-primary-foreground" />
            </div>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-gradient">登录</h1>
          <p className="text-sm text-muted-foreground">使用您的账户登录 GitHub Sentinel</p>
        </div>

        {/* OAuth Error */}
        <AuthErrorDisplay error={oauthError} />

        {/* OAuth Buttons */}
        <div className="space-y-2">
          <GoogleLoginButton callbackUrl="/activity" />
          <GitHubLoginButton callbackUrl="/activity" />
        </div>

        {/* Divider */}
        <Divider plain className="!my-0 text-xs uppercase !text-muted-foreground">
          或使用邮箱登录
        </Divider>

        {/* Form Error */}
        {error && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* Login Form */}
        <Form<LoginFormValues> onFinish={handleSubmit} layout="vertical">
          <Form.Item
            label="邮箱地址"
            name="email"
            rules={[
              { required: true, message: '请输入邮箱地址' },
              { type: 'email', message: '请输入有效的邮箱地址' },
            ]}
          >
            <Input placeholder="you@example.com" autoComplete="email" />
          </Form.Item>

          <Form.Item
            label="密码"
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password placeholder="••••••••" autoComplete="current-password" />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              className="w-full"
              disabled={loading}
              loading={loading}
            >
              {loading ? '登录中...' : '登录'}
            </Button>
          </Form.Item>
        </Form>

        {/* Register Link */}
        <p className="text-center text-sm text-muted-foreground">
          还没有账户？{' '}
          <Link
            href="/register"
            className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
          >
            立即注册
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
