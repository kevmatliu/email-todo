import { useEffect, useState } from 'react';
import axios from 'axios';
import { format } from 'date-fns';
import { ArrowLeft, CheckCircle, Send, Forward, Reply, Layout } from 'lucide-react';
import type { Thread, Email } from '../types';

type ThreadDetailProps = {
    threadId: string;
    todoInfo?: { status: string, task_name?: string | null, task_description?: string | null };
    onCloseDetailedView: () => void;
    onCloseThread: () => void;
    onRefresh: () => void;
    onOpenAddForm: (thread_id: string, initialStatus: string) => void;
    onReopen?: (thread_id: string) => void;
    isWorkflowVisible: boolean;
    onToggleWorkflow: () => void;
};

export function ThreadDetail({ threadId, todoInfo, onCloseDetailedView, onCloseThread, onRefresh, onOpenAddForm, onReopen, isWorkflowVisible, onToggleWorkflow }: ThreadDetailProps) {
    const isThreadInTodo = !!todoInfo;
    const [thread, setThread] = useState<Thread | null>(null);
    const [emails, setEmails] = useState<Email[]>([]);
    const [loading, setLoading] = useState(true);

    // Reply states
    const [replyMode, setReplyMode] = useState<'none' | 'reply' | 'forward'>('none');
    const [replyTo, setReplyTo] = useState('');
    const [replyMessage, setReplyMessage] = useState('');
    const [isSending, setIsSending] = useState(false);

    useEffect(() => {
        const fetchDetail = async () => {
            setLoading(true);
            try {
                const res = await axios.get(`http://localhost:8000/threads/${threadId}`);
                setThread(res.data.thread);
                setEmails(res.data.emails);
            } catch (e) {
                console.error("Failed to fetch thread detail", e);
            }
            setLoading(false);
        };
        if (threadId) fetchDetail();
    }, [threadId]);

    const handleCloseThread = async () => {
        onCloseThread();
    };

    const handleReopenThread = async () => {
        if (onReopen) {
            onReopen(threadId);
        } else {
            await axios.post(`http://localhost:8000/threads/${threadId}/reopen`);
            onRefresh();
        }
    };

    const handleSendAction = async () => {
        if (!replyMessage.trim() || !replyTo.trim()) return;
        setIsSending(true);
        try {
            await axios.post(`http://localhost:8000/threads/${threadId}/${replyMode}`, {
                to: replyTo,
                message: replyMessage
            });
            setReplyMode('none');
            setReplyMessage('');
            // The backend automatically triggers a sync, but we also refresh the detail view
            onRefresh();
            // Re-fetch detail to see the new email
            const res = await axios.get(`http://localhost:8000/threads/${threadId}`);
            setThread(res.data.thread);
            setEmails(res.data.emails);
        } catch (e) {
            console.error("Failed to send", e);
            alert("Failed to send message.");
        }
        setIsSending(false);
    };

    const initiateReply = () => {
        if (emails.length > 0) {
            // Pick the sender of the last email as the default reply-to
            const lastSender = emails[emails.length - 1].sender;
            // Best effort extract email address from "Name <email@domain.com>"
            const extractEmail = lastSender.match(/<(.+)>/);
            setReplyTo(extractEmail ? extractEmail[1] : lastSender);
        }
        setReplyMode('reply');
    };

    const initiateForward = () => {
        setReplyTo('');
        setReplyMode('forward');
    };

    if (loading) return <div className="p-8 text-gray-500">Loading...</div>;
    if (!thread) return <div className="p-8 text-red-500">Thread not found.</div>;

    return (
        <div className="flex-1 flex flex-col h-full bg-white">
            {/* Top action bar */}
            <div className="h-14 border-b border-gray-200 flex items-center px-4 space-x-4 shrink-0 bg-white sticky top-0 z-10">
                <button onClick={onCloseDetailedView} className="p-2 rounded-full hover:bg-gray-100" title="Back">
                    <ArrowLeft size={20} className="text-gray-600" />
                </button>
                <div className="h-4 w-px bg-gray-300" />

                {thread.closed ? (
                    <button onClick={handleReopenThread} className="p-2 rounded hover:bg-gray-100 flex items-center text-sm font-medium text-gray-700">
                        Reopen Thread
                    </button>
                ) : (
                    <button onClick={handleCloseThread} className="p-2 rounded hover:bg-gray-100 flex items-center text-sm font-medium text-gray-700" title="Close Thread (c)">
                        <CheckCircle size={18} className="mr-2 text-gray-600" />
                        Close
                    </button>
                )}

                <button
                    onClick={onToggleWorkflow}
                    className={`p-2 rounded flex items-center text-sm font-medium transition-colors ${isWorkflowVisible ? 'bg-indigo-100 text-indigo-800' : 'text-gray-700 hover:bg-gray-100'}`}
                    title={isWorkflowVisible ? "Show Kanban" : "Show Task Metadata"}
                >
                    <Layout size={18} className="mr-2" />
                    Add/Edit Task
                </button>


                <div className="flex-1" />
                <button onClick={initiateReply} className="flex items-center space-x-2 text-sm font-medium text-gray-600 hover:text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded-md transition-colors">
                    <Reply size={16} />
                    <span>Reply</span>
                </button>
                <button onClick={initiateForward} className="flex items-center space-x-2 text-sm font-medium text-gray-600 hover:text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded-md transition-colors">
                    <Forward size={16} />
                    <span>Forward</span>
                </button>
            </div>

            <div className="flex-1 overflow-y-auto w-full px-8 py-6">
                <div className="mb-6">
                    <h1 className="text-2xl font-normal text-gray-900 mb-2 flex items-center gap-3">
                        {thread.subject}
                        <span className={`text-[10px] uppercase tracking-widest font-bold rounded px-2 py-1 ${thread.closed ? 'bg-gray-100 text-gray-500' : 'bg-blue-50 text-blue-600'
                            }`}>
                            {thread.time_bucket}
                        </span>
                    </h1>
                </div>

                <div className="space-y-6">
                    {emails.map((em) => (
                        <div key={em.email_id} className="border border-gray-200 rounded-md overflow-hidden bg-white shadow-sm">
                            <div className="px-4 py-3 bg-gray-50 flex items-center justify-between border-b border-gray-100">
                                <div className="font-semibold text-sm text-gray-900">{em.sender}</div>
                                <div className="text-xs text-gray-500">{format(new Date(em.timestamp), 'MMM d, yyyy h:mm a')}</div>
                            </div>
                            <div className="p-4 text-sm text-gray-800 break-words rounded-b-md">
                                {em.body ? (
                                    <div dangerouslySetInnerHTML={{ __html: em.body }} className="email-body-content overflow-x-auto" />
                                ) : (
                                    <div className="whitespace-pre-wrap">{em.snippet}</div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                {replyMode !== 'none' && (
                    <div className="mt-8 border border-blue-200 rounded-lg shadow-sm bg-blue-50/30 overflow-hidden">
                        <div className="bg-blue-50 px-4 py-2 border-b border-blue-100 flex items-center justify-between">
                            <span className="text-sm font-medium text-blue-800 capitalize">{replyMode}</span>
                            <button onClick={() => setReplyMode('none')} className="text-xs text-blue-600 hover:underline">Cancel</button>
                        </div>
                        <div className="p-4 space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-gray-500 mb-1">To:</label>
                                <input
                                    type="text"
                                    value={replyTo}
                                    onChange={e => setReplyTo(e.target.value)}
                                    className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border bg-white"
                                    placeholder="email@example.com"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-gray-500 mb-1">Message:</label>
                                <textarea
                                    value={replyMessage}
                                    onChange={e => setReplyMessage(e.target.value)}
                                    rows={6}
                                    className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border bg-white resize-y"
                                    placeholder="Type your message here..."
                                />
                            </div>
                            <div className="flex justify-end pt-2">
                                <button
                                    onClick={handleSendAction}
                                    disabled={isSending || !replyMessage.trim() || !replyTo.trim()}
                                    className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md font-medium text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Send size={16} />
                                    <span>{isSending ? 'Sending...' : 'Send'}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
