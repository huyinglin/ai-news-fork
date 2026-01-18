/**
 * CaptchaButton Component
 * Integrates with Aliyun CAPTCHA 2.0 for smart verification
 */

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '~/lib/utils';

const CAPTCHA_SCRIPT_URL = 'https://g.alicdn.com/AWSC/AWSC/awsc.js';

// Aliyun CAPTCHA SDK type declarations
declare global {
  interface Window {
    AWSC?: {
      use: (type: string, callback: (state: string, module: CaptchaModule) => void) => void;
    };
    China_IC?: new (config: CaptchaConfig) => CaptchaInstance;
  }
}

interface CaptchaModule {
  China_IC: new (config: CaptchaConfig) => CaptchaInstance;
}

interface CaptchaConfig {
  appType: string;
  scene: string;
  renderTo?: string;
  success: (data: CaptchaSuccessData) => void;
  fail: (failCode: string) => void;
}

interface CaptchaSuccessData {
  sessionId: string;
  sig: string;
  token: string;
}

interface CaptchaInstance {
  show: () => void;
  hide: () => void;
  reset: () => void;
}

interface CaptchaButtonProps {
  onSuccess: (token: string) => void;
  onError?: (error: string) => void;
  disabled?: boolean;
  loading?: boolean;
  countdown?: number;
  className?: string;
  children?: React.ReactNode;
}

export function CaptchaButton({
  onSuccess,
  onError,
  disabled = false,
  loading = false,
  countdown = 0,
  className,
  children,
}: CaptchaButtonProps) {
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [captchaReady, setCaptchaReady] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const icRef = useRef<CaptchaInstance | null>(null);
  const buttonIdRef = useRef<string>(`captcha-btn-${Date.now()}`);

  const sceneId = process.env.NEXT_PUBLIC_ALIYUN_CAPTCHA_SCENE_ID;
  const prefix = process.env.NEXT_PUBLIC_ALIYUN_CAPTCHA_PREFIX;
  const isDev = !sceneId;

  // Stable callback refs to avoid re-initialization
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  // Load Aliyun CAPTCHA script
  useEffect(() => {
    // Skip script loading in dev mode
    if (isDev) {
      setCaptchaReady(true);
      return;
    }

    // Check if script is already loaded
    if (typeof window !== 'undefined' && window.AWSC) {
      setScriptLoaded(true);
      return;
    }

    // Check if script tag already exists
    const existingScript = document.querySelector(`script[src="${CAPTCHA_SCRIPT_URL}"]`);
    if (existingScript) {
      existingScript.addEventListener('load', () => setScriptLoaded(true));
      return;
    }

    // Load the script
    const script = document.createElement('script');
    script.src = CAPTCHA_SCRIPT_URL;
    script.async = true;

    script.onload = () => {
      setScriptLoaded(true);
    };

    script.onerror = () => {
      onErrorRef.current?.('CAPTCHA script load failed');
    };

    document.head.appendChild(script);

    return () => {
      // Cleanup is handled by keeping script in DOM for reuse
    };
  }, [isDev]);

  // Initialize CAPTCHA instance after script loads
  useEffect(() => {
    if (!scriptLoaded || isDev || captchaReady || isInitializing) {
      return;
    }

    if (typeof window === 'undefined' || !window.AWSC) {
      return;
    }

    setIsInitializing(true);

    window.AWSC.use('ic', (state, module) => {
      if (state === 'bindSuccess' && module?.China_IC) {
        try {
          const instance = new module.China_IC({
            appType: 'ic',
            scene: sceneId!,
            renderTo: buttonIdRef.current,
            success: (data: CaptchaSuccessData) => {
              // Construct verification token with all required fields
              const captchaToken = JSON.stringify({
                sessionId: data.sessionId,
                sig: data.sig,
                token: data.token,
                scene: sceneId,
                prefix: prefix,
              });
              onSuccessRef.current(captchaToken);
            },
            fail: (failCode: string) => {
              onErrorRef.current?.(`Verification failed: ${failCode}`);
            },
          });

          icRef.current = instance;
          setCaptchaReady(true);
        } catch (error) {
          onErrorRef.current?.(
            `CAPTCHA initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      } else if (state === 'bindFail') {
        onErrorRef.current?.('CAPTCHA binding failed');
      }

      setIsInitializing(false);
    });
  }, [scriptLoaded, isDev, captchaReady, isInitializing, sceneId, prefix]);

  const handleClick = useCallback(() => {
    // Dev mode: immediately call success with dev token
    if (isDev) {
      onSuccessRef.current('dev-captcha-token');
      return;
    }

    // Production mode: show CAPTCHA
    if (icRef.current) {
      icRef.current.show();
    } else {
      onErrorRef.current?.('CAPTCHA not ready');
    }
  }, [isDev]);

  const isDisabled = disabled || loading || countdown > 0 || (!isDev && !captchaReady);

  const getButtonText = () => {
    if (loading) {
      return (
        <span className="inline-flex items-center gap-2">
          <LoadingSpinner />
          <span>Sending...</span>
        </span>
      );
    }

    if (countdown > 0) {
      return `Resend (${countdown}s)`;
    }

    if (!isDev && !captchaReady && !isInitializing) {
      return 'Loading...';
    }

    return children ?? 'Get Code';
  };

  return (
    <button
      id={buttonIdRef.current}
      type="button"
      onClick={handleClick}
      disabled={isDisabled}
      className={cn(
        'inline-flex items-center justify-center',
        'px-4 py-2 rounded-lg font-medium text-sm',
        'transition-colors duration-200',
        'focus:outline-none focus:ring-2 focus:ring-offset-2',
        isDisabled
          ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
          : 'bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-500',
        className
      )}
      aria-label={countdown > 0 ? `Resend code in ${countdown} seconds` : 'Get verification code'}
    >
      {getButtonText()}
    </button>
  );
}

/**
 * Loading spinner component for button loading state
 */
function LoadingSpinner() {
  return (
    <svg
      className="h-4 w-4 animate-spin"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}

export default CaptchaButton;
