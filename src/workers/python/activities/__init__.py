"""
Python Worker Activities
T067: Register Python activities for Temporal worker
"""

from .analyzer import analyze_repo_data, check_ai_health
from .ai_facade import get_ai_facade, configure_ai_facade, AIFacade
from .youtube_analyzer import (
    translate_to_chinese,
    generate_video_summary,
    extract_key_points,
    analyze_youtube_video,
    extract_video_hotspots,
)

__all__ = [
    # Activities
    "analyze_repo_data",
    "check_ai_health",
    # YouTube Activities
    "translate_to_chinese",
    "generate_video_summary",
    "extract_key_points",
    "analyze_youtube_video",
    "extract_video_hotspots",
    # AI Facade
    "get_ai_facade",
    "configure_ai_facade",
    "AIFacade",
]
