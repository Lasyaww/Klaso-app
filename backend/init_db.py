import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.database.connection import engine, Base, ensure_sqlite_migrations
# Import all models so metadata knows about them
import app.database.models

print("Running safe SQLite migrations and creating tables...")
ensure_sqlite_migrations(engine)
Base.metadata.create_all(bind=engine)
print("Done.")
