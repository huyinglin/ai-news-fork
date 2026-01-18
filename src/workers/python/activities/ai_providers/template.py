"""
Template Fallback Provider (Degraded Mode)
T032: Template-based report generation when AI is unavailable
"""

import json
import re
from datetime import datetime
from typing import Optional

from . import AIProvider, AnalysisResult


class TemplateProvider(AIProvider):
    """
    Template-based provider for degraded mode.
    Generates basic reports without AI when all other providers fail.
    """

    @property
    def name(self) -> str:
        return "template"

    @property
    def is_available(self) -> bool:
        # Template provider is always available
        return True

    async def analyze(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        max_tokens: int = 4096,
    ) -> AnalysisResult:
        """
        Generate a template-based report from the repository data.
        Parses the prompt to extract structured data and formats it.
        """
        # Try to extract JSON data from prompt
        repo_data = self._extract_repo_data(prompt)

        if repo_data:
            content = self._generate_from_data(repo_data)
        else:
            content = self._generate_fallback_report(prompt)

        return AnalysisResult(
            content=content,
            provider=self.name,
            model="template-v1",
            tokens_used=None,
        )

    async def health_check(self) -> bool:
        # Template provider is always healthy
        return True

    def _extract_repo_data(self, prompt: str) -> Optional[dict]:
        """Try to extract JSON data from the prompt."""
        # Look for JSON block in prompt
        json_pattern = r'```json\s*([\s\S]*?)\s*```'
        match = re.search(json_pattern, prompt)

        if match:
            try:
                return json.loads(match.group(1))
            except json.JSONDecodeError:
                pass

        # Try to find inline JSON
        try:
            # Look for dict-like structure
            start = prompt.find('{')
            end = prompt.rfind('}')
            if start != -1 and end != -1:
                potential_json = prompt[start:end + 1]
                return json.loads(potential_json)
        except json.JSONDecodeError:
            pass

        return None

    def _generate_from_data(self, data: dict) -> str:
        """Generate report from structured data."""
        repo = data.get("repo", "Unknown Repository")
        owner = data.get("owner", "Unknown")
        period = data.get("period", "recent")
        commits = data.get("commits", [])
        issues = data.get("issues", [])
        pull_requests = data.get("pullRequests", [])

        lines = [
            f"# Repository Update Report: {owner}/{repo}",
            f"",
            f"**Report Generated**: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
            f"**Period**: {period}",
            f"**Mode**: Template (AI providers unavailable)",
            f"",
            "---",
            "",
        ]

        # Summary
        lines.extend([
            "## Summary",
            "",
            f"- **Commits**: {len(commits)}",
            f"- **Issues**: {len(issues)}",
            f"- **Pull Requests**: {len(pull_requests)}",
            "",
        ])

        # Commits section
        if commits:
            lines.extend([
                "## Recent Commits",
                "",
            ])
            for commit in commits[:10]:  # Limit to 10
                msg = commit.get("message", "").split("\n")[0][:80]
                author = commit.get("author", "Unknown")
                lines.append(f"- **{author}**: {msg}")

            if len(commits) > 10:
                lines.append(f"- ... and {len(commits) - 10} more commits")
            lines.append("")

        # Issues section
        if issues:
            open_issues = [i for i in issues if i.get("state") == "open"]
            closed_issues = [i for i in issues if i.get("state") == "closed"]

            lines.extend([
                "## Issues",
                "",
                f"- Open: {len(open_issues)}",
                f"- Closed: {len(closed_issues)}",
                "",
            ])

            if open_issues:
                lines.append("### Open Issues")
                lines.append("")
                for issue in open_issues[:5]:
                    title = issue.get("title", "Untitled")
                    number = issue.get("number", "?")
                    lines.append(f"- #{number}: {title}")
                lines.append("")

        # Pull Requests section
        if pull_requests:
            open_prs = [p for p in pull_requests if p.get("state") == "open"]
            merged_prs = [p for p in pull_requests if p.get("merged")]

            lines.extend([
                "## Pull Requests",
                "",
                f"- Open: {len(open_prs)}",
                f"- Merged: {len(merged_prs)}",
                "",
            ])

            if merged_prs:
                lines.append("### Recently Merged")
                lines.append("")
                for pr in merged_prs[:5]:
                    title = pr.get("title", "Untitled")
                    number = pr.get("number", "?")
                    lines.append(f"- #{number}: {title}")
                lines.append("")

        lines.extend([
            "---",
            "",
            "*This report was generated using templates because AI analysis was unavailable. "
            "For more detailed insights, please ensure AI providers are configured.*",
        ])

        return "\n".join(lines)

    def _generate_fallback_report(self, prompt: str) -> str:
        """Generate minimal report when data extraction fails."""
        return f"""# Repository Update Report

**Report Generated**: {datetime.now().strftime('%Y-%m-%d %H:%M')}
**Mode**: Template Fallback

## Notice

Unable to parse repository data for detailed analysis.

This report was generated in fallback mode because:
1. Qwen AI provider was unavailable
2. Repository data could not be parsed from the request

Please check your AI provider configuration and try again.

---

*Raw prompt length: {len(prompt)} characters*
"""
