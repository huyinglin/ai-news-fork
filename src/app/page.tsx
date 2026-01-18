/**
 * Home Page
 * Minimalist landing page design
 */

import { Button } from 'antd';
import { BarChart3, Bell, Bot, Github } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '~/server/auth';

const features = [
  {
    icon: BarChart3,
    title: '追踪更新',
    description: '监控您喜爱仓库的提交、问题和 Pull Request',
  },
  {
    icon: Bot,
    title: 'AI 分析',
    description: '获取由先进 AI 模型驱动的智能摘要和洞察',
  },
  {
    icon: Bell,
    title: '智能通知',
    description: '按您的时间表接收邮件或应用内报告通知',
  },
];

function LandingPage() {
  return (
    <main className="flex min-h-screen flex-col bg-gradient-radial">
      {/* Hero Section */}
      <section className="flex flex-1 flex-col items-center justify-center px-4 py-24">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-8 flex items-center justify-center">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-gradient-primary shadow-xl shadow-primary/25">
              <Github className="size-8 text-primary-foreground" />
            </div>
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-gradient sm:text-5xl md:text-6xl">
            GitHub Sentinel
          </h1>
          <p className="mt-6 text-lg text-muted-foreground">AI 驱动的 GitHub 仓库监控平台</p>
          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link href="/register">
              <Button type="primary" size="large" className="shadow-lg shadow-primary/20">
                开始使用
              </Button>
            </Link>
            <Link href="/login">
              <Button type="default" size="large">
                登录
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="border-t border-border/50 bg-card/30 px-4 py-24 backdrop-blur-sm">
        <div className="mx-auto max-w-5xl">
          <div className="grid gap-8 md:grid-cols-3">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="group flex flex-col items-center rounded-xl p-6 text-center transition-all duration-300 hover:bg-card/50"
              >
                <div className="mb-4 flex size-12 items-center justify-center rounded-lg bg-gradient-primary shadow-md shadow-primary/20 transition-transform duration-300 group-hover:scale-110">
                  <feature.icon className="size-6 text-primary-foreground" />
                </div>
                <h3 className="mb-2 text-lg font-semibold">{feature.title}</h3>
                <p className="text-sm text-muted-foreground">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50 px-4 py-8">
        <div className="mx-auto max-w-5xl text-center text-sm text-muted-foreground">
          <p>GitHub Sentinel - AI-Powered Repository Monitoring</p>
        </div>
      </footer>
    </main>
  );
}

export default async function Home() {
  const session = await auth();

  if (session?.user) {
    redirect('/activity');
  }

  return <LandingPage />;
}
