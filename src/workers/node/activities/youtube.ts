/**
 * YouTube Video Processing Activities
 * Feature: 009-youtube-analysis
 *
 * Implements activities for video processing workflow:
 * - Job management (start, update, complete)
 * - Caption extraction (YouTube API)
 * - Audio download (yt-dlp)
 * - Paraformer transcription (Aliyun DashScope)
 * - Progress publishing
 */

import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { getRedisPublisher } from '~/lib/progress-pubsub';
import { db } from '~/server/db';
import {
  type AudioDownloadResult,
  type CaptionCheckResult,
  type FetchedTranscript,
  NoTranscriptError,
  type PublishYouTubeProgressInput,
  type StartJobResult,
  type TranscriptSegment,
  type VideoHotspot,
  VideoTooLongError,
  type WhisperTranscriptionResult,
  YOUTUBE_STEP_NAMES,
  YOUTUBE_TOTAL_STEPS,
  type YouTubeVideoStep,
} from '~/temporal/interfaces/youtube';

// ============================================
// Constants
// ============================================

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

// Step order for progress calculation
const STEP_ORDER: YouTubeVideoStep[] = [
  'DOWNLOADING',
  'EXTRACTING_AUDIO',
  'TRANSCRIBING',
  'TRANSLATING',
  'SUMMARIZING',
  'EXTRACTING_HOTSPOTS',
  'SAVING',
  'CLEANUP',
];

// ============================================
// Job Management Activities
// ============================================

/**
 * Prepare video for processing by queue processor
 * Fetches video details and creates a processing job
 * Used by youtubeQueueProcessorWorkflow
 */
