import os
from sqlalchemy import create_engine, Column, Integer, String, Boolean, DateTime, Float
from sqlalchemy.orm import declarative_base, sessionmaker

Base = declarative_base()

class ThreadModel(Base):
    __tablename__ = 'threads'
    thread_id = Column(String, primary_key=True, index=True)
    subject = Column(String)
    last_action_at = Column(DateTime, nullable=True)
    last_inbound_at = Column(DateTime, nullable=True)
    last_outbound_at = Column(DateTime, nullable=True)
    staleness_seconds = Column(Float, default=0)
    time_bucket = Column(String)
    closed = Column(Boolean, default=False)
    size = Column(Integer, default=0)
    unresponded_anchor_at = Column(DateTime, nullable=True)
    followup_count = Column(Integer, default=0)

class EmailModel(Base):
    __tablename__ = 'emails'
    email_id = Column(String, primary_key=True, index=True)
    parent_thread_id = Column(String, index=True)
    sender = Column(String)
    recipients = Column(String)
    timestamp = Column(DateTime)
    snippet = Column(String)
    body = Column(String)
    read_state = Column(Boolean, default=False)

class DBTodoEntry(Base):
    __tablename__ = 'todo_entries'
    todo_id = Column(String, primary_key=True, index=True)
    email_id = Column(String, index=True)
    thread_id = Column(String, index=True)
    entered_at = Column(DateTime)
    status = Column(String, default="TODO")
    deadline = Column(DateTime, nullable=True)
    task_name = Column(String, nullable=True)
    task_description = Column(String, nullable=True)
    sort_key_cache = Column(Float, nullable=True)
    points = Column(Integer, default=0)
    position = Column(Float, nullable=True)

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'kanban.db')
engine = create_engine(
    f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def init_db():
    Base.metadata.create_all(bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
