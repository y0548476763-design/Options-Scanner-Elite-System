import sqlite3
from datetime import date, timedelta

DB_PATH = 'data/leaps_optimizer.db'

def migrate():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    
    # Check if column exists
    c.execute("PRAGMA table_info(roll_sessions)")
    columns = [row[1] for row in c.fetchall()]
    
    if 'source_expiry' not in columns:
        print("Adding source_expiry column...")
        today = date.today()
        default_expiry = (today + timedelta(days=360)).isoformat()
        c.execute(f"ALTER TABLE roll_sessions ADD COLUMN source_expiry TEXT NOT NULL DEFAULT '{default_expiry}'")
        
        # Try to populate from source_dte if it exists
        if 'source_dte' in columns:
            print("Populating source_expiry from source_dte...")
            # SQLite doesn't have an easy way to add days to now inside update without strings
            # We'll just do it in Python
            c.execute("SELECT id, source_dte FROM roll_sessions")
            rows = c.fetchall()
            for row_id, dte in rows:
                expiry = (today + timedelta(days=dte)).isoformat()
                c.execute("UPDATE roll_sessions SET source_expiry = ? WHERE id = ?", (expiry, row_id))
    
    conn.commit()
    conn.close()
    print("Migration complete.")

if __name__ == "__main__":
    migrate()
