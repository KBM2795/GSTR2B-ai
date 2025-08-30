"use client"

import { LogsContent } from "@/components/logs-content"
import { DashboardLayout } from "@/components/dashboard-layout"

export default function LogsPage() {
  return (
    <DashboardLayout activeTab="logs">
      <LogsContent />
    </DashboardLayout>
  )
}
