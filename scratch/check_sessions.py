import sqlite3

def check_sessions():
    db = sqlite3.connect('data/leaps_optimizer.db')
    db.row_factory = sqlite3.Row
    sessions = db.execute('SELECT * FROM roll_sessions').fetchall()
    for s in sessions:
        print(f"Session {s['id']}: {s['name']} | Source: {s['source_ticker']} | Target: {s['target_ticker']}")

if __name__ == "__main__":
    check_sessions()
