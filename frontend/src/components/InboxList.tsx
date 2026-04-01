
import type { Thread } from '../types';
import { ThreadRow } from './ThreadRow';

type InboxListProps = {
    threads: Thread[];
    selectedThreadId: string | null;
    onSelectThread: (id: string) => void;
    todoThreadMap: Record<string, { status: string, task_name?: string | null, task_description?: string | null }>;
    onOpenAddModal: (thread_id: string, initialStatus: string) => void;
    onResolve: (thread_id: string) => void;
    layoutMode?: 'vertical' | 'horizontal';
};

export function InboxList({ threads, selectedThreadId, onSelectThread, todoThreadMap, onOpenAddModal, onResolve, layoutMode = 'vertical' }: InboxListProps) {
    // Group threads by time_bucket
    const grouped = threads.reduce((acc, thread) => {
        if (!acc[thread.time_bucket]) acc[thread.time_bucket] = [];
        acc[thread.time_bucket].push(thread);
        return acc;
    }, {} as Record<string, Thread[]>);

    const orderedBuckets = ['< 24 hr', '1-2 days', '3-5 days', '5+ days'];
    const isHorizontal = layoutMode === 'horizontal';

    return (
        <div className={`w-full bg-white relative pb-10 ${isHorizontal ? 'flex overflow-x-auto overflow-y-hidden p-4 gap-6 h-full' : 'flex-1 overflow-y-auto'}`}>
            {orderedBuckets.map(bucket => {
                const bucketThreads = grouped[bucket] || [];
                if (bucketThreads.length === 0 && !isHorizontal) return null;
                
                const columnWidthClass = isHorizontal ? 'min-w-[320px] w-[320px] shrink-0 border border-gray-200 rounded-xl overflow-y-auto max-h-full' : 'mb-4';
                const headerClass = isHorizontal ? 'sticky top-0 bg-gray-50/90 backdrop-blur z-10 px-4 py-3 border-b border-gray-200 shadow-sm flex items-center justify-between rounded-t-xl' : 'sticky top-0 bg-gray-50/90 backdrop-blur z-10 px-4 py-2 border-y border-gray-200 shadow-sm flex items-center justify-between';

                return (
                    <div key={bucket} className={columnWidthClass}>
                        <div className={headerClass}>
                            <h3 className="font-bold text-gray-700 text-sm tracking-widest uppercase">{bucket}</h3>
                            <span className="bg-gray-200 text-gray-600 text-xs font-bold px-2 py-0.5 rounded-full">{bucketThreads.length}</span>
                        </div>
                        <div className="divide-y divide-gray-100">
                            {bucketThreads.map(thread => (
                                <ThreadRow
                                    key={thread.thread_id}
                                    thread={thread}
                                    isSelected={thread.thread_id === selectedThreadId}
                                    todoInfo={todoThreadMap[thread.thread_id]}
                                    onSelect={onSelectThread}
                                    onOpenAddModal={onOpenAddModal}
                                    onResolve={onResolve}
                                />
                            ))}
                        </div>
                        {bucketThreads.length === 0 && isHorizontal && (
                            <div className="text-center p-6 text-sm text-gray-400">Empty</div>
                        )}
                    </div>
                );
            })}
            
            {threads.filter(t => t.time_bucket !== 'Closed').length === 0 && (
                <div className="flex-1 flex flex-col items-center justify-center p-12 text-gray-400">
                    <p className="text-lg mb-2">Inbox Zero!</p>
                    <p className="text-sm">You have no active threads.</p>
                </div>
            )}
        </div>
    );
}
