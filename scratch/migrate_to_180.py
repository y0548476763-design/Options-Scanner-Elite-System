import sqlite3
import os

db_path = 'data/leaps_optimizer.db'
if not os.path.exists(db_path):
    print(f"Error: {db_path} not found")
    exit(1)

conn = sqlite3.connect(db_path)
cur = conn.cursor()

try:
    # Schema check shows roll_cost_mid and total_cost_per_day
    cur.execute("SELECT id, roll_cost_mid FROM roll_samples")
    samples = cur.fetchall()
    
    updated = 0
    for sid, numerator in samples:
        new_daily_cost = numerator / 180.0
        cur.execute("""
            UPDATE roll_samples 
            SET total_cost_per_day = ?, cost_per_day = ?
            WHERE id = ?
        """, (new_daily_cost, new_daily_cost, sid))
        updated += 1
    
    conn.commit()
    print(f"Successfully migrated {updated} samples to the 180-day stabilized model (Fixed DB Schema).")
except Exception as e:
    print(f"Error during migration: {e}")
finally:
    conn.close()
