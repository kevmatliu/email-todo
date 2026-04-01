import json
import os
from datetime import datetime

MOCK_FILE = os.path.join(os.path.dirname(__file__), "mock_emails.json")

def main():
    if not os.path.exists(MOCK_FILE):
        print(f"Error: {MOCK_FILE} not found.")
        return

    with open(MOCK_FILE, "r") as f:
        data = json.load(f)

    # Find the most recent timestamp
    most_recent = None
    for thread in data:
        for msg in thread.get("messages", []):
            try:
                # remove Z for fromisoformat if needed, but Python 3.11+ handles Z, 3.9 does not perfectly
                ts_str = msg["timestamp"].replace("Z", "+00:00")
                ts = datetime.fromisoformat(ts_str)
                if most_recent is None or ts > most_recent:
                    most_recent = ts
            except ValueError:
                pass
    
    if most_recent is None:
        print("No valid timestamps found.")
        return

    # Calculate delta relative to current UTC time
    from datetime import timezone
    now = datetime.now(timezone.utc)
    delta = now - most_recent

    print(f"Most recent timestamp in file: {most_recent}")
    print(f"Current time: {now}")
    print(f"Shifting all timestamps forward by: {delta}")

    # Shift all timestamps
    for thread in data:
        for msg in thread.get("messages", []):
            try:
                ts_str = msg["timestamp"].replace("Z", "+00:00")
                ts = datetime.fromisoformat(ts_str)
                new_ts = ts + delta
                # Convert back to string with Z
                msg["timestamp"] = new_ts.isoformat().replace("+00:00", "Z")
            except ValueError:
                pass

    with open(MOCK_FILE, "w") as f:
        json.dump(data, f, indent=4)
        
    print("Successfully updated mock_emails.json")

if __name__ == "__main__":
    main()
