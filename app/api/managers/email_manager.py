from datetime import datetime
from core.data import Email
from managers.thread_manager import ThreadManager

class EmailManager:
    def __init__(self, thread_manager: ThreadManager):
        self.thread_manager = thread_manager

    def reply_email(
        self,
        thread_id: str,
        text: str,
        recipients: list[str],
        sender: str,
        timestamp: datetime
    ):
        email = Email(
            text=text,
            recipients=recipients,
            sender=sender,
            timestamp=timestamp,
            parent_thread_id=thread_id
        )
        self.thread_manager.reply_email(email)

    def receive_email(
        self,
        thread_id: str,
        text: str,
        recipients: list[str],
        sender: str,
        timestamp: datetime
    ):
        email = Email(
            text=text,
            recipients=recipients,
            sender=sender,
            timestamp=timestamp,
            parent_thread_id=thread_id
        )
        self.thread_manager.receive_email(email)