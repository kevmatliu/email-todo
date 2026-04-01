import json
import os
from datetime import datetime
from pydantic import BaseModel
from sqlalchemy.orm import Session
from core.data import Email, Thread, TimeBucket
from managers.thread_manager import ThreadManager
from core import db
import uuid

DEV_MODE_ENABLED = False

MOCK_EMAILS_FILE = "utils/mock_emails.json"
MOCK_REPLIES_FILE = "data/mock_user_replies.json"
INTERACTION_LOGS_FILE = "../../interaction_logs/interaction_logs.jsonl"

def set_dev_mode(enabled: bool):
    global DEV_MODE_ENABLED
    DEV_MODE_ENABLED = enabled

def is_dev_mode():
    global DEV_MODE_ENABLED
    return DEV_MODE_ENABLED

def reset_mock_data(session: Session):
    # clear db emails, threads, and todos
    session.query(db.EmailModel).delete()
    session.query(db.ThreadModel).delete()
    session.query(db.DBTodoEntry).delete()
    session.commit()
    
    # clear files
    with open(MOCK_REPLIES_FILE, "w") as f:
        json.dump([], f)
    with open(INTERACTION_LOGS_FILE, "w") as f:
        f.write("")
        
    # ingest mock emails
    run_mock_sync(session)

def clear_interaction_logs():
    with open(INTERACTION_LOGS_FILE, "w") as f:
        f.write("")

def log_interaction(event_name: str, timestamp: str, details: dict = None):
    log_entry = {
        "event": event_name,
        "timestamp": timestamp,
        "details": details or {}
    }
    with open(INTERACTION_LOGS_FILE, "a") as f:
        f.write(json.dumps(log_entry) + "\n")

