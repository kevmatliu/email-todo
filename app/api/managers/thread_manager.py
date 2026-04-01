import time
from datetime import datetime, timedelta
from core.data import Email, Thread, TimeBucket

def compute_bucket(staleness: timedelta, closed: bool) -> TimeBucket:
    if closed:
        return TimeBucket.CLOSED
    if staleness < timedelta(hours=24):
        return TimeBucket.LESS_THAN_24H
    elif staleness < timedelta(days=3):
        return TimeBucket.ONE_TWO_DAYS
    elif staleness < timedelta(days=6):
        return TimeBucket.THREE_FIVE_DAYS
    else:
        return TimeBucket.FIVE_PLUS_DAYS

def compute_size(bucket: TimeBucket, followup_count: int) -> int:
    base_size = {
        TimeBucket.CLOSED: 40,
        TimeBucket.LESS_THAN_24H: 60,
        TimeBucket.ONE_TWO_DAYS: 80,
        TimeBucket.THREE_FIVE_DAYS: 100,
        TimeBucket.FIVE_PLUS_DAYS: 120,
    }
    return base_size[bucket] + (followup_count * 5)

class ThreadManager:
    def __init__(self):
        self.threads = {}
        self.closed_threads = {}

    def close(self, thread_id: str):
        if thread_id in self.threads:
            thread = self.threads.pop(thread_id)
            thread.closed = True
            thread.time_bucket = TimeBucket.CLOSED
            thread.size = compute_size(thread.time_bucket, thread.followup_count)
            self.closed_threads[thread_id] = thread

    def open(self, thread_id: str):
        if thread_id in self.closed_threads:
            thread = self.closed_threads.pop(thread_id)
            thread.closed = False
            self.threads[thread_id] = thread
            self.update_thread_state_and_bucket(thread)

    def get_thread(self, thread_id: str) -> tuple[Thread, bool]:
        if thread_id in self.threads:
            return self.threads[thread_id], False
        elif thread_id in self.closed_threads:
            return self.closed_threads[thread_id], True
        else:
            raise ValueError(f"Thread {thread_id} not found")

    def receive_email(self, email: Email):
        if not email.parent_thread_id:
            thread = Thread(thread_id=email.email_id) # initial thread id might be email id
            email.parent_thread_id = thread.thread_id
            self.threads[thread.thread_id] = thread
        else:
            try:
                thread, closed = self.get_thread(email.parent_thread_id)
                if closed:
                    self.open(email.parent_thread_id)
            except ValueError:
                thread = Thread(thread_id=email.parent_thread_id)
                self.threads[thread.thread_id] = thread

        thread.emails.append(email)
        thread.last_inbound_at = email.timestamp
        thread.last_action_at = email.timestamp

        if thread.unresponded_anchor_at is None:
            # First inbound email that begins the obligation
            thread.unresponded_anchor_at = email.timestamp
            thread.followup_count = 0
        else:
            # Additional inbound follow-up
            thread.followup_count += 1
            
        self.update_thread_state_and_bucket(thread)
    
    def reply_email(self, email: Email):
        if not email.parent_thread_id:
            raise ValueError("Email has no parent thread")
        
        try:
            thread, closed = self.get_thread(email.parent_thread_id)
            if closed:
                self.open(email.parent_thread_id)
        except ValueError:
            thread = Thread(thread_id=email.parent_thread_id)
            self.threads[thread.thread_id] = thread

        thread.emails.append(email)
        thread.last_outbound_at = email.timestamp
        thread.last_action_at = email.timestamp
        
        # User replied, anchor becomes the time of our reply (tracking how long we've waited for them)
        thread.unresponded_anchor_at = email.timestamp
        thread.followup_count = 0

        self.update_thread_state_and_bucket(thread)

    def update_thread_state_and_bucket(self, thread: Thread):
        if thread.closed:
            thread.time_bucket = TimeBucket.CLOSED
            thread.size = compute_size(thread.time_bucket, thread.followup_count)
            return

        anchor = thread.unresponded_anchor_at
        if anchor:
            thread.staleness = datetime.now() - anchor
        else:
            thread.staleness = timedelta(0)

        thread.time_bucket = compute_bucket(thread.staleness, thread.closed)
        thread.size = compute_size(thread.time_bucket, thread.followup_count)

    def tick_buckets(self):
        for thread in self.threads.values():
            self.update_thread_state_and_bucket(thread)