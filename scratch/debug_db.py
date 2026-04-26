import sqlite3
import pandas as pd

db = sqlite3.connect('data/leaps_optimizer.db')
df = pd.read_sql_query("SELECT id, timestamp, spot_price, current_leaps_strike as old_K, new_leaps_strike as new_K, current_leaps_mid as old_mid, new_leaps_mid as new_mid, cash_debit, unused_extrinsic as gap_ext, roll_cost_mid as total_roll_cost, total_cost_per_day as cost_per_day FROM roll_samples WHERE session_id=2 ORDER BY id DESC LIMIT 20", db)
pd.set_option('display.max_columns', None)
pd.set_option('display.width', 1000)
print(df.to_string())
