import sqlite3
import os

db_path = 'data/leaps_optimizer.db'
if not os.path.exists(db_path):
    print(f"Error: {db_path} not found")
    exit(1)

conn = sqlite3.connect(db_path)
cur = conn.cursor()

try:
    cur.execute("UPDATE roll_sessions SET name='Meta LEAPS Roll' WHERE id=1")
    cur.execute("UPDATE roll_sessions SET name='Google LEAPS Roll' WHERE id=2")
    conn.commit()
    print("Successfully restored session names.")
except Exception as e:
    print(f"Error updating DB: {e}")
finally:
    conn.close()
