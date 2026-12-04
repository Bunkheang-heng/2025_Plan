import type { TaskBoardStatus } from '@/lib/periodTaskStatus'

export type { TaskBoardStatus }

export type TaskBoardItem = {
  id: string
  name: string
  description?: string
  status: TaskBoardStatus
}