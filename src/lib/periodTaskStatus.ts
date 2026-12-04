export type TaskBoardStatus = 'next' | 'in-progress' | 'done'

export function normalizePeriodTaskStatus(raw: unknown): TaskBoardStatus {
  if (raw === 'next' || raw === 'in-progress' || raw === 'done') return raw
  if (raw === 'Done') return 'done'
  if (raw === 'Not Started') return 'next'
  if (raw === 'In Progress') return 'in-progress'
  return 'next'
}

export function isPeriodTaskDone(raw: unknown): boolean {
  return normalizePeriodTaskStatus(raw) === 'done'
}