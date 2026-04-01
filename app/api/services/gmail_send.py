import base64
from email.message import EmailMessage
from googleapiclient.discovery import build
from core import auth

def send_reply(thread_id: str, to: str, subject: str, message_body: str):
    """
    Sends a reply to an existing thread.
    """
    creds = auth.authenticate()
    if not creds:
        raise Exception("Authentication required to send emails.")

    service = build('gmail', 'v1', credentials=creds)

    # First, get the thread to grab the original Message-ID for threading headers
    try:
        thread = service.users().threads().get(userId='me', id=thread_id).execute()
        messages = thread.get('messages', [])
        
        # Grab the Message-ID from the last message to reply to it
        last_message = messages[-1]
        headers = last_message['payload'].get('headers', [])
        original_message_id = next((h['value'] for h in headers if h['name'].lower() == 'message-id'), None)
        references = next((h['value'] for h in headers if h['name'].lower() == 'references'), "")
    except Exception as e:
        print(f"Failed to fetch thread for headers: {e}")
        original_message_id = None
        references = ""

    message = EmailMessage()
    message.set_content(message_body)
    message['To'] = to
    message['Subject'] = subject if subject.startswith('Re:') else f"Re: {subject}"
    
    if original_message_id:
        message['In-Reply-To'] = original_message_id
        message['References'] = f"{references} {original_message_id}".strip()

    encoded_message = base64.urlsafe_b64encode(message.as_bytes()).decode()

    create_message = {
        'raw': encoded_message,
        'threadId': thread_id
    }

    try:
        send_message = service.users().messages().send(userId='me', body=create_message).execute()
        return send_message
    except Exception as e:
        print(f"An error occurred: {e}")
        raise e

def send_forward(thread_id: str, to: str, subject: str, message_body: str):
    """
    Sends a forwarded message (starts a new thread or appends if threading allows, but usually new).
    """
    creds = auth.authenticate()
    if not creds:
        raise Exception("Authentication required to send emails.")

    service = build('gmail', 'v1', credentials=creds)

    message = EmailMessage()
    message.set_content(message_body)
    message['To'] = to
    message['Subject'] = subject if subject.startswith('Fwd:') else f"Fwd: {subject}"

    encoded_message = base64.urlsafe_b64encode(message.as_bytes()).decode()

    # Note: we don't pass threadId for a forward because usually we want a new thread for the recipient. 
    # If we wanted to keep it in the same thread for our perspective, we could append it, but omitting is safer.
    create_message = {
        'raw': encoded_message
    }

    try:
        send_message = service.users().messages().send(userId='me', body=create_message).execute()
        return send_message
    except Exception as e:
        print(f"An error occurred: {e}")
        raise e
