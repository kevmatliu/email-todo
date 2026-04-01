import React, { useState } from 'react';
import type { TodoItem } from '../types';
import { format, differenceInCalendarDays, isBefore } from 'date-fns';
import { CheckCircle2, Edit2, Trash2, Calendar, Award, ArrowUpDown } from 'lucide-react';

const STATES = [
    { id: 'PRIORITY', label: 'Priority', rowStyle: 'bg-orange-50/40 border-orange-200 shadow-sm ring-1 ring-orange-400/20', headerStyle: 'text-orange-800 bg-orange-100/80 border-b border-orange-200' },
    { id: 'TODO', label: 'To Do', rowStyle: 'bg-blue-50/30 border-blue-100', headerStyle: 'text-blue-700 bg-blue-100/50 border-b border-blue-100' }
];

type TodoCardProps = {
    item: TodoItem;
    isSelected: boolean;
    onOpenThread: (thread_id: string) => void;
    onMove: (todo_id: string, new_state: string) => void;
    onEdit: (item: TodoItem) => void;
    onDelete: (todo_id: string) => void;
};

const TodoCard = React.memo(({ item, isSelected, onOpenThread, onMove, onEdit, onDelete }: TodoCardProps) => {
    const { todo, email } = item;

    // Quick next state transitions
    const getNextState = (current: string) => {
        if (current === 'PRIORITY') return 'TODO';
        return null;
    };
    const getPrevState = (current: string) => {
        if (current === 'TODO') return 'PRIORITY';
        return null;
    };

    const isDone = todo.status === 'DONE';
    const deadlineDate = todo.deadline ? new Date(todo.deadline) : null;
    const now = new Date();
    const isOverdue = !isDone && deadlineDate && isBefore(deadlineDate, now);
    const isNearDeadline = !isDone && deadlineDate && !isOverdue && differenceInCalendarDays(deadlineDate, now) <= 1;

    return (
        <div 
            draggable
            onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', todo.todo_id);
                e.dataTransfer.setData('source-status', todo.status);
                e.dataTransfer.effectAllowed = 'move';
            }}
            className={`group bg-white rounded-lg shadow-sm border p-4 cursor-grab active:cursor-grabbing hover:shadow-md transition-all relative w-full flex flex-col justify-between 
                ${isSelected ? 'border-indigo-400 ring-1 ring-indigo-400' : 'border-gray-200'} 
                ${isDone ? 'opacity-70' : ''} 
                ${isNearDeadline ? 'bg-red-50/90 border-red-300 ring-1 ring-red-200' : ''} 
                ${isOverdue ? 'bg-gray-100 border-gray-300 opacity-60' : ''}`}
        >
            <div className="absolute top-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity bg-white/80 p-1 rounded-md shadow-sm border border-gray-100 z-20">
                <button onClick={(e) => { e.stopPropagation(); onEdit(item); }} className="p-1 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors">
                    <Edit2 size={14} />
                </button>
                <button onClick={(e) => { e.stopPropagation(); onDelete(todo.todo_id); }} className="p-1 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors">
                    <Trash2 size={14} />
                </button>
            </div>
            {isDone ? (
                <div>
                    <div className="flex justify-between items-start mb-2">
                        <span className="font-bold text-gray-900 text-sm truncate max-w-[140px]">
                            {email.sender}
                        </span>
                        <span className="text-[10px] text-gray-400 font-medium">
                            {format(new Date(todo.entered_at), 'MMM d, h:mm a')}
                        </span>
                    </div>
                    <h4 className="font-medium text-gray-800 leading-tight text-xs line-clamp-3 mb-2">
                        {email.snippet}
                    </h4>
                </div>
            ) : (
                <div>
                    <div className="flex justify-between items-start mb-2">
                        <span className="font-bold text-gray-900 text-sm truncate max-w-[140px]">
                            {todo.task_name || email.sender}
                        </span>
                        <span className="text-[10px] text-gray-400 font-medium flex items-center gap-1">
                            {todo.deadline ? (
                                <span className={`flex items-center gap-1 ${isNearDeadline ? 'text-red-600 font-bold' : ''}`}>
                                    <Calendar size={10} />
                                    {format(new Date(todo.deadline), 'MMM d, h:mm a')}
                                </span>
                            ) : (
                                <span>{format(new Date(todo.entered_at), 'MMM d')}</span>
                            )}
                        </span>
                    </div>
                    {todo.points > 0 && (
                        <div className="mb-2 flex items-center gap-1">
                            <span className="bg-amber-100 text-amber-700 text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 border border-amber-200">
                                <Award size={10} />
                                {todo.points} pts
                            </span>
                        </div>
                    )}
                    {todo.task_description && (
                        <p className="text-xs text-gray-600 mb-2 line-clamp-2">
                            {todo.task_description}
                        </p>
                    )}
                    {!todo.task_name && (
                        <h4 className="font-medium text-gray-800 leading-tight text-xs line-clamp-1 opacity-70 mb-2">
                            {email.snippet}
                        </h4>
                    )}
                </div>
            )}

            <div className="mt-4 pt-3 border-t border-gray-100 flex flex-col gap-2">
                <button 
                    onClick={() => onOpenThread(todo.thread_id)}
                    className="w-full bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 text-xs font-semibold py-1.5 px-2 rounded-md transition-colors"
                >
                    Read Email Thread
                </button>

                <div className="flex justify-between items-center px-1">
                    {getPrevState(todo.status) && (
                        <button 
                            onClick={(e) => { e.stopPropagation(); onMove(todo.todo_id, getPrevState(todo.status)!); }}
                            className="text-[10px] font-bold text-indigo-500 hover:text-indigo-700 px-2 py-1 rounded transition-colors"
                        >
                            ↑ {todo.status === 'TODO' ? 'Prioritize' : 'Move Up'}
                        </button>
                    )}

                    {getNextState(todo.status) && (
                        <button 
                            onClick={(e) => { e.stopPropagation(); onMove(todo.todo_id, getNextState(todo.status)!); }}
                            className="text-[10px] font-bold text-indigo-500 hover:text-indigo-700 px-2 py-1 rounded transition-colors"
                        >
                            {todo.status === 'PRIORITY' ? 'To Do ↓' : 'Move Down ↓'}
                        </button>
                    )}

                    <button 
                        onClick={(e) => { e.stopPropagation(); onMove(todo.todo_id, 'DONE'); }}
                        className="flex items-center gap-1 text-[10px] font-bold text-green-600 hover:text-green-700 px-2 py-1 rounded transition-colors border border-green-100 hover:bg-green-50"
                    >
                        <CheckCircle2 size={12} />
                        Complete
                    </button>
                </div>
            </div>
        </div>
    );
});
TodoCard.displayName = 'TodoCard';

