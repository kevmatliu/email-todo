import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { InboxList } from './components/InboxList';
import { ThreadDetail } from './components/ThreadDetail';
import type { Thread, TodoItem } from './types';
import { TodoPanel } from './components/TodoPanel';
import { TodoFormPanel } from './components/TodoFormPanel';
import { ArchivePanel } from './components/ArchivePanel';
import { RefreshCw, PanelRightClose, PanelRightOpen, LayoutList, Columns, RotateCcw, Archive } from 'lucide-react';

function App() {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [viewingDetail, setViewingDetail] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isDevMode, setIsDevMode] = useState(false);

  // Layout State
  const [panelWidths, setPanelWidths] = useState<number[]>([70, 20, 10]); // Percentages for 3 panels
  const [showArchive, setShowArchive] = useState(true);
  const [showTodoPanel, setShowTodoPanel] = useState(true);
  const [inboxLayout, setInboxLayout] = useState<'vertical' | 'horizontal'>('vertical');
  const resizingPanelIndex = useRef<number | null>(null);

  // Form and Notification State
  const [activeAddForm, setActiveAddForm] = useState<{ threadId?: string, initialStatus: string } | null>(null);
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [notification, setNotification] = useState<{ message: string, visible: boolean, onUndo?: () => void }>({ message: '', visible: false });

  const startResizing = useCallback((index: number) => {
    resizingPanelIndex.current = index;
    document.body.style.cursor = 'col-resize';
  }, []);

  const stopResizing = useCallback(() => {
    resizingPanelIndex.current = null;
    document.body.style.cursor = 'default';
  }, []);

  const resize = useCallback((e: MouseEvent) => {
    if (resizingPanelIndex.current !== null) {
      const idx = resizingPanelIndex.current;
      const xPct = (e.clientX / window.innerWidth) * 100;
      
      setPanelWidths(prev => {
          const next = [...prev];
          if (idx === 0) {
              // Resizing between panel 1 and 2
              const delta = xPct - next[0];
              if (next[0] + delta > 10 && next[1] - delta > 10) {
                  next[0] += delta;
                  next[1] -= delta;
              }
          } else if (idx === 1) {
              // Resizing between panel 2 and 3
              const delta = xPct - (next[0] + next[1]);
              if (next[1] + delta > 10 && next[2] - delta > 10) {
                  next[1] += delta;
                  next[2] -= delta;
              }
          }
          return next;
      });
    }
  }, []);

  useEffect(() => {
    window.addEventListener('mousemove', resize);
    window.addEventListener('mouseup', stopResizing);
    return () => {
      window.removeEventListener('mousemove', resize);
      window.removeEventListener('mouseup', stopResizing);
    };
  }, [resize, stopResizing]);

  const fetchThreads = useCallback(async () => {
    try {
      const res = await axios.get(`http://localhost:8000/threads`);
      setThreads(res.data);
    } catch (e) {
      console.error("Failed to fetch threads", e);
    }
  }, []);

  const fetchTodos = useCallback(async () => {
    try {
      const res = await axios.get(`http://localhost:8000/todos?sort_by=position&direction=asc`);
      setTodos(res.data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    fetchThreads();
    fetchTodos();
    const intv = setInterval(() => {
      fetchThreads();
      fetchTodos();
    }, 10000);
    return () => clearInterval(intv);
  }, [fetchThreads, fetchTodos]);

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      await axios.post('http://localhost:8000/sync');
      await fetchThreads();
      await fetchTodos();
    } catch (e) {
      console.error(e);
    }
    setIsSyncing(false);
  };

  const handleToggleDevMode = async () => {
    const newDevMode = !isDevMode;
    try {
      const res = await axios.post('http://localhost:8000/dev_mode/toggle', { enabled: newDevMode });
      setIsDevMode(res.data.dev_mode);
      await fetchThreads();
      await fetchTodos();
    } catch (e) {
      console.error(e);
    }
  };

  const handleResetDevMode = async () => {
    try {
      await axios.post('http://localhost:8000/dev_mode/reset');
      await fetchThreads();
      await fetchTodos();
      showNotification("Mock database reset successfully!");
    } catch (e) {
      console.error(e);
    }
  };

  const handleStartSession = async () => {
    try {
      const res = await axios.post('http://localhost:8000/log/start');
      alert(res.data.message || "Session Started");
    } catch (e) {
      console.error(e);
    }
  };

  const handleSetTodoDeadline = async (todoId: string, date: string | null) => {
    try {
      await axios.post(`http://localhost:8000/todos/${todoId}/deadline`, { deadline: date });
      fetchTodos();
    } catch(e) { console.error(e); }
  };

  const handleSetTodoStatus = async (todoId: string, status: string) => {
    try {
      await axios.post(`http://localhost:8000/todos/${todoId}/status`, { status });
      fetchTodos();
      if (status === 'DONE') {
          fetchThreads();
      }
    } catch(e) { console.error(e); }
  };

  const handleResetDatabase = async () => {
    if (!window.confirm("Are you sure you want to reset the entire database? This will clear all todos and reopen closed threads.")) return;
    try {
      await axios.post('http://localhost:8000/reset');
      showNotification("Database reset successfully!");
      fetchThreads();
      fetchTodos();
      setActiveAddForm(null);
      setViewingDetail(false);
    } catch(e) { console.error(e); }
  };

  const handleRemoveTodo = async (todoId: string) => {
    try {
      await axios.post(`http://localhost:8000/todos/${todoId}/remove`);
      fetchTodos();
    } catch(e) { console.error(e); }
  };

  const handleOpenAddForm = (thread_id: string, initialStatus: string = 'TODO') => {
      setSelectedThreadId(thread_id);
      
      // If a todo already exists for this thread, open in EDIT mode instead of ADD mode
      const existingTodo = todos.find(t => t.todo.thread_id === thread_id);
      if (existingTodo) {
          setEditingTodo(existingTodo);
          setActiveAddForm(null);
      } else {
          setActiveAddForm({ threadId: thread_id, initialStatus });
          setEditingTodo(null);
      }
      
      // Ensure the sidebar is open when adding/editing
      setShowTodoPanel(true);
      setViewingDetail(true);
  };

  const handleToggleTaskEdit = (thread_id: string) => {
      // Check if we're ALREADY editing/adding for THIS thread
      const isCurrentlyShown = (activeAddForm || editingTodo) && (
          (activeAddForm?.threadId === thread_id) || (editingTodo?.todo.thread_id === thread_id)
      );

      if (isCurrentlyShown) {
          // Toggle off: back to Kanban board
          setActiveAddForm(null);
          setEditingTodo(null);
      } else {
          // Toggle on: show the form
          handleOpenAddForm(thread_id);
      }
  };

  const showNotification = (message: string, onUndo?: () => void) => {
    setNotification({ message, visible: true, onUndo });
    setTimeout(() => {
        setNotification(prev => ({ ...prev, visible: false }));
    }, onUndo ? 8000 : 4000);
  };

  const handleSaveTodo = async (data: { task_name: string; task_description: string; deadline: string | null; status: string; points: number }) => {
    try {
      if (editingTodo) {
        await axios.post(`http://localhost:8000/todos/${editingTodo.todo.todo_id}/update`, {
          task_name: data.task_name,
          task_description: data.task_description,
          deadline: data.deadline,
          status: data.status,
          points: data.points
        });
        showNotification("Successfully updated task!");
      } else if (activeAddForm?.threadId) {
        const threadId = activeAddForm.threadId;
        const res = await axios.get(`http://localhost:8000/threads/${threadId}`);
        const latestEmailId = res.data.emails?.[res.data.emails.length - 1]?.email_id;
        
        if (latestEmailId) {
          await axios.post(`http://localhost:8000/todos/add`, {
              email_id: latestEmailId,
              status: data.status,
              task_name: data.task_name,
              task_description: data.task_description,
              deadline: data.deadline,
              points: data.points
          });
          showNotification("Successfully added to workflow!");
        }
      }
      await fetchTodos();
    } catch(e) {
      console.error(e);
    } finally {
        setActiveAddForm(null);
        setEditingTodo(null);
    }
  };

  const handleReorderTodo = async (todoId: string, newPosition: number) => {
    try {
      await axios.post(`http://localhost:8000/todos/${todoId}/position`, { position: newPosition });
      fetchTodos();
    } catch(e) { console.error(e); }
  };
  const handleResolveThread = async (thread_id: string) => {
    try {
      await axios.post(`http://localhost:8000/threads/${thread_id}/close`);
      showNotification("Thread closed successfully!", () => handleReopenThread(thread_id));
      fetchThreads();
      fetchTodos();
      if (selectedThreadId === thread_id) {
        setViewingDetail(false);
      }
    } catch(e) {
      console.error(e);
    }
  };

  const handleReopenThread = async (thread_id: string) => {
    try {
      await axios.post(`http://localhost:8000/threads/${thread_id}/reopen`);
      showNotification("Thread reopened successfully!");
      fetchThreads();
      fetchTodos();
      setViewingDetail(false);
    } catch(e) {
      console.error(e);
    }
  };

  const handleCloseThread = async (thread_id: string) => {
    try {
      await axios.post(`http://localhost:8000/threads/${thread_id}/close`);
      showNotification("Thread closed and archived!", () => handleReopenThread(thread_id));
      fetchThreads();
      fetchTodos();
      setViewingDetail(false);
    } catch(e) {
      console.error(e);
    }
  };

  const activeThreads = threads.filter(t => !t.closed);
  const closedThreads = threads.filter(t => t.closed);
  const activeTodos = todos.filter(t => t.todo.status !== 'DONE');
  const todoThreadMap = todos.reduce((acc, t) => {
    acc[t.todo.thread_id] = { 
        status: t.todo.status, 
        task_name: t.todo.task_name, 
        task_description: t.todo.task_description 
    };
    return acc;
  }, {} as Record<string, { status: string, task_name?: string | null, task_description?: string | null }>);

  return (
    <div className="flex flex-col h-screen w-full bg-white overflow-hidden text-gray-900 font-sans">
      {/* Top Header */}
      <header className="h-16 border-b border-gray-200 bg-white flex items-center justify-between px-6 shrink-0 z-10 shadow-sm relative">
        <div className="text-xl text-gray-800 font-bold tracking-tight">Email Workflow</div>
        <div className="flex gap-2 items-center">
          <button
            onClick={handleSync}
            disabled={isSyncing}
            className={`flex items-center text-sm px-4 py-2 rounded-lg font-medium shadow-sm transition-colors border
              ${isSyncing
                ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed'
                : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-700 hover:text-gray-900'}`}
          >
            <RefreshCw size={16} className={`mr-2 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Syncing...' : 'Sync Now'}
          </button>
          
          <div className="h-6 w-px bg-gray-300 mx-1"></div>

          {isDevMode && (
            <>
              <button 
                onClick={handleStartSession} 
                className="bg-green-50 text-green-700 px-3 py-2 rounded-lg text-sm font-medium hover:bg-green-100 transition-colors border border-green-200"
              >
                Start Session
              </button>
              <button 
                onClick={handleResetDevMode} 
                className="bg-red-50 text-red-700 px-3 py-2 rounded-lg text-sm font-medium hover:bg-red-100 transition-colors border border-red-200"
              >
                Reset Mock
              </button>
            </>
          )}

          <button 
            onClick={handleToggleDevMode} 
            className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors border ${isDevMode ? 'bg-purple-100 border-purple-200 text-purple-700 hover:bg-purple-200' : 'bg-gray-100 border-gray-200 text-gray-700 hover:bg-gray-200'}`}
          >
            {isDevMode ? 'DEV ON' : 'DEV OFF'}
          </button>
          
          <button
            onClick={handleResetDatabase}
            className="flex items-center text-sm px-4 py-2 rounded-lg font-medium shadow-sm transition-colors border bg-white border-red-200 hover:bg-red-50 text-red-600 hover:text-red-700 ml-2"
            title="Reset Database"
          >
            <RotateCcw size={16} className="mr-2" />
            Reset
          </button>
          
          <div className="h-6 w-px bg-gray-300 mx-1"></div>

          <button 
            onClick={() => setInboxLayout(inboxLayout === 'vertical' ? 'horizontal' : 'vertical')}
            className="p-2 ml-1 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors"
            title={inboxLayout === 'vertical' ? "Switch to Horizontal Inbox" : "Switch to Vertical Inbox"}
          >
            {inboxLayout === 'vertical' ? <Columns size={20} /> : <LayoutList size={20} />}
          </button>

          <button 
            onClick={() => {
                setShowTodoPanel(s => {
                    const newState = !s;
                    setPanelWidths(prev => {
                        const next = [...prev];
                        if (!newState) {
                            // Hiding todo panel -> give its width to Inbox
                            next[0] += next[1];
                            next[1] = 0;
                        } else {
                            // Showing todo panel -> take 20% back from Inbox
                            const take = Math.min(20, Math.max(0, next[0] - 20));
                            next[0] -= take;
                            next[1] = take;
                            // Ensure total is 100%
                            const total = next[0] + next[1] + next[2];
                            if (Math.abs(total - 100) > 0.01) {
                                next[0] += (100 - total);
                            }
                        }
                        return next;
                    });
                    return newState;
                });
            }}
            className={`p-2 ml-1 rounded-md transition-colors ${showTodoPanel ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
            title={showTodoPanel ? "Hide Todo Panel" : "Show Todo Panel"}
          >
            {showTodoPanel ? <PanelRightClose size={20} /> : <PanelRightOpen size={20} />}
          </button>

          <button 
            onClick={() => {
                setPanelWidths(prev => {
                    const next = [...prev];
                    if (showArchive) {
                        // Hiding archive -> give its width to the panel to its left
                        if (showTodoPanel) {
                            next[1] += next[2];
                        } else {
                            next[0] += next[2];
                        }
                        next[2] = 0;
                    } else {
                        // Showing archive -> take 10% from the left
                        const take = 10;
                        if (showTodoPanel) {
                            if (next[1] > take + 5) next[1] -= take;
                            else next[0] -= take;
                        } else {
                            next[0] -= take;
                        }
                        next[2] = take;
                    }
                    // Final sanity check sum to 100
                    const sum = next[0] + next[1] + next[2];
                    if (Math.abs(sum - 100) > 0.01) {
                        next[0] += (100 - sum);
                    }
                    return next;
                });
                setShowArchive(s => !s);
            }}
            className={`p-2 ml-1 rounded-md transition-colors ${showArchive ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
            title={showArchive ? "Hide Archive" : "Show Archive"}
          >
            <Archive size={20} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden h-full w-full relative">
        {/* Panel 1: Inbox */}
        <div 
            style={{ width: `${panelWidths[0]}%` }} 
            className="h-full flex flex-col bg-gray-50 overflow-hidden"
        >
          {viewingDetail && selectedThreadId ? (
            <div className="flex-1 w-full border-r border-gray-200 shadow-xl overflow-hidden relative">
              <ThreadDetail
                threadId={selectedThreadId}
                todoInfo={todoThreadMap[selectedThreadId!]}
                onCloseDetailedView={() => { setViewingDetail(false); setActiveAddForm(null); setEditingTodo(null); }}
                onCloseThread={() => handleCloseThread(selectedThreadId!)}
                onRefresh={() => { fetchThreads(); fetchTodos(); }}
                onOpenAddForm={handleOpenAddForm}
                onReopen={handleReopenThread}
                isWorkflowVisible={!!(activeAddForm || editingTodo)}
                onToggleWorkflow={() => handleToggleTaskEdit(selectedThreadId!)}
              />
            </div>
          ) : (
            <InboxList
                threads={activeThreads}
                selectedThreadId={selectedThreadId}
                onSelectThread={(id) => { setSelectedThreadId(id); setViewingDetail(true); }}
                todoThreadMap={todoThreadMap}
                onOpenAddModal={handleOpenAddForm}
                onResolve={handleResolveThread}
                layoutMode={inboxLayout}
            />
          )}
        </div>
        
        {/* Resizer 1 */}
        {showTodoPanel && (
            <div 
                onMouseDown={() => startResizing(0)} 
                className="w-1.5 cursor-col-resize hover:bg-indigo-400 bg-gray-200 z-20 flex-shrink-0 transition-colors" 
            />
        )}

        {/* Panel 2: Todo Workflow */}
        <div 
          style={{ width: showTodoPanel ? `${panelWidths[1]}%` : '0%', opacity: showTodoPanel ? 1 : 0, pointerEvents: showTodoPanel ? 'auto' : 'none', display: showTodoPanel ? 'flex' : 'none' }} 
          className="h-full flex flex-col border-r border-gray-200 bg-white relative transition-all duration-300"
        >
            {editingTodo ? (
              <TodoFormPanel 
                  initialStatus={editingTodo.todo.status}
                  initialData={{
                      task_name: editingTodo.todo.task_name || '',
                      task_description: editingTodo.todo.task_description || '',
                      deadline: editingTodo.todo.deadline,
                      status: editingTodo.todo.status,
                      points: editingTodo.todo.points || 0
                  }}
                  onCancel={() => setEditingTodo(null)}
                  onSave={handleSaveTodo}
              />
            ) : activeAddForm ? (
              <TodoFormPanel 
                  initialStatus={activeAddForm.initialStatus}
                  onCancel={() => setActiveAddForm(null)}
                  onSave={handleSaveTodo}
              />
            ) : (
              <TodoPanel
                todos={activeTodos}
                selectedThreadId={selectedThreadId}
                onSelectThread={(id) => { setSelectedThreadId(id); setViewingDetail(true); }}
                onSetDeadline={handleSetTodoDeadline}
                onSetStatus={handleSetTodoStatus}
                onRemove={handleRemoveTodo}
                sortBy="position"
                onSortChange={() => {}}
                onEdit={setEditingTodo}
                onDelete={handleRemoveTodo}
                onReorder={handleReorderTodo}
              />
            )}
        </div>

        {/* Resizer 2 */}
        {showArchive && (
            <div 
                onMouseDown={() => startResizing(1)} 
                className="w-1.5 cursor-col-resize hover:bg-amber-400 bg-gray-200 z-20 flex-shrink-0 transition-colors" 
            />
        )}

        {/* Panel 3: Archive */}
        {showArchive && (
          <div style={{ width: `${panelWidths[2]}%` }} className="h-full flex flex-col bg-white">
            <ArchivePanel 
              closedThreads={closedThreads}
              onSelectThread={(id) => { setSelectedThreadId(id); setViewingDetail(true); }}
            />
          </div>
        )}
      </div>

      {notification.visible && (
        <div className="fixed bottom-6 right-6 bg-gray-900 text-white px-6 py-4 rounded-xl shadow-2xl flex items-center space-x-4 text-sm font-medium z-[9999] animate-in slide-in-from-bottom border border-gray-700 min-w-[300px] justify-between">
            <div className="flex items-center space-x-3">
                <span className="text-xl">✅</span>
                <span>{notification.message}</span>
            </div>
            {notification.onUndo && (
                <button 
                    onClick={() => {
                        notification.onUndo?.();
                        setNotification(prev => ({ ...prev, visible: false }));
                    }}
                    className="bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-white/20 flex items-center gap-1.5"
                >
                    <RotateCcw size={14} />
                    Undo
                </button>
            )}
        </div>
      )}
    </div>
  );
}

export default App;
