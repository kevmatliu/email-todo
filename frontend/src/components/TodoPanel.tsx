import React from 'react';
import type { TodoItem } from '../types';
import { KanbanBoard } from './KanbanBoard';

interface TodoPanelProps {
    todos: TodoItem[];
    selectedThreadId: string | null;
    onSelectThread: (threadId: string) => void;
    onSetDeadline: (todoId: string, date: string | null) => void;
    onSetStatus: (todoId: string, status: string) => void;
    onRemove: (todoId: string) => void;
    sortBy: string;
    onSortChange: (sort: string) => void;
    onEdit: (item: TodoItem) => void;
    onDelete: (todoId: string) => void;
    onReorder: (todoId: string, newPosition: number) => void;
}

export const TodoPanel: React.FC<TodoPanelProps> = ({
    todos,
    selectedThreadId,
    onSelectThread,
    onSetStatus,
    onEdit,
    onDelete,
    onReorder,
}) => {
    return (
        <div className="flex flex-col h-full w-full bg-gray-50/50">
            <div className="px-4 py-3 border-b border-gray-200 bg-white flex justify-between items-center shadow-sm z-10">
                <h2 className="font-semibold text-gray-800 tracking-tight">Todo Workflow</h2>
            </div>

            <div className="flex-1 overflow-hidden">
                <KanbanBoard 
                    todos={todos}
                    onMove={(todoId, newStatus) => onSetStatus(todoId, newStatus)}
                    onOpenThread={onSelectThread}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onReorder={onReorder}
                    selectedThreadId={selectedThreadId}
                />
            </div>
        </div>
    );
};
