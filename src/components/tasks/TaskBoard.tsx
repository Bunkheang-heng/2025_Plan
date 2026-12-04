'use client'

import React, { useMemo, useState } from 'react'
import { getFeatureStatusColor } from '@/components/projects'
import type { TaskBoardItem, TaskBoardStatus } from './types'

const statusColumns: Array<{ key: TaskBoardStatus; label: string; helper: string }> = [
  { key: 'next', label: 'Next', helper: 'Planned tasks' },
  { key: 'in-progress', label: 'In Progress', helper: 'Currently working' },
  { key: 'done', label: 'Done', helper: 'Completed tasks' },
]

const inputClass =
  'w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors'

function formatStatusLabel(status: TaskBoardStatus): string {
  if (status === 'in-progress') return 'In Progress'
  return status.charAt(0).toUpperCase() + status.slice(1)
}

export type TaskBoardProps = {
  items: TaskBoardItem[]
  isSaving?: boolean
  headerLeft?: React.ReactNode
  headerRight?: React.ReactNode
  onCreate: (input: { name: string; description: string; status: TaskBoardStatus }) => Promise<void> | void
  onUpdate: (id: string, patch: { name: string; description?: string; status: TaskBoardStatus }) => Promise<void> | void
  onDelete: (id: string) => Promise<void> | void
  onStatusChange: (id: string, status: TaskBoardStatus) => Promise<void> | void
}

