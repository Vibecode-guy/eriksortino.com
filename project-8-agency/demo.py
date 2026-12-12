"""Synthetic reference implementation; not an export of the private runtime."""
import sqlite3

def route(complexity, available_gb):
    if complexity not in ("quick", "complex", "reasoning"):
        raise ValueError("Unknown complexity")
    # Illustrative thresholds, not measured runtime requirements.
    choices = {"quick": ("Gemma E4B", 6), "complex": ("Gemma 12B", 10), "reasoning": ("Bonsai 27B", 11)}
    model, threshold = choices[complexity]
    return model if available_gb >= threshold else "deferred"

def record(conn, task, model, approved=False):
    conn.execute("CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, task TEXT, model TEXT, approved INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP)")
    conn.execute("INSERT INTO events(task, model, approved) VALUES (?, ?, ?)", (task, model, int(approved)))
    conn.commit()

def may_execute_external(approved):
    return approved is True

if __name__ == "__main__":
    with sqlite3.connect(":memory:") as db:
        record(db, "Synthetic research task", route("quick", 8))
        print(db.execute("SELECT model, COUNT(*) FROM events GROUP BY model").fetchall())
