"""
AI Provider Interface
T029: Abstract interface for AI providers
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional


@dataclass
class AnalysisResult:
    """Result from AI analysis."""
    content: str  # Markdown formatted report
    provider: str  # Which provider generated this
    model: str  # Which model was used
    tokens_used: Optional[int] = None


class AIProviderError(Exception):
    """Base exception for AI provider errors."""
    pass


class RateLimitError(AIProviderError):
    """Raised when rate limit is hit."""
    pass


class ServiceUnavailableError(AIProviderError):
    """Raised when service is temporarily unavailable."""
    pass


class AIProvider(ABC):
    """Abstract base class for AI providers."""

    @property
    @abstractmethod
    def name(self) -> str:
        """Provider name identifier."""
        pass

    @property
    @abstractmethod
    def is_available(self) -> bool:
        """Check if this provider is configured and available."""
        pass

    @abstractmethod
    async def analyze(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        max_tokens: int = 4096,
    ) -> AnalysisResult:
        """
        Generate analysis from the prompt.

        Args:
            prompt: The user prompt with repository data
            system_prompt: Optional system prompt for context
            max_tokens: Maximum tokens in response

        Returns:
            AnalysisResult with the generated content

        Raises:
            AIProviderError: If generation fails
        """
        pass

    @abstractmethod
    async def health_check(self) -> bool:
        """
        Check if the provider is healthy and responding.

        Returns:
            True if healthy, False otherwise
        """
        pass


# Export all providers
from .qwen import QwenProvider
from .template import TemplateProvider

__all__ = [
    "AIProvider",
    "AIProviderError",
    "RateLimitError",
    "ServiceUnavailableError",
    "AnalysisResult",
    "QwenProvider",
    "TemplateProvider",
]
