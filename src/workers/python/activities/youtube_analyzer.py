"""
YouTube Video Analysis Activities
Feature: 009-youtube-analysis

Implements AI-powered activities for video content analysis:
- Transcript translation
- Summary generation
- Key points extraction
"""

import logging
from typing import Dict, Any, List, Optional
from datetime import datetime
from temporalio import activity

from .ai_facade import get_ai_facade

logger = logging.getLogger(__name__)


# ============================================
# Translation Activity
# ============================================

@activity.defn
async def translate_to_chinese(
    text: str,
    source_language: str = "en",
    preserve_formatting: bool = True,
) -> Dict[str, Any]:
    """
    Translate transcript text to Chinese.

    Args:
        text: Source text to translate
        source_language: Source language code
        preserve_formatting: Whether to preserve paragraph structure

    Returns:
        dict with:
            - translated_text: Chinese translation
            - source_language: Detected/specified source language
            - target_language: "zh-CN"
            - provider: AI provider used
            - model: Model used
    """
    activity.logger.info(
        f"Translating {len(text)} characters from {source_language} to Chinese"
    )

    # Build translation prompt
    system_prompt = """你是一位专业的翻译专家,擅长将英文视频字幕翻译成流畅自然的中文。

翻译要求:
1. 保持原文的意思和语气
2. 使用自然流畅的中文表达
3. 专业术语使用通用的中文译法
4. 保留段落结构和换行
5. 不要添加额外的解释或注释"""

    user_prompt = f"""请将以下视频字幕/转录文本翻译成中文:

---
{text[:15000]}
---

请直接输出翻译结果,不要添加任何说明。"""

    facade = get_ai_facade()

    try:
        result = await facade.analyze(
            prompt=user_prompt,
            system_prompt=system_prompt,
            max_tokens=8192,
        )

        activity.logger.info(
            f"Translation complete using {result.provider}/{result.model}"
        )

        return {
            "translated_text": result.content.strip(),
            "source_language": source_language,
            "target_language": "zh-CN",
            "provider": result.provider,
            "model": result.model,
            "tokens_used": result.tokens_used,
        }

    except Exception as e:
        activity.logger.error(f"Translation failed: {e}")
        raise


# ============================================
# Summary Generation Activity
# ============================================

@activity.defn
async def generate_video_summary(
    transcript: str,
    title: str = "",
    channel_name: str = "",
    duration_seconds: int = 0,
    description: str = "",
) -> Dict[str, Any]:
    """
    Generate Chinese summary and key points from video transcript.

    Args:
        transcript: Video transcript (Chinese preferred)
        title: Video title
        channel_name: YouTube channel name
        duration_seconds: Video duration
        description: Video description (English)

    Returns:
        dict with:
            - title_cn: Chinese title
            - summary_cn: Chinese summary (200-500 characters)
            - description_cn: Chinese description
            - key_points: List of key points (3-7 items)
            - provider: AI provider used
            - model: Model used
    """
    duration_min = duration_seconds // 60 if duration_seconds else 0

    activity.logger.info(
        f"Generating summary for '{title}' ({duration_min} min)"
    )

    # Truncate description if too long
    desc_for_prompt = description[:1000] if description else ""

    system_prompt = """你是一位专业的视频内容分析师,擅长从视频字幕中提取关键信息并生成结构化摘要。

输出格式要求 (严格遵循 JSON 格式):
{
    "title_cn": "中文标题 (简洁有吸引力)",
    "summary_cn": "内容摘要 (200-500字,概述视频主要内容)",
    "description_cn": "视频描述的中文翻译 (保持原意,简洁流畅)",
    "key_points": ["关键点1", "关键点2", "关键点3"]
}

分析要求:
1. 标题要简洁有吸引力,体现视频核心主题
2. 摘要要全面概括视频内容,让读者快速了解视频在讲什么
3. 描述翻译要准确流畅,保持原文含义
4. 关键点要具体、有信息量,提炼核心观点 (3-7个)
5. 使用专业但易懂的中文表达
6. 必须输出合法的 JSON 格式"""

    user_prompt = f"""请分析以下视频内容并生成结构化摘要:

**视频信息:**
- 原标题: {title}
- 频道: {channel_name}
- 时长: {duration_min} 分钟
- 原描述: {desc_for_prompt}

**视频字幕/转录:**
---
{transcript[:12000]}
---

请按照系统提示的 JSON 格式输出分析结果。"""

    facade = get_ai_facade()

    try:
        result = await facade.analyze(
            prompt=user_prompt,
            system_prompt=system_prompt,
            max_tokens=2048,
        )

        activity.logger.info(
            f"Summary generated using {result.provider}/{result.model}"
        )

        # Parse JSON response
        parsed = _parse_summary_response(result.content, title)

        return {
            **parsed,
            "provider": result.provider,
            "model": result.model,
            "tokens_used": result.tokens_used,
        }

    except Exception as e:
        activity.logger.error(f"Summary generation failed: {e}")
        raise


