import React from 'react';
import { format } from 'date-fns';
import type { Thread } from '../types';
import { Archive, Mail } from 'lucide-react';

type ArchivePanelProps = {
    closedThreads: Thread[];
    onSelectThread: (id: string) => void;
};

export const ArchivePanel: React.FC<ArchivePanelProps> = ({ closedThreads, onSelectThread }) => {
    return (
        <div className="flex flex-col h-full bg-gray-50 border-l border-gray-200">
            <div className="px-4 py-3 border-b border-gray-200 bg-white flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-2">
                    <Archive size={18} className="text-gray-500" />
                    <h2 className="font-bold text-gray-800 tracking-tight">Archive</h2>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
                {/* Closed Threads Section */}
                <div>
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <Mail size={14} />
                        Closed Emails ({closedThreads.length})
                    </h3>
                    <div className="space-y-2">
                        {closedThreads.length === 0 ? (
                            <p className="text-xs text-gray-400 italic px-2">No closed threads yet.</p>
                        ) : (
                            closedThreads.map(thread => (
                                <div 
                                    key={thread.thread_id}
                                    onClick={() => onSelectThread(thread.thread_id)}
                                    className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm cursor-pointer hover:border-indigo-300 transition-colors group"
                                >
                                    <div className="flex justify-between items-start mb-1">
                                        <span className="font-semibold text-gray-800 text-xs truncate max-w-[150px] group-hover:text-indigo-600">
                                            {thread.subject}
                                        </span>
                                        <span className="text-[10px] text-gray-400">
                                            {thread.latest_timestamp ? format(new Date(thread.latest_timestamp), 'MMM d') : ''}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between text-[10px] text-gray-500">
                                        <span className="truncate">{thread.latest_sender}</span>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
