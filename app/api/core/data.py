from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
from typing import Optional

class TimeBucket(Enum):
    LESS_THAN_24H = "< 24 hr"
    ONE_TWO_DAYS = "1-2 days"
    THREE_FIVE_DAYS = "3-5 days"
    FIVE_PLUS_DAYS = "5+ days"
    CLOSED = "Closed"

@dataclass
class Email:
    text: str
    recipients: list[str]
    sender: str
    timestamp: datetime
    email_id: str = field(default="")
    parent_thread_id: str = field(default="")
    snippet: str = field(default="")
    read_state: bool = field(default=False)
    body: str = field(default="")

@dataclass
class Thread:
    thread_id: str = field(default="")
    emails: list[Email] = field(default_factory=list)
    subject: str = field(default="")
    last_action_at: Optional[datetime] = field(default=None)
    last_inbound_at: Optional[datetime] = field(default=None)
    last_outbound_at: Optional[datetime] = field(default=None)

    staleness: timedelta = field(default=timedelta(0))
    time_bucket: TimeBucket = field(default=TimeBucket.LESS_THAN_24H)
    
    closed: bool = field(default=False)
    size: int = field(default=0)
    
    unresponded_anchor_at: Optional[datetime] = field(default=None)
    followup_count: int = field(default=0)

class TodoStatus(Enum):
    TODO = "TODO"
    PRIORITY = "PRIORITY"
    DONE = "DONE"

@dataclass
class TodoEntry:
    todo_id: str
    email_id: str
    thread_id: str
    entered_at: datetime
    status: TodoStatus = field(default=TodoStatus.TODO)
    deadline: Optional[datetime] = field(default=None)
    task_name: Optional[str] = field(default=None)
    task_description: Optional[str] = field(default=None)
    sort_key_cache: Optional[float] = field(default=None)