"use client"

import { useState, useEffect } from 'react'
import { X, AlertTriangle, CheckCircle, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ToastProps {
  id: string
  title: string
  description?: string
  type: 'success' | 'error' | 'warning' | 'info'
  duration?: number
  onClose?: () => void
}

interface ToastContextType {
  toasts: ToastProps[]
  addToast: (toast: Omit<ToastProps, 'id'>) => void
  removeToast: (id: string) => void
}

const toastContext = {
  toasts: [] as ToastProps[],
  listeners: [] as ((toasts: ToastProps[]) => void)[],
  
  addToast(toast: Omit<ToastProps, 'id'>) {
    const id = Math.random().toString(36).slice(2)
    const newToast = { ...toast, id }
    this.toasts.push(newToast)
    this.notifyListeners()
    
    // Auto remove after duration
    if (toast.duration !== 0) {
      setTimeout(() => {
        this.removeToast(id)
      }, toast.duration || 5000)
    }
  },
  
  removeToast(id: string) {
    this.toasts = this.toasts.filter(t => t.id !== id)
    this.notifyListeners()
  },
  
  notifyListeners() {
    this.listeners.forEach(listener => listener([...this.toasts]))
  },
  
  subscribe(listener: (toasts: ToastProps[]) => void) {
    this.listeners.push(listener)
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener)
    }
  }
}

export function useToast() {
  const [toasts, setToasts] = useState<ToastProps[]>([])
  
  useEffect(() => {
    return toastContext.subscribe(setToasts)
  }, [])
  
  return {
    toasts,
    toast: toastContext.addToast.bind(toastContext),
    removeToast: toastContext.removeToast.bind(toastContext)
  }
}

function Toast({ toast, onClose }: { toast: ToastProps; onClose: () => void }) {
  const icons = {
    success: CheckCircle,
    error: AlertTriangle,
    warning: AlertTriangle,
    info: Info
  }
  
  const Icon = icons[toast.type]
  
  return (
    <div className={cn(
      "flex items-start space-x-3 w-full max-w-sm p-4 rounded-lg shadow-lg border",
      toast.type === 'success' && "bg-green-50 border-green-200 text-green-800",
      toast.type === 'error' && "bg-red-50 border-red-200 text-red-800",
      toast.type === 'warning' && "bg-orange-50 border-orange-200 text-orange-800",
      toast.type === 'info' && "bg-blue-50 border-blue-200 text-blue-800"
    )}>
      <Icon className="h-5 w-5 flex-shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <div className="font-medium">{toast.title}</div>
        {toast.description && (
          <div className="text-sm opacity-90 mt-1">{toast.description}</div>
        )}
      </div>
      <button
        onClick={onClose}
        className="flex-shrink-0 ml-2 opacity-60 hover:opacity-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

export function ToastContainer() {
  const { toasts, removeToast } = useToast()
  
  if (toasts.length === 0) return null
  
  return (
    <div className="fixed top-4 right-4 z-50 space-y-2">
      {toasts.map(toast => (
        <Toast
          key={toast.id}
          toast={toast}
          onClose={() => removeToast(toast.id)}
        />
      ))}
    </div>
  )
}
