export type Thread = {
    thread_id: string;
    subject: string;
    last_action_at: string;
    last_inbound_at: string;
    last_outbound_at: string;
    staleness_seconds: number;
    time_bucket: string;
    closed: boolean;
    size: number;
    unresponded_anchor_at: string | null;
    followup_count: number;
    latest_sender?: string;
    latest_snippet?: string;
    latest_timestamp?: string;
};

export type Email = {
    email_id: string;
    parent_thread_id: string;
    sender: string;
    recipients: string;
    timestamp: string;
    snippet: string;
    body: string;
    read_state: boolean;
};

export type Todo = {
    todo_id: string;
    email_id: string;
    thread_id: string;
    entered_at: string;
    status: string;
    deadline: string | null;
    task_name: string | null;
    task_description: string | null;
    sort_key_cache: number | null;
    points: number;
    position: number | null;
};

export type TodoItem = {
    todo: Todo;
    email: Email;
};