export function TaskBoard({
  items,
  isSaving = false,
  headerLeft,
  headerRight,
  onCreate,
  onUpdate,
  onDelete,
  onStatusChange,
}: TaskBoardProps) {
  const [newTask, setNewTask] = useState({
    name: '',
    description: '',
    status: 'next' as TaskBoardStatus,
  })
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState({ name: '', description: '', status: 'next' as TaskBoardStatus })
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<TaskBoardStatus | null>(null)

  const groupedItems = useMemo(() => {
    const grouped: Record<TaskBoardStatus, TaskBoardItem[]> = {
      next: [],
      'in-progress': [],
      done: [],
    }
    items.forEach((item) => {
      const key = (item.status || 'next') as TaskBoardStatus
      grouped[key].push(item)
    })
    return grouped
  }, [items])

  const handleAddTask = async () => {
    const name = newTask.name.trim()
    if (!name) return
    await onCreate({
      name,
      description: newTask.description.trim(),
      status: newTask.status,
    })
    setNewTask({ name: '', description: '', status: newTask.status })
    setIsAddTaskOpen(false)
  }

  const closeAddTaskModal = () => {
    setIsAddTaskOpen(false)
    setNewTask((prev) => ({ ...prev, name: '', description: '' }))
  }

  const handleDrop = async (targetStatus: TaskBoardStatus) => {
    if (!draggedId) return
    const item = items.find((i) => i.id === draggedId)
    if (!item || item.status === targetStatus) {
      setDraggedId(null)
      setDragOverColumn(null)
      return
    }
    setDraggedId(null)
    setDragOverColumn(null)
    await onStatusChange(draggedId, targetStatus)
  }

  const startEditTask = (item: TaskBoardItem) => {
    setEditingTaskId(item.id)
    setEditDraft({
      name: item.name,
      description: item.description || '',
      status: (item.status || 'next') as TaskBoardStatus,
    })
  }

  const saveEditTask = async () => {
    if (!editingTaskId) return
    const name = editDraft.name.trim()
    if (!name) return
    await onUpdate(editingTaskId, {
      name,
      description: editDraft.description.trim() || undefined,
      status: editDraft.status,
    })
    setEditingTaskId(null)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center min-w-0">{headerLeft}</div>
        <div className="flex items-center gap-2">
          {isSaving && <span className="text-xs text-stone-400">Saving...</span>}
          {headerRight}
          <button
            type="button"
            onClick={() => setIsAddTaskOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Add Task
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {statusColumns.map((column) => (
          <div
            key={column.key}
            className={`bg-white border rounded-xl flex flex-col transition-colors duration-150 ${
              dragOverColumn === column.key ? 'border-emerald-400 bg-emerald-50/40' : 'border-stone-200'
            }`}
            style={{ minHeight: '480px' }}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOverColumn(column.key)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverColumn(null)
            }}
            onDrop={() => handleDrop(column.key)}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100">
              <div>
                <p className="text-sm font-semibold text-stone-900">{column.label}</p>
                <p className="text-xs text-stone-400">{column.helper}</p>
              </div>
              <span className="text-xs text-stone-400 font-medium">{groupedItems[column.key].length}</span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {groupedItems[column.key].length === 0 ? (
                <div
                  className={`h-16 flex items-center justify-center rounded-lg border-2 border-dashed transition-colors ${
                    dragOverColumn === column.key ? 'border-emerald-300 text-emerald-400' : 'border-stone-100 text-stone-300'
                  }`}
                >
                  <p className="text-xs">{draggedId ? 'Drop here' : 'No tasks'}</p>
                </div>
              ) : (
                groupedItems[column.key].map((item) => (
                  <div
                    key={item.id}
                    draggable={editingTaskId !== item.id}
                    onDragStart={() => setDraggedId(item.id)}
                    onDragEnd={() => {
                      setDraggedId(null)
                      setDragOverColumn(null)
                    }}
                    className={`group bg-stone-50 border border-stone-200 rounded-lg p-3 transition-opacity ${
                      draggedId === item.id ? 'opacity-40 cursor-grabbing' : 'cursor-grab'
                    }`}
                  >
                    {editingTaskId === item.id ? (
                      <div className="space-y-2">
                        <input
                          value={editDraft.name}
                          onChange={(e) => setEditDraft((prev) => ({ ...prev, name: e.target.value }))}
                          className={inputClass}
                          autoFocus
                        />
                        <textarea
                          value={editDraft.description}
                          onChange={(e) => setEditDraft((prev) => ({ ...prev, description: e.target.value }))}
                          rows={2}
                          className={`${inputClass} resize-none text-xs`}
                          placeholder="Description (optional)"
                        />
                        <select
                          value={editDraft.status}
                          onChange={(e) =>
                            setEditDraft((prev) => ({ ...prev, status: e.target.value as TaskBoardStatus }))
                          }
                          className={inputClass}
                        >
                          <option value="next">Next</option>
                          <option value="in-progress">In Progress</option>
                          <option value="done">Done</option>
                        </select>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={saveEditTask}
                            disabled={isSaving}
                            className="flex-1 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-md hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTaskId(null)}
                            className="flex-1 py-1.5 border border-stone-200 text-stone-600 text-xs font-medium rounded-md hover:bg-stone-100 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <p className="text-sm font-semibold text-stone-900 leading-snug">{item.name}</p>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border flex-shrink-0 ${getFeatureStatusColor(item.status)}`}
                          >
                            {formatStatusLabel(item.status)}
                          </span>
                        </div>
                        {item.description && (
                          <p className="text-xs text-stone-500 mt-1 leading-relaxed">{item.description}</p>
                        )}
                        <div className="flex items-center justify-end gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              startEditTask(item)
                            }}
                            className="p-1 rounded text-stone-400 hover:text-stone-700 hover:bg-stone-200 transition-colors"
                            title="Edit"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              void onDelete(item.id)
                            }}
                            className="p-1 rounded text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Delete"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>

      {isAddTaskOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeAddTaskModal}
        >
          <div
            className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900">Add Task</h2>
              <button
                type="button"
                onClick={closeAddTaskModal}
                className="p-1.5 hover:bg-stone-100 rounded-lg text-stone-400 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-500 uppercase tracking-wide mb-1.5">
                  Task name *
                </label>
                <input
                  value={newTask.name}
                  onChange={(e) => setNewTask((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Create login screen"
                  className={inputClass}
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-500 uppercase tracking-wide mb-1.5">
                  Description (optional)
                </label>
                <textarea
                  value={newTask.description}
                  onChange={(e) => setNewTask((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Add more detail..."
                  rows={2}
                  className={`${inputClass} resize-none`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-500 uppercase tracking-wide mb-1.5">Status</label>
                <select
                  value={newTask.status}
                  onChange={(e) => setNewTask((prev) => ({ ...prev, status: e.target.value as TaskBoardStatus }))}
                  className={inputClass}
                >
                  <option value="next">Next</option>
                  <option value="in-progress">In Progress</option>
                  <option value="done">Done</option>
                </select>
              </div>
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={closeAddTaskModal}
                className="flex-1 py-2 border border-stone-200 text-stone-600 hover:bg-stone-50 text-sm font-medium rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleAddTask()}
                disabled={isSaving || !newTask.name.trim()}
                className="flex-1 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {isSaving ? 'Saving...' : 'Add Task'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}