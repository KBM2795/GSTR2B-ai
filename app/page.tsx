"use client"

import { useEffect } from "react"
import { useAuth } from "@/components/auth-provider"
import { useRouter } from "next/navigation"

export default function HomePage() {
  const { user, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!loading && user) {
      // Check if setup is complete
      const savedConfig = localStorage.getItem("appConfig")
      if (savedConfig) {
        const parsedConfig = JSON.parse(savedConfig)
        if (parsedConfig.excelPath && parsedConfig.storagePath && parsedConfig.webhookUrl) {
          // Setup is complete, redirect to dashboard
          router.push("/dashboard")
        } else {
          // Setup is incomplete, redirect to setup
          router.push("/setup")
        }
      } else {
        // No config found, redirect to setup
        router.push("/setup")
      }
    }
  }, [user, loading, router])

  // Show loading state while checking authentication and redirecting
  if (loading || user) {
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

  return null
}
