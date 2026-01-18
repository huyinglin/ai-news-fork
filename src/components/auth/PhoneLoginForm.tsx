/**
 * PhoneLoginForm Component
 * Phone SMS login form with verification code flow
 */

'use client';

import { Button, Input } from 'antd';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { api } from '~/trpc/react';

interface PhoneLoginFormProps {
  onSuccess?: () => void;
  className?: string;
}

/**
 * Validate Chinese mainland phone number
 * 11 digits, starts with 1, second digit is 3-9
 */
const isValidPhone = (phone: string): boolean => /^1[3-9]\d{9}$/.test(phone);

/**
 * Mask phone number for display
 * e.g., 13812345678 -> 138****5678
 */
const maskPhone = (phone: string): string => phone.slice(0, 3) + '****' + phone.slice(-4);

/**
 * Validate verification code format
 * Must be exactly 6 digits
 */
const isValidCode = (code: string): boolean => /^\d{6}$/.test(code);

export function PhoneLoginForm({ onSuccess, className = '' }: PhoneLoginFormProps) {
  const router = useRouter();

  // Form state
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');

  // UI state
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);

  // tRPC mutations
  const sendCodeMutation = api.smsAuth.sendCode.useMutation({
    onSuccess: (data) => {
      setError(null);
      setStep('code');
      setCountdown(data.cooldownSeconds ?? 60);
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  const verifyCodeMutation = api.smsAuth.verifyCode.useMutation({
    onSuccess: async (data) => {
      if (data.success) {
        setError(null);
        setIsLoading(true);

        try {
          // Authenticate with NextAuth
          const result = await signIn('phone', {
            phone,
            code,
            redirect: false,
          });

          if (result?.ok) {
            if (onSuccess) {
              onSuccess();
            } else {
              router.push('/dashboard');
            }
          } else {
            setError(result?.error ?? '登录失败，请重试');
            setIsLoading(false);
          }
        } catch {
          setError('登录失败，请重试');
          setIsLoading(false);
        }
      } else {
        // Handle verification failure
        setError(data.message);
        if (data.remainingAttempts !== undefined) {
          setRemainingAttempts(data.remainingAttempts);
        }
        if (data.lockoutSeconds) {
          // User is locked out, reset to phone step
          setStep('phone');
          setCode('');
          setRemainingAttempts(null);
        }
      }
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  // Countdown timer effect
  useEffect(() => {
    if (countdown <= 0) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [countdown]);

  // Handle phone input change
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Only allow digits
    const value = e.target.value.replace(/\D/g, '').slice(0, 11);
    setPhone(value);
    setError(null);
  };

  // Handle code input change
  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Only allow digits
    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(value);
    setError(null);
    setRemainingAttempts(null);
  };

  // Handle send code
  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isValidPhone(phone)) {
      setError('请输入有效的中国大陆手机号');
      return;
    }

    // Clear previous state
    setError(null);
    setCode('');
    setRemainingAttempts(null);

    // For now, use placeholder captcha token
    // CAPTCHA integration will be handled by CaptchaButton component
    sendCodeMutation.mutate({
      phone,
      captchaToken: 'placeholder-captcha-token',
    });
  };

  // Handle verify code and login
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isValidCode(code)) {
      setError('请输入6位数字验证码');
      return;
    }

    setError(null);
    verifyCodeMutation.mutate({ phone, code });
  };

  // Handle resend code
  const handleResend = () => {
    if (countdown > 0) return;

    setError(null);
    setCode('');
    setRemainingAttempts(null);

    sendCodeMutation.mutate({
      phone,
      captchaToken: 'placeholder-captcha-token',
    });
  };

  // Handle back to phone step
  const handleBackToPhone = () => {
    setStep('phone');
    setCode('');
    setError(null);
    setRemainingAttempts(null);
  };

  const isSendingCode = sendCodeMutation.isPending;
  const isVerifying = verifyCodeMutation.isPending || isLoading;
  const canSendCode = isValidPhone(phone) && countdown === 0 && !isSendingCode;

  return (
    <div className={`space-y-6 ${className}`}>
      {step === 'phone' ? (
        // Step 1: Phone Input
        <form onSubmit={handleSendCode} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="phone" className="block text-sm font-medium text-gray-700">
              手机号
            </label>
            <Input
              id="phone"
              type="tel"
              inputMode="numeric"
              placeholder="请输入手机号"
              value={phone}
              onChange={handlePhoneChange}
              disabled={isSendingCode}
              autoComplete="tel"
              aria-describedby={error ? 'phone-error' : undefined}
              data-testid="phone-input"
            />
            {phone && !isValidPhone(phone) && (
              <p className="text-sm text-red-600">请输入有效的中国大陆手机号</p>
            )}
          </div>

          {error && (
            <div
              id="phone-error"
              className="rounded-md bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {error}
            </div>
          )}

          <Button
            type="primary"
            htmlType="submit"
            disabled={!canSendCode}
            block
            data-testid="send-code-button"
          >
            {isSendingCode
              ? '发送中...'
              : countdown > 0
                ? `重新获取 (${countdown}s)`
                : '获取验证码'}
          </Button>
        </form>
      ) : (
        // Step 2: Code Verification
        <form onSubmit={handleVerifyCode} className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="code" className="block text-sm font-medium text-gray-700">
                验证码
              </label>
              <Button type="link" onClick={handleBackToPhone} size="small" className="p-0">
                更换手机号
              </Button>
            </div>
            <p className="text-sm text-gray-600">验证码已发送至 {maskPhone(phone)}</p>
            <Input
              id="code"
              type="text"
              inputMode="numeric"
              placeholder="请输入6位验证码"
              value={code}
              onChange={handleCodeChange}
              disabled={isVerifying}
              autoComplete="one-time-code"
              maxLength={6}
              aria-describedby={error ? 'code-error' : undefined}
              data-testid="code-input"
            />
          </div>

          {error && (
            <div
              id="code-error"
              className="rounded-md bg-red-50 p-3 text-sm text-red-700"
              role="alert"
              data-testid="error-message"
            >
              <p>{error}</p>
              {remainingAttempts !== null && remainingAttempts > 0 && (
                <p className="mt-1" data-testid="remaining-attempts">
                  剩余尝试次数: {remainingAttempts}
                </p>
              )}
            </div>
          )}

          <Button
            type="primary"
            htmlType="submit"
            disabled={!isValidCode(code) || isVerifying}
            block
            data-testid="login-button"
          >
            {isVerifying ? '登录中...' : '登录'}
          </Button>

          <div className="text-center">
            {countdown > 0 ? (
              <span className="text-sm text-gray-500">{countdown}秒后可重新获取</span>
            ) : (
              <Button
                type="link"
                onClick={handleResend}
                disabled={isSendingCode}
                loading={isSendingCode}
                size="small"
                className="p-0"
              >
                {isSendingCode ? '发送中...' : '重新获取验证码'}
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
