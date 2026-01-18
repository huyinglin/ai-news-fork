/**
 * VideoNewsCard Demo Page
 * Feature: 009-youtube-analysis
 */

'use client';

import { useState } from 'react';
import { VideoNewsCard } from '~/components/youtube';

const demoVideos = [
  {
    id: 'demo-1',
    title: 'The Future of AI Agents: How Autonomous Systems Will Transform Software Development',
    thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
    sourceName: 'No Priors',
    duration: 2040, // 34 minutes
    publishedAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
    takeaways: [
      'AI agents are evolving from simple chatbots to autonomous systems capable of complex reasoning and tool use.',
      'The key breakthrough is combining language models with structured planning and memory systems.',
      'Enterprise adoption is accelerating, with major companies deploying AI agents for customer service and code review.',
    ] as [string, string, string],
    signalScore: 9.2,
    tags: ['AI Agents', 'LLM'],
  },
  {
    id: 'demo-2',
    title: 'Understanding Transformers: From Attention Mechanisms to Modern LLMs',
    thumbnailUrl: 'https://i.ytimg.com/vi/aircAruvnKk/maxresdefault.jpg',
    sourceName: 'Lex Fridman',
    duration: 7200, // 2 hours
    publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // 1 day ago
    takeaways: [
      'Self-attention allows models to weigh the importance of different parts of the input sequence dynamically.',
      'Scaling laws show predictable performance improvements with more compute and data.',
      'Future architectures may combine transformers with state-space models for better efficiency.',
    ] as [string, string, string],
    signalScore: 8.7,
    tags: ['Deep Learning', 'Research'],
  },
  {
    id: 'demo-3',
    title: 'Building Production RAG Systems: Lessons from Real-World Deployments',
    thumbnailUrl: 'https://i.ytimg.com/vi/M2N3N_0J0wc/maxresdefault.jpg',
    sourceName: 'AI Coffee Break',
    duration: 1800, // 30 minutes
    publishedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), // 3 days ago
    takeaways: [
      'Chunking strategy is critical - semantic chunking outperforms fixed-size approaches for most use cases.',
      'Hybrid search combining dense vectors and sparse retrieval yields the best results.',
      'Evaluation frameworks are essential but often overlooked in production RAG systems.',
    ] as [string, string, string],
    signalScore: 7.5,
    tags: ['RAG', 'Production'],
  },
];

export default function VideoNewsCardDemo() {
  const [bookmarked, setBookmarked] = useState<Set<string>>(new Set());

  const toggleBookmark = (id: string) => {
    setBookmarked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleShare = (id: string) => {
    alert(`Share video: ${id}`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-zinc-50 to-zinc-100 py-12 dark:from-zinc-950 dark:to-zinc-900">
      <div className="mx-auto max-w-5xl px-6">
        <header className="mb-10">
          <h1 className="text-3xl font-bold text-zinc-900 dark:text-zinc-100">
            VideoNewsCard Demo
          </h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            SignalRank AI News Aggregator - Premium Desktop Card Component
          </p>
        </header>

        <div className="space-y-4">
          {demoVideos.map((video) => (
            <VideoNewsCard
              key={video.id}
              {...video}
              isBookmarked={bookmarked.has(video.id)}
              onBookmark={() => toggleBookmark(video.id)}
              onShare={() => handleShare(video.id)}
            />
          ))}
        </div>

        <footer className="mt-12 border-t border-zinc-200 pt-8 dark:border-zinc-800">
          <h2 className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Component Features
          </h2>
          <ul className="space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
            <li>• Glassmorphism design with backdrop blur</li>
            <li>• Hover animations on thumbnail and actions</li>
            <li>• Signal score badge with color coding</li>
            <li>• 3 AI key takeaways with custom bullets</li>
            <li>• Bookmark and share actions (hover only)</li>
            <li>• Relative time formatting</li>
            <li>• Dark mode support</li>
          </ul>
        </footer>
      </div>
    </div>
  );
}
