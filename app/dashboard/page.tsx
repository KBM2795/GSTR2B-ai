"use client"

import { DashboardContent } from "@/components/dashboard-content"
import { DashboardLayout } from "@/components/dashboard-layout"

export default function DashboardPage() {
  return (
    <DashboardLayout activeTab="dashboard">
      {({ config }) => <DashboardContent config={config} />}
    </DashboardLayout>
  )
}
