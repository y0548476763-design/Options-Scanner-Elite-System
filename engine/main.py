"""
================================================
LEAPS Roll Optimizer — Main Engine Orchestrator
================================================
"""

import logging
import sys
import time
from datetime import datetime
from zoneinfo import ZoneInfo

import requests
import schedule

from engine import config
from engine.ingestion  import fetch_session_data
from engine.calculator import calculate_roll_sample, should_alert, format_alert_message
from engine.alerts     import send_alert

logging.basicConfig(
    level=getattr(logging, config.LOG_LEVEL, logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("main")

def is_market_open() -> bool:
    ny_tz = ZoneInfo("America/New_York")
    now_ny = datetime.now(ny_tz)
    if now_ny.weekday() >= 5: return False
    
    start_h, start_m = map(int, config.TRADING_START.split(":"))
    end_h,   end_m   = map(int, config.TRADING_END.split(":"))
    now_min = now_ny.hour * 60 + now_ny.minute
    return (start_h * 60 + start_m) <= now_min < (end_h * 60 + end_m)

def run_sample_cycle() -> None:
    logger.info("=" * 60)
    logger.info("Starting global sample cycle")
    
    if not is_market_open():
        logger.info("Market is closed — skipping sample")
        return
        
    # 1. Fetch active sessions
    try:
        sessions_url = config.DASHBOARD_API_URL.replace("/data", "/sessions")
        resp = requests.get(sessions_url, timeout=10)
        resp.raise_for_status()
        sessions = [s for s in resp.json().get("sessions", []) if s.get("isActive")]
    except Exception as e:
        logger.error(f"Failed to fetch sessions from dashboard API: {e}")
        return

    if not sessions:
        logger.info("No active sessions to process.")
        return

    # 2. Process each session
    for session in sessions:
        logger.info(f"--- Processing Session: {session['name']} ---")
        try:
            raw = fetch_session_data(session)
            if not raw:
                logger.warning(f"No ingestion data for {session['name']}")
                continue
                
            sample = calculate_roll_sample(raw)
            
            # Post sample to dashboard
            post_resp = requests.post(
                config.DASHBOARD_API_URL,
                json=sample,
                headers={"Content-Type": "application/json", "X-API-Key": config.DASHBOARD_API_KEY},
                timeout=15,
            )
            if not post_resp.ok:
                logger.error(f"Post failed: {post_resp.status_code} - {post_resp.text}")
                continue
            
            result = post_resp.json()
            score = result.get("optimizationScore", 50)
            logger.info(f"Sample saved | Score={score}")
            
            # Check alert
            signal_resp = requests.get(
                config.DASHBOARD_API_URL,
                params={"sessionId": session["id"], "days": 7},
                timeout=10,
            )
            if signal_resp.ok:
                dashboard_data = signal_resp.json()
                signal = dashboard_data.get("signal", {})
                score  = signal.get("score", score)
                avg_cost = dashboard_data.get("statistics", {}).get("avgCostPerDay7d", 0)
                
                if should_alert(sample, avg_cost, score, config.ALERT_SCORE_THRESHOLD):
                    message = format_alert_message(sample, signal, session["name"])
                    send_alert(
                        message=message,
                        bot_token=config.TELEGRAM_BOT_TOKEN,
                        chat_id=config.TELEGRAM_CHAT_ID,
                        score=score,
                    )
            
        except Exception as e:
            logger.error(f"Error processing session {session['name']}: {e}")

    logger.info("=" * 60)

def run_once() -> None:
    logger.info("Running in one-shot mode")
    run_sample_cycle()

def run_scheduled() -> None:
    interval = config.SAMPLE_INTERVAL_MIN
    logger.info(f"Starting scheduled mode — sampling every {interval} minutes")
    run_sample_cycle()
    schedule.every(interval).minutes.do(run_sample_cycle)
    while True:
        schedule.run_pending()
        time.sleep(5)

if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "scheduled"
    if mode == "once": run_once()
    else: run_scheduled()
