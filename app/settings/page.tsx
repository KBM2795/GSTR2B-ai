"use client"

import { SettingsContent } from "@/components/settings-content"
import { DashboardLayout } from "@/components/dashboard-layout"

export default function SettingsPage() {
  return (
    <DashboardLayout activeTab="settings">
      {({ config, onConfigUpdate }) => (
        <SettingsContent config={config} onConfigUpdate={onConfigUpdate} />
      )}
    </DashboardLayout>
  )
}
