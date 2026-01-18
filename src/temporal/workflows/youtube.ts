/**
 * YouTube Video Processing Workflow
 * Feature: 009-youtube-analysis
 *
 * Extracted from workflows.ts for better modularity.
 * Handles video transcription, translation, summarization, and hotspot extraction.
 */

import type {
  PublishYouTubeProgressInput,
  YouTubeProcessingInput,
  YouTubeProcessingOutput,
  YouTubeStepStatus,
  YouTubeVideoStep,
} from '../interfaces/youtube';
import {
  LONG_VIDEO_THRESHOLD,
  SUMMARY_CHUNK_SIZE,
  TRANSLATION_CHUNK_SIZE,
  YOUTUBE_STEP_NAMES,
  YOUTUBE_TOTAL_STEPS,
} from '../interfaces/youtube';
import {
  dashboardActivities,
  youtubeActivities,
  youtubePythonActivities,
} from '../shared/activity-proxies';

// ============================================
// Helper Functions for Chunking
// ============================================

/**
 * Split text into chunks of approximately the given size
 * Tries to split at sentence/paragraph boundaries
 */
function splitTextIntoChunks(text: string, chunkSize: number): string[] {
  const chunks: string[] = [];
  let currentChunk = '';

  // Split by paragraphs first, then by sentences
  const paragraphs = text.split(/\n\n+/);

  for (const paragraph of paragraphs) {
    if (currentChunk.length + paragraph.length < chunkSize) {
      currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
    } else if (paragraph.length > chunkSize) {
      // Paragraph is too long, split by sentences
      if (currentChunk) {
        chunks.push(currentChunk);
        currentChunk = '';
      }

      const sentences = paragraph.split(/(?<=[.!?。！？])\s+/);
      for (const sentence of sentences) {
        if (currentChunk.length + sentence.length < chunkSize) {
          currentChunk += (currentChunk ? ' ' : '') + sentence;
        } else {
          if (currentChunk) {
            chunks.push(currentChunk);
          }
          currentChunk = sentence;
        }
      }
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
      }
      currentChunk = paragraph;
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return chunks;
}

// ============================================
// Constants
// ============================================

/**
 * Step order for progress tracking
 */
export const YOUTUBE_STEP_ORDER: YouTubeVideoStep[] = [
  'DOWNLOADING',
  'EXTRACTING_AUDIO',
  'TRANSCRIBING',
  'TRANSLATING',
  'SUMMARIZING',
  'SAVING',
  'CLEANUP',
];

// ============================================
// Helper Functions
// ============================================

/**
 * Helper to publish YouTube progress event
 */
async function publishYouTubeProgressEvent(
  jobId: string,
  userId: string,
  step: YouTubeVideoStep,
  status: YouTubeStepStatus,
  message: string,
  detail?: PublishYouTubeProgressInput['detail']
): Promise<void> {
  await youtubeActivities.publishYouTubeProgress({
    jobId,
    userId,
    step,
    stepStatus: status,
    message,
    detail,
  });
}

// ============================================
// Workflow
// ============================================

/**
 * YouTube Video Processing Workflow
 * Feature: 009-youtube-analysis
 *
 * Flow:
 * 1. Start job (idempotency check) - STARTED
 * 2. Check caption availability - Check for YouTube captions
 * 3. If captions available: Fetch captions
 *    If no captions: Download audio -> Transcribe with Whisper
 * 4. Translate to Chinese - TRANSLATING
 * 5. Generate summary and key points - SUMMARIZING
 * 6. Save results to database - SAVING
 * 7. Cleanup temp files - CLEANUP
 */
export async function youtubeProcessingWorkflow(
  input: YouTubeProcessingInput
): Promise<YouTubeProcessingOutput> {
  const { videoId, youtubeVideoId, title, description, duration, userId, jobId } = input;
  let transcriptSource: 'YOUTUBE_MANUAL' | 'YOUTUBE_AUTO' | 'PARAFORMER_API' | 'NONE' = 'NONE';

  try {
    // Job is already created by the router, update progress to start
    await youtubeActivities.updateJobProgress(jobId, 'DOWNLOADING', 0, '准备处理...');

    // Publish STARTED event
    await publishYouTubeProgressEvent(
      jobId,
      userId,
      'DOWNLOADING',
      'IN_PROGRESS',
      `开始处理视频: ${title}`
    );

    // Get settings for cost control
    const settings = await youtubeActivities.getYouTubeSettings();

    // Check duration limit
    if (duration && duration > settings.maxVideoDuration) {
      throw new Error(
        `视频时长 ${Math.floor(duration / 60)} 分钟超过限制 ${Math.floor(settings.maxVideoDuration / 60)} 分钟`
      );
    }

    // Determine if this is a long video that needs chunked processing
    const isLongVideo = duration ? duration > LONG_VIDEO_THRESHOLD : false;
    if (isLongVideo) {
      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'DOWNLOADING',
        'IN_PROGRESS',
        `检测到长视频 (${Math.floor((duration ?? 0) / 60)} 分钟)，将使用分段优化处理`
      );
    }

    // Step 2: Check caption availability
    await publishYouTubeProgressEvent(
      jobId,
      userId,
      'DOWNLOADING',
      'IN_PROGRESS',
      '检查字幕可用性...'
    );

    const captionCheck = await youtubeActivities.checkCaptionAvailability(youtubeVideoId);

    let transcript = '';
    let usedCaptions = false;
    let transcriptSegments: Array<{ text: string; start: number; duration: number }> = [];

    if (captionCheck.hasCaptions && settings.preferCaptions) {
      // Step 3a: Fetch YouTube captions
      const captionType = captionCheck.hasAutoGenerated ? '自动' : '手动';
      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'TRANSCRIBING',
        'IN_PROGRESS',
        `获取 YouTube ${captionType}字幕...`,
        {
          thinking: {
            type: 'transcribing',
            content: `正在从 YouTube 获取${captionType}生成的字幕数据...`,
            preview: `检测到可用字幕: ${captionCheck.languages?.join(', ') || captionCheck.recommendedLang}`,
          },
        }
      );

      try {
        const fetchedTranscript = await youtubeActivities.fetchYouTubeCaptions(
          youtubeVideoId,
          captionCheck.recommendedLang ?? 'en'
        );
        transcript = fetchedTranscript.text;
        transcriptSource = fetchedTranscript.source as typeof transcriptSource;
        usedCaptions = true;
        // Capture segments with timestamps for hotspot extraction
        if (fetchedTranscript.segments && fetchedTranscript.segments.length > 0) {
          transcriptSegments = fetchedTranscript.segments;
        }

        // Show a preview of the fetched transcript
        const transcriptSnippet = transcript.substring(0, 100).replace(/\n/g, ' ');
        await publishYouTubeProgressEvent(
          jobId,
          userId,
          'TRANSCRIBING',
          'COMPLETED',
          `成功获取字幕 (${transcript.length} 字符)`,
          {
            thinking: {
              type: 'transcribing',
              content: transcriptSnippet + '...',
              preview: `字幕获取成功，共 ${transcript.length} 字符`,
            },
            stats: {
              processed: transcript.length,
              total: transcript.length,
            },
          }
        );
      } catch (captionError) {
        console.warn('Failed to fetch captions, falling back to Whisper:', captionError);
        // Fall through to Whisper
      }
    }

    if (!transcript) {
      // Step 3b: No captions or fetch failed - use Whisper
      if (settings.skipProcessingIfNoCaptions) {
        throw new Error('该视频没有可用字幕，已配置跳过无字幕视频');
      }

      // Download audio
      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'DOWNLOADING',
        'IN_PROGRESS',
        '正在下载视频音频...'
      );

      const audioResult = await youtubeActivities.downloadAudio(
        youtubeVideoId,
        settings.maxVideoDuration
      );

      if (!audioResult.success || !audioResult.audioPath) {
        throw new Error(`音频下载失败: ${audioResult.error}`);
      }

      await publishYouTubeProgressEvent(jobId, userId, 'DOWNLOADING', 'COMPLETED', '音频下载完成');

      // Transcribe with Whisper
      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'TRANSCRIBING',
        'IN_PROGRESS',
        '正在使用 Paraformer 转录音频...'
      );

      const whisperResult = await youtubeActivities.transcribeWithWhisper(audioResult.audioPath);
      transcript = whisperResult.text;
      transcriptSource = 'PARAFORMER_API';
      usedCaptions = false;
      // Capture segments with timestamps for hotspot extraction
      if (whisperResult.segments && whisperResult.segments.length > 0) {
        transcriptSegments = whisperResult.segments;
      }

      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'TRANSCRIBING',
        'COMPLETED',
        `转录完成 (${transcript.length} 字符，语言: ${whisperResult.language})`
      );
    }

    // Step 4: Translate to Chinese
    // Send thinking event with content preview
    const transcriptPreview = transcript.substring(0, 200).replace(/\n/g, ' ');
    let transcriptCn = '';

    if (isLongVideo && transcript.length > TRANSLATION_CHUNK_SIZE) {
      // Chunked translation for long videos
      const chunks = splitTextIntoChunks(transcript, TRANSLATION_CHUNK_SIZE);
      const totalChunks = chunks.length;

      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'TRANSLATING',
        'IN_PROGRESS',
        `正在分段翻译 (共 ${totalChunks} 段)...`,
        {
          thinking: {
            type: 'translating',
            content: transcriptPreview + '...',
            preview: `长视频优化：将分 ${totalChunks} 段翻译以提升处理效率`,
          },
          stats: {
            processed: 0,
            total: transcript.length,
          },
        }
      );

      const translatedChunks: string[] = [];
      let processedLength = 0;

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (!chunk) continue;

        await publishYouTubeProgressEvent(
          jobId,
          userId,
          'TRANSLATING',
          'IN_PROGRESS',
          `正在翻译第 ${i + 1}/${totalChunks} 段...`,
          {
            stats: {
              processed: processedLength,
              total: transcript.length,
            },
          }
        );

        const chunkResult = await youtubePythonActivities.translate_to_chinese(chunk, 'en', true);
        translatedChunks.push(chunkResult.translated_text);
        processedLength += chunk.length;
      }

      transcriptCn = translatedChunks.join('\n\n');

      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'TRANSLATING',
        'COMPLETED',
        `分段翻译完成 (${totalChunks} 段)`,
        {
          stats: {
            processed: transcript.length,
            total: transcript.length,
          },
        }
      );
    } else {
      // Standard translation for shorter videos
      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'TRANSLATING',
        'IN_PROGRESS',
        '正在翻译为中文...',
        {
          thinking: {
            type: 'translating',
            content: transcriptPreview + (transcript.length > 200 ? '...' : ''),
            preview: '准备将视频内容翻译为中文...',
          },
          stats: {
            processed: 0,
            total: transcript.length,
          },
        }
      );

      const translationResult = await youtubePythonActivities.translate_to_chinese(
        transcript,
        'en',
        true
      );
      transcriptCn = translationResult.translated_text;

      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'TRANSLATING',
        'COMPLETED',
        `翻译完成 (使用 ${translationResult.provider})`,
        {
          stats: {
            processed: transcript.length,
            total: transcript.length,
          },
        }
      );
    }

    // Step 5: Generate summary and key points
    const transcriptCnPreview = transcriptCn.substring(0, 150).replace(/\n/g, ' ');
    let summaryResult: {
      title_cn: string;
      summary_cn: string;
      description_cn?: string;
      key_points: string[];
    };

    if (isLongVideo && transcriptCn.length > SUMMARY_CHUNK_SIZE) {
      // Chunked summary generation for long videos
      const chunks = splitTextIntoChunks(transcriptCn, SUMMARY_CHUNK_SIZE);
      const totalChunks = chunks.length;

      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'SUMMARIZING',
        'IN_PROGRESS',
        `正在分段生成摘要 (共 ${totalChunks} 段)...`,
        {
          thinking: {
            type: 'analyzing',
            content: transcriptCnPreview + '...',
            preview: `长视频优化：将分 ${totalChunks} 段生成摘要，再合并为完整总结`,
          },
          stats: {
            processed: 0,
            total: transcriptCn.length,
          },
        }
      );

      // Generate summary for each chunk
      const chunkSummaries: string[] = [];
      const allKeyPoints: string[] = [];
      let processedLength = 0;

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (!chunk) continue;

        await publishYouTubeProgressEvent(
          jobId,
          userId,
          'SUMMARIZING',
          'IN_PROGRESS',
          `正在分析第 ${i + 1}/${totalChunks} 段...`,
          {
            stats: {
              processed: processedLength,
              total: transcriptCn.length,
            },
          }
        );

        const chunkResult = await youtubePythonActivities.generate_video_summary(
          chunk,
          `${title} (第 ${i + 1} 部分)`,
          '',
          Math.floor((duration ?? 0) / totalChunks),
          ''
        );

        chunkSummaries.push(chunkResult.summary_cn || '');
        allKeyPoints.push(...(chunkResult.key_points || []).slice(0, 3)); // Take top 3 from each chunk
        processedLength += chunk.length;
      }

      // Generate meta-summary from chunk summaries
      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'SUMMARIZING',
        'IN_PROGRESS',
        '正在合成最终摘要...',
        {
          stats: {
            processed: transcriptCn.length,
            total: transcriptCn.length,
          },
        }
      );

      const metaInput = `以下是视频《${title}》的分段摘要，请合成一个完整的总结：\n\n${chunkSummaries.map((s, i) => `【第${i + 1}部分】${s}`).join('\n\n')}`;

      const metaResult = await youtubePythonActivities.generate_video_summary(
        metaInput,
        title,
        '',
        duration ?? 0,
        description ?? ''
      );

      // Combine results
      summaryResult = {
        title_cn: metaResult.title_cn,
        summary_cn: metaResult.summary_cn,
        description_cn: metaResult.description_cn,
        // Deduplicate and limit key points
        key_points: [...new Set([...metaResult.key_points, ...allKeyPoints])].slice(0, 10),
      };

      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'SUMMARIZING',
        'COMPLETED',
        `分段摘要完成 (${totalChunks} 段, ${summaryResult.key_points.length} 个关键点)`,
        {
          thinking: {
            type: 'extracting',
            content: summaryResult.key_points.slice(0, 2).join(' | '),
            preview: summaryResult.summary_cn?.substring(0, 100) + '...',
          },
          stats: {
            processed: transcriptCn.length,
            total: transcriptCn.length,
          },
        }
      );
    } else {
      // Standard summary generation for shorter videos
      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'SUMMARIZING',
        'IN_PROGRESS',
        '正在生成摘要和关键点...',
        {
          thinking: {
            type: 'analyzing',
            content: transcriptCnPreview + (transcriptCn.length > 150 ? '...' : ''),
            preview: `正在分析视频《${title}》的核心内容...`,
          },
          stats: {
            processed: 0,
            total: transcriptCn.length,
          },
        }
      );

      summaryResult = await youtubePythonActivities.generate_video_summary(
        transcriptCn,
        title,
        '', // channel name - could be passed if available
        duration ?? 0,
        description ?? ''
      );

      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'SUMMARIZING',
        'COMPLETED',
        `摘要生成完成 (${summaryResult.key_points.length} 个关键点)`,
        {
          thinking: {
            type: 'extracting',
            content: summaryResult.key_points.slice(0, 2).join(' | '),
            preview: summaryResult.summary_cn?.substring(0, 100) + '...',
          },
          stats: {
            processed: transcriptCn.length,
            total: transcriptCn.length,
          },
        }
      );
    }

    // Step 5.5: Extract video hotspots with timestamps
    let hotspots: Array<{
      id: string;
      startTime: number;
      title: string;
      description: string;
      type: string;
      importance: number;
    }> = [];

    if (transcriptSegments.length > 0) {
      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'EXTRACTING_HOTSPOTS',
        'IN_PROGRESS',
        '正在提取视频热点时间节点...',
        {
          thinking: {
            type: 'extracting',
            content: `分析 ${transcriptSegments.length} 个带时间戳的文本段落...`,
            preview: '识别重要观点、话题转换和关键结论...',
          },
        }
      );

      try {
        // Enhance segments with Chinese translation
        const enhancedSegments = transcriptSegments.map((seg, idx) => ({
          text: seg.text,
          textCn: transcriptCn ? '' : undefined, // Will be populated by AI
          start: seg.start,
          duration: seg.duration,
          index: idx,
        }));

        const hotspotResult = await youtubePythonActivities.extract_video_hotspots(
          enhancedSegments,
          title,
          summaryResult.summary_cn || '',
          duration ?? 0,
          8
        );

        hotspots = hotspotResult.hotspots || [];

        await publishYouTubeProgressEvent(
          jobId,
          userId,
          'EXTRACTING_HOTSPOTS',
          'COMPLETED',
          `提取了 ${hotspots.length} 个热点时间节点`,
          {
            thinking: {
              type: 'extracting',
              content: hotspots
                .slice(0, 2)
                .map(
                  (h) =>
                    `[${Math.floor(h.startTime / 60)}:${String(h.startTime % 60).padStart(2, '0')}] ${h.title}`
                )
                .join(' | '),
              preview: `成功识别 ${hotspots.length} 个关键时刻`,
            },
          }
        );
      } catch (hotspotError) {
        console.warn('Hotspot extraction failed, continuing without hotspots:', hotspotError);
        await publishYouTubeProgressEvent(
          jobId,
          userId,
          'EXTRACTING_HOTSPOTS',
          'COMPLETED',
          '热点提取跳过（无时间戳数据）'
        );
      }
    } else {
      // No transcript segments available, skip hotspot extraction
      await publishYouTubeProgressEvent(
        jobId,
        userId,
        'EXTRACTING_HOTSPOTS',
        'COMPLETED',
        '跳过热点提取（无时间戳数据）'
      );
    }

    // Step 6: Save results
    await publishYouTubeProgressEvent(
      jobId,
      userId,
      'SAVING',
      'IN_PROGRESS',
      '正在保存分析结果...'
    );

    // Save transcript
    await youtubeActivities.saveTranscriptResults(videoId, transcript, transcriptCn, usedCaptions);

    // Save analysis
    await youtubeActivities.saveAnalysisResults(videoId, {
      titleCn: summaryResult.title_cn,
      summaryCn: summaryResult.summary_cn,
      descriptionCn: summaryResult.description_cn,
      keyPoints: summaryResult.key_points,
      apiCallCount: usedCaptions ? 3 : 4, // Translation + Summary + Hotspots (+ Whisper if no captions)
    });

    // Save transcript segments for future reference
    if (transcriptSegments.length > 0) {
      await youtubeActivities.saveTranscriptSegments(videoId, transcriptSegments);
    }

    // Save video hotspots
    if (hotspots.length > 0) {
      await youtubeActivities.saveVideoHotspots(videoId, hotspots);
    }

    await publishYouTubeProgressEvent(jobId, userId, 'SAVING', 'COMPLETED', '保存完成');

    // Step 7: Cleanup
    await publishYouTubeProgressEvent(jobId, userId, 'CLEANUP', 'IN_PROGRESS', '清理临时文件...');

    await youtubeActivities.cleanupTempFiles(jobId);

    await publishYouTubeProgressEvent(jobId, userId, 'CLEANUP', 'COMPLETED', '处理完成！');

    // Mark job as completed
    await youtubeActivities.completeJob(jobId, videoId, true);

    // Record dashboard activity
    await dashboardActivities.recordDashboardActivity({
      type: 'YOUTUBE_PROCESS',
      status: 'SUCCESS',
      title: `处理完成: ${title}`,
      summary: `成功处理 YouTube 视频，生成了摘要和热点`,
      itemCount: 1,
      contentType: 'youtube',
      contentId: videoId,
      sourceJobId: jobId,
      sourceJobType: 'YouTubeVideoJob',
      triggeredBy: userId ?? 'system',
    });

    return {
      success: true,
      videoId,
      jobId,
      transcriptSource,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Mark job as failed
    if (jobId) {
      try {
        await publishYouTubeProgressEvent(
          jobId,
          userId,
          'CLEANUP',
          'FAILED',
          `处理失败: ${errorMessage}`
        );
        await youtubeActivities.completeJob(jobId, videoId, false, errorMessage);
        await youtubeActivities.cleanupTempFiles(jobId);

        // Record dashboard activity for failure
        await dashboardActivities.recordDashboardActivity({
          type: 'YOUTUBE_PROCESS',
          status: 'FAILED',
          title: `视频处理失败: ${title}`,
          summary: errorMessage,
          itemCount: 0,
          contentType: 'youtube',
          contentId: videoId,
          sourceJobId: jobId,
          sourceJobType: 'YouTubeVideoJob',
          triggeredBy: userId ?? 'system',
          errorMessage,
        });
      } catch {
        // Ignore cleanup errors
      }
    }

    return {
      success: false,
      videoId,
      jobId,
      error: errorMessage,
    };
  }
}

// Re-export constants for convenience
export { YOUTUBE_STEP_NAMES, YOUTUBE_TOTAL_STEPS };
