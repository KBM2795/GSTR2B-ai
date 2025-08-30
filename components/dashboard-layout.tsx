"use client"

import { useState, useEffect, ReactNode } from "react"
import { useAuth } from "@/components/auth-provider"
import { DashboardSidebar } from "@/components/dashboard-sidebar"

interface AppConfig {
  excelPath: string
  storagePath: string
  webhookUrl: string
}

interface DashboardLayoutProps {
  children: ReactNode | ((props: { config: AppConfig; onConfigUpdate: (config: AppConfig) => void }) => ReactNode)
  activeTab: string
}

export function DashboardLayout({ children, activeTab }: DashboardLayoutProps) {
  const { user, loading } = useAuth()
  const [config, setConfig] = useState<AppConfig>({ excelPath: "", storagePath: "", webhookUrl: "" })

  useEffect(() => {
    const savedConfig = localStorage.getItem("appConfig") || localStorage.getItem("gstr2bConfig")
    if (savedConfig) {
      const parsedConfig = JSON.parse(savedConfig)
      setConfig(parsedConfig)
    }
  }, [])

  const handleConfigUpdate = (newConfig: AppConfig) => {
    setConfig(newConfig)
    localStorage.setItem("appConfig", JSON.stringify(newConfig))
    localStorage.setItem("gstr2bConfig", JSON.stringify(newConfig))
  }

  // Show loading state while checking authentication
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    )
  }

  // This will be handled by middleware, but just in case
  if (!user) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center">
          <p className="text-muted-foreground">Please log in to continue.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-background">
      <DashboardSidebar activeTab={activeTab} />
      <main className="flex-1 p-6 overflow-auto">
        {/* Pass config and update handler to children */}
        {typeof children === 'function' 
          ? children({ config, onConfigUpdate: handleConfigUpdate })
          : children
        }
      </main>
    </div>
  )
}