def _parse_summary_response(content: str, fallback_title: str) -> Dict[str, Any]:
    """Parse AI response and extract summary fields."""
    import json
    import re

    # Try to extract JSON from response
    json_match = re.search(r'\{[\s\S]*\}', content)

    if json_match:
        try:
            data = json.loads(json_match.group())
            return {
                "title_cn": data.get("title_cn", fallback_title),
                "summary_cn": data.get("summary_cn", content[:500]),
                "description_cn": data.get("description_cn", ""),
                "key_points": data.get("key_points", []),
            }
        except json.JSONDecodeError:
            pass

    # Fallback: extract from text
    lines = content.split('\n')
    title_cn = fallback_title
    summary_cn = ""
    description_cn = ""
    key_points = []

    for line in lines:
        line = line.strip()
        if line.startswith('标题') or line.startswith('title'):
            title_cn = line.split(':', 1)[-1].strip().strip('"')
        elif line.startswith('摘要') or line.startswith('summary'):
            summary_cn = line.split(':', 1)[-1].strip().strip('"')
        elif line.startswith('描述') or line.startswith('description'):
            description_cn = line.split(':', 1)[-1].strip().strip('"')
        elif line.startswith('-') or line.startswith('•'):
            key_points.append(line.lstrip('-•').strip())

    if not summary_cn:
        summary_cn = content[:500]

    return {
        "title_cn": title_cn,
        "summary_cn": summary_cn,
        "description_cn": description_cn,
        "key_points": key_points[:7],
    }


# ============================================
# Key Points Extraction Activity
# ============================================

@activity.defn
async def extract_key_points(
    transcript: str,
    max_points: int = 7,
) -> Dict[str, Any]:
    """
    Extract key points from video transcript.

    Args:
        transcript: Video transcript
        max_points: Maximum number of key points

    Returns:
        dict with:
            - key_points: List of key points
            - provider: AI provider used
            - model: Model used
    """
    activity.logger.info(
        f"Extracting key points from {len(transcript)} characters"
    )

    system_prompt = f"""你是一位内容分析专家。请从视频字幕中提取 {max_points} 个最重要的关键点。

要求:
1. 每个关键点应该是一个完整的句子
2. 关键点应该具体、有信息量
3. 按重要性排序
4. 使用中文输出
5. 每个关键点单独一行,以 "- " 开头"""

    user_prompt = f"""请从以下视频字幕中提取关键点:

---
{transcript[:10000]}
---

请输出 {max_points} 个最重要的关键点:"""

    facade = get_ai_facade()

    try:
        result = await facade.analyze(
            prompt=user_prompt,
            system_prompt=system_prompt,
            max_tokens=1024,
        )

        # Parse key points
        lines = result.content.strip().split('\n')
        key_points = []
        for line in lines:
            line = line.strip()
            if line.startswith('-') or line.startswith('•') or line.startswith('*'):
                point = line.lstrip('-•*').strip()
                if point:
                    key_points.append(point)
            elif line and len(key_points) < max_points:
                # Also accept numbered lists
                import re
                match = re.match(r'^\d+[\.\)]\s*(.+)$', line)
                if match:
                    key_points.append(match.group(1))

        activity.logger.info(
            f"Extracted {len(key_points)} key points using {result.provider}/{result.model}"
        )

        return {
            "key_points": key_points[:max_points],
            "provider": result.provider,
            "model": result.model,
            "tokens_used": result.tokens_used,
        }

    except Exception as e:
        activity.logger.error(f"Key points extraction failed: {e}")
        raise


