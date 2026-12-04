'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Loading } from '@/components'
import { auth } from '../../../../../firebase'
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  addDoc,
  deleteDoc,
} from 'firebase/firestore'
import { TaskBoard } from '@/components/tasks/TaskBoard'
import type { TaskBoardItem, TaskBoardStatus } from '@/components/tasks/types'
import { normalizePeriodTaskStatus } from '@/lib/periodTaskStatus'

export default function DailyPlanDatePage() {
  const params = useParams<{ date: string }>()
  const router = useRouter()
  const dateStr = params?.date ?? ''
  const [isLoading, setIsLoading] = useState(true)
  const [items, setItems] = useState<TaskBoardItem[]>([])
  const [maxOrder, setMaxOrder] = useState(-1)
  const [isSaving, setIsSaving] = useState(false)

  const fetchDayData = useCallback(async () => {
    if (!dateStr) return
    try {
      const db = getFirestore()
      const user = auth.currentUser
      if (!user) return

      const q = query(collection(db, 'daily'), where('date', '==', dateStr))
      const querySnapshot = await getDocs(q)

      const parsed = querySnapshot.docs.map((d) => {
        const data = d.data()
        return {
          id: d.id,
          name: (data.title as string) || '',
          description: (data.description as string) || undefined,
          status: normalizePeriodTaskStatus(data.status),
          order: typeof data.order === 'number' ? data.order : 999,
        }
      })

      parsed.sort((a, b) => a.order - b.order)

      const orderValues = querySnapshot.docs.map((d) => {
        const o = d.data().order
        return typeof o === 'number' ? o : 0
      })
      setMaxOrder(orderValues.length > 0 ? Math.max(...orderValues) : -1)
      setItems(
        parsed.map(({ id, name, description, status }) => ({
          id,
          name,
          description,
          status,
        }))
      )
    } catch (error) {
      console.error('Error fetching day plans:', error)
    } finally {
      setIsLoading(false)
    }
  }, [dateStr])

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (!user) {
        router.push('/login')
      } else {
        fetchDayData()
      }
    })
    return () => unsubscribe()
  }, [router, fetchDayData])

  const dateLabel = dateStr
    ? new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Invalid date'

  const completed = items.filter((i) => i.status === 'done').length
  const total = items.length

  const handleCreate = async ({
    name,
    description,
    status,
  }: {
    name: string
    description: string
    status: TaskBoardStatus
  }) => {
    setIsSaving(true)
    try {
      const db = getFirestore()
      const user = auth.currentUser
      if (!user) return

      const nextOrder = maxOrder + 1
      const docRef = await addDoc(collection(db, 'daily'), {
        title: name,
        description: description.trim() || null,
        date: dateStr,
        planType: 'daily',
        status,
        order: nextOrder,
        createdAt: new Date(),
      })

      setMaxOrder(nextOrder)
      setItems((prev) => [
        ...prev,
        {
          id: docRef.id,
          name,
          description: description.trim() || undefined,
          status,
        },
      ])
    } catch (error) {
      console.error('Error adding plan:', error)
      await fetchDayData()
    } finally {
      setIsSaving(false)
    }
  }

  const handleUpdate = async (
    id: string,
    patch: { name: string; description?: string; status: TaskBoardStatus }
  ) => {
    const prevItems = items
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              name: patch.name,
              description: patch.description,
              status: patch.status,
            }
          : item
      )
    )
    setIsSaving(true)
    try {
      const db = getFirestore()
      await updateDoc(doc(db, 'daily', id), {
        title: patch.name,
        description: patch.description?.trim() || null,
        status: patch.status,
      })
    } catch (error) {
      console.error('Error updating plan:', error)
      setItems(prevItems)
      await fetchDayData()
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    const prevItems = items
    setItems((prev) => prev.filter((item) => item.id !== id))
    setIsSaving(true)
    try {
      const db = getFirestore()
      await deleteDoc(doc(db, 'daily', id))
    } catch (error) {
      console.error('Error deleting plan:', error)
      setItems(prevItems)
      await fetchDayData()
    } finally {
      setIsSaving(false)
    }
  }

  const handleStatusChange = async (id: string, status: TaskBoardStatus) => {
    const prevItems = items
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)))
    setIsSaving(true)
    try {
      const db = getFirestore()
      await updateDoc(doc(db, 'daily', id), { status })
    } catch (error) {
      console.error('Error updating plan status:', error)
      setItems(prevItems)
      await fetchDayData()
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return <Loading />
  }

  return (
    <div className="min-h-screen bg-[#fafaf9]">
      <div className="px-5 py-8 space-y-5">
        <div>
          <Link
            href="/task/daily"
            className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-900 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Daily calendar
          </Link>
        </div>

        <div>
          <h1 className="text-xl font-bold text-stone-900">{dateLabel}</h1>
          <p className="text-sm text-stone-400 mt-1">
            {total > 0 ? `${completed}/${total} tasks completed` : 'No tasks planned for this day'}
          </p>
        </div>

        <TaskBoard
          items={items}
          isSaving={isSaving}
          onCreate={handleCreate}
          onUpdate={handleUpdate}
          onDelete={handleDelete}
          onStatusChange={handleStatusChange}
        />
      </div>
    </div>
  )
}