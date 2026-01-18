/**
 * YouTube Player Component with IFrame API
 * Feature: 009-youtube-analysis
 *
 * Provides programmatic control over YouTube video playback:
 * - seekTo() for timeline hotspot clicks
 * - getCurrentTime() for progress tracking
 * - Event callbacks for player state changes
 */

'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

// YouTube IFrame API types
declare global {
  interface Window {
    YT: {
      Player: new (elementId: string | HTMLDivElement, config: YTPlayerConfig) => YTPlayer;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerConfig {
  videoId: string;
  width?: number | string;
  height?: number | string;
  playerVars?: {
    autoplay?: 0 | 1;
    controls?: 0 | 1;
    modestbranding?: 0 | 1;
    rel?: 0 | 1;
    enablejsapi?: 0 | 1;
    origin?: string;
  };
  events?: {
    onReady?: (event: { target: YTPlayer }) => void;
    onStateChange?: (event: { data: number; target: YTPlayer }) => void;
    onError?: (event: { data: number }) => void;
  };
}

interface YTPlayer {
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  playVideo: () => void;
  pauseVideo: () => void;
  getPlayerState: () => number;
  destroy: () => void;
}

export interface YouTubePlayerHandle {
  seekTo: (seconds: number) => void;
  getCurrentTime: () => number;
  play: () => void;
  pause: () => void;
}

interface YouTubePlayerProps {
  videoId: string;
  onReady?: () => void;
  onTimeUpdate?: (currentTime: number) => void;
  onStateChange?: (state: 'playing' | 'paused' | 'ended' | 'buffering') => void;
  className?: string;
}

// Track if API script is being loaded
let isAPILoading = false;
let isAPIReady = false;
const apiReadyCallbacks: (() => void)[] = [];

function loadYouTubeAPI(): Promise<void> {
  return new Promise((resolve) => {
    if (isAPIReady) {
      resolve();
      return;
    }

    apiReadyCallbacks.push(resolve);

    if (isAPILoading) {
      return;
    }

    isAPILoading = true;

    // Set up the callback
    window.onYouTubeIframeAPIReady = () => {
      isAPIReady = true;
      isAPILoading = false;
      apiReadyCallbacks.forEach((cb) => cb());
      apiReadyCallbacks.length = 0;
    };

    // Load the script
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    document.head.appendChild(script);
  });
}

export const YouTubePlayer = forwardRef<YouTubePlayerHandle, YouTubePlayerProps>(
  function YouTubePlayer({ videoId, onReady, onTimeUpdate, onStateChange, className }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const playerRef = useRef<YTPlayer | null>(null);
    const playerIdRef = useRef(`youtube-player-${Math.random().toString(36).substr(2, 9)}`);
    const timeUpdateIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const [isPlayerReady, setIsPlayerReady] = useState(false);

    // Expose methods via ref
    useImperativeHandle(ref, () => ({
      seekTo: (seconds: number) => {
        if (playerRef.current && isPlayerReady) {
          playerRef.current.seekTo(seconds, true);
          playerRef.current.playVideo();
        }
      },
      getCurrentTime: () => {
        if (playerRef.current && isPlayerReady) {
          return playerRef.current.getCurrentTime();
        }
        return 0;
      },
      play: () => {
        if (playerRef.current && isPlayerReady) {
          playerRef.current.playVideo();
        }
      },
      pause: () => {
        if (playerRef.current && isPlayerReady) {
          playerRef.current.pauseVideo();
        }
      },
    }));

    // Handle player state changes
    const handleStateChange = useCallback(
      (event: { data: number }) => {
        const stateMap: Record<number, 'playing' | 'paused' | 'ended' | 'buffering'> = {
          '-1': 'paused', // UNSTARTED
          '0': 'ended', // ENDED
          '1': 'playing', // PLAYING
          '2': 'paused', // PAUSED
          '3': 'buffering', // BUFFERING
        };

        const state = stateMap[event.data];
        if (state && onStateChange) {
          onStateChange(state);
        }

        // Start/stop time update interval based on play state
        if (event.data === 1) {
          // Playing
          if (onTimeUpdate && !timeUpdateIntervalRef.current) {
            timeUpdateIntervalRef.current = setInterval(() => {
              if (playerRef.current) {
                onTimeUpdate(playerRef.current.getCurrentTime());
              }
            }, 500);
          }
        } else {
          // Not playing
          if (timeUpdateIntervalRef.current) {
            clearInterval(timeUpdateIntervalRef.current);
            timeUpdateIntervalRef.current = null;
          }
        }
      },
      [onStateChange, onTimeUpdate]
    );

    // Initialize player
    useEffect(() => {
      let mounted = true;

      const initPlayer = async () => {
        await loadYouTubeAPI();

        if (!mounted || !containerRef.current) return;

        // Create a div for the player
        const playerElement = document.createElement('div');
        playerElement.id = playerIdRef.current;
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(playerElement);

        // Get container dimensions for responsive sizing
        const containerWidth = containerRef.current.offsetWidth;
        const containerHeight = Math.round((containerWidth * 9) / 16); // 16:9 aspect ratio

        playerRef.current = new window.YT.Player(playerIdRef.current, {
          videoId,
          width: containerWidth,
          height: containerHeight,
          playerVars: {
            autoplay: 0,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            enablejsapi: 1,
          },
          events: {
            onReady: () => {
              if (mounted) {
                setIsPlayerReady(true);
                onReady?.();
              }
            },
            onStateChange: handleStateChange,
            onError: (event) => {
              console.error('YouTube player error:', event.data);
            },
          },
        });
      };

      initPlayer();

      return () => {
        mounted = false;
        if (timeUpdateIntervalRef.current) {
          clearInterval(timeUpdateIntervalRef.current);
          timeUpdateIntervalRef.current = null;
        }
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Ignore destroy errors
          }
          playerRef.current = null;
        }
      };
    }, [videoId, onReady, handleStateChange]);

    return (
      <div
        ref={containerRef}
        className={`aspect-video w-full overflow-hidden rounded-xl bg-zinc-900 [&>iframe]:h-full [&>iframe]:w-full ${className ?? ''}`}
      />
    );
  }
);

export default YouTubePlayer;
