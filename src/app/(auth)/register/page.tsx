/**
 * Register Page
 * Minimalist design with Ant Design
 */

'use client';

import { Button, Form, Input } from 'antd';
import { Github } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '~/trpc/react';

interface RegisterFormValues {
  email: string;
  password: string;
  confirmPassword: string;
}

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState('');

  const registerMutation = api.auth.register.useMutation({
    onSuccess: () => {
      router.push('/login?registered=true');
    },
    onError: (err) => {
      setError(err.message || '注册失败，请稍后重试');
    },
  });

  const handleSubmit = async (values: RegisterFormValues) => {
    setError('');
    registerMutation.mutate({ email: values.email, password: values.password });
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
          <h1 className="text-2xl font-semibold tracking-tight text-gradient">创建账户</h1>
          <p className="text-sm text-muted-foreground">注册 GitHub Sentinel 账户</p>
        </div>

        {/* Form Error */}
        {error && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* Register Form */}
        <Form<RegisterFormValues> onFinish={handleSubmit} layout="vertical">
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
            rules={[
              { required: true, message: '请输入密码' },
              { min: 8, message: '密码至少需要8个字符' },
              {
                pattern: /^(?=.*[a-zA-Z])(?=.*[0-9])/,
                message: '密码需要包含字母和数字',
              },
            ]}
          >
            <Input.Password placeholder="至少8位，包含字母和数字" autoComplete="new-password" />
          </Form.Item>

          <Form.Item
            label="确认密码"
            name="confirmPassword"
            dependencies={['password']}
            rules={[
              { required: true, message: '请确认密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('两次输入的密码不一致'));
                },
              }),
            ]}
          >
            <Input.Password placeholder="再次输入密码" autoComplete="new-password" />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              className="w-full"
              disabled={registerMutation.isPending}
              loading={registerMutation.isPending}
            >
              {registerMutation.isPending ? '注册中...' : '注册'}
            </Button>
          </Form.Item>
        </Form>

        {/* Login Link */}
        <p className="text-center text-sm text-muted-foreground">
          已有账户？{' '}
          <Link
            href="/login"
            className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
          >
            立即登录
          </Link>
        </p>
      </div>
    </div>
  );
}