export async function prepareVideoForProcessing(
  videoId: string,
  triggeredBy: string
): Promise<{
  videoId: string;
  youtubeVideoId: string;
  title: string;
  description: string | null;
  duration: number | null;
  jobId: string;
  alreadyRunning: boolean;
  alreadyProcessed: boolean;
}> {
  // Fetch video details from database
  const video = await db.youTubeVideo.findUnique({
    where: { id: videoId },
    select: {
      id: true,
      youtubeVideoId: true,
      title: true,
      description: true,
      duration: true,
      status: true,
      transcriptCn: true,
    },
  });

  if (!video) {
    throw new Error(`Video not found: ${videoId}`);
  }

  // Check if already processed (has Chinese transcript)
  if (video.status === 'COMPLETED' && video.transcriptCn) {
    return {
      videoId: video.id,
      youtubeVideoId: video.youtubeVideoId,
      title: video.title,
      description: video.description,
      duration: video.duration,
      jobId: '',
      alreadyRunning: false,
      alreadyProcessed: true,
    };
  }

  // Check for existing running job
  // Note: YouTubeVideoJob.youtubeVideoId refers to YouTubeVideo.id (internal cuid), not the actual YouTube ID
  const existingJob = await db.youTubeVideoJob.findFirst({
    where: {
      youtubeVideoId: video.id,
      status: { in: ['PENDING', 'IN_PROGRESS'] },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (existingJob) {
    return {
      videoId: video.id,
      youtubeVideoId: video.youtubeVideoId,
      title: video.title,
      description: video.description,
      duration: video.duration,
      jobId: existingJob.id,
      alreadyRunning: true,
      alreadyProcessed: false,
    };
  }

  // Create new job
  // Note: YouTubeVideoJob.youtubeVideoId refers to YouTubeVideo.id (internal cuid)
  const idempotencyKey = `${video.id}:${Date.now()}`;
  const job = await db.youTubeVideoJob.create({
    data: {
      youtubeVideoId: video.id,
      status: 'IN_PROGRESS',
      idempotencyKey,
      attemptNumber: 1,
      startedAt: new Date(),
    },
  });

  // Update video status
  await db.youTubeVideo.update({
    where: { id: videoId },
    data: { status: 'RUNNING' },
  });

  console.info(`[YouTube] Prepared video for processing`, {
    videoId: video.id,
    youtubeVideoId: video.youtubeVideoId,
    title: video.title.substring(0, 50),
    jobId: job.id,
    triggeredBy,
  });

  return {
    videoId: video.id,
    youtubeVideoId: video.youtubeVideoId,
    title: video.title,
    description: video.description,
    duration: video.duration,
    jobId: job.id,
    alreadyRunning: false,
    alreadyProcessed: false,
  };
}

/**
 * Start a processing job for a video
 * Implements idempotency - returns existing job if one is running
 */
export async function startProcessingJob(
  videoId: string,
  _userId: string
): Promise<StartJobResult> {
  // Check for existing running job
  const existingJob = await db.youTubeVideoJob.findFirst({
    where: {
      youtubeVideoId: videoId,
      status: { in: ['PENDING', 'IN_PROGRESS'] },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (existingJob) {
    return {
      jobId: existingJob.id,
      alreadyRunning: true,
      existingJobId: existingJob.id,
    };
  }

  // Create new job with idempotency key
  const idempotencyKey = `${videoId}:${Date.now()}`;
  const job = await db.youTubeVideoJob.create({
    data: {
      youtubeVideoId: videoId,
      status: 'IN_PROGRESS',
      idempotencyKey,
      attemptNumber: 1,
      startedAt: new Date(),
    },
  });

  // Update video status
  await db.youTubeVideo.update({
    where: { id: videoId },
    data: { status: 'RUNNING' },
  });

  return {
    jobId: job.id,
    alreadyRunning: false,
  };
}

/**
 * Update job progress
 */
export async function updateJobProgress(
  jobId: string,
  step: YouTubeVideoStep,
  progress: number,
  message?: string
): Promise<void> {
  await db.youTubeVideoJob.update({
    where: { id: jobId },
    data: {
      currentStep: step,
      progress: Math.min(100, Math.max(0, progress)),
      lastHeartbeat: new Date(),
    },
  });

  // Create progress event
  await db.youTubeJobEvent.create({
    data: {
      jobId,
      step,
      stepStatus: 'IN_PROGRESS',
      message,
    },
  });
}

/**
 * Complete a job (success or failure)
 */
export async function completeJob(
  jobId: string,
  videoId: string,
  success: boolean,
  error?: string
): Promise<void> {
  const status = success ? 'COMPLETED' : 'FAILED';

  await db.youTubeVideoJob.update({
    where: { id: jobId },
    data: {
      status,
      progress: success ? 100 : undefined,
      completedAt: new Date(),
      errorMessage: error,
    },
  });

  // Update video status
  await db.youTubeVideo.update({
    where: { id: videoId },
    data: { status: success ? 'COMPLETED' : 'FAILED' },
  });

  // Create final event
  await db.youTubeJobEvent.create({
    data: {
      jobId,
      step: 'SAVING',
      stepStatus: status,
      message: success ? '处理完成' : `处理失败: ${error}`,
    },
  });
}

// ============================================
// Caption/Transcript Activities
// ============================================

/**
 * Check if YouTube captions are available for a video
 */
export async function checkCaptionAvailability(
  youtubeVideoId: string
): Promise<CaptionCheckResult> {
  const apiKey = process.env.YOUTUBE_API_KEY;

  if (!apiKey) {
    // Fall back to checking via transcript API
    return checkCaptionViaTranscriptApi(youtubeVideoId);
  }

  try {
    const response = await fetch(
      `${YOUTUBE_API_BASE}/captions?part=snippet&videoId=${youtubeVideoId}&key=${apiKey}`,
      { signal: AbortSignal.timeout(10000) }
    );

    if (!response.ok) {
      if (response.status === 403) {
        // Captions API not available, fall back
        return checkCaptionViaTranscriptApi(youtubeVideoId);
      }
      throw new Error(`YouTube API error: ${response.status}`);
    }

    const data = (await response.json()) as {
      items?: Array<{
        snippet?: {
          language?: string;
          trackKind?: string;
        };
      }>;
    };

    const items = data.items ?? [];
    const languages = items
      .map((item) => item.snippet?.language)
      .filter((lang): lang is string => !!lang);

    const hasAutoGenerated = items.some((item) => item.snippet?.trackKind === 'asr');

    // Prefer English or Chinese
    let recommendedLang: string | null = null;
    if (languages.includes('en')) {
      recommendedLang = 'en';
    } else if (languages.includes('zh-Hans') || languages.includes('zh')) {
      recommendedLang = languages.find((l) => l.startsWith('zh')) ?? null;
    } else if (languages.length > 0) {
      recommendedLang = languages[0] ?? null;
    }

    return {
      hasCaptions: languages.length > 0,
      languages,
      recommendedLang,
      hasAutoGenerated,
    };
  } catch (error) {
    console.warn('YouTube Captions API failed, using fallback:', error);
    return checkCaptionViaTranscriptApi(youtubeVideoId);
  }
}

/**
 * Check caption availability via public transcript API (fallback)
 */
async function checkCaptionViaTranscriptApi(youtubeVideoId: string): Promise<CaptionCheckResult> {
  try {
    // Try to fetch transcript to check availability
    const response = await fetch(`https://www.youtube.com/watch?v=${youtubeVideoId}`, {
      signal: AbortSignal.timeout(10000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GitHubSentinel/1.0)',
      },
    });

    const html = await response.text();

    // Check for caption availability markers in the page
    const hasCaptions = html.includes('"captions":') || html.includes('timedtext');

    return {
      hasCaptions,
      languages: hasCaptions ? ['en'] : [], // Assume English if captions exist
      recommendedLang: hasCaptions ? 'en' : null,
      hasAutoGenerated: html.includes('"asr"') || html.includes('kind=asr'),
    };
  } catch {
    return {
      hasCaptions: false,
      languages: [],
      recommendedLang: null,
      hasAutoGenerated: false,
    };
  }
}

/**
 * Fetch YouTube captions/transcript
 */
export async function fetchYouTubeCaptions(
  youtubeVideoId: string,
  language: string = 'en'
): Promise<FetchedTranscript> {
  // Try youtube-transcript npm package approach
  try {
    const { YoutubeTranscript } = await import('youtube-transcript');
    const transcript = await YoutubeTranscript.fetchTranscript(youtubeVideoId, {
      lang: language,
    });

    if (transcript && transcript.length > 0) {
      const text = transcript.map((t) => t.text).join(' ');
      const segments = transcript.map((t) => ({
        text: t.text,
        start: t.offset / 1000, // Convert ms to seconds
        duration: t.duration / 1000,
      }));

      // Determine if auto-generated
      const source =
        text.includes('[Music]') || text.includes('[Applause]') ? 'YOUTUBE_AUTO' : 'YOUTUBE_MANUAL';

      return {
        text,
        language,
        source,
        segments,
      };
    }
  } catch (error) {
    console.warn('youtube-transcript npm package failed:', error);
  }

  // Fallback: Use yt-dlp to download captions
  console.log('Trying yt-dlp caption download fallback...');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-subs-'));
  const outputTemplate = path.join(tempDir, '%(id)s');

  try {
    // Download auto-generated English captions using yt-dlp
    execSync(
      `yt-dlp --write-auto-sub --sub-lang ${language} --skip-download --sub-format vtt -o "${outputTemplate}" "https://www.youtube.com/watch?v=${youtubeVideoId}"`,
      { encoding: 'utf-8', timeout: 60000 }
    );

    // Find the downloaded subtitle file
    const files = fs.readdirSync(tempDir);
    const vttFile = files.find((f) => f.endsWith('.vtt'));

    if (vttFile) {
      const vttContent = fs.readFileSync(path.join(tempDir, vttFile), 'utf-8');
      const parsed = parseVttContent(vttContent);

      if (parsed.text.length > 0) {
        // Cleanup
        fs.rmSync(tempDir, { recursive: true, force: true });

        return {
          text: parsed.text,
          language,
          source: 'YOUTUBE_AUTO',
          segments: parsed.segments,
        };
      }
    }
  } catch (ytdlpError) {
    console.warn('yt-dlp caption download failed:', ytdlpError);
  } finally {
    // Cleanup temp dir
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  }

  throw new NoTranscriptError(youtubeVideoId);
}

/**
 * Parse VTT subtitle content
 */
function parseVttContent(vttContent: string): {
  text: string;
  segments: Array<{ text: string; start: number; duration: number }>;
} {
  const lines = vttContent.split('\n');
  const segments: Array<{ text: string; start: number; duration: number }> = [];
  const seenTexts = new Set<string>(); // Deduplicate repeated lines

  let currentStart = 0;
  let currentEnd = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Match timestamp line: 00:00:00.000 --> 00:00:03.000
    const timestampMatch = line?.match(
      /(\d{2}:\d{2}:\d{2}\.\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}\.\d{3})/
    );

    if (timestampMatch) {
      currentStart = parseVttTimestamp(timestampMatch[1]!);
      currentEnd = parseVttTimestamp(timestampMatch[2]!);

      // Get the text on the next line(s)
      let text = '';
      let j = i + 1;
      while (j < lines.length && lines[j] && !lines[j]!.includes('-->')) {
        const textLine = lines[j]!.trim();
        // Skip empty lines and timing tags
        if (textLine && !textLine.startsWith('WEBVTT') && !textLine.match(/^\d+$/)) {
          // Remove HTML tags and timing markers
          const cleanText = textLine
            .replace(/<[^>]+>/g, '')
            .replace(/&nbsp;/g, ' ')
            .trim();
          if (cleanText) {
            text += (text ? ' ' : '') + cleanText;
          }
        }
        j++;
      }

      // Only add if we have text and haven't seen it before (dedupe)
      if (text && !seenTexts.has(text)) {
        seenTexts.add(text);
        segments.push({
          text,
          start: currentStart,
          duration: currentEnd - currentStart,
        });
      }
    }
  }

  const fullText = segments.map((s) => s.text).join(' ');
  return { text: fullText, segments };
}

/**
 * Parse VTT timestamp to seconds
 */
function parseVttTimestamp(timestamp: string): number {
  const parts = timestamp.split(':');
  const hours = parseInt(parts[0]!, 10);
  const minutes = parseInt(parts[1]!, 10);
  const secondsParts = parts[2]!.split('.');
  const seconds = parseInt(secondsParts[0]!, 10);
  const milliseconds = parseInt(secondsParts[1]!, 10);
  return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000;
}

// ============================================
// Audio Download Activities
// ============================================

/**
 * Download audio from YouTube video using yt-dlp
 */
export async function downloadAudio(
  youtubeVideoId: string,
  maxDuration: number = 1800
): Promise<AudioDownloadResult> {
  // Create temp directory
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-audio-'));
  const outputPath = path.join(tempDir, `${youtubeVideoId}.mp3`);

  try {
    // First check video duration
    const infoResult = execSync(
      `yt-dlp --dump-json "https://www.youtube.com/watch?v=${youtubeVideoId}"`,
      { encoding: 'utf-8', timeout: 30000 }
    );
    const info = JSON.parse(infoResult) as { duration?: number };

    if (info.duration && info.duration > maxDuration) {
      // Cleanup temp dir
      fs.rmSync(tempDir, { recursive: true, force: true });
      throw new VideoTooLongError(info.duration, maxDuration);
    }

    // Download audio only
    execSync(
      `yt-dlp -x --audio-format mp3 --audio-quality 128K -o "${outputPath}" "https://www.youtube.com/watch?v=${youtubeVideoId}"`,
      { encoding: 'utf-8', timeout: 300000 } // 5 minute timeout
    );

    if (!fs.existsSync(outputPath)) {
      throw new Error('Audio file not created');
    }

    // Store temp dir in job for cleanup
    return {
      success: true,
      audioPath: outputPath,
      format: 'mp3',
      duration: info.duration,
    };
  } catch (error) {
    // Cleanup on error
    fs.rmSync(tempDir, { recursive: true, force: true });

    if (error instanceof VideoTooLongError) {
      throw error;
    }

    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Transcribe audio using Aliyun DashScope Paraformer
 * Uses the Paraformer-v2 model for speech recognition
 */
export async function transcribeWithWhisper(
  audioPath: string
): Promise<WhisperTranscriptionResult> {
  const apiKey = process.env.DASHSCOPE_API_KEY;

  if (!apiKey) {
    throw new Error('DASHSCOPE_API_KEY not configured for audio transcription');
  }

  // Read audio file and convert to base64
  const audioBuffer = fs.readFileSync(audioPath);
  const audioBase64 = audioBuffer.toString('base64');
  const fileExtension = path.extname(audioPath).toLowerCase().slice(1) || 'mp3';

  // Map file extension to MIME type
  const mimeTypes: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    flac: 'audio/flac',
    ogg: 'audio/ogg',
  };
  const mimeType = mimeTypes[fileExtension] || 'audio/mpeg';

  // Call DashScope Paraformer API
  const response = await fetch(
    'https://dashscope.aliyuncs.com/api/v1/services/audio/asr/transcription',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'X-DashScope-Async': 'enable', // Use async mode for longer audio
      },
      body: JSON.stringify({
        model: 'paraformer-v2',
        input: {
          file_urls: [`data:${mimeType};base64,${audioBase64}`],
        },
        parameters: {
          language_hints: ['en', 'zh'], // Support both English and Chinese
        },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`DashScope API error (${response.status}): ${errorText}`);
  }

  const result = (await response.json()) as {
    output?: {
      task_id?: string;
      task_status?: string;
      results?: Array<{
        transcription_url?: string;
        subtask_status?: string;
      }>;
    };
    request_id?: string;
  };

  // For async mode, we need to poll for results
  if (result.output?.task_id) {
    const transcription = await pollParaformerTask(apiKey, result.output.task_id);
    return transcription;
  }

  throw new Error('Unexpected response from DashScope Paraformer API');
}

/**
 * Poll for Paraformer async task completion
 */
async function pollParaformerTask(
  apiKey: string,
  taskId: string,
  maxAttempts: number = 60,
  intervalMs: number = 2000
): Promise<WhisperTranscriptionResult> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const response = await fetch(`https://dashscope.aliyuncs.com/api/v1/tasks/${taskId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to check task status: ${response.status}`);
    }

    const result = (await response.json()) as {
      output?: {
        task_status?: string;
        results?: Array<{
          transcription_url?: string;
          subtask_status?: string;
        }>;
      };
    };

    const status = result.output?.task_status;

    if (status === 'SUCCEEDED') {
      // Fetch transcription result
      const transcriptionUrl = result.output?.results?.[0]?.transcription_url;
      if (transcriptionUrl) {
        return await fetchTranscriptionResult(transcriptionUrl);
      }
      throw new Error('No transcription URL in completed task');
    }

    if (status === 'FAILED') {
      throw new Error('Paraformer transcription task failed');
    }

    // Wait before next poll
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error('Paraformer transcription task timed out');
}

/**
 * Fetch and parse transcription result from URL
 */
async function fetchTranscriptionResult(url: string): Promise<WhisperTranscriptionResult> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch transcription: ${response.status}`);
  }

  const data = (await response.json()) as {
    transcripts?: Array<{
      text?: string;
      sentences?: Array<{
        text?: string;
        begin_time?: number;
        end_time?: number;
      }>;
    }>;
  };

  const transcript = data.transcripts?.[0];
  const text = transcript?.text || '';
  const segments =
    transcript?.sentences?.map((s) => ({
      text: s.text || '',
      start: (s.begin_time || 0) / 1000, // Convert ms to seconds
      duration: ((s.end_time || 0) - (s.begin_time || 0)) / 1000,
    })) || [];

  // Estimate duration from last segment
  const lastSegment = segments[segments.length - 1];
  const duration = lastSegment ? lastSegment.start + lastSegment.duration : 0;

  return {
    text,
    language: 'auto', // Paraformer auto-detects language
    segments,
    duration,
  };
}

// ============================================
// Cleanup Activities
// ============================================

/**
 * Cleanup temporary files
 */
export async function cleanupTempFiles(jobId: string): Promise<void> {
  const job = await db.youTubeVideoJob.findUnique({
    where: { id: jobId },
    select: { tempDir: true },
  });

  if (job?.tempDir && fs.existsSync(job.tempDir)) {
    fs.rmSync(job.tempDir, { recursive: true, force: true });

    await db.youTubeVideoJob.update({
      where: { id: jobId },
      data: { tempDirCleanedAt: new Date() },
    });
  }
}

/**
 * Store temp directory path in job
 */
export async function setTempDir(jobId: string, tempDir: string): Promise<void> {
  await db.youTubeVideoJob.update({
    where: { id: jobId },
    data: {
      tempDir,
      tempDirCreatedAt: new Date(),
    },
  });
}

// ============================================
// Progress Publishing Activities
// ============================================

/**
 * Get Redis channel for YouTube progress events
 */
export function getYouTubeProgressChannel(jobId: string): string {
  return `youtube:progress:${jobId}`;
}

/**
 * Publish YouTube progress event to Redis and database
 */
export async function publishYouTubeProgress(input: PublishYouTubeProgressInput): Promise<void> {
  const { jobId, userId, step, stepStatus, message, detail } = input;

  const stepIndex = STEP_ORDER.indexOf(step);
  const stepCurrent = stepIndex >= 0 ? stepIndex + 1 : 1;

  const event = {
    jobId,
    userId,
    step,
    stepStatus,
    stepName: YOUTUBE_STEP_NAMES[step],
    stepCurrent,
    stepTotal: YOUTUBE_TOTAL_STEPS,
    message,
    detail,
    timestamp: new Date().toISOString(),
  };

  // Save to database
  await db.youTubeJobEvent.create({
    data: {
      jobId,
      step,
      stepStatus,
      message,
      detail: detail as object | undefined,
    },
  });

  // Publish to Redis
  try {
    const publisher = getRedisPublisher();
    const channel = getYouTubeProgressChannel(jobId);
    await publisher.publish(channel, JSON.stringify(event));
  } catch (error) {
    console.warn('[YouTube Progress] Redis publish failed:', error);
  }
}

// ============================================
// Video Metadata Activities
// ============================================

/**
 * Update video with transcript results
 */
export async function saveTranscriptResults(
  videoId: string,
  transcript: string,
  transcriptCn: string | null,
  usedCaptions: boolean
): Promise<void> {
  await db.youTubeVideo.update({
    where: { id: videoId },
    data: {
      transcript,
      transcriptCn,
      usedCaptions,
    },
  });
}

/**
 * Update video with AI analysis results
 */
export async function saveAnalysisResults(
  videoId: string,
  results: {
    titleCn?: string;
    summaryCn?: string;
    descriptionCn?: string;
    keyPoints?: string[];
    videoAnalysis?: object;
    processingCost?: number;
    apiCallCount?: number;
  }
): Promise<void> {
  await db.youTubeVideo.update({
    where: { id: videoId },
    data: {
      titleCn: results.titleCn,
      summaryCn: results.summaryCn,
      descriptionCn: results.descriptionCn,
      keyPoints: results.keyPoints,
      videoAnalysis: results.videoAnalysis,
      processingCost: results.processingCost,
      apiCallCount: {
        increment: results.apiCallCount ?? 0,
      },
    },
  });
}

/**
 * Get global settings for cost control
 */
export async function getYouTubeSettings(): Promise<{
  maxVideoDuration: number;
  maxVideosPerChannelPerDay: number;
  maxConcurrentJobs: number;
  preferCaptions: boolean;
  skipProcessingIfNoCaptions: boolean;
}> {
  const settings = await db.youTubeGlobalSettings.findFirst();

  return {
    maxVideoDuration: settings?.maxVideoDuration ?? 1800,
    maxVideosPerChannelPerDay: settings?.maxVideosPerChannelPerDay ?? 5,
    maxConcurrentJobs: settings?.maxConcurrentJobs ?? 3,
    preferCaptions: settings?.preferCaptions ?? true,
    skipProcessingIfNoCaptions: settings?.skipProcessingIfNoCaptions ?? false,
  };
}

/**
 * Check if processing quota is available
 */
export async function checkProcessingQuota(channelId: string): Promise<{
  canProcess: boolean;
  reason?: string;
  currentCount: number;
  maxCount: number;
}> {
  const settings = await getYouTubeSettings();

  // Count today's processed videos for this channel
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const processedToday = await db.youTubeVideo.count({
    where: {
      channelId,
      status: { in: ['COMPLETED', 'RUNNING'] },
      updatedAt: { gte: today },
    },
  });

  // Count running jobs
  const runningJobs = await db.youTubeVideoJob.count({
    where: { status: 'IN_PROGRESS' },
  });

  if (runningJobs >= settings.maxConcurrentJobs) {
    return {
      canProcess: false,
      reason: `并发任务数已达上限 (${settings.maxConcurrentJobs})`,
      currentCount: processedToday,
      maxCount: settings.maxVideosPerChannelPerDay,
    };
  }

  if (processedToday >= settings.maxVideosPerChannelPerDay) {
    return {
      canProcess: false,
      reason: `该频道今日处理数已达上限 (${settings.maxVideosPerChannelPerDay})`,
      currentCount: processedToday,
      maxCount: settings.maxVideosPerChannelPerDay,
    };
  }

  return {
    canProcess: true,
    currentCount: processedToday,
    maxCount: settings.maxVideosPerChannelPerDay,
  };
}

// ============================================
// Transcript Segments & Hotspots Activities
// ============================================

/**
 * Save transcript segments with timestamps to database
 * Used for timeline hotspot extraction
 */
export async function saveTranscriptSegments(
  videoId: string,
  segments: TranscriptSegment[]
): Promise<void> {
  await db.youTubeVideo.update({
    where: { id: videoId },
    data: {
      transcriptSegments: segments as unknown as object,
    },
  });
}

/**
 * Get transcript segments from database
 */
export async function getTranscriptSegments(videoId: string): Promise<TranscriptSegment[] | null> {
  const video = await db.youTubeVideo.findUnique({
    where: { id: videoId },
    select: { transcriptSegments: true },
  });

  return video?.transcriptSegments as TranscriptSegment[] | null;
}

/**
 * Save video hotspots to database
 */
export async function saveVideoHotspots(videoId: string, hotspots: VideoHotspot[]): Promise<void> {
  await db.youTubeVideo.update({
    where: { id: videoId },
    data: {
      hotspots: hotspots as unknown as object,
    },
  });
}

/**
 * Get video hotspots from database
 */
export async function getVideoHotspots(videoId: string): Promise<VideoHotspot[] | null> {
  const video = await db.youTubeVideo.findUnique({
    where: { id: videoId },
    select: { hotspots: true },
  });

  return video?.hotspots as VideoHotspot[] | null;
}

// ============================================
// Daily Sync Activities
// ============================================

/**
 * Get all active YouTube channels
 */
export async function getActiveChannels(): Promise<
  Array<{
    id: string;
    channelId: string;
    channelName: string;
    channelUrl: string;
    lastSyncAt: Date | null;
  }>
> {
  const channels = await db.youTubeChannel.findMany({
    where: { isActive: true },
    select: {
      id: true,
      channelId: true,
      channelName: true,
      channelUrl: true,
      lastSyncAt: true,
    },
  });

  // Debug logging
  console.log('[getActiveChannels] Returning channels:');
  for (const ch of channels) {
    console.log(`  - ${ch.channelName}: lastSyncAt=${ch.lastSyncAt}, type=${typeof ch.lastSyncAt}`);
  }

  return channels;
}

/**
 * Get a single channel by its YouTube channel ID
 */
export async function getChannelBySourceId(channelId: string): Promise<{
  id: string;
  channelId: string;
  channelName: string;
  channelUrl: string;
  lastSyncAt: Date | null;
} | null> {
  const channel = await db.youTubeChannel.findUnique({
    where: { channelId },
    select: {
      id: true,
      channelId: true,
      channelName: true,
      channelUrl: true,
      lastSyncAt: true,
    },
  });

  return channel;
}

/**
 * Get sync settings from database
 */
export async function getSyncSettings(): Promise<{
  syncHour: number;
  syncTimezone: string;
  autoProcessNewVideos: boolean;
  maxVideosPerSync: number;
  maxVideoDuration: number;
}> {
  const settings = await db.youTubeGlobalSettings.findFirst();
  return {
    syncHour: settings?.syncHour ?? 4,
    syncTimezone: settings?.syncTimezone ?? 'Asia/Shanghai',
    autoProcessNewVideos: settings?.autoProcessNewVideos ?? true,
    maxVideosPerSync: settings?.maxVideosPerSync ?? 10,
    maxVideoDuration: settings?.maxVideoDuration ?? 1800,
  };
}

/**
 * Convert channel ID to uploads playlist ID
 * YouTube channels have an "uploads" playlist with ID = channel ID with 'UC' replaced by 'UU'
 * e.g., UCxxx -> UUxxx
 */
function getUploadsPlaylistId(channelId: string): string {
  if (channelId.startsWith('UC')) {
    return 'UU' + channelId.slice(2);
  }
  return channelId;
}

/**
 * Fetch videos from a channel's uploads playlist
 * OPTIMIZED: Uses playlistItems API (1 quota unit) instead of search API (100 quota units)
 *
 * @param channelId - YouTube channel ID (UCxxx format)
 * @param maxResults - Maximum number of videos to fetch
 * @param publishedAfter - Optional: Only return videos published after this date (ISO string)
 * @returns Array of video metadata
 */
async function fetchChannelVideosFromPlaylist(
  channelId: string,
  maxResults: number = 50,
  publishedAfter?: string
): Promise<
  Array<{
    youtubeVideoId: string;
    channelId: string;
    title: string;
    description: string | null;
    thumbnailUrl: string | null;
    duration: number | null;
    publishedAt: string;
    viewCount: number | null;
    likeCount: number | null;
  }>
> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    throw new Error('YOUTUBE_API_KEY is not configured');
  }

  const uploadsPlaylistId = getUploadsPlaylistId(channelId);
  const publishedAfterDate = publishedAfter ? new Date(publishedAfter) : null;

  // Step 1: Get videos from uploads playlist (1 quota unit per call)
  const playlistUrl = new URL(`${YOUTUBE_API_BASE}/playlistItems`);
  playlistUrl.searchParams.set('key', apiKey);
  playlistUrl.searchParams.set('playlistId', uploadsPlaylistId);
  playlistUrl.searchParams.set('part', 'snippet,contentDetails');
  playlistUrl.searchParams.set('maxResults', String(maxResults));

  const playlistResponse = await fetch(playlistUrl.toString());
  if (!playlistResponse.ok) {
    const errorText = await playlistResponse.text();
    throw new Error(`YouTube API playlistItems failed: ${errorText}`);
  }

  const playlistData = (await playlistResponse.json()) as {
    items?: Array<{
      snippet: {
        title: string;
        description: string;
        publishedAt: string;
        resourceId: { videoId: string };
        thumbnails?: {
          high?: { url: string };
          medium?: { url: string };
          default?: { url: string };
        };
      };
      contentDetails: {
        videoId: string;
        videoPublishedAt: string;
      };
    }>;
  };

  if (!playlistData.items || playlistData.items.length === 0) {
    return [];
  }

  // Filter by publish date if specified (client-side filtering)
  let filteredItems = playlistData.items;
  if (publishedAfterDate) {
    filteredItems = playlistData.items.filter((item) => {
      const videoPublishedAt = new Date(item.contentDetails.videoPublishedAt);
      return videoPublishedAt >= publishedAfterDate;
    });
  }

  if (filteredItems.length === 0) {
    return [];
  }

  // Step 2: Get video details (duration, view count, like count) - 1 quota unit
  const videoIds = filteredItems.map((item) => item.contentDetails.videoId).join(',');
  const detailsUrl = new URL(`${YOUTUBE_API_BASE}/videos`);
  detailsUrl.searchParams.set('key', apiKey);
  detailsUrl.searchParams.set('id', videoIds);
  detailsUrl.searchParams.set('part', 'contentDetails,statistics');

  const detailsResponse = await fetch(detailsUrl.toString());
  if (!detailsResponse.ok) {
    const errorText = await detailsResponse.text();
    throw new Error(`YouTube API video details failed: ${errorText}`);
  }

  const detailsData = (await detailsResponse.json()) as {
    items?: Array<{
      id: string;
      contentDetails?: { duration?: string };
      statistics?: {
        viewCount?: string;
        likeCount?: string;
      };
    }>;
  };

  // Build a map of video details
  const detailsMap = new Map<
    string,
    { duration: number | null; viewCount: number | null; likeCount: number | null }
  >();

  for (const item of detailsData.items ?? []) {
    detailsMap.set(item.id, {
      duration: item.contentDetails?.duration ? parseDuration(item.contentDetails.duration) : null,
      viewCount: item.statistics?.viewCount ? parseInt(item.statistics.viewCount, 10) : null,
      likeCount: item.statistics?.likeCount ? parseInt(item.statistics.likeCount, 10) : null,
    });
  }

  // Step 3: Combine playlist items with details
  return filteredItems.map((item) => {
    const videoId = item.contentDetails.videoId;
    const details = detailsMap.get(videoId);
    return {
      youtubeVideoId: videoId,
      channelId,
      title: item.snippet.title,
      description: item.snippet.description || null,
      thumbnailUrl:
        item.snippet.thumbnails?.high?.url ??
        item.snippet.thumbnails?.medium?.url ??
        item.snippet.thumbnails?.default?.url ??
        null,
      duration: details?.duration ?? null,
      publishedAt: item.contentDetails.videoPublishedAt,
      viewCount: details?.viewCount ?? null,
      likeCount: details?.likeCount ?? null,
    };
  });
}

/**
 * Fetch videos from a channel published after a specific date
 * OPTIMIZED: Uses playlistItems API (2 quota units total) instead of search API (101 quota units)
 */
export async function fetchChannelVideosWithFilter(
  channelId: string,
  publishedAfter: string
): Promise<
  Array<{
    youtubeVideoId: string;
    channelId: string;
    title: string;
    description: string | null;
    thumbnailUrl: string | null;
    duration: number | null;
    publishedAt: string;
    viewCount: number | null;
    likeCount: number | null;
  }>
> {
  return fetchChannelVideosFromPlaylist(channelId, 50, publishedAfter);
}

/**
 * Initial sync: fetch recent videos for channels that have never been synced
 * OPTIMIZED: Uses playlistItems API (2 quota units total) instead of search API (101 quota units)
 */
export async function fetchChannelVideosInitial(
  channelId: string,
  maxResults: number = 50
): Promise<
  Array<{
    youtubeVideoId: string;
    channelId: string;
    title: string;
    description: string | null;
    thumbnailUrl: string | null;
    duration: number | null;
    publishedAt: string;
    viewCount: number | null;
    likeCount: number | null;
  }>
> {
  return fetchChannelVideosFromPlaylist(channelId, maxResults);
}

/**
 * Parse ISO 8601 duration to seconds
 * e.g., "PT1H2M30S" -> 3750
 */
function parseDuration(duration: string): number {
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;

  const hours = parseInt(match[1] || '0', 10);
  const minutes = parseInt(match[2] || '0', 10);
  const seconds = parseInt(match[3] || '0', 10);

  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Update channel's lastSyncAt timestamp
 * Called regardless of whether new videos were found
 */
export async function updateChannelSyncTime(channelId: string): Promise<void> {
  await db.youTubeChannel.update({
    where: { channelId },
    data: { lastSyncAt: new Date() },
  });
  console.info(`[YouTube] Updated lastSyncAt for channel ${channelId}`);
}

/**
 * Save multiple videos to database (upsert)
 */
export async function saveChannelVideos(
  videos: Array<{
    youtubeVideoId: string;
    channelId: string;
    title: string;
    description: string | null;
    thumbnailUrl: string | null;
    duration: number | null;
    publishedAt: string;
    viewCount: number | null;
    likeCount: number | null;
  }>
): Promise<{ savedCount: number; updatedCount: number; savedVideoIds: string[] }> {
  let savedCount = 0;
  let updatedCount = 0;
  const savedVideoIds: string[] = [];

  // Get channel internal ID from channelId
  const channel = await db.youTubeChannel.findUnique({
    where: { channelId: videos[0]?.channelId },
    select: { id: true },
  });

  if (!channel) {
    throw new Error(`Channel not found: ${videos[0]?.channelId}`);
  }

  for (const video of videos) {
    const existing = await db.youTubeVideo.findUnique({
      where: { youtubeVideoId: video.youtubeVideoId },
    });

    if (existing) {
      // Update existing video
      await db.youTubeVideo.update({
        where: { id: existing.id },
        data: {
          title: video.title,
          description: video.description,
          thumbnailUrl: video.thumbnailUrl,
          duration: video.duration,
          viewCount: video.viewCount,
          likeCount: video.likeCount,
        },
      });
      updatedCount++;
    } else {
      // Create new video
      const newVideo = await db.youTubeVideo.create({
        data: {
          youtubeVideoId: video.youtubeVideoId,
          channelId: channel.id,
          title: video.title,
          description: video.description,
          thumbnailUrl: video.thumbnailUrl,
          duration: video.duration,
          publishedAt: new Date(video.publishedAt),
          viewCount: video.viewCount,
          likeCount: video.likeCount,
          status: 'PENDING',
        },
      });
      savedVideoIds.push(newVideo.id);
      savedCount++;
    }
  }

  // Update channel sync time
  await db.youTubeChannel.update({
    where: { channelId: videos[0]?.channelId },
    data: { lastSyncAt: new Date() },
  });

  return { savedCount, updatedCount, savedVideoIds };
}

/**
 * Schedule multiple videos for AI processing
 * Creates processing jobs and starts Temporal workflows
 */
export async function scheduleVideosForProcessing(
  videoIds: string[],
  maxConcurrent: number
): Promise<{
  scheduledCount: number;
  skippedCount: number;
  errors: string[];
}> {
  let scheduledCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];

  // Import Temporal client lazily to avoid circular dependencies
  const { getTemporalClient, getWorkflowId, TASK_QUEUES } = await import(
    '~/server/temporal-client'
  );

  // Limit concurrent processing
  const videosToProcess = videoIds.slice(0, maxConcurrent);

  for (const videoId of videosToProcess) {
    try {
      // Get video details
      const video = await db.youTubeVideo.findUnique({
        where: { id: videoId },
        include: { channel: true },
      });

      if (!video) {
        errors.push(`Video not found: ${videoId}`);
        skippedCount++;
        continue;
      }

      // Skip if already processed or processing
      if (video.status === 'COMPLETED' || video.status === 'RUNNING') {
        skippedCount++;
        continue;
      }

      // Get settings for duration check
      const settings = await db.youTubeGlobalSettings.findFirst();
      const maxDuration = settings?.maxVideoDuration ?? 1800;

      // Skip videos that are too long
      if (video.duration && video.duration > maxDuration) {
        skippedCount++;
        continue;
      }

      // Create processing job
      const job = await db.youTubeVideoJob.create({
        data: {
          video: { connect: { id: video.id } },
          status: 'IN_PROGRESS',
          startedAt: new Date(),
        },
      });

      // Update video status
      await db.youTubeVideo.update({
        where: { id: video.id },
        data: { status: 'RUNNING' },
      });

      // Start Temporal workflow
      const temporal = await getTemporalClient();
      const workflowId = getWorkflowId('youtube-process', video.id);

      await temporal.workflow.start('youtubeProcessingWorkflow', {
        workflowId,
        taskQueue: TASK_QUEUES.NODE,
        args: [
          {
            videoId: video.id,
            youtubeVideoId: video.youtubeVideoId,
            title: video.title,
            description: video.description ?? undefined,
            duration: video.duration,
            userId: 'system',
            jobId: job.id,
            forceReprocess: false,
          },
        ],
      });

      scheduledCount++;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`Failed to schedule ${videoId}: ${message}`);
    }
  }

  return { scheduledCount, skippedCount, errors };
}

// ============================================
// Processing Queue Activities (Batch Processing)
// Feature: YouTube 批量视频自动处理
// ============================================

/**
 * Calculate priority for a video
 * Lower numbers = higher priority
 */
function calculateVideoPriority(video: {
  duration: number | null;
  hasCaptions: boolean;
  publishedAt: Date | null;
}): { priority: number; reason: string } {
  let priority = 100;
  let reason = 'default';

  // Video duration
  const durationMin = (video.duration ?? 0) / 60;
  if (durationMin <= 10) {
    priority -= 40;
    reason = 'short_video';
  } else if (durationMin <= 30) {
    priority -= 20;
    reason = 'medium_video';
  } else if (durationMin > 60) {
    priority += 20;
    reason = 'long_video';
  }

  // Has captions (faster to process)
  if (video.hasCaptions) {
    priority -= 15;
    if (reason === 'default') reason = 'has_captions';
  }

  // Recently published
  if (video.publishedAt) {
    const hoursSincePublish = (Date.now() - video.publishedAt.getTime()) / 3600000;
    if (hoursSincePublish < 24) {
      priority -= 10;
      if (reason === 'default') reason = 'recent_publish';
    }
  }

  return { priority: Math.max(0, priority), reason };
}

/**
 * Add videos to processing queue
 * Used after daily sync to queue new videos for processing
 */
export async function addToProcessingQueue(
  videoIds: string[],
  addedBy: string = 'sync',
  batchId?: string
): Promise<{
  addedCount: number;
  skippedCount: number;
  queueItems: Array<{ videoId: string; priority: number }>;
}> {
  let addedCount = 0;
  let skippedCount = 0;
  const queueItems: Array<{ videoId: string; priority: number }> = [];

  for (const videoId of videoIds) {
    // Check if video exists and get details for priority calculation
    const video = await db.youTubeVideo.findUnique({
      where: { id: videoId },
      select: {
        id: true,
        duration: true,
        hasCaptions: true,
        publishedAt: true,
        status: true,
      },
    });

    if (!video) {
      console.warn(`[YouTube Queue] Video not found: ${videoId}`);
      skippedCount++;
      continue;
    }

    // Skip already completed videos
    if (video.status === 'COMPLETED') {
      skippedCount++;
      continue;
    }

    // Check if already in queue
    const existingItem = await db.youTubeProcessingQueue.findUnique({
      where: { videoId },
    });

    if (existingItem) {
      skippedCount++;
      continue;
    }

    // Calculate priority
    const { priority, reason } = calculateVideoPriority({
      duration: video.duration,
      hasCaptions: video.hasCaptions,
      publishedAt: video.publishedAt,
    });

    // Add to queue
    await db.youTubeProcessingQueue.create({
      data: {
        videoId,
        priority,
        priorityReason: reason,
        status: 'QUEUED',
        addedBy,
        batchId,
      },
    });

    queueItems.push({ videoId, priority });
    addedCount++;

    console.info(
      `[YouTube Queue] Added video to queue: ${videoId}, priority=${priority}, reason=${reason}`
    );
  }

  console.info(`[YouTube Queue] Batch add complete: added=${addedCount}, skipped=${skippedCount}`);

  return { addedCount, skippedCount, queueItems };
}

/**
 * Fetch next videos from queue for processing
 * Returns videos ordered by priority (lower = higher priority)
 */
export async function fetchNextFromQueue(limit: number = 5): Promise<
  Array<{
    id: string;
    videoId: string;
    priority: number;
    priorityReason: string | null;
    attemptCount: number;
  }>
> {
  const items = await db.youTubeProcessingQueue.findMany({
    where: {
      status: 'QUEUED',
      OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: new Date() } }],
    },
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    take: limit,
    select: {
      id: true,
      videoId: true,
      priority: true,
      priorityReason: true,
      attemptCount: true,
    },
  });

  // Mark as processing
  if (items.length > 0) {
    await db.youTubeProcessingQueue.updateMany({
      where: {
        id: { in: items.map((item) => item.id) },
      },
      data: {
        status: 'PROCESSING',
        updatedAt: new Date(),
      },
    });
  }

  return items;
}

/**
 * Update queue item status
 */
export async function updateQueueItemStatus(
  videoId: string,
  status: 'COMPLETED' | 'FAILED' | 'SKIPPED' | 'CANCELLED',
  error?: string
): Promise<void> {
  const item = await db.youTubeProcessingQueue.findUnique({
    where: { videoId },
  });

  if (!item) {
    console.warn(`[YouTube Queue] Queue item not found for video: ${videoId}`);
    return;
  }

  // For failed items, check if we should retry
  if (status === 'FAILED' && item.attemptCount < item.maxAttempts) {
    // Schedule retry with exponential backoff
    const backoffMs = 2 ** item.attemptCount * 60000; // 1min, 2min, 4min...
    const nextRetryAt = new Date(Date.now() + backoffMs);

    await db.youTubeProcessingQueue.update({
      where: { videoId },
      data: {
        status: 'QUEUED',
        attemptCount: item.attemptCount + 1,
        nextRetryAt,
        lastError: error,
      },
    });

    console.info(
      `[YouTube Queue] Scheduled retry for ${videoId} at ${nextRetryAt.toISOString()}, attempt ${item.attemptCount + 1}`
    );
  } else {
    // Final status
    await db.youTubeProcessingQueue.update({
      where: { videoId },
      data: {
        status,
        lastError: status === 'FAILED' ? error : undefined,
      },
    });

    console.info(
      `[YouTube Queue] Video ${videoId} marked as ${status}${error ? `: ${error}` : ''}`
    );
  }
}

/**
 * Create a new processing batch
 */
export async function createProcessingBatch(
  triggeredBy: string,
  maxConcurrent: number = 5
): Promise<{
  batchId: string;
  totalVideos: number;
}> {
  // Count videos in queue
  const totalVideos = await db.youTubeProcessingQueue.count({
    where: { status: 'QUEUED' },
  });

  const batch = await db.youTubeProcessingBatch.create({
    data: {
      status: 'RUNNING',
      totalVideos,
      maxConcurrent,
      triggeredBy,
    },
  });

  console.info(
    `[YouTube Queue] Batch started: ${batch.id}, totalVideos=${totalVideos}, maxConcurrent=${maxConcurrent}`
  );

  return {
    batchId: batch.id,
    totalVideos,
  };
}

/**
 * Update batch progress
 */
export async function updateBatchProgress(
  batchId: string,
  updates: {
    completedVideos?: number;
    failedVideos?: number;
    skippedVideos?: number;
    totalCost?: number;
    totalTokens?: number;
  }
): Promise<void> {
  await db.youTubeProcessingBatch.update({
    where: { id: batchId },
    data: {
      ...(updates.completedVideos !== undefined && {
        completedVideos: { increment: updates.completedVideos },
      }),
      ...(updates.failedVideos !== undefined && {
        failedVideos: { increment: updates.failedVideos },
      }),
      ...(updates.skippedVideos !== undefined && {
        skippedVideos: { increment: updates.skippedVideos },
      }),
      ...(updates.totalCost !== undefined && { totalCost: { increment: updates.totalCost } }),
      ...(updates.totalTokens !== undefined && { totalTokens: { increment: updates.totalTokens } }),
      updatedAt: new Date(),
    },
  });
}

/**
 * Complete a processing batch
 */
export async function completeBatch(
  batchId: string,
  stoppedReason: 'completed' | 'timeout' | 'cancelled' | 'budget_exceeded'
): Promise<{
  processedCount: number;
  failedCount: number;
  skippedCount: number;
  totalCost: number;
  duration: number;
}> {
  const batch = await db.youTubeProcessingBatch.findUnique({
    where: { id: batchId },
  });

  if (!batch) {
    throw new Error(`Batch not found: ${batchId}`);
  }

  const duration = Math.floor((Date.now() - batch.startedAt.getTime()) / 1000);

  // Map stopped reason to status
  const statusMap: Record<string, string> = {
    completed: 'COMPLETED',
    timeout: 'TIMEOUT',
    cancelled: 'CANCELLED',
    budget_exceeded: 'BUDGET_EXCEEDED',
  };

  await db.youTubeProcessingBatch.update({
    where: { id: batchId },
    data: {
      status: statusMap[stoppedReason] ?? 'COMPLETED',
      completedAt: new Date(),
    },
  });

  console.info(`[YouTube Queue] Batch completed: ${batchId}`, {
    processed: batch.completedVideos,
    failed: batch.failedVideos,
    skipped: batch.skippedVideos,
    totalCost: batch.totalCost,
    duration,
    stoppedReason,
  });

  return {
    processedCount: batch.completedVideos,
    failedCount: batch.failedVideos,
    skippedCount: batch.skippedVideos,
    totalCost: batch.totalCost,
    duration,
  };
}

/**
 * Check if budget allows processing
 */
export async function checkBudget(): Promise<{
  canProceed: boolean;
  currentDailyCost: number;
  dailyBudget: number | null;
  reason?: string;
}> {
  const settings = await db.youTubeGlobalSettings.findFirst();

  if (!settings) {
    return { canProceed: true, currentDailyCost: 0, dailyBudget: null };
  }

  // Check if we need to reset daily cost
  const now = new Date();
  const resetAt = settings.dailyCostResetAt;
  if (!resetAt || now.getTime() - resetAt.getTime() > 24 * 60 * 60 * 1000) {
    // Reset daily cost
    await db.youTubeGlobalSettings.update({
      where: { id: settings.id },
      data: {
        currentDailyCost: 0,
        dailyCostResetAt: now,
      },
    });
    return { canProceed: true, currentDailyCost: 0, dailyBudget: settings.dailyBudget };
  }

  // Check budget
  const dailyBudget = settings.dailyBudget;
  const currentDailyCost = settings.currentDailyCost;

  if (dailyBudget !== null && currentDailyCost >= dailyBudget) {
    const reason = `每日预算已用尽 (${currentDailyCost.toFixed(2)}/${dailyBudget.toFixed(2)} CNY)`;
    console.warn(`[YouTube Queue] ${reason}`);
    return { canProceed: false, currentDailyCost, dailyBudget, reason };
  }

  return { canProceed: true, currentDailyCost, dailyBudget };
}

/**
 * Record processing cost
 */
export async function recordProcessingCost(cost: number): Promise<void> {
  await db.youTubeGlobalSettings.updateMany({
    data: {
      currentDailyCost: { increment: cost },
    },
  });
}

/**
 * Get queue processing settings
 */
export async function getQueueSettings(): Promise<{
  queueMaxConcurrent: number;
  queueMaxVideosPerHour: number;
  queueMaxVideosPerDay: number;
  dashscopeTPM: number;
  dashscopeRPM: number;
  dailyBudget: number | null;
  onBudgetExceeded: string;
}> {
  const settings = await db.youTubeGlobalSettings.findFirst();

  return {
    queueMaxConcurrent: settings?.queueMaxConcurrent ?? 5,
    queueMaxVideosPerHour: settings?.queueMaxVideosPerHour ?? 20,
    queueMaxVideosPerDay: settings?.queueMaxVideosPerDay ?? 100,
    dashscopeTPM: settings?.dashscopeTPM ?? 100000,
    dashscopeRPM: settings?.dashscopeRPM ?? 60,
    dailyBudget: settings?.dailyBudget ?? null,
    onBudgetExceeded: settings?.onBudgetExceeded ?? 'pause',
  };
}

/**
 * Get queue statistics
 */
export async function getQueueStats(): Promise<{
  totalQueued: number;
  totalProcessing: number;
  totalCompleted: number;
  totalFailed: number;
  totalSkipped: number;
}> {
  const [queued, processing, completed, failed, skipped] = await Promise.all([
    db.youTubeProcessingQueue.count({ where: { status: 'QUEUED' } }),
    db.youTubeProcessingQueue.count({ where: { status: 'PROCESSING' } }),
    db.youTubeProcessingQueue.count({ where: { status: 'COMPLETED' } }),
    db.youTubeProcessingQueue.count({ where: { status: 'FAILED' } }),
    db.youTubeProcessingQueue.count({ where: { status: 'SKIPPED' } }),
  ]);

  return {
    totalQueued: queued,
    totalProcessing: processing,
    totalCompleted: completed,
    totalFailed: failed,
    totalSkipped: skipped,
  };
}

/**
 * Set batch workflow ID (for signal handling)
 */
export async function setBatchWorkflowId(batchId: string, workflowId: string): Promise<void> {
  await db.youTubeProcessingBatch.update({
    where: { id: batchId },
    data: { workflowId },
  });
}

/**
 * Pause/Resume batch
 */
export async function setBatchPaused(batchId: string, isPaused: boolean): Promise<void> {
  await db.youTubeProcessingBatch.update({
    where: { id: batchId },
    data: { isPaused },
  });

  console.info(`[YouTube Queue] Batch ${batchId} ${isPaused ? 'paused' : 'resumed'}`);
}
