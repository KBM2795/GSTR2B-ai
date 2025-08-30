"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface SetupWizardProps {
  onComplete: (config: { excelPath: string; storagePath: string; webhookUrl: string }) => void
}

export default function SimpleSetupWizard({ onComplete }: SetupWizardProps) {
  const [excelPath, setExcelPath] = useState("")
  const [storagePath, setStoragePath] = useState("")
  const [webhookUrl, setWebhookUrl] = useState("")

  const handleComplete = () => {
    if (excelPath && storagePath && webhookUrl) {
      onComplete({ excelPath, storagePath, webhookUrl })
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2">
          Simple Setup Test
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          Testing dynamic import functionality
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Excel Path</CardTitle>
          <CardDescription>Enter the Excel folder path</CardDescription>
        </CardHeader>
        <CardContent>
          <Label htmlFor="excel-path">Excel Path</Label>
          <Input
            id="excel-path"
            value={excelPath}
            onChange={(e) => setExcelPath(e.target.value)}
            placeholder="/path/to/excel/folder"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Storage Path</CardTitle>
          <CardDescription>Enter the storage folder path</CardDescription>
        </CardHeader>
        <CardContent>
          <Label htmlFor="storage-path">Storage Path</Label>
          <Input
            id="storage-path"
            value={storagePath}
            onChange={(e) => setStoragePath(e.target.value)}
            placeholder="/path/to/storage/folder"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Webhook URL</CardTitle>
          <CardDescription>Enter the webhook URL</CardDescription>
        </CardHeader>
        <CardContent>
          <Label htmlFor="webhook-url">Webhook URL</Label>
          <Input
            id="webhook-url"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://example.com/webhook"
          />
        </CardContent>
      </Card>

      <div className="flex justify-center pt-6">
        <Button
          onClick={handleComplete}
          disabled={!excelPath || !storagePath || !webhookUrl}
          size="lg"
          className="px-8"
        >
          Complete Setup
        </Button>
      </div>
    </div>
  )
}
