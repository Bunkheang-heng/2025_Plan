'use client'
import React, { useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { auth } from '../../../../firebase'
import { doc, getDoc, getFirestore, updateDoc } from 'firebase/firestore'
import { Loading } from '@/components'
import { Feature, Project } from '@/components/projects'
import { getStatusColor, getTypeIcon } from '@/components/projects'
import { TaskBoard } from '@/components/tasks/TaskBoard'
import type { TaskBoardStatus } from '@/components/tasks/types'

const createFeatureId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
const sanitizeFeatures = (items: Feature[]): Feature[] => {
  return items.map((item) => ({
    id: item.id,
    name: item.name,
    status: item.status,
    description: item.description ? item.description : '',
  }))
}

export default function WorkingProjectDetailPage() {
  const router = useRouter()
  const params = useParams<{ projectId: string }>()
  const projectId = params?.projectId
  const [isLoading, setIsLoading] = useState(true)
  const [project, setProject] = useState<Project | null>(null)
  const [features, setFeatures] = useState<Feature[]>([])
  const [isSaving, setIsSaving] = useState(false)

  const fetchProject = useCallback(async () => {
    const user = auth.currentUser
    if (!user || !projectId) return
    const db = getFirestore()
    const ref = doc(db, 'projects', projectId)
    const snap = await getDoc(ref)
    if (!snap.exists()) {
      setProject(null)
      setFeatures([])
      return
    }
    const data = snap.data() as Project
    setProject({
      ...data,
      id: snap.id,
      features: data.features || [],
      createdAt: (data as any).createdAt?.toDate ? (data as any).createdAt.toDate() : new Date(),
      updatedAt: (data as any).updatedAt?.toDate ? (data as any).updatedAt.toDate() : new Date(),
    })
    setFeatures(data.features || [])
  }, [projectId])

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (!user) {
        router.push('/login')
      } else {
        fetchProject().finally(() => setIsLoading(false))
      }
    })
    return () => unsubscribe()
  }, [fetchProject, router])

  const persistFeatures = async (nextFeatures: Feature[]) => {
    if (!projectId) return
    setIsSaving(true)
    try {
      const sanitized = sanitizeFeatures(nextFeatures)
      const db = getFirestore()
      await updateDoc(doc(db, 'projects', projectId), {
        features: sanitized,
        updatedAt: new Date(),
      })
      setFeatures(sanitized)
    } catch (error) {
      console.error('Error updating project tasks:', error)
      alert('Failed to update tasks')
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) return <Loading />
  if (!project) {
    return (
      <div className="min-h-screen bg-[#fafaf9] flex items-center justify-center">
        <p className="text-sm text-stone-400">Project not found.</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#fafaf9]">
      <div className="px-5 py-8 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <button
            type="button"
            onClick={() => router.push('/working_project')}
            className="flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-900 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Projects
          </button>
          <span className={`text-xs px-2 py-0.5 rounded-md font-medium border ${getStatusColor(project.status)}`}>
            {project.status.replace('-', ' ')}
          </span>
        </div>

        {/* Project info */}
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <div className="flex items-start gap-4">
            <div className="p-2.5 rounded-lg bg-stone-100 border border-stone-200 text-stone-500 flex-shrink-0">
              {getTypeIcon(project.type)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-xl font-bold text-stone-900">{project.name}</h1>
                <span className="text-xs text-stone-400 capitalize">{project.type}</span>
              </div>
              {project.description && <p className="text-sm text-stone-600 mt-2 leading-relaxed">{project.description}</p>}
              {project.techStack?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {project.techStack.map((tech) => (
                    <span key={tech} className="px-2 py-0.5 rounded text-xs bg-stone-100 border border-stone-200 text-stone-600">{tech}</span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <TaskBoard
          items={features.map((f) => ({
            id: f.id,
            name: f.name,
            description: f.description,
            status: (f.status || 'next') as TaskBoardStatus,
          }))}
          isSaving={isSaving}
          onCreate={async ({ name, description, status }) => {
            const nextFeatures: Feature[] = [
              ...features,
              {
                id: createFeatureId(),
                name,
                description: description.trim() || undefined,
                status,
              },
            ]
            await persistFeatures(nextFeatures)
          }}
          onUpdate={async (id, patch) => {
            const nextFeatures = features.map((f) =>
              f.id === id
                ? {
                    ...f,
                    name: patch.name,
                    description: patch.description?.trim() || undefined,
                    status: patch.status,
                  }
                : f
            )
            await persistFeatures(nextFeatures)
          }}
          onDelete={async (id) => {
            await persistFeatures(features.filter((f) => f.id !== id))
          }}
          onStatusChange={async (id, status) => {
            const nextFeatures = features.map((f) => (f.id === id ? { ...f, status } : f))
            await persistFeatures(nextFeatures)
          }}
        />
      </div>
    </div>
  )
}