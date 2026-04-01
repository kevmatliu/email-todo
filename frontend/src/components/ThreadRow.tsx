import React, { useState, useRef } from 'react';
import { format } from 'date-fns';
import { createPortal } from 'react-dom';
import axios from 'axios';
import type { Thread, Email } from '../types';
import { CheckCircle, Clock, AlertCircle } from 'lucide-react';

type ThreadRowProps = {
    thread: Thread;
    isSelected: boolean;
    todoInfo?: { status: string, task_name?: string | null, task_description?: string | null };
    onSelect: (thread_id: string) => void;
    onOpenAddModal: (thread_id: string, initialStatus: string) => void;
    onResolve: (thread_id: string) => void;
};

export const ThreadRow = React.memo(({ thread, isSelected, todoInfo, onSelect, onOpenAddModal, onResolve }: ThreadRowProps) => {
    const isTodoItem = !!todoInfo;
    const isPriority = todoInfo?.status === 'PRIORITY';
    const formattedDate = thread.latest_timestamp ? format(new Date(thread.latest_timestamp), 'MMM d, h:mm a') : 
                          (thread.last_inbound_at ? format(new Date(thread.last_inbound_at), 'MMM d, h:mm a') : '');

    const [isHovered, setIsHovered] = useState(false);
    const [previewEmail, setPreviewEmail] = useState<Email | null>(null);
    const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
    const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

    const handleMouseEnter = (e: React.MouseEvent) => {
        setMousePos({ x: e.clientX, y: e.clientY });
        hoverTimeout.current = setTimeout(async () => {
            setIsHovered(true);
            try {
                const res = await axios.get(`http://localhost:8000/threads/${thread.thread_id}`);
                const emails = res.data.emails;
                if (emails && emails.length > 0) {
                    setPreviewEmail(emails[emails.length - 1]);
                }
            } catch (err) {
                console.error(err);
            }
        }, 600);
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        setMousePos({ x: e.clientX, y: e.clientY });
    };

    const handleMouseLeave = () => {
        if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
        setIsHovered(false);
        setPreviewEmail(null);
    };

    return (
        <div
            onClick={() => onSelect(thread.thread_id)}
            onMouseEnter={handleMouseEnter}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            className={`
        border-b border-gray-100 flex flex-col p-3 cursor-pointer transition-all duration-200 ease-in-out w-full relative group
        ${isSelected ? 'bg-blue-50 border-l-4 border-l-blue-500' : 
          isPriority ? 'bg-orange-50/50 hover:bg-orange-50 border-l-4 border-l-orange-400' :
          isTodoItem ? 'bg-indigo-50/50 hover:bg-indigo-50 border-l-4 border-l-indigo-400' : 
          'hover:bg-gray-50 bg-white border-l-4 border-l-transparent'}
      `}
        >
            <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2 overflow-hidden">
                    <span className="font-bold text-gray-900 text-sm truncate max-w-[150px]">
                        {thread.latest_sender || 'Unknown Sender'}
                    </span>
                    {thread.followup_count > 0 && (
                        <span className="bg-orange-100 text-orange-800 text-xs font-bold px-1.5 py-0.5 rounded">
                            {thread.followup_count} replies
                        </span>
                    )}
                    {isPriority ? (
                        <span className="bg-orange-100 text-orange-700 text-xs font-bold px-1.5 py-0.5 rounded flex items-center gap-1">
                            <AlertCircle size={12} /> Priority
                        </span>
                    ) : isTodoItem ? (
                        <span className="bg-indigo-100 text-indigo-700 text-xs font-bold px-1.5 py-0.5 rounded flex items-center gap-1">
                            <Clock size={12} /> In Todo
                        </span>
                    ) : null}
                </div>
                <div className="text-xs text-gray-500 whitespace-nowrap shrink-0 ml-2">
                    {formattedDate}
                </div>
            </div>
            
            <div className="flex items-center justify-between">
                <span className="font-medium text-gray-800 text-sm truncate pr-4">
                    {thread.subject || '(No Subject)'}
                </span>
            </div>

            <div className="text-sm text-gray-500 truncate mt-1">
                {thread.latest_snippet || 'No preview available'}
            </div>

            {/* Hover Actions */}
            <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-white/90 backdrop-blur-sm shadow-sm rounded-lg flex items-center p-1 gap-1 border border-gray-200 z-10">
                {isTodoItem && todoInfo && (
                    <div className="relative group/info">
                        <button 
                            className="p-1.5 hover:bg-blue-100 text-blue-600 rounded-md transition-colors"
                            title="Task Details"
                        >
                            <AlertCircle size={18} />
                        </button>
                        <div className="absolute right-full bottom-0 mr-2 w-64 bg-gray-900 text-white p-3 rounded-lg shadow-xl opacity-0 group-hover/info:opacity-100 pointer-events-none transition-opacity z-[100] text-xs">
                            <div className="font-bold text-indigo-300 mb-1">TASK: {todoInfo.status}</div>
                            <div className="font-semibold mb-2 text-sm">{todoInfo.task_name}</div>
                            {todoInfo.task_description && (
                                <div className="text-gray-300 border-t border-gray-700 pt-2 line-clamp-4 italic">
                                    "{todoInfo.task_description}"
                                </div>
                            )}
                        </div>
                    </div>
                )}
                
                <button 
                    onClick={(e) => { e.stopPropagation(); onResolve(thread.thread_id); }}
                    className="p-1.5 hover:bg-green-100 text-green-600 rounded-md transition-colors"
                    title="Mark Done"
                >
                    <CheckCircle size={18} />
                </button>
                {!isTodoItem && (
                    <div className="flex items-center gap-1">
                        <button 
                            onClick={(e) => { e.stopPropagation(); onOpenAddModal(thread.thread_id, 'TODO'); }}
                            className="p-1.5 hover:bg-indigo-100 text-indigo-600 font-semibold text-xs rounded-md transition-colors"
                            title="Add to Todo"
                        >
                            + Todo
                        </button>
                        <button 
                            onClick={(e) => { e.stopPropagation(); onOpenAddModal(thread.thread_id, 'PRIORITY'); }}
                            className="p-1.5 hover:bg-orange-100 text-orange-600 font-semibold text-xs rounded-md transition-colors"
                            title="Add to Priority"
                        >
                            + Priority
                        </button>
                    </div>
                )}
            </div>

            {isHovered && previewEmail && createPortal(
                <div 
                    className="fixed w-96 bg-white rounded-lg shadow-2xl border border-gray-300 p-4 z-[9999] pointer-events-none"
                    style={{ 
                        top: Math.min(mousePos.y + 15, window.innerHeight - 200), 
                        left: Math.min(mousePos.x + 15, window.innerWidth - 400) 
                    }}
                >
                    <div className="font-semibold text-sm text-gray-900 mb-1 truncate">{previewEmail.sender}</div>
                    <div className="font-medium text-sm text-gray-800 mb-2 truncate">{thread.subject}</div>
                    <div className="text-sm text-gray-600 line-clamp-8 whitespace-pre-wrap">
                        {previewEmail.body ? previewEmail.body.replace(/<[^>]*>?/gm, '') : previewEmail.snippet}
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
});

ThreadRow.displayName = 'ThreadRow';