# ============================================
# Combined Analysis Activity
# ============================================

@activity.defn
async def analyze_youtube_video(
    transcript: str,
    transcript_cn: Optional[str] = None,
    title: str = "",
    channel_name: str = "",
    duration_seconds: int = 0,
) -> Dict[str, Any]:
    """
    Perform full analysis of YouTube video content.
    This is a convenience activity that combines translation and summarization.

    Args:
        transcript: Original transcript (English or other)
        transcript_cn: Chinese transcript (if already translated)
        title: Video title
        channel_name: Channel name
        duration_seconds: Video duration

    Returns:
        dict with:
            - transcript_cn: Chinese transcript
            - title_cn: Chinese title
            - summary_cn: Chinese summary
            - key_points: Key points list
            - provider: AI provider used
            - model: Model used
    """
    activity.logger.info(f"Full analysis for '{title}'")

    # Use Chinese transcript if provided, otherwise translate
    if transcript_cn:
        cn_text = transcript_cn
        translation_provider = "cached"
    else:
        # Translate first
        translation_result = await translate_to_chinese(
            text=transcript,
            source_language="en",
        )
        cn_text = translation_result["translated_text"]
        translation_provider = translation_result["provider"]

    # Generate summary
    summary_result = await generate_video_summary(
        transcript=cn_text,
        title=title,
        channel_name=channel_name,
        duration_seconds=duration_seconds,
    )

    return {
        "transcript_cn": cn_text,
        "title_cn": summary_result["title_cn"],
        "summary_cn": summary_result["summary_cn"],
        "key_points": summary_result["key_points"],
        "translation_provider": translation_provider,
        "summary_provider": summary_result["provider"],
        "model": summary_result["model"],
        "generated_at": datetime.now().isoformat(),
    }


# ============================================
# Video Hotspots Extraction Activity
# ============================================

