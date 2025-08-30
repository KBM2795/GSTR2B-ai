"use client"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/components/auth-provider"
import { LayoutDashboard, FileText, Settings, LogOut, User } from "lucide-react"
import { useRouter, usePathname } from "next/navigation"
import Image from "next/image"

interface SidebarProps {
  activeTab?: string
}

export function DashboardSidebar({ activeTab }: SidebarProps) {
  const { user, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  const tabs = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
    { id: "logs", label: "Logs", icon: FileText, path: "/logs" },
    { id: "settings", label: "Settings", icon: Settings, path: "/settings" },
  ]

  const handleTabClick = (tab: any) => {
    router.push(tab.path)
  }

  const getActiveTab = () => {
    if (activeTab) return activeTab
    
    // Determine active tab from pathname
    if (pathname.startsWith('/dashboard')) return 'dashboard'
    if (pathname.startsWith('/logs')) return 'logs'
    if (pathname.startsWith('/settings')) return 'settings'
    return 'dashboard'
  }

  const currentActiveTab = getActiveTab()

  const handleLogout = async () => {
    await logout()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="w-64 bg-sidebar border-r border-sidebar-border h-screen flex flex-col">
      {/* Header */}
      <div className="p-6 border-b border-sidebar-border">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 relative flex-shrink-0">
            <Image
              src="/icon.png"
              alt="GSTR2B Tool Logo"
              fill
              className="object-contain"
              sizes="32px"
            />
          </div>
          <div>
            <h1 className="font-serif text-lg font-bold text-sidebar-foreground">GSTR2B Tool</h1>
            <p className="text-xs text-sidebar-foreground/60">Excel Automation</p>
          </div>
        </div>
      </div>

      {/* User Info */}
      {user && (
        <div className="p-4 border-b border-sidebar-border">
          <div className="flex items-center space-x-3 p-3 bg-sidebar-accent/50 rounded-lg">
            <div className="w-8 h-8 bg-sidebar-primary rounded-full flex items-center justify-center">
              <User className="h-4 w-4 text-sidebar-primary-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-sidebar-foreground truncate">
                {user.name}
              </div>
              <div className="text-xs text-sidebar-foreground/60 truncate">
                ID: {user.id}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 p-4">
        <div className="space-y-1">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = currentActiveTab === tab.id
            return (
              <Button
                key={tab.id}
                variant={isActive ? "default" : "ghost"}
                className={cn(
                  "w-full justify-start h-10 px-3",
                  isActive 
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm" 
                    : "text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent",
                )}
                onClick={() => handleTabClick(tab)}
              >
                <Icon className="mr-3 h-4 w-4" />
                <span className="font-medium">{tab.label}</span>
              </Button>
            )
          })}
        </div>
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-sidebar-border">
        <Button
          variant="ghost"
          className="w-full justify-start h-10 px-3 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
          onClick={handleLogout}
        >
          <LogOut className="mr-3 h-4 w-4" />
          <span className="font-medium">Logout</span>
        </Button>
      </div>
    </div>
  )
}
