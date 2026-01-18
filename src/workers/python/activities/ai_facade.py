"""
AI Service Facade with Fallback Chain
T033: Unified interface for AI providers with automatic fallback
"""

import logging
from typing import List, Optional

from .ai_providers import (
    AIProvider,
    AIProviderError,
    AnalysisResult,
    QwenProvider,
    TemplateProvider,
    RateLimitError,
    ServiceUnavailableError,
)

logger = logging.getLogger(__name__)


class AIFacade:
    """
    Facade for AI providers with automatic fallback.

    Provider priority:
    1. Qwen (primary) - Alibaba Cloud DashScope (qwen-plus, etc.)
    2. DeepSeek (fallback) - DashScope deepseek-v3.2 model
    3. Template (degraded) - Basic template reports
    """

    def __init__(
        self,
        qwen_api_key: Optional[str] = None,
        qwen_model: str = "qwen-plus",
        fallback_model: str = "deepseek-v3.2",
    ):
        """
        Initialize the AI facade with configured providers.

        Args:
            qwen_api_key: DashScope API key
            qwen_model: Primary Qwen model to use
            fallback_model: Fallback model (deepseek-v3.2 on DashScope)
        """
        self._providers: List[AIProvider] = []

        # Add Qwen as primary
        qwen = QwenProvider(api_key=qwen_api_key, model=qwen_model)
        if qwen.is_available:
            self._providers.append(qwen)
            logger.info(f"Qwen provider configured as primary (model: {qwen_model})")
        else:
            logger.warning("Qwen provider not available (missing API key or SDK)")

        # Add DeepSeek (via DashScope) as fallback
        deepseek = QwenProvider(api_key=qwen_api_key, model=fallback_model)
        if deepseek.is_available:
            self._providers.append(deepseek)
            logger.info(f"DeepSeek fallback configured (model: {fallback_model})")
        else:
            logger.warning("DeepSeek fallback not available (missing API key or SDK)")

        # Add Template as last resort (always available)
        template = TemplateProvider()
        self._providers.append(template)
        logger.info("Template provider configured as degraded fallback")

    @property
    def available_providers(self) -> List[str]:
        """Get list of available provider names."""
        return [p.name for p in self._providers if p.is_available]

    @property
    def primary_provider(self) -> Optional[str]:
        """Get the name of the primary (first available) provider."""
        for p in self._providers:
            if p.is_available:
                return p.name
        return None

    async def analyze(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        max_tokens: int = 4096,
        skip_providers: Optional[List[str]] = None,
    ) -> AnalysisResult:
        """
        Generate analysis using available providers with fallback.

        Args:
            prompt: The user prompt with repository data
            system_prompt: Optional system prompt for context
            max_tokens: Maximum tokens in response
            skip_providers: List of provider names to skip

        Returns:
            AnalysisResult from the first successful provider

        Raises:
            AIProviderError: If all providers fail
        """
        skip = set(skip_providers or [])
        errors: List[str] = []

        for provider in self._providers:
            if provider.name in skip:
                continue

            if not provider.is_available:
                continue

            try:
                logger.info(f"Attempting analysis with {provider.name}")
                result = await provider.analyze(
                    prompt=prompt,
                    system_prompt=system_prompt,
                    max_tokens=max_tokens,
                )
                logger.info(
                    f"Analysis successful with {provider.name}, "
                    f"tokens: {result.tokens_used or 'N/A'}"
                )
                return result

            except RateLimitError as e:
                logger.warning(f"{provider.name} rate limited: {e}")
                errors.append(f"{provider.name}: rate limited")
                # Continue to next provider

            except ServiceUnavailableError as e:
                logger.warning(f"{provider.name} unavailable: {e}")
                errors.append(f"{provider.name}: service unavailable")
                # Continue to next provider

            except AIProviderError as e:
                logger.error(f"{provider.name} failed: {e}")
                errors.append(f"{provider.name}: {str(e)}")
                # Continue to next provider

            except Exception as e:
                logger.exception(f"{provider.name} unexpected error")
                errors.append(f"{provider.name}: unexpected error - {str(e)}")
                # Continue to next provider

        # All providers failed
        raise AIProviderError(
            f"All AI providers failed. Errors: {'; '.join(errors)}"
        )

    async def health_check_all(self) -> dict[str, bool]:
        """
        Check health of all configured providers.

        Returns:
            Dict mapping provider names to health status
        """
        results = {}
        for provider in self._providers:
            try:
                results[provider.name] = await provider.health_check()
            except Exception:
                results[provider.name] = False
        return results


# Default facade instance
_facade_instance: Optional[AIFacade] = None


def get_ai_facade() -> AIFacade:
    """Get the global AI facade instance."""
    global _facade_instance
    if _facade_instance is None:
        _facade_instance = AIFacade()
    return _facade_instance


def configure_ai_facade(
    qwen_api_key: Optional[str] = None,
    qwen_model: str = "qwen-plus",
    fallback_model: str = "deepseek-v3.2",
) -> AIFacade:
    """
    Configure and return a new AI facade instance.

    This replaces the global instance.
    """
    global _facade_instance
    _facade_instance = AIFacade(
        qwen_api_key=qwen_api_key,
        qwen_model=qwen_model,
        fallback_model=fallback_model,
    )
    return _facade_instance