@activity.defn
async def extract_video_hotspots(
    transcript_segments: List[Dict[str, Any]],
    title: str = "",
    summary_cn: str = "",
    duration_seconds: int = 0,
    max_hotspots: int = 8,
) -> Dict[str, Any]:
    """
    Extract 5-8 key hotspots from timestamped transcript segments.

    Args:
        transcript_segments: List of {text, textCn, start, duration, index}
        title: Video title for context
        summary_cn: Chinese summary for context
        duration_seconds: Total video duration
        max_hotspots: Maximum hotspots to extract (default 8)

    Returns:
        dict with:
            - hotspots: List of VideoHotspot objects
            - provider: AI provider used
            - model: Model used
            - tokens_used: Tokens consumed
    """
    import json
    import re
    import uuid

    activity.logger.info(
        f"Extracting hotspots from {len(transcript_segments)} segments ({duration_seconds}s)"
    )

    # Format transcript with timestamps for AI
    formatted_transcript = _format_transcript_with_timestamps(transcript_segments)

    # Determine hotspot count based on video duration
    min_hotspots = 5
    target_hotspots = min(max_hotspots, max(min_hotspots, duration_seconds // 120))  # ~1 hotspot per 2 minutes

    system_prompt = f"""你是一位视频内容分析专家。请从带时间戳的视频转录文本中,提取 {target_hotspots} 个最重要的时间节点（热点）。

分析要求:
1. 识别重要观点首次出现的时刻 (key_point)
2. 识别话题转换的关键节点 (topic_change)
3. 识别核心结论或总结的时刻 (conclusion)
4. 识别令人印象深刻的亮点 (highlight)

每个热点需要:
- startTime: 精确的开始时间（秒，整数）
- title: 简短的中文标题（5-15字）
- description: 简要描述（20-50字）
- type: 类型，只能是 key_point / topic_change / conclusion / highlight 之一
- importance: 重要性评分 1-10

输出格式 (严格 JSON):
{{
  "hotspots": [
    {{
      "startTime": 45,
      "title": "核心观点引入",
      "description": "讲者提出了关于AI发展的三个核心论点",
      "type": "key_point",
      "importance": 9
    }}
  ]
}}

注意:
- 时间节点要分布均匀,覆盖视频的不同部分
- 选择最有价值的时刻,不要重复相近的内容
- 确保 startTime 是转录中存在的有效时间点"""

    user_prompt = f"""请分析以下视频并提取 {target_hotspots} 个关键时间节点:

**视频信息:**
- 标题: {title}
- 时长: {duration_seconds // 60} 分 {duration_seconds % 60} 秒
- 摘要: {summary_cn[:300] if summary_cn else '无'}

**带时间戳的转录文本:**
---
{formatted_transcript[:12000]}
---

请按 JSON 格式输出热点列表。"""

    facade = get_ai_facade()

    try:
        result = await facade.analyze(
            prompt=user_prompt,
            system_prompt=system_prompt,
            max_tokens=2048,
        )

        # Parse hotspots from response
        hotspots = _parse_hotspots_response(
            result.content,
            max_hotspots,
            duration_seconds
        )

        activity.logger.info(
            f"Extracted {len(hotspots)} hotspots using {result.provider}/{result.model}"
        )

        return {
            "hotspots": hotspots,
            "provider": result.provider,
            "model": result.model,
            "tokens_used": result.tokens_used,
        }

    except Exception as e:
        activity.logger.error(f"Hotspot extraction failed: {e}")
        raise


def _format_transcript_with_timestamps(segments: List[Dict[str, Any]]) -> str:
    """Format transcript segments with timestamps for AI analysis."""
    lines = []
    for seg in segments:
        start = int(seg.get("start", 0))
        # Prefer Chinese text if available
        text = seg.get("textCn") or seg.get("text", "")
        if text.strip():
            minutes = start // 60
            seconds = start % 60
            lines.append(f"[{minutes:02d}:{seconds:02d}] {text.strip()}")
    return "\n".join(lines)


def _parse_hotspots_response(
    content: str,
    max_hotspots: int,
    duration_seconds: int
) -> List[Dict[str, Any]]:
    """Parse AI response and extract hotspots with validation."""
    import json
    import re
    import uuid

    # Valid hotspot types
    valid_types = {"key_point", "topic_change", "conclusion", "highlight"}

    # Try to extract JSON from response
    json_match = re.search(r'\{[\s\S]*\}', content)

    hotspots = []

    if json_match:
        try:
            data = json.loads(json_match.group())
            raw_hotspots = data.get("hotspots", [])

            for h in raw_hotspots:
                if not isinstance(h, dict):
                    continue

                start_time = h.get("startTime", 0)
                title = h.get("title", "").strip()
                description = h.get("description", "").strip()
                h_type = h.get("type", "key_point")
                importance = h.get("importance", 5)

                # Validate
                if not title or not description:
                    continue
                if not isinstance(start_time, (int, float)):
                    continue
                if start_time < 0 or (duration_seconds > 0 and start_time > duration_seconds):
                    continue
                if h_type not in valid_types:
                    h_type = "key_point"
                if not isinstance(importance, (int, float)) or importance < 1 or importance > 10:
                    importance = 5

                hotspots.append({
                    "id": str(uuid.uuid4())[:8],
                    "startTime": int(start_time),
                    "title": title[:30],
                    "description": description[:100],
                    "type": h_type,
                    "importance": int(importance),
                })

                if len(hotspots) >= max_hotspots:
                    break

        except json.JSONDecodeError as e:
            logger.warning(f"Failed to parse hotspots JSON: {e}")

    # Sort by time and return
    hotspots.sort(key=lambda x: x["startTime"])
    return hotspots
