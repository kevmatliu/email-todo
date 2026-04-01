from googleapiclient.discovery import build
from core import auth
from core.data import Email, Thread, TimeBucket
from managers.thread_manager import ThreadManager
from core import db
from sqlalchemy.orm import Session
from datetime import datetime, timezone
import time
import base64
from email.utils import parsedate_to_datetime

def list_primary_threads(service, max_results=30):
    results = service.users().threads().list(userId='me', q='category:primary', maxResults=max_results).execute()
    threads = results.get('threads', [])
    return threads

def _get_email_body(payload):
    html_body = ""
    plain_body = ""
    
    def extract(part):
        nonlocal html_body, plain_body
        mime_type = part.get('mimeType')
        body_data = part.get('body', {}).get('data')
        
        if mime_type == 'text/html' and body_data:
            try:
                padded = body_data + '=' * (4 - len(body_data) % 4)
                html_body = base64.urlsafe_b64decode(padded).decode('utf-8', errors='replace')
            except Exception as e:
                print(f"Decode error HTML: {e}")
        elif mime_type == 'text/plain' and body_data:
            try:
                padded = body_data + '=' * (4 - len(body_data) % 4)
                plain_body = base64.urlsafe_b64decode(padded).decode('utf-8', errors='replace')
            except Exception as e:
                print(f"Decode error Plain: {e}")
                
        if 'parts' in part:
            for subpart in part['parts']:
                extract(subpart)
                
    extract(payload)
    return html_body if html_body else plain_body

def _parse_date(date_str: str) -> datetime:
    try:
        dt = parsedate_to_datetime(date_str)
        if dt.tzinfo is not None:
             dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
        return dt
    except Exception:
        return datetime.now()

def run_sync(session: Session):
    creds = auth.authenticate()
    if not creds:
        print("Cannot sync: No credentials.")
        return

    service = build('gmail', 'v1', credentials=creds)
    gmail_threads = list_primary_threads(service)
    
    manager = ThreadManager()
    
    # Pre-populate manager with DB state so we don't lose unresponded_anchor_at etc.
    # We do a basic load of closed state and unresponded anchor
    all_db_threads = session.query(db.ThreadModel).filter(~db.ThreadModel.thread_id.like("mock-%")).all()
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
        if t.closed:
            manager.closed_threads[t.thread_id] = t
        else:
            manager.threads[t.thread_id] = t


    for g_thread in gmail_threads:
        t_id = g_thread['id']
        t_data = service.users().threads().get(userId='me', id=t_id).execute()
        
        for msg in t_data.get('messages', []):
            headers = msg['payload'].get('headers', [])
            subject = next((h['value'] for h in headers if h['name'].lower() == 'subject'), '')
            sender = next((h['value'] for h in headers if h['name'].lower() == 'from'), '')
            to = next((h['value'] for h in headers if h['name'].lower() == 'to'), '')
            date_str = next((h['value'] for h in headers if h['name'].lower() == 'date'), '')
            
            dt = _parse_date(date_str)
            
            # Simple check to see if email already exists in DB so we don't double process
            # In a real app we'd query batch, but here we can just do a basic check
            db_email_exists = session.query(db.EmailModel).filter(db.EmailModel.email_id == msg['id']).first()
            if db_email_exists:
                if not db_email_exists.body:
                    db_email_exists.body = _get_email_body(msg.get('payload', {}))
                continue

            email = Email(
                text=msg.get('snippet', ''),
                snippet=msg.get('snippet', ''),
                recipients=[to],
                sender=sender,
                timestamp=dt,
                email_id=msg['id'],
                parent_thread_id=t_id,
                read_state='UNREAD' not in msg.get('labelIds', []),
                body=_get_email_body(msg.get('payload', {}))
            )
            
            label_ids = msg.get('labelIds', [])
            is_outbound = 'SENT' in label_ids
            if is_outbound:
                manager.reply_email(email)
            else:
                manager.receive_email(email)
            
            if subject:
                if t_id in manager.threads:
                    manager.threads[t_id].subject = subject
                elif t_id in manager.closed_threads:
                    manager.closed_threads[t_id].subject = subject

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
            # We already skipped processing known emails from Gmail, but the Email objects might be there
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
