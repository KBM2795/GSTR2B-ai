"use client"

import { useAuth } from "@/components/auth-provider"
import { useRouter } from "next/navigation"
import { useState, useEffect } from 'react'

interface SetupWizardProps {
  onComplete: (config: { excelPath: string; storagePath: string; webhookUrl: string }) => void
}

interface AppConfig {
  excelPath: string
  storagePath: string
  webhookUrl: string
}

export default function SetupPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [SetupWizard, setSetupWizard] = useState<React.ComponentType<SetupWizardProps> | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Dynamically import the SetupWizard component on the client side
    const loadSetupWizard = async () => {
      try {
        const module = await import("@/components/setup-wizard-fixed")
        console.log('Imported module:', module)
        console.log('Module default:', module.default)
        console.log('Type of default:', typeof module.default)
        
        if (module.default && typeof module.default === 'function') {
          setSetupWizard(() => module.default)
        } else {
          console.error('Invalid component type:', typeof module.default, module.default)
        }
      } catch (error) {
        console.error('Failed to load SetupWizard:', error)
      } finally {
        setIsLoading(false)
      }
    }

    loadSetupWizard()
  }, [])

  const handleSetupComplete = (config: AppConfig) => {
    localStorage.setItem("appConfig", JSON.stringify(config))
    // Redirect to dashboard after setup completion
    router.push("/dashboard")
  }

  // Show loading state while checking authentication
  if (loading || isLoading) {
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

  if (!SetupWizard) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center">
          <p className="text-muted-foreground">Failed to load setup wizard.</p>
        </div>
      </div>
    )
  }

  return <SetupWizard onComplete={handleSetupComplete} />
}
