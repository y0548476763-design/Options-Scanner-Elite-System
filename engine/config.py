"""
================================================
LEAPS Roll Optimizer — Configuration
================================================
Loads settings from .env file and environment variables.
"""

import os
from dotenv import load_dotenv

load_dotenv(override=True)

# ─── TRADING PARAMETERS ────────────────────────────────────────────────────────
TICKER              = os.getenv("TICKER", "QQQ")
NUM_CONTRACTS       = int(os.getenv("NUM_CONTRACTS", "9"))
TARGET_DELTA        = float(os.getenv("TARGET_DELTA", "0.80"))
TARGET_DTE          = int(os.getenv("TARGET_DTE", "540"))
ROLL_TRIGGER_DTE    = int(os.getenv("ROLL_TRIGGER_DTE", "360"))

# ─── SAMPLING ─────────────────────────────────────────────────────────────────
SAMPLE_INTERVAL_MIN = int(os.getenv("SAMPLE_INTERVAL_MIN", "15"))
TRADING_START       = os.getenv("TRADING_START", "09:30")   # NY time
TRADING_END         = os.getenv("TRADING_END", "16:00")

# ─── ALERT THRESHOLDS ─────────────────────────────────────────────────────────
ALERT_SCORE_THRESHOLD   = int(os.getenv("ALERT_SCORE_THRESHOLD", "75"))
COST_PER_DAY_THRESHOLD  = float(os.getenv("COST_PER_DAY_THRESHOLD", "0.10"))
IV_THRESHOLD            = float(os.getenv("IV_THRESHOLD", "25.0"))

# ─── API ENDPOINTS ────────────────────────────────────────────────────────────
# Dashboard API — where the engine posts samples
DASHBOARD_API_URL   = os.getenv("DASHBOARD_API_URL", "http://localhost:3000/api/data")
DASHBOARD_API_KEY   = os.getenv("DASHBOARD_API_KEY", "")

# ─── TELEGRAM ─────────────────────────────────────────────────────────────────
TELEGRAM_BOT_TOKEN  = os.getenv("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_CHAT_ID    = os.getenv("TELEGRAM_CHAT_ID", "")

# ─── DATABASE (local SQLite mirror) ───────────────────────────────────────────
DB_PATH             = os.getenv("DB_PATH", "../data/leaps_optimizer.db")

# ─── LOGGING ──────────────────────────────────────────────────────────────────
LOG_LEVEL           = os.getenv("LOG_LEVEL", "INFO")
