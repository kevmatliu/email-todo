import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import desc

from core import db
from core.db import ThreadModel, EmailModel, DBTodoEntry
from core.data import TimeBucket, TodoStatus
from managers.thread_manager import compute_size

# Import gmail sync if we need it
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timedelta
from services import gmail_sync
from services import gmail_send
import mock_mode

@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    yield

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/threads")
def get_threads(bucket: str = None, session: Session = Depends(db.get_db)):
    query = session.query(ThreadModel)
    if mock_mode.is_dev_mode():
        query = query.filter(ThreadModel.thread_id.like("mock-%"))
    else:
        query = query.filter(~ThreadModel.thread_id.like("mock-%"))
        
    if bucket:
        query = query.filter(ThreadModel.time_bucket == bucket)
    
    threads = query.order_by(desc(ThreadModel.last_action_at)).all()
    
    results = []
    for t in threads:
        latest = session.query(EmailModel).filter(EmailModel.parent_thread_id == t.thread_id).order_by(desc(EmailModel.timestamp)).first()
        results.append({
            "thread_id": t.thread_id,
            "subject": t.subject,
            "last_action_at": t.last_action_at,
            "last_inbound_at": t.last_inbound_at,
            "last_outbound_at": t.last_outbound_at,
            "staleness_seconds": t.staleness_seconds,
            "time_bucket": t.time_bucket,
            "closed": t.closed,
            "size": t.size,
            "unresponded_anchor_at": t.unresponded_anchor_at,
            "followup_count": t.followup_count,
            "latest_sender": latest.sender if latest else "",
            "latest_snippet": latest.snippet if latest else "",
            "latest_timestamp": latest.timestamp if latest else None
        })
    return results

@app.get("/threads/{thread_id}")
def get_thread(thread_id: str, session: Session = Depends(db.get_db)):
    thread = session.query(ThreadModel).filter(ThreadModel.thread_id == thread_id).first()
    emails = session.query(EmailModel).filter(EmailModel.parent_thread_id == thread_id).order_by(EmailModel.timestamp.asc()).all()
    return {"thread": thread, "emails": emails}