type KanbanBoardProps = {
    todos: TodoItem[];
    onMove: (todo_id: string, new_state: string) => void;
    onOpenThread: (thread_id: string) => void;
    onEdit: (item: TodoItem) => void;
    onDelete: (todo_id: string) => void;
    onReorder: (todo_id: string, new_position: number) => void;
    selectedThreadId: string | null;
};

export const KanbanBoard = React.memo(({ todos, onMove, onOpenThread, onEdit, onDelete, onReorder, selectedThreadId }: KanbanBoardProps) => {

    const [dragOverState, setDragOverState] = useState<string | null>(null);
    const [sortConfigs, setSortConfigs] = useState<Record<string, { by: 'deadline' | 'position' | 'points', dir: 'asc' | 'desc' }>>({
        'PRIORITY': { by: 'position', dir: 'asc' },
        'TODO': { by: 'position', dir: 'asc' }
    });

    const toggleSort = (status: string) => {
        setSortConfigs(prev => {
            const current = prev[status];
            if (current.by === 'position') return { ...prev, [status]: { by: 'deadline', dir: 'asc' } };
            if (current.by === 'deadline' && current.dir === 'asc') return { ...prev, [status]: { by: 'deadline', dir: 'desc' } };
            return { ...prev, [status]: { by: 'position', dir: 'asc' } };
        });
    };

    return (
        <div className="w-full h-full flex flex-col p-4 gap-6 overflow-y-auto hide-scrollbar">
            {STATES.map(stateDef => {
                const stateSort = sortConfigs[stateDef.id];
                const rowTodos = todos.filter(t => t.todo.status === stateDef.id);
                
                // Enhanced Sorting
                rowTodos.sort((a, b) => {
                    if (stateSort.by === 'deadline') {
                        const dateA = a.todo.deadline ? new Date(a.todo.deadline).getTime() : Infinity;
                        const dateB = b.todo.deadline ? new Date(b.todo.deadline).getTime() : Infinity;
                        return stateSort.dir === 'asc' ? dateA - dateB : dateB - dateA;
                    }
                    if (stateSort.by === 'points') {
                        return stateSort.dir === 'asc' ? a.todo.points - b.todo.points : b.todo.points - a.todo.points;
                    }
                    // Default to position
                    const posA = a.todo.position || 0;
                    const posB = b.todo.position || 0;
                    return stateSort.dir === 'asc' ? posA - posB : posB - posA;
                });
                
                const isDragOver = dragOverState === stateDef.id;

                return (
                    <div 
                        key={stateDef.id} 
                        className={`flex flex-col rounded-xl border ${stateDef.rowStyle} flex-1 min-h-[260px] transition-all shadow-sm ${isDragOver ? 'ring-2 ring-indigo-400 bg-white/50' : ''}`}
                        onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            setDragOverState(stateDef.id);
                        }}
                        onDragLeave={() => setDragOverState(null)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setDragOverState(null);
                            const todoId = e.dataTransfer.getData('text/plain');
                            if (todoId) {
                                onMove(todoId, stateDef.id);
                            }
                        }}
                    >
                        <div className={`px-4 py-3 rounded-t-xl flex justify-between items-center ${stateDef.headerStyle}`}>
                            <div className="flex items-center gap-2">
                                <h3 className="font-bold tracking-tight text-sm uppercase">{stateDef.label}</h3>
                                <button 
                                    onClick={() => toggleSort(stateDef.id)}
                                    className={`p-1 rounded hover:bg-black/5 transition-colors flex items-center gap-1 text-[10px] font-bold ${stateSort.by !== 'position' ? 'text-indigo-600' : 'text-gray-400'}`}
                                >
                                    <ArrowUpDown size={12} />
                                    {stateSort.by === 'deadline' ? `Deadline ${stateSort.dir === 'asc' ? '↑' : '↓'}` : 'Manual'}
                                </button>
                            </div>
                            <span className="bg-white/70 px-2 flex items-center justify-center rounded-full text-xs font-bold shadow-sm">{rowTodos.length}</span>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 items-center">
                             {rowTodos.map(item => (
                                <div key={item.todo.todo_id} className="w-full">
                                    <TodoCard
                                        item={item}
                                        isSelected={item.todo.thread_id === selectedThreadId}
                                        onOpenThread={onOpenThread}
                                        onMove={onMove}
                                        onEdit={onEdit}
                                        onDelete={onDelete}
                                    />
                                    {/* Drop zone for reordering between items */}
                                    <div 
                                        className="h-1 w-full bg-transparent hover:bg-indigo-200/50 my-1 rounded transition-colors"
                                        onDragOver={(e) => {
                                            e.preventDefault();
                                            (e.target as HTMLDivElement).style.height = '12px';
                                        }}
                                        onDragLeave={(e) => {
                                            (e.target as HTMLDivElement).style.height = '4px';
                                        }}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            (e.target as HTMLDivElement).style.height = '4px';
                                            const todoId = e.dataTransfer.getData('text/plain');
                                            const sourceStatus = e.dataTransfer.getData('source-status');
                                            
                                            if (todoId) {
                                                // Calculate new position
                                                // This is a simplified reorder: find current item index and insert after
                                                const droppedItemIndex = rowTodos.findIndex(t => t.todo.todo_id === item.todo.todo_id);
                                                const nextItem = rowTodos[droppedItemIndex + 1];
                                                
                                                let newPos: number;
                                                if (nextItem) {
                                                    newPos = (item.todo.position! + nextItem.todo.position!) / 2;
                                                } else {
                                                    newPos = item.todo.position! + 1.0;
                                                }
                                                
                                                if (sourceStatus === stateDef.id) {
                                                    onReorder(todoId, newPos);
                                                } else {
                                                    // Move column AND set position
                                                    // (Needs both... for now just move column, standard onMove will put it at bottom)
                                                    onMove(todoId, stateDef.id);
                                                }
                                            }
                                        }}
                                    />
                                </div>
                            ))}
                            {rowTodos.length === 0 && (
                                <div className="text-center w-full p-4 text-sm text-gray-500/70 italic opacity-80 mt-10">
                                    Drop tasks here or add from inbox
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
});

KanbanBoard.displayName = 'KanbanBoard';
