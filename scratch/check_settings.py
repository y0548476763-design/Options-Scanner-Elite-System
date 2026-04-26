import sqlite3
import os

db_path = 'data/leaps_optimizer.db'
conn = sqlite3.connect(db_path)
cur = conn.cursor()

cur.execute("SELECT key, value FROM settings WHERE key IN ('telegramBotToken', 'telegramChatId')")
for key, value in cur.fetchall():
    print(f"{key}: '{value}' (length: {len(value)})")

conn.close()
