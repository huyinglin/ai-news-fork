"""
Repository Analysis Activity
T034: Analyze repository data using AI with fallback support
T065: Main analyze_repo_data activity implementation
"""

import json
import logging
from typing import Optional, Dict, Any
from datetime import datetime
from temporalio import activity

from .ai_facade import get_ai_facade
from .prompts import get_analysis_prompt, get_system_prompt

logger = logging.getLogger(__name__)


@activity.defn
async def analyze_repo_data(
    owner: str = "",
    repo: str = "",
    commits: list = None,
    issues: list = None,
    pull_requests: list = None,
    period: str = "weekly",
    language: str = "zh",
    data: Dict[str, Any] = None,
) -> Dict[str, Any]:
    """
    Analyze repository data and generate an AI-powered report.

    This Temporal activity uses the AI facade with automatic fallback:
    1. Qwen (primary) - Alibaba Cloud DashScope
    2. Template (degraded mode)

    Args:
        owner: Repository owner
        repo: Repository name
        commits: List of commit data
        issues: List of issue data
        pull_requests: List of PR data
        period: Report period (daily/weekly)
        language: Report language (en/zh)
        data: Alternative dict input format (for backwards compatibility)

    Returns:
        dict with:
            - title: Report title
            - content: Markdown report
            - summary: Brief summary
            - provider: Which AI provider was used
            - model: Which model was used
            - tokens_used: Token count (if available)
            - generated_at: Timestamp
    """
    # Support legacy dict input format
    if data:
        owner = data.get("owner", data.get("repoOwner", owner))
        repo = data.get("repo", data.get("repoName", repo))
        commits = data.get("commits", commits or [])
        issues = data.get("issues", issues or [])
        pull_requests = data.get("pullRequests", data.get("pull_requests", pull_requests or []))
        period = data.get("period", period)

    # Default to empty lists
    commits = commits or []
    issues = issues or []
    pull_requests = pull_requests or []

    activity.logger.info(
        f"Analyzing {owner}/{repo}: "
        f"{len(commits)} commits, {len(issues)} issues, {len(pull_requests)} PRs"
    )

    # Prepare data for analysis
    repo_data = {
        "owner": owner,
        "repo": repo,
        "period": period,
        "commits": commits,
        "issues": issues,
        "pullRequests": pull_requests,
    }

    # Generate prompts
    system_prompt = get_system_prompt(language)
    user_prompt = get_analysis_prompt(repo_data, language)

    # Get AI facade and perform analysis
    facade = get_ai_facade()

    try:
        result = await facade.analyze(
            prompt=user_prompt,
            system_prompt=system_prompt,
            max_tokens=4096,
        )

        activity.logger.info(
            f"Analysis complete for {owner}/{repo} "
            f"using {result.provider}/{result.model}"
        )

        # Generate title and summary from content
        title = f"Repository Update Report: {owner}/{repo}"
        summary = _extract_summary(result.content, owner, repo)

        return {
            "title": title,
            "content": result.content,
            "summary": summary,
            "provider": result.provider,
            "model": result.model,
            "tokens_used": result.tokens_used,
            "generated_at": datetime.now().isoformat(),
        }

    except Exception as e:
        activity.logger.error(f"Analysis failed for {owner}/{repo}: {e}")
        raise


def _extract_summary(content: str, owner: str, repo: str) -> str:
    """Extract or generate a summary from the report content."""
    # Try to find an executive summary section
    lines = content.split('\n')
    in_summary = False
    summary_lines = []

    for line in lines:
        lower_line = line.lower()
        if 'summary' in lower_line and line.startswith('#'):
            in_summary = True
            continue
        elif in_summary and line.startswith('#'):
            break
        elif in_summary and line.strip():
            summary_lines.append(line.strip())
            if len(summary_lines) >= 3:
                break

    if summary_lines:
        return ' '.join(summary_lines)

    # Fallback: generate basic summary
    return f"Analysis report for {owner}/{repo} repository updates."


@activity.defn
async def check_ai_health() -> Dict[str, bool]:
    """
    Health check activity for AI providers.

    Returns:
        dict mapping provider names to health status
    """
    facade = get_ai_facade()
    return await facade.health_check_all()
