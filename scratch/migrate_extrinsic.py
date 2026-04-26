import sqlite3

def recalculate_history():
    db = sqlite3.connect('scratch/cloud_db.db')
    db.row_factory = sqlite3.Row
    rows = db.execute("SELECT id, spot_price, target_spot_price, current_leaps_strike, new_leaps_strike, current_leaps_mid, new_leaps_mid, current_leaps_dte, current_leaps_theta FROM roll_samples").fetchall()
    
    updates = []
    for raw in rows:
        spot = raw["target_spot_price"]
        current_dte = raw["current_leaps_dte"]
        current_mid = raw["current_leaps_mid"]
        new_mid = raw["new_leaps_mid"]
        current_theta = abs(raw["current_leaps_theta"])
        
        cash_debit = new_mid - current_mid
        
        current_intrinsic = max(0, spot - raw["current_leaps_strike"])
        new_intrinsic = max(0, spot - raw["new_leaps_strike"])
        
        current_extrinsic = max(0, current_mid - current_intrinsic)
        new_extrinsic = max(0, new_mid - new_intrinsic)
        
        extrinsic_debit = new_extrinsic - current_extrinsic
        
        days_to_360 = max(0, current_dte - 360)
        old_gap_extrinsic = days_to_360 * current_theta
        
        numerator = extrinsic_debit + old_gap_extrinsic
        denominator = 180 
        
        stabilized_daily_cost = numerator / denominator
        relative_cost_pct = (stabilized_daily_cost / current_mid) * 100 if current_mid > 0 else 0
        roll_cost_pct = (numerator / current_mid) * 100 if current_mid > 0 else 0
        
        updates.append((
            cash_debit, old_gap_extrinsic, extrinsic_debit, numerator, 
            round(numerator, 3), round(stabilized_daily_cost, 5), 
            round(numerator, 3), round(stabilized_daily_cost, 5),
            round(relative_cost_pct, 4), round(roll_cost_pct, 3),
            raw["id"]
        ))
        
    cur = db.cursor()
    cur.executemany('''
        UPDATE roll_samples SET 
            cash_debit = ?, 
            unused_extrinsic = ?,
            extrinsic_debit = ?,
            economic_true_cost = ?,
            roll_cost_mid = ?,
            cost_per_day = ?,
            total_roll_cost = ?,
            total_cost_per_day = ?,
            relative_cost_pct = ?,
            roll_cost_pct_of_position = ?
        WHERE id = ?
    ''', updates)
    db.commit()
    print(f"Updated {cur.rowcount} historical samples with Extrinsic-Debit logic.")

if __name__ == "__main__":
    recalculate_history()
