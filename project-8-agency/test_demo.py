import unittest
import sqlite3
from demo import route, record, may_execute_external

class DemoTests(unittest.TestCase):
    def test_memory_gate(self):
        self.assertEqual(route("reasoning", 2), "deferred")
    def test_routing(self):
        self.assertEqual(route("quick", 8), "Gemma E4B")
    def test_approval(self):
        self.assertFalse(may_execute_external(False))
        self.assertTrue(may_execute_external(True))
    def test_sql(self):
        with sqlite3.connect(":memory:") as db:
            record(db, "Synthetic task", "deferred")
            self.assertEqual(db.execute("SELECT COUNT(*) FROM events").fetchone()[0], 1)

if __name__ == "__main__":
    unittest.main()
