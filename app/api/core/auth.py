import os
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from google.auth.transport.requests import Request

SCOPES = ['https://www.googleapis.com/auth/gmail.modify']

SECRETS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'secrets')
TOKEN_PATH = os.path.join(SECRETS_DIR, 'token.json')
CREDS_PATH = os.path.join(SECRETS_DIR, 'credentials.json')

def authenticate():
    creds = None
    if os.path.exists(TOKEN_PATH):
        creds = Credentials.from_authorized_user_file(TOKEN_PATH, SCOPES)
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            if not os.path.exists(CREDS_PATH):
                print(f"Missing {CREDS_PATH}. Please download it from Google Cloud Console.")
                return None
            flow = InstalledAppFlow.from_client_secrets_file(CREDS_PATH, SCOPES)
            creds = flow.run_local_server(port=0)
        with open(TOKEN_PATH, 'w') as token:
            token.write(creds.to_json())
    return creds

if __name__ == '__main__':
    creds = authenticate()
    if creds:
        print("Successfully authenticated!")