@app.post("/threads/{thread_id}/close")
def close_thread(thread_id: str, session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction("CLOSE_THREAD", datetime.now().isoformat(), {"thread_id": thread_id})
    thread = session.query(ThreadModel).filter(ThreadModel.thread_id == thread_id).first()
    if thread:
        thread.closed = True
        thread.time_bucket = TimeBucket.CLOSED.value
        thread.size = compute_size(TimeBucket.CLOSED, thread.followup_count)
        
        # Sync rule: Closing thread removes from both views (mark todo DONE)
        todos = session.query(DBTodoEntry).filter(DBTodoEntry.thread_id == thread_id).all()
        for t in todos:
            t.status = TodoStatus.DONE.value
            
        session.commit()
    return {"success": True}

@app.post("/threads/{thread_id}/reopen")
def reopen_thread(thread_id: str, session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction("REOPEN_THREAD", datetime.now().isoformat(), {"thread_id": thread_id})
    thread = session.query(ThreadModel).filter(ThreadModel.thread_id == thread_id).first()
    if thread:
        thread.closed = False
        
        # Intelligent bucket recalculation
        anchor = thread.unresponded_anchor_at or thread.last_inbound_at or datetime.now()
        staleness = datetime.now() - anchor
        
        # Precise thresholds from thread_manager.py
        if staleness < timedelta(hours=24):
            new_bucket = TimeBucket.LESS_THAN_24H
        elif staleness < timedelta(days=3):
            new_bucket = TimeBucket.ONE_TWO_DAYS
        elif staleness < timedelta(days=6):
            new_bucket = TimeBucket.THREE_FIVE_DAYS
        else:
            new_bucket = TimeBucket.FIVE_PLUS_DAYS
            
        thread.time_bucket = new_bucket.value
        thread.size = compute_size(new_bucket, thread.followup_count)
        
        # Sync: Reopen associated todos
        todos = session.query(DBTodoEntry).filter(DBTodoEntry.thread_id == thread_id).all()
        for t in todos:
            if t.status == TodoStatus.DONE.value:
                t.status = TodoStatus.TODO.value
                
        session.commit()
    return {"success": True}

class ThreadMoveRequest(BaseModel):
    bucket: str

@app.post("/threads/{thread_id}/bucket")
def move_thread_bucket(thread_id: str, req: ThreadMoveRequest, session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction("MOVE_THREAD", datetime.now().isoformat(), {
            "thread_id": thread_id,
            "new_bucket": req.bucket
        })
    thread = session.query(ThreadModel).filter(ThreadModel.thread_id == thread_id).first()
    if thread:
        thread.time_bucket = req.bucket
        # Map back to TimeBucket enum to get base size
        for b in TimeBucket:
            if b.value == req.bucket:
                thread.size = compute_size(b, thread.followup_count)
                break
        session.commit()
    return {"success": True}

@app.post("/sync")
def sync_emails(background_tasks: BackgroundTasks, session: Session = Depends(db.get_db)):
    # Running synchronously for now to keep things simple to debug, but can be bg task
    if mock_mode.is_dev_mode():
        mock_mode.run_mock_sync(session)
    else:
        gmail_sync.run_sync(session)
    return {"status": "Sync complete"}

class EmailSendRequest(BaseModel):
    to: str
    message: str

@app.post("/threads/{thread_id}/reply")
def reply_thread(thread_id: str, req: EmailSendRequest, session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction("REPLY_THREAD", datetime.now().isoformat(), {"thread_id": thread_id, "to": req.to})
    thread = session.query(ThreadModel).filter(ThreadModel.thread_id == thread_id).first()
    if not thread:
        return {"error": "Thread not found"}
        
    if mock_mode.is_dev_mode():
        mock_mode.save_mock_reply(
            thread_id=thread_id,
            to=req.to,
            subject=thread.subject,
            message=req.message
        )
        mock_mode.run_mock_sync(session)
    else:
        gmail_send.send_reply(
            thread_id=thread_id,
            to=req.to,
            subject=thread.subject,
            message_body=req.message
        )
        # Sync again immediately to pull our sent message into the UI state
        gmail_sync.run_sync(session)
        
    return {"success": True}

@app.post("/threads/{thread_id}/forward")
def forward_thread(thread_id: str, req: EmailSendRequest, session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction("FORWARD_THREAD", datetime.now().isoformat(), {"thread_id": thread_id, "to": req.to})
    thread = session.query(ThreadModel).filter(ThreadModel.thread_id == thread_id).first()
    if not thread:
        return {"error": "Thread not found"}
        
    if mock_mode.is_dev_mode():
        mock_mode.save_mock_forward(
            thread_id=thread_id,
            to=req.to,
            subject=thread.subject,
            message=req.message
        )
        mock_mode.run_mock_sync(session)
    else:
        gmail_send.send_forward(
            thread_id=thread_id,
            to=req.to,
            subject=thread.subject,
            message_body=req.message
        )
        # Sync again to update DB
        gmail_sync.run_sync(session)
    return {"success": True}

class DevModeToggleRequest(BaseModel):
    enabled: bool

@app.post("/dev_mode/toggle")
def toggle_dev_mode(req: DevModeToggleRequest, session: Session = Depends(db.get_db)):
    mock_mode.set_dev_mode(req.enabled)
    if req.enabled:
        mock_mode.run_mock_sync(session)
    return {"success": True, "dev_mode": mock_mode.is_dev_mode()}

@app.post("/dev_mode/reset")
def reset_dev_mode(session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.reset_mock_data(session)
    return {"success": True}

class LogRequest(BaseModel):
    event_name: str
    timestamp: str
    details: Optional[dict] = None

@app.post("/log")
def log_interaction_endpoint(req: LogRequest):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction(req.event_name, req.timestamp, req.details)
    return {"success": True}

@app.post("/log/start")
def log_start_session(session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.clear_interaction_logs()
        mock_mode.log_interaction("SESSION_START", datetime.now().isoformat())
    return {"message": "Session started successfully. Ready for evaluation."}

class TodoSetDeadlineRequest(BaseModel):
    deadline: Optional[datetime]

class TodoSetStatusRequest(BaseModel):
    status: str

@app.get("/todos")
def get_todos(sort_by: str = "position", direction: str = "asc", session: Session = Depends(db.get_db)):
    query = session.query(DBTodoEntry)
    if mock_mode.is_dev_mode():
        query = query.filter(DBTodoEntry.thread_id.like("mock-%"))
    else:
        query = query.filter(~DBTodoEntry.thread_id.like("mock-%"))
        
    query = query.filter(DBTodoEntry.status != TodoStatus.DONE.value)

    if sort_by == "deadline":
        if direction == "asc":
            query = query.order_by(DBTodoEntry.deadline.asc().nullslast())
        else:
            query = query.order_by(DBTodoEntry.deadline.desc().nullslast())
    elif sort_by == "points":
        if direction == "asc":
            query = query.order_by(DBTodoEntry.points.asc())
        else:
            query = query.order_by(DBTodoEntry.points.desc())
    else: # Default is position
        if direction == "asc":
            query = query.order_by(DBTodoEntry.position.asc())
        else:
            query = query.order_by(DBTodoEntry.position.desc())
            
    todos = query.all()
    results = []
    for t in todos:
        email = session.query(EmailModel).filter(EmailModel.email_id == t.email_id).first()
        results.append({
            "todo": t,
            "email": email
        })
    return results

class TodoAddRequest(BaseModel):
    email_id: str
    status: str = TodoStatus.TODO.value
    task_name: Optional[str] = None
    task_description: Optional[str] = None
    deadline: Optional[datetime] = None
    points: int = 0

class TodoUpdateRequest(BaseModel):
    task_name: str
    task_description: Optional[str] = None
    deadline: Optional[datetime] = None
    points: int = 0
    status: Optional[str] = None

class TodoPositionRequest(BaseModel):
    position: float

@app.post("/todos/add")
def add_to_todo(req: TodoAddRequest, session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction("ADD_TODO", datetime.now().isoformat(), {"email_id": req.email_id, "status": req.status})
    email = session.query(EmailModel).filter(EmailModel.email_id == req.email_id).first()
    if not email:
        return {"error": "Email not found"}
        
    todo = session.query(DBTodoEntry).filter(DBTodoEntry.email_id == req.email_id).first()
    if todo:
        if todo.status == TodoStatus.DONE.value:
            todo.status = req.status
            todo.task_name = req.task_name
            todo.task_description = req.task_description
            todo.deadline = req.deadline
            todo.points = req.points
            todo.entered_at = datetime.now()
            session.commit()
            return {"success": True, "todo_id": todo.todo_id}
        return {"error": "Already in todo"}
        
    import uuid
    from sqlalchemy import func
    max_pos = session.query(func.max(DBTodoEntry.position)).scalar() or 0.0

    new_todo = DBTodoEntry(
        todo_id=str(uuid.uuid4()),
        email_id=req.email_id,
        thread_id=email.parent_thread_id,
        entered_at=datetime.now(),
        status=req.status,
        task_name=req.task_name,
        task_description=req.task_description,
        deadline=req.deadline,
        points=req.points,
        position=max_pos + 1.0
    )
    session.add(new_todo)
    session.commit()
    return {"success": True, "todo_id": new_todo.todo_id}

@app.post("/todos/{todo_id}/remove")
def remove_todo(todo_id: str, session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction("REMOVE_TODO", datetime.now().isoformat(), {"todo_id": todo_id})
    todo = session.query(DBTodoEntry).filter(DBTodoEntry.todo_id == todo_id).first()
    if todo:
        session.delete(todo)
        session.commit()
    return {"success": True}

@app.post("/todos/{todo_id}/deadline")
def set_deadline(todo_id: str, req: TodoSetDeadlineRequest, session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction("SET_TODO_DEADLINE", datetime.now().isoformat(), {
            "todo_id": todo_id, 
            "deadline": req.deadline.isoformat() if req.deadline else None
        })
    todo = session.query(DBTodoEntry).filter(DBTodoEntry.todo_id == todo_id).first()
    if todo:
        if req.deadline and req.deadline < datetime.now():
            return {"error": "Deadline cannot be in the past"}
        todo.deadline = req.deadline
        session.commit()
    return {"success": True}

@app.post("/todos/{todo_id}/status")
def set_status(todo_id: str, req: TodoSetStatusRequest, session: Session = Depends(db.get_db)):
    if mock_mode.is_dev_mode():
        mock_mode.log_interaction("SET_TODO_STATUS", datetime.now().isoformat(), {
            "todo_id": todo_id,
            "status": req.status
        })
    todo = session.query(DBTodoEntry).filter(DBTodoEntry.todo_id == todo_id).first()
    if todo:
        todo.status = req.status
        # When moving to a new column, put it at the bottom
        from sqlalchemy import func
        max_pos = session.query(func.max(DBTodoEntry.position)).filter(DBTodoEntry.status == req.status).scalar() or 0.0
        todo.position = max_pos + 1.0
        
        if req.status == TodoStatus.DONE.value:
            thread = session.query(ThreadModel).filter(ThreadModel.thread_id == todo.thread_id).first()
            if thread:
                thread.closed = True
                thread.time_bucket = TimeBucket.CLOSED.value
                thread.size = compute_size(TimeBucket.CLOSED, thread.followup_count)
                if mock_mode.is_dev_mode():
                    mock_mode.log_interaction("CLOSE_THREAD", datetime.now().isoformat(), {"thread_id": thread.thread_id})
        session.commit()
    return {"success": True}

@app.post("/todos/{todo_id}/update")
def update_todo(todo_id: str, req: TodoUpdateRequest, session: Session = Depends(db.get_db)):
    todo = session.query(DBTodoEntry).filter(DBTodoEntry.todo_id == todo_id).first()
    if todo:
        todo.task_name = req.task_name
        todo.task_description = req.task_description
        todo.deadline = req.deadline
        todo.points = req.points
        if req.status:
            todo.status = req.status
        session.commit()
    return {"success": True}

@app.post("/todos/{todo_id}/position")
def update_todo_position(todo_id: str, req: TodoPositionRequest, session: Session = Depends(db.get_db)):
    todo = session.query(DBTodoEntry).filter(DBTodoEntry.todo_id == todo_id).first()
    if todo:
        todo.position = req.position
        session.commit()
    return {"success": True}

@app.post("/reset")
def reset_database(session: Session = Depends(db.get_db)):
    # Clear all todo entries
    session.query(DBTodoEntry).delete()
    
    # Reopen all threads and reset their buckets to visible states
    threads = session.query(ThreadModel).all()
    for t in threads:
        t.closed = False
        # If a thread was closed, its bucket was 'Closed'. We should reset it.
        # Since uvicorn is running, we can just reset to a default or re-calc.
        # Let's just set them to '< 24 hr' as a simple reset strategy for now
        # or leave them if they weren't closed.
        if t.time_bucket == TimeBucket.CLOSED.value:
            t.time_bucket = TimeBucket.LESS_THAN_24H.value
            t.size = compute_size(TimeBucket.LESS_THAN_24H, t.followup_count)
            
    session.commit()
    return {"success": True}
