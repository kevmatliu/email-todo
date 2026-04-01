import React, { useState } from 'react';

type TodoFormPanelProps = {
    initialStatus: string;
    onCancel: () => void;
    onSave: (data: { task_name: string; task_description: string; deadline: string | null; status: string; points: number }) => void;
    initialData?: { task_name: string; task_description: string; deadline: string | null; status: string; points: number };
};

export const TodoFormPanel: React.FC<TodoFormPanelProps> = ({ initialStatus, onCancel, onSave, initialData }) => {
    const [taskName, setTaskName] = useState(initialData?.task_name || '');
    const [taskDescription, setTaskDescription] = useState(initialData?.task_description || '');
    
    // Default deadline to 11:59 PM of current day if no initial data
    const getDefaultDeadline = () => {
        const now = new Date();
        now.setHours(23, 59, 0, 0);
        // Format for datetime-local: YYYY-MM-DDTHH:mm
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}T23:59`;
    };

    const [deadline, setDeadline] = useState(initialData?.deadline 
        ? initialData.deadline.slice(0, 16) 
        : getDefaultDeadline());
    const [status, setStatus] = useState(initialData?.status || initialStatus || 'TODO');
    const [points, setPoints] = useState(initialData?.points || 0);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({ 
            task_name: taskName, 
            task_description: taskDescription, 
            deadline: deadline || null,
            status,
            points: Number(points) || 0
        });
    };

    return (
        <div className="flex flex-col h-full w-full bg-white">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center shadow-sm">
                <h2 className="text-lg font-bold text-gray-800 tracking-tight">{initialData ? 'Edit Task' : 'Add to Workflow'}</h2>
                <button onClick={onCancel} className="text-gray-400 hover:text-gray-600 transition-colors">
                    ✕
                </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6">
                <form onSubmit={handleSubmit} className="space-y-6 max-w-lg mx-auto w-full">
                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">Status Column</label>
                        <select 
                            value={status} 
                            onChange={e => setStatus(e.target.value)}
                            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-colors bg-white shadow-sm"
                        >
                            <option value="TODO">To Do</option>
                            <option value="PRIORITY">Priority</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">Task Name</label>
                        <input 
                            type="text" 
                            required
                            value={taskName}
                            onChange={e => setTaskName(e.target.value)}
                            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-colors shadow-sm"
                            placeholder="Brief task title..."
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">Description (Optional)</label>
                        <textarea 
                            value={taskDescription}
                            onChange={e => setTaskDescription(e.target.value)}
                            rows={4}
                            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none transition-colors shadow-sm"
                            placeholder="Additional context or notes..."
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">Deadline (Optional)</label>
                        <input 
                            type="datetime-local" 
                            min={(() => {
                                const d = new Date();
                                const Y = d.getFullYear();
                                const M = String(d.getMonth() + 1).padStart(2, '0');
                                const D = String(d.getDate()).padStart(2, '0');
                                const H = String(d.getHours()).padStart(2, '0');
                                const m = String(d.getMinutes()).padStart(2, '0');
                                return `${Y}-${M}-${D}T${H}:${m}`;
                            })()}
                            value={deadline}
                            onChange={e => setDeadline(e.target.value)}
                            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-colors shadow-sm"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1">Points (Optional, default 0)</label>
                        <input 
                            type="number" 
                            value={points}
                            onChange={e => setPoints(parseInt(e.target.value) || 0)}
                            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-colors shadow-sm"
                            placeholder="0"
                        />
                    </div>

                    <div className="pt-6 flex justify-end gap-3 border-t border-gray-100">
                        <button 
                            type="button" 
                            onClick={onCancel}
                            className="px-5 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            type="submit"
                            className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm"
                        >
                            Save Task
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
