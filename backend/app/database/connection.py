from sqlalchemy import create_engine, event
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os
from dotenv import load_dotenv

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(os.path.join(BACKEND_DIR, ".env"))
load_dotenv()

DEFAULT_DB_PATH = os.path.join(BACKEND_DIR, "klaso.db").replace("\\", "/")
DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL or DATABASE_URL == "sqlite:///./klaso.db":
    DATABASE_URL = f"sqlite:///{DEFAULT_DB_PATH}"

connect_args = {}
engine_kwargs = {}
if DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False, "timeout": 15}
    engine_kwargs = {"pool_size": 50, "max_overflow": 50, "pool_pre_ping": True}

engine = create_engine(DATABASE_URL, connect_args=connect_args, **engine_kwargs)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _configure_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA synchronous=NORMAL;")
        cursor.execute("PRAGMA busy_timeout=5000;")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def ensure_sqlite_migrations(target_engine=None):
    """Safely add missing columns on existing SQLite tables and create any new tables."""
    eng = target_engine or engine
    if not str(eng.url).startswith("sqlite"):
        return
    with eng.begin() as conn:
        tables = {row[0] for row in conn.exec_driver_sql("SELECT name FROM sqlite_master WHERE type='table'")}
        if "class_sessions" in tables:
            cols = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(class_sessions)")}
            if "slot" not in cols:
                conn.exec_driver_sql("ALTER TABLE class_sessions ADD COLUMN slot VARCHAR")
        if "notes" in tables:
            cols = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(notes)")}
            if "link_url" not in cols:
                conn.exec_driver_sql("ALTER TABLE notes ADD COLUMN link_url VARCHAR")
        if "users" in tables:
            cols = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(users)")}
            if "must_change_password" not in cols:
                conn.exec_driver_sql("ALTER TABLE users ADD COLUMN must_change_password BOOLEAN DEFAULT 0")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
