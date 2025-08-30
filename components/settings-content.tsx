"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { FolderOpen, FileSpreadsheet, RotateCcw, Moon, Webhook, CheckCircle, AlertCircle } from "lucide-react"
import { useTheme } from "next-themes"
import { excelManager } from "@/lib/excel-manager"

interface SettingsContentProps {
  config: { excelPath: string; storagePath: string; webhookUrl: string }
  onConfigUpdate: (config: { excelPath: string; storagePath: string; webhookUrl: string }) => void
}

export function SettingsContent({ config, onConfigUpdate }: SettingsContentProps) {
  const [excelPath, setExcelPath] = useState(config.excelPath)
  const [storagePath, setStoragePath] = useState(config.storagePath)
  const [webhookUrl, setWebhookUrl] = useState(config.webhookUrl)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [successMessage, setSuccessMessage] = useState("")
  const [isFileSystemSupported, setIsFileSystemSupported] = useState(false)
  const { theme, setTheme } = useTheme()

  useEffect(() => {
    // Check if File System Access API is supported
    if (typeof window !== 'undefined') {
      setIsFileSystemSupported('showDirectoryPicker' in window)
    }
  }, [])

  // Update local state when config prop changes
  useEffect(() => {
    setExcelPath(config.excelPath)
    setStoragePath(config.storagePath)
    setWebhookUrl(config.webhookUrl)
  }, [config])

  const saveConfigToDatabase = async (configData: any) => {
    try {
      const response = await fetch('/api/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(configData),
      })

      if (!response.ok) {
        throw new Error('Failed to save configuration')
      }

      const result = await response.json()
      console.log('Configuration saved:', result)
      setSuccessMessage('Configuration saved successfully!')
      setTimeout(() => setSuccessMessage(""), 3000)
      return result
    } catch (error) {
      console.error('Error saving configuration:', error)
      throw error
    }
  }

  const handleExcelFolderSelect = async () => {
    setIsLoading(true)
    setError("")
    
    try {
      if (!isFileSystemSupported) {
        throw new Error("File System Access API is not supported in this browser. Please use Chrome, Edge, or another compatible browser.")
      }

      const { path } = await excelManager.pickExcelFolder()
      setExcelPath(path)

      // Auto-save the configuration
      const newConfig = { excelPath: path, storagePath, webhookUrl, excelFolderName: path }
      await saveConfigToDatabase(newConfig)
      onConfigUpdate({ excelPath: path, storagePath, webhookUrl })

    } catch (error) {
      console.error('Error selecting Excel folder:', error)
      setError(error instanceof Error ? error.message : 'Failed to select Excel folder')
    } finally {
      setIsLoading(false)
    }
  }

  const handleStorageFolderSelect = async () => {
    setIsLoading(true)
    setError("")
    
    try {
      if (!isFileSystemSupported) {
        throw new Error("File System Access API is not supported in this browser. Please use Chrome, Edge, or another compatible browser.")
      }

      const { path } = await excelManager.pickStorageFolder()
      setStoragePath(path)

      // Auto-save the configuration
      const newConfig = { excelPath, storagePath: path, webhookUrl, storageFolderName: path }
      await saveConfigToDatabase(newConfig)
      onConfigUpdate({ excelPath, storagePath: path, webhookUrl })

    } catch (error) {
      console.error('Error selecting storage folder:', error)
      setError(error instanceof Error ? error.message : 'Failed to select storage folder')
    } finally {
      setIsLoading(false)
    }
  }

  const handleSaveConfig = async () => {
    setIsLoading(true)
    setError("")
    
    try {
      const newConfig = { 
        excelPath, 
        storagePath, 
        webhookUrl,
        excelFolderName: excelPath,
        storageFolderName: storagePath
      }
      
      await saveConfigToDatabase(newConfig)
      onConfigUpdate({ excelPath, storagePath, webhookUrl })
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to save configuration')
    } finally {
      setIsLoading(false)
    }
  }

  const handleResetConfig = async () => {
    setIsLoading(true)
    setError("")
    
    try {
      // Delete configuration from database
      const response = await fetch('/api/config', {
        method: 'DELETE',
      })

      if (!response.ok) {
        throw new Error('Failed to delete configuration')
      }

      setExcelPath("")
      setStoragePath("")
      setWebhookUrl("")
      localStorage.removeItem("gstr2bConfig")
      onConfigUpdate({ excelPath: "", storagePath: "", webhookUrl: "" })
      setSuccessMessage('Configuration reset successfully!')
      setTimeout(() => setSuccessMessage(""), 3000)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to reset configuration')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Error Display */}
      {error && (
        <Card className="border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950">
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
              <p className="text-red-800 dark:text-red-200">{error}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Success Display */}
      {successMessage && (
        <Card className="border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950">
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
              <p className="text-green-800 dark:text-green-200">{successMessage}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Browser Compatibility Notice */}
      {!isFileSystemSupported && (
        <Card className="border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-950">
          <CardContent className="p-4">
            <div className="flex items-center space-x-2">
              <AlertCircle className="h-5 w-5 text-yellow-600 dark:text-yellow-400" />
              <div>
                <p className="text-yellow-800 dark:text-yellow-200 font-medium">
                  Browser Compatibility Notice
                </p>
                <p className="text-yellow-700 dark:text-yellow-300 text-sm mt-1">
                  For full folder access functionality, please use Chrome, Edge, or another browser that supports the File System Access API.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* File Paths Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="font-serif">File Paths</CardTitle>
          <CardDescription>Update the Excel file and storage folder locations</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="excel-path">Excel Source Folder</Label>
            <div className="flex gap-2">
              <Input 
                id="excel-path" 
                value={excelPath} 
                placeholder="Select Excel source folder..." 
                readOnly 
                className="flex-1" 
              />
              <Button 
                variant="outline" 
                size="icon" 
                onClick={handleExcelFolderSelect}
                disabled={isLoading}
              >
                <FileSpreadsheet className="h-4 w-4" />
              </Button>
            </div>
            {excelPath && (
              <div className="flex items-center space-x-2 px-3 py-2 bg-green-50 dark:bg-green-950 rounded-md">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span className="text-sm text-green-800 dark:text-green-200">Folder selected</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="storage-path">Storage Output Folder</Label>
            <div className="flex gap-2">
              <Input
                id="storage-path"
                value={storagePath}
                placeholder="Select storage output folder..."
                readOnly
                className="flex-1"
              />
              <Button 
                variant="outline" 
                size="icon" 
                onClick={handleStorageFolderSelect}
                disabled={isLoading}
              >
                <FolderOpen className="h-4 w-4" />
              </Button>
            </div>
            {storagePath && (
              <div className="flex items-center space-x-2 px-3 py-2 bg-green-50 dark:bg-green-950 rounded-md">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span className="text-sm text-green-800 dark:text-green-200">Folder selected</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="webhook-url">Email Workflow Link</Label>
            <div className="flex gap-2">
              <Input
                id="webhook-url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://your-email-workflow-endpoint.com"
                className="flex-1"
                type="url"
              />
              <div className="shrink-0 flex items-center justify-center w-10 h-10 border border-input rounded-md bg-background">
                <Webhook className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Email workflow endpoint URL for automated notifications and processing updates
            </p>
          </div>

          <div className="flex gap-3 pt-4">
            <Button 
              onClick={handleSaveConfig} 
              disabled={isLoading || (!excelPath && !storagePath && !webhookUrl)}
              className="flex-1"
            >
              {isLoading ? "Saving..." : "Save Configuration"}
            </Button>
            <Button 
              variant="outline" 
              onClick={handleResetConfig}
              disabled={isLoading}
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              Reset
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Appearance Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="font-serif">Appearance</CardTitle>
          <CardDescription>Customize the application appearance</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="dark-mode">Dark Mode</Label>
              <div className="text-sm text-muted-foreground">
                Enable dark theme for the application
              </div>
            </div>
            <Switch
              id="dark-mode"
              checked={theme === "dark"}
              onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