def run_mock_sync(session: Session):
    if not os.path.exists(MOCK_EMAILS_FILE):
        return

    try:
        with open(MOCK_EMAILS_FILE, "r") as f:
            mock_threads = json.load(f)
    except Exception as e:
        print(f"Error reading mock emails: {e}")
        return

    manager = ThreadManager()
    
    # Pre-populate manager with DB state
    all_db_threads = session.query(db.ThreadModel).filter(db.ThreadModel.thread_id.like("mock-%")).all()
    for db_t in all_db_threads:
        t = Thread(
            thread_id=db_t.thread_id,
            subject=db_t.subject,
            last_action_at=db_t.last_action_at,
            last_inbound_at=db_t.last_inbound_at,
            last_outbound_at=db_t.last_outbound_at,
            closed=db_t.closed,
            unresponded_anchor_at=db_t.unresponded_anchor_at,
            followup_count=db_t.followup_count
        )
        t.time_bucket = TimeBucket(db_t.time_bucket)
        t.size = db_t.size
        # Get emails to populate the Thread
        db_emails = session.query(db.EmailModel).filter(db.EmailModel.parent_thread_id == t.thread_id).all()
        for dbe in db_emails:
            t.emails.append(Email(
                text=dbe.snippet,
                recipients=dbe.recipients.split(",") if dbe.recipients else [],
                sender=dbe.sender,
                timestamp=dbe.timestamp,
                email_id=dbe.email_id,
                parent_thread_id=dbe.parent_thread_id,
                snippet=dbe.snippet,
                read_state=dbe.read_state,
                body=dbe.body
            ))

        if t.closed:
            manager.closed_threads[t.thread_id] = t
        else:
            manager.threads[t.thread_id] = t

    # Ingest mock thread data
    for m_thread in mock_threads:
        t_id = m_thread.get("thread_id")
        subject = m_thread.get("subject", "")
        for msg in m_thread.get("messages", []):
            msg_id = msg.get("id")
            db_email_exists = session.query(db.EmailModel).filter(db.EmailModel.email_id == msg_id).first()
            if db_email_exists:
                continue

            dt = datetime.fromisoformat(msg["timestamp"].replace("Z", "+00:00")).replace(tzinfo=None)

            email = Email(
                text=msg.get("snippet", ""),
                snippet=msg.get("snippet", ""),
                recipients=msg.get("recipients", []),
                sender=msg.get("sender", ""),
                timestamp=dt,
                email_id=msg_id,
                parent_thread_id=t_id,
                read_state=msg.get("read_state", False),
                body=msg.get("body", "")
            )

            is_outbound = msg.get("is_outbound", False)
            if is_outbound:
                manager.reply_email(email)
            else:
                manager.receive_email(email)

            if subject:
                if t_id in manager.threads:
                    manager.threads[t_id].subject = subject
                elif t_id in manager.closed_threads:
                    manager.closed_threads[t_id].subject = subject

    # Also grab mock replies as outbound emails
    try:
        if os.path.exists(MOCK_REPLIES_FILE):
            with open(MOCK_REPLIES_FILE, "r") as f:
                replies = json.load(f)
                for rep in replies:
                    msg_id = rep["id"]
                    db_email_exists = session.query(db.EmailModel).filter(db.EmailModel.email_id == msg_id).first()
                    if db_email_exists:
                        continue
                    
                    dt = datetime.fromisoformat(rep["timestamp"].replace("Z", "+00:00")).replace(tzinfo=None)
                    
                    email = Email(
                        text=rep.get("snippet", ""),
                        snippet=rep.get("snippet", ""),
                        recipients=[rep.get("to", "")],
                        sender="me",
                        timestamp=dt,
                        email_id=msg_id,
                        parent_thread_id=rep["thread_id"],
                        read_state=True,
                        body=rep.get("body", "")
                    )
                    manager.reply_email(email)
    except Exception as e:
        print(f"Error reading mock replies: {e}")

    # Persist manager state to DB
    for t_id, thread in list(manager.threads.items()) + list(manager.closed_threads.items()):
        db_thread = session.query(db.ThreadModel).filter(db.ThreadModel.thread_id == t_id).first()
        if not db_thread:
            db_thread = db.ThreadModel(thread_id=t_id)
            session.add(db_thread)
        
        db_thread.subject = thread.subject
        db_thread.last_action_at = thread.last_action_at
        db_thread.last_inbound_at = thread.last_inbound_at
        db_thread.last_outbound_at = thread.last_outbound_at
        db_thread.staleness_seconds = thread.staleness.total_seconds()
        db_thread.time_bucket = thread.time_bucket.value
        db_thread.closed = thread.closed
        db_thread.size = thread.size
        db_thread.unresponded_anchor_at = thread.unresponded_anchor_at
        db_thread.followup_count = thread.followup_count
        
        for em in thread.emails:
            db_email = session.query(db.EmailModel).filter(db.EmailModel.email_id == em.email_id).first()
            if not db_email:
                db_email = db.EmailModel(
                    email_id=em.email_id,
                    parent_thread_id=t_id,
                    sender=em.sender,
                    recipients=",".join(em.recipients) if em.recipients else "",
                    timestamp=em.timestamp,
                    snippet=em.snippet,
                    body=em.body,
                    read_state=em.read_state
                )
                session.add(db_email)
                
    session.commit()

def save_mock_reply(thread_id: str, to: str, subject: str, message: str):
    replies = []
    if os.path.exists(MOCK_REPLIES_FILE):
        try:
            with open(MOCK_REPLIES_FILE, "r") as f:
                replies = json.load(f)
        except:
            replies = []
            
    reply_id = "mock-reply-" + str(uuid.uuid4())
    
    replies.append({
        "id": reply_id,
        "thread_id": thread_id,
        "to": to,
        "subject": subject,
        "snippet": message[:100],
        "body": message,
        "timestamp": datetime.now().isoformat()
    })
    
    with open(MOCK_REPLIES_FILE, "w") as f:
        json.dump(replies, f, indent=2)

def save_mock_forward(thread_id: str, to: str, subject: str, message: str):
    save_mock_reply(thread_id, to, subject, message)
