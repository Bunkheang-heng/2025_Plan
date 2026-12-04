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

function parseSlug(s: string): { year: number; monthIndex: number } | null {
  const match = s.match(/^(\d{4})-(\d{1,2})$/)
  if (!match) return null
  const year = parseInt(match[1], 10)
  const monthIndex = parseInt(match[2], 10) - 1
  if (monthIndex < 0 || monthIndex > 11) return null
  return { year, monthIndex }
}

export default function MonthlyPlanSlugPage() {
  const params = useParams<{ slug: string }>()
  const router = useRouter()
  const slug = params?.slug ?? ''

  const parsed = parseSlug(slug)
  const selectedMonthKey = parsed
    ? new Date(parsed.year, parsed.monthIndex, 1, 12).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        timeZone: TZ,
      })
    : ''
  const selectedMonthLegacy = parsed
    ? new Date(parsed.year, parsed.monthIndex, 1, 12).toLocaleDateString('en-US', {
        month: 'long',
        timeZone: TZ,
      })
    : ''

  const [isLoading, setIsLoading] = useState(true)
  const [items, setItems] = useState<TaskBoardItem[]>([])
  const [isSaving, setIsSaving] = useState(false)

  const fetchMonthData = useCallback(async () => {
    if (!selectedMonthKey) return
    try {
      const db = getFirestore()
      const user = auth.currentUser
      if (!user) return

      const [snapshotNew, snapshotLegacy] = await Promise.all([
        getDocs(query(collection(db, 'monthly'), where('month', '==', selectedMonthKey))),
        getDocs(query(collection(db, 'monthly'), where('month', '==', selectedMonthLegacy))),
      ])

      const merged = new Map<string, TaskBoardItem>()
      for (const snap of [snapshotNew, snapshotLegacy]) {
        snap.docs.forEach((d) => {
          const data = d.data()
          merged.set(d.id, {
            id: d.id,
            name: (data.title as string) || '',
            description: (data.description as string) || undefined,
            status: normalizePeriodTaskStatus(data.status),
          })
        })
      }

      setItems(Array.from(merged.values()))
    } catch (error) {
      console.error('Error fetching month plans:', error)
    } finally {
      setIsLoading(false)
    }
  }, [selectedMonthKey, selectedMonthLegacy])

  useEffect(() => {
    if (!parsed) {
      setIsLoading(false)
      return
    }
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (!user) {
        router.push('/login')
      } else {
        setIsLoading(true)
        fetchMonthData()
      }
    })
    return () => unsubscribe()
  }, [router, parsed, fetchMonthData])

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

      const docRef = await addDoc(collection(db, 'monthly'), {
        title: name,
        description: description.trim() || null,
        month: selectedMonthKey,
        planType: 'monthly',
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
      await fetchMonthData()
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
      await updateDoc(doc(db, 'monthly', id), {
        title: patch.name,
        description: patch.description?.trim() || null,
        status: patch.status,
      })
    } catch (error) {
      console.error('Error updating plan:', error)
      setItems(prevItems)
      await fetchMonthData()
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
      await deleteDoc(doc(db, 'monthly', id))
    } catch (error) {
      console.error('Error deleting plan:', error)
      setItems(prevItems)
      await fetchMonthData()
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
      await updateDoc(doc(db, 'monthly', id), { status })
    } catch (error) {
      console.error('Error updating plan status:', error)
      setItems(prevItems)
      await fetchMonthData()
    } finally {
      setIsSaving(false)
    }
  }

  if (!parsed) {
    return (
      <div className="min-h-screen bg-[#fafaf9] flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-stone-400 mb-4">Invalid month</p>
          <Link href="/task/monthly" className="text-emerald-600 hover:underline">
            Back to months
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
            href="/task/monthly"
            className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-900 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Monthly calendar
          </Link>
        </div>

        <div>
          <h1 className="text-xl font-bold text-stone-900">{selectedMonthKey}</h1>
          <p className="text-sm text-stone-400 mt-1">
            {total > 0 ? `${completed}/${total} tasks completed` : 'No tasks planned for this month'}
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