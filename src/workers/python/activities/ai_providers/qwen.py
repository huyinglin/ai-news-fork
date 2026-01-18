"""
Qwen AI Provider (Primary)
T030: Alibaba Cloud Bailian / DashScope implementation
"""

import os
import asyncio
from typing import Optional

try:
    import dashscope
    from dashscope import Generation
    DASHSCOPE_AVAILABLE = True
except ImportError:
    DASHSCOPE_AVAILABLE = False

from . import AIProvider, AnalysisResult, AIProviderError, RateLimitError, ServiceUnavailableError


class QwenProvider(AIProvider):
    """
    Qwen AI Provider using Alibaba Cloud DashScope.
    This is the primary provider for GitHub Sentinel.
    """

    def __init__(self, api_key: Optional[str] = None, model: str = "qwen-max"):
        """
        Initialize Qwen provider.

        Args:
            api_key: DashScope API key (defaults to DASHSCOPE_API_KEY env var)
            model: Model to use (qwen-max, qwen-plus, qwen-turbo)
        """
        self._api_key = api_key or os.environ.get("DASHSCOPE_API_KEY")
        self._model = model

        if self._api_key and DASHSCOPE_AVAILABLE:
            dashscope.api_key = self._api_key

    @property
    def name(self) -> str:
        return "qwen"

    @property
    def is_available(self) -> bool:
        return DASHSCOPE_AVAILABLE and bool(self._api_key)

    async def analyze(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        max_tokens: int = 4096,
    ) -> AnalysisResult:
        if not self.is_available:
            raise AIProviderError("Qwen provider is not available")

        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        try:
            # Run synchronous DashScope call in executor
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: Generation.call(
                    model=self._model,
                    messages=messages,
                    max_tokens=max_tokens,
                    result_format="message",
                )
            )

            if response.status_code != 200:
                error_message = getattr(response, "message", "Unknown error")

                if response.status_code == 429:
                    raise RateLimitError(f"Qwen rate limit: {error_message}")
                elif response.status_code >= 500:
                    raise ServiceUnavailableError(f"Qwen service error: {error_message}")
                else:
                    raise AIProviderError(f"Qwen error ({response.status_code}): {error_message}")

            content = response.output.choices[0].message.content
            tokens = getattr(response.usage, "total_tokens", None)

            return AnalysisResult(
                content=content,
                provider=self.name,
                model=self._model,
                tokens_used=tokens,
            )

        except (RateLimitError, ServiceUnavailableError):
            raise
        except Exception as e:
            raise AIProviderError(f"Qwen analysis failed: {str(e)}") from e

    async def health_check(self) -> bool:
        if not self.is_available:
            return False

        try:
            # Simple test prompt
            result = await self.analyze(
                prompt="Say 'OK' if you can read this.",
                max_tokens=10,
            )
            return "OK" in result.content.upper()
        except Exception:
            return False
