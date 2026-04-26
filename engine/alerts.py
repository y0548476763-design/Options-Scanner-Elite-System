"""
================================================
LEAPS Roll Optimizer — Telegram Alert System
================================================
Sends Hebrew notifications via Telegram when optimal
rolling conditions are detected.
"""

import logging
import asyncio
from typing import Optional

logger = logging.getLogger(__name__)


async def _send_telegram_async(bot_token: str, chat_id: str, message: str) -> bool:
    """Send message via Telegram Bot API."""
    try:
        from telegram import Bot
        bot = Bot(token=bot_token)
        await bot.send_message(
            chat_id=chat_id,
            text=message,
            parse_mode="Markdown",
        )
        logger.info(f"Telegram alert sent to {chat_id}")
        return True
    except Exception as e:
        logger.error(f"Failed to send Telegram: {e}")
        return False


def send_telegram_alert(bot_token: str, chat_id: str, message: str) -> bool:
    """Synchronous wrapper for Telegram send."""
    if not bot_token or not chat_id:
        logger.warning("Telegram not configured (missing TOKEN or CHAT_ID)")
        return False
    try:
        return asyncio.run(_send_telegram_async(bot_token, chat_id, message))
    except RuntimeError:
        # If there's already an event loop running
        loop = asyncio.get_event_loop()
        future = asyncio.ensure_future(
            _send_telegram_async(bot_token, chat_id, message)
        )
        return loop.run_until_complete(future)


def send_alert(
    message: str,
    bot_token: str = "",
    chat_id: str = "",
    score: Optional[int] = None,
) -> dict:
    """
    Central alert dispatcher.
    Returns dict with results per channel.
    """
    results = {}
    
    # Always log
    logger.info(f"[ALERT] Score={score} | {message[:80]}...")
    results["log"] = True
    
    # Telegram
    if bot_token and chat_id:
        results["telegram"] = send_telegram_alert(bot_token, chat_id, message)
    else:
        results["telegram"] = False
        logger.info("Telegram skipped (not configured)")
    
    return results
