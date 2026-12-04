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

const TZ = 'Asia/Phnom_Penh'

function formatWeekRange(weekStart: string): string {
  const monday = new Date(weekStart)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  return `${monday.toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' })} - ${sunday.toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' })}`
}

function isValidWeekSlug(s: string): boolean {
  const match = s.match(/^\d{4}-\d{2}-\d{2}$/)
  if (!match) return false
  const d = new Date(s)
  return !isNaN(d.getTime())
}

export default function WeeklyPlanSlugPage() {
  const params = useParams<{ slug: string }>()
  const router = useRouter()
  const slug = params?.slug ?? ''
  const weekStart = slug
  const weekLabel = isValidWeekSlug(slug) ? formatWeekRange(slug) : ''

  const [isLoading, setIsLoading] = useState(true)
  const [items, setItems] = useState<TaskBoardItem[]>([])
  const [isSaving, setIsSaving] = useState(false)

  const fetchWeekData = useCallback(async () => {
    if (!isValidWeekSlug(weekStart)) return
    try {
      const db = getFirestore()
      const user = auth.currentUser
      if (!user) return

      const q = query(collection(db, 'weekly'), where('weekStart', '==', weekStart))
      const querySnapshot = await getDocs(q)

      const parsed = querySnapshot.docs.map((d) => {
        const data = d.data()
        return {
          id: d.id,
          name: (data.title as string) || '',
          description: (data.description as string) || undefined,
          status: normalizePeriodTaskStatus(data.status),
        }
      })

      setItems(parsed)
    } catch (error) {
      console.error('Error fetching week plans:', error)
    } finally {
      setIsLoading(false)
    }
  }, [weekStart])

  useEffect(() => {
    if (!isValidWeekSlug(slug)) {
      setIsLoading(false)
      return
    }
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (!user) {
        router.push('/login')
      } else {
        fetchWeekData()
      }
    })
    return () => unsubscribe()
  }, [router, slug, fetchWeekData])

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

      const docRef = await addDoc(collection(db, 'weekly'), {
        title: name,
        description: description.trim() || null,
        weekStart,
        planType: 'weekly',
        status,
        createdAt: new Date(),
      })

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
      await fetchWeekData()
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
      await updateDoc(doc(db, 'weekly', id), {
        title: patch.name,
        description: patch.description?.trim() || null,
        status: patch.status,
      })
    } catch (error) {
      console.error('Error updating plan:', error)
      setItems(prevItems)
      await fetchWeekData()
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
      await deleteDoc(doc(db, 'weekly', id))
    } catch (error) {
      console.error('Error deleting plan:', error)
      setItems(prevItems)
      await fetchWeekData()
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
      await updateDoc(doc(db, 'weekly', id), { status })
    } catch (error) {
      console.error('Error updating plan status:', error)
      setItems(prevItems)
      await fetchWeekData()
    } finally {
      setIsSaving(false)
    }
  }

  if (!isValidWeekSlug(slug)) {
    return (
      <div className="min-h-screen bg-[#fafaf9] flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-stone-400 mb-4">Invalid week</p>
          <Link href="/task/weekly" className="text-emerald-600 hover:underline">
            Back to weeks
          </Link>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return <Loading />
  }

  return (
    <div className="min-h-screen bg-[#fafaf9]">
      <div className="px-5 py-8 space-y-5">
        <div>
          <Link
            href="/task/weekly"
            className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-900 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Weekly calendar
          </Link>
        </div>

        <div>
          <h1 className="text-xl font-bold text-stone-900">{weekLabel}</h1>
          <p className="text-sm text-stone-400 mt-1">
            {total > 0 ? `${completed}/${total} tasks completed` : 'No tasks planned for this week'}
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