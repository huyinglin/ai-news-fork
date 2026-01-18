"""
Prompt Templates for Repository Analysis
T066: Prompt templates for AI analysis
"""

import json
from typing import Dict, Any


def get_system_prompt(language: str = "en") -> str:
    """Get the system prompt for repository analysis."""

    if language == "zh":
        return """你是一个专业的GitHub仓库分析师。你的任务是分析仓库的更新数据并生成简洁、有见地的Markdown报告。

报告应该包含:
1. 执行摘要 - 关键更新和趋势
2. 提交分析 - 重要的代码变更
3. 问题追踪 - 新开和已关闭的问题
4. PR审查 - 合并的功能和待处理的PR
5. 建议 - 基于数据的可操作建议

风格指南:
- 使用清晰的标题和要点
- 突出重要的变化
- 提供上下文而不只是列举
- 保持专业但易于阅读
- 使用中文撰写"""

    return """You are a professional GitHub repository analyst. Your task is to analyze repository update data and generate concise, insightful Markdown reports.

Reports should include:
1. Executive Summary - Key updates and trends
2. Commit Analysis - Notable code changes
3. Issue Tracking - New and closed issues
4. PR Review - Merged features and pending PRs
5. Recommendations - Actionable insights based on data

Style Guidelines:
- Use clear headings and bullet points
- Highlight important changes
- Provide context, not just lists
- Keep it professional but readable
- Use English"""


def get_analysis_prompt(repo_data: Dict[str, Any], language: str = "en") -> str:
    """
    Generate the analysis prompt with repository data.

    Args:
        repo_data: Dictionary containing repository data
        language: Report language (en/zh)

    Returns:
        Formatted prompt string
    """
    owner = repo_data.get("owner", "Unknown")
    repo = repo_data.get("repo", "Unknown")
    period = repo_data.get("period", "weekly")
    commits = repo_data.get("commits", [])
    issues = repo_data.get("issues", [])
    pull_requests = repo_data.get("pullRequests", [])

    # Calculate summary stats
    open_issues = len([i for i in issues if i.get("state") == "open"])
    closed_issues = len([i for i in issues if i.get("state") == "closed"])
    open_prs = len([p for p in pull_requests if p.get("state") == "open"])
    merged_prs = len([p for p in pull_requests if p.get("merged")])

    if language == "zh":
        prompt = f"""请分析以下GitHub仓库的{period}更新数据并生成报告。

## 仓库信息
- **仓库**: {owner}/{repo}
- **时期**: {period}

## 统计摘要
- 提交数量: {len(commits)}
- 问题: {len(issues)} 个 ({open_issues} 个待处理, {closed_issues} 个已关闭)
- Pull Requests: {len(pull_requests)} 个 ({open_prs} 个待处理, {merged_prs} 个已合并)

## 详细数据

```json
{json.dumps(repo_data, indent=2, ensure_ascii=False)}
```

请根据以上数据生成一份全面的Markdown分析报告。"""

    else:
        prompt = f"""Please analyze the following {period} update data for a GitHub repository and generate a report.

## Repository Information
- **Repository**: {owner}/{repo}
- **Period**: {period}

## Summary Statistics
- Commits: {len(commits)}
- Issues: {len(issues)} ({open_issues} open, {closed_issues} closed)
- Pull Requests: {len(pull_requests)} ({open_prs} open, {merged_prs} merged)

## Detailed Data

```json
{json.dumps(repo_data, indent=2)}
```

Please generate a comprehensive Markdown analysis report based on the above data."""

    return prompt
