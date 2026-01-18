/**
 * GitHub OAuth Contracts
 * Feature: 003-wechat-github-auth
 *
 * 定义 GitHub OAuth 登录相关的类型和接口契约
 */

// ============================================
// GitHub Profile Types
// ============================================

/**
 * GitHub OAuth Profile
 * 从 GitHub OAuth 返回的用户信息
 *
 * @see https://docs.github.com/en/rest/users/users#get-the-authenticated-user
 */
export interface GitHubProfile {
  /** GitHub 用户 ID (唯一标识) */
  id: number;
  /** GitHub 用户名 */
  login: string;
  /** 邮箱地址（可能为 null，私有邮箱场景） */
  email: string | null;
  /** 用户全名 */
  name: string | null;
  /** 头像 URL */
  avatar_url: string;
  /** HTML 个人主页 URL */
  html_url: string;
  /** 个人简介 */
  bio: string | null;
  /** 公司 */
  company: string | null;
  /** 位置 */
  location: string | null;
  /** 博客 URL */
  blog: string | null;
}

/**
 * GitHub Email Info
 * 从 /user/emails API 返回的邮箱信息
 *
 * @see https://docs.github.com/en/rest/users/emails#list-email-addresses-for-the-authenticated-user
 */
export interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
  visibility: 'private' | 'public' | null;
}

// ============================================
// NextAuth Provider Configuration
// ============================================

/**
 * GitHub OAuth Provider 配置
 */
export interface GitHubProviderConfig {
  clientId: string;
  clientSecret: string;
  authorization: {
    params: {
      /** 账号选择提示 */
      prompt: 'select_account';
      /** 请求的权限范围 */
      scope: 'read:user user:email';
    };
  };
}

// ============================================
// Component Props
// ============================================

/**
 * GitHubLoginButton 组件属性
 */
export interface GitHubLoginButtonProps {
  /** 登录成功后跳转地址，默认 '/dashboard' */
  callbackUrl?: string;
  /** 额外 CSS 类名 */
  className?: string;
  /** 禁用按钮 */
  disabled?: boolean;
  /** 外部控制加载状态 */
  loading?: boolean;
}

// ============================================
// Error Types
// ============================================

/**
 * GitHub OAuth 特有错误码
 */
export type GitHubAuthErrorCode =
  | 'EmailRequired' // GitHub 邮箱私有
  | 'EmailNotVerified' // 邮箱未验证
  | 'OAuthAccountNotLinked' // 账号已存在
  | 'OAuthCallbackError' // 回调错误
  | 'OAuthSignin' // 登录启动失败
  | 'AccessDenied'; // 用户拒绝授权

/**
 * 错误消息映射
 */
export const GITHUB_ERROR_MESSAGES: Record<GitHubAuthErrorCode | 'Default', string> = {
  EmailRequired: '需要邮箱地址。请在 GitHub 设置中公开您的邮箱或设置主邮箱。',
  EmailNotVerified: '您的邮箱未验证。请先验证邮箱后重试。',
  OAuthAccountNotLinked: '此邮箱已注册。请先使用密码登录，再关联第三方账号。',
  OAuthCallbackError: '认证失败，请重试。',
  OAuthSignin: '无法启动登录，请重试。',
  AccessDenied: '访问被拒绝。请重试并授予必要权限。',
  Default: '登录时发生错误，请重试。',
};

// ============================================
// Callback Return Types
// ============================================

/**
 * signIn Callback 返回类型
 */
export type SignInCallbackResult =
  | true // 允许登录
  | false // 拒绝登录
  | string; // 重定向 URL（如 '/login?error=EmailRequired'）

/**
 * 日志事件类型
 */
export interface GitHubAuthLogEvent {
  event: 'github_auth_success' | 'github_auth_failed' | 'github_email_private' | 'github_account_linked';
  userId?: string;
  login: string;
  email?: string;
  provider: 'github';
  error?: string;
  timestamp: Date;
}
