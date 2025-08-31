"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { FolderOpen, FileSpreadsheet, Settings, Webhook, CheckCircle, AlertCircle, Download, Info, Folder, FileText } from "lucide-react"

interface SetupWizardProps {
  onComplete: (config: { excelPath: string; storagePath: string; webhookUrl: string }) => void
}

export default function SetupWizard({ onComplete }: SetupWizardProps) {
  const [excelPath, setExcelPath] = useState("")
  const [storagePath, setStoragePath] = useState("")
  const [webhookUrl, setWebhookUrl] = useState("")
  const [isExcelFolderSelected, setIsExcelFolderSelected] = useState(false)
  const [isStorageFolderSelected, setIsStorageFolderSelected] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [showInstructions, setShowInstructions] = useState(false)

  // Load existing configuration and check for stored handles
  useEffect(() => {
    const loadExistingConfig = async () => {
      try {
        // Load from localStorage first
        const savedConfig = localStorage.getItem("gstr2bConfig")
        if (savedConfig) {
          const config = JSON.parse(savedConfig)
          setExcelPath(config.excelPath || "")
          setStoragePath(config.storagePath || "")
          setWebhookUrl(config.webhookUrl || "")
        }

        // Check for stored handles in IndexedDB
        const { excelManager } = await import("@/lib/excel-manager")
        const handles = await excelManager.getCurrentHandles()
        
        if (handles.excel) {
          setExcelPath(handles.excel)
          setIsExcelFolderSelected(true)
        }
        
        if (handles.storage) {
          setStoragePath(handles.storage)
          setIsStorageFolderSelected(true)
        }
        
        console.log('Loaded existing handles:', handles)
      } catch (error) {
        console.error('Failed to load existing configuration:', error)
      }
    }

    loadExistingConfig()
  }, [])

  const downloadTemplate = async () => {
    try {
      const response = await fetch('/GSt Client Data Format.xlsx')
      if (!response.ok) throw new Error('Failed to download template')
      
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'GSt Client Data Format.xlsx'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Failed to download template:', error)
      setError('Failed to download template file')
    }
  }

  const saveConfigToDatabase = async (config: any) => {
    try {
      // Check if we have authentication before trying to save to database
      const hasAuth = document.cookie.includes('auth-token')
      if (!hasAuth) {
        console.log('No authentication token found, skipping database save')
        return
      }

      const response = await fetch('/api/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(config),
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error('API Error:', response.status, errorText)
        console.log('Database save failed, but continuing with local storage')
        return
      }

      const result = await response.json()
      console.log('Configuration saved to database:', result)
    } catch (error) {
      console.error('Error saving configuration to database:', error)
      console.log('Database save failed, but continuing with local storage')
      // Don't throw error here as we want to allow user to continue
      // The configuration will still be saved to localStorage
    }
  }

  const handleExcelFolderSelect = async () => {
    setIsLoading(true)
    setError("")
    
    try {
      // Check if File System Access API is supported
      if (!('showDirectoryPicker' in window)) {
        throw new Error("File System Access API is not supported in this browser. Please use Chrome, Edge, or another compatible browser.")
      }

      // Dynamically import excelManager
      const { excelManager } = await import("@/lib/excel-manager")
      const { path } = await excelManager.pickExcelFolder()
      setExcelPath(path)
      setIsExcelFolderSelected(true)

      // Save configuration to database
      await saveConfigToDatabase({
        excelPath: path,
        storagePath,
        webhookUrl,
        excelFolderName: path
      })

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
      // Check if File System Access API is supported
      if (!('showDirectoryPicker' in window)) {
        throw new Error("File System Access API is not supported in this browser. Please use Chrome, Edge, or another compatible browser.")
      }

      // Dynamically import excelManager
      const { excelManager } = await import("@/lib/excel-manager")
      const { path } = await excelManager.pickStorageFolder()
      setStoragePath(path)
      setIsStorageFolderSelected(true)

      // Save configuration to database
      await saveConfigToDatabase({
        excelPath,
        storagePath: path,
        webhookUrl,
        storageFolderName: path
      })

    } catch (error) {
      console.error('Error selecting storage folder:', error)
      setError(error instanceof Error ? error.message : 'Failed to select storage folder')
    } finally {
      setIsLoading(false)
    }
  }

  const handleWebhookUrlChange = async (url: string) => {
    setWebhookUrl(url)
    
    // Auto-save webhook URL if other fields are filled
    if (excelPath && storagePath && url) {
      await saveConfigToDatabase({
        excelPath,
        storagePath,
        webhookUrl: url,
        excelFolderName: excelPath,
        storageFolderName: storagePath
      })
    }
  }

  const handleComplete = async () => {
    if (excelPath && storagePath && webhookUrl) {
      const config = { excelPath, storagePath, webhookUrl }
      
      // Save to localStorage immediately
      localStorage.setItem("gstr2bConfig", JSON.stringify(config))
      
      // Try to save to database as well
      await saveConfigToDatabase({
        ...config,
        excelFolderName: excelPath,
        storageFolderName: storagePath
      })
      
      onComplete(config)
    }
  }

  // Add a debug function to test handle restoration
  const debugHandles = async () => {
    try {
      const { excelManager } = await import("@/lib/excel-manager")
      const handles = await excelManager.getCurrentHandles()
      console.log('Debug - Current handles:', handles)
      alert(`Debug Info:\nExcel: ${handles.excel || 'Not accessible'}\nStorage: ${handles.storage || 'Not accessible'}`)
    } catch (error) {
      console.error('Debug handles failed:', error)
    }
  }

  const isFileSystemSupported = typeof window !== 'undefined' && 'showDirectoryPicker' in window

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2">
          Setup GSTR2B Automation
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          Configure your Excel source and storage locations to get started
        </p>
        
        {/* Instructions Toggle */}
        <div className="mt-4">
          <Button
            onClick={() => setShowInstructions(!showInstructions)}
            variant="outline"
            size="sm"
            className="flex items-center space-x-2"
          >
            <Info className="h-4 w-4" />
            <span>{showInstructions ? 'Hide Instructions' : 'Show Setup Instructions'}</span>
          </Button>
        </div>

        {/* Collapsible Instructions */}
        {showInstructions && (
          <Card className="mt-4 text-left">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2 text-lg">
                <FileText className="h-5 w-5" />
                <span>Setup Instructions</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-blue-50 dark:bg-blue-950 p-4 rounded-lg">
                <h4 className="font-semibold text-blue-900 dark:text-blue-100 mb-2">
                  📁 Folder Structure Setup
                </h4>
                <p className="text-blue-800 dark:text-blue-200 text-sm mb-3">
                  Create this simple folder structure on your system:
                </p>
                <div className="bg-white dark:bg-gray-800 p-3 rounded border font-mono text-xs">
                  <div>📂 gst-data/</div>
                  <div className="ml-4">� GSt Client Data Format.xlsx</div>
                  <div className="ml-4">📂 GSTR2B-ClientData/</div>
                </div>
                <p className="text-blue-700 dark:text-blue-300 text-xs mt-2">
                  Just create these main folders - the automation will handle the rest!
                </p>
              </div>

              <div className="bg-green-50 dark:bg-green-950 p-4 rounded-lg">
                <h4 className="font-semibold text-green-900 dark:text-green-100 mb-2">
                  📋 Excel Template Setup
                </h4>
                <p className="text-green-800 dark:text-green-200 text-sm mb-3">
                  Download the template and place it as "GSt Client Data Format.xlsx" in your gst-data folder:
                </p>
                <Button
                  onClick={downloadTemplate}
                  size="sm"
                  className="flex items-center space-x-2"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Template</span>
                </Button>
              </div>

              <div className="bg-purple-50 dark:bg-purple-950 p-4 rounded-lg">
                <h4 className="font-semibold text-purple-900 dark:text-purple-100 mb-2">
                  ⚙️ Configuration Steps
                </h4>
                <ol className="text-purple-800 dark:text-purple-200 text-sm space-y-1 list-decimal list-inside">
                  <li>Create the gst-data folder with GSTR2B-ClientData subfolder</li>
                  <li>Download and place the template as "GSt Client Data Format.xlsx"</li>
                  <li>Select gst-data as your Excel source folder</li>
                  <li>Choose a separate folder for storing downloaded results</li>
                  <li>Contact the AutoNerve team to get your webhook URL for email notifications</li>
                </ol>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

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

      {/* Step 1: Excel Source Folder */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <FileSpreadsheet className="h-5 w-5" />
            <span>Step 1: Select Excel Source Folder</span>
            {isExcelFolderSelected && <CheckCircle className="h-5 w-5 text-green-600" />}
          </CardTitle>
          <CardDescription>
            Choose the folder containing your Excel files that need processing.
            This should be your main gst-data folder.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex space-x-4">
            <Button 
              onClick={handleExcelFolderSelect}
              disabled={isLoading || !isFileSystemSupported}
              className="flex items-center space-x-2"
            >
              <FolderOpen className="h-4 w-4" />
              <span>{isLoading ? "Selecting..." : "Select Excel Folder"}</span>
            </Button>
            {excelPath && (
              <div className="flex items-center space-x-2 px-3 py-2 bg-green-50 dark:bg-green-950 rounded-md">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span className="text-sm text-green-800 dark:text-green-200">{excelPath}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Step 2: Storage Output Folder */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Settings className="h-5 w-5" />
            <span>Step 2: Select Storage Output Folder</span>
            {isStorageFolderSelected && <CheckCircle className="h-5 w-5 text-green-600" />}
          </CardTitle>
          <CardDescription>
            Choose where processed files and results will be saved.
            This should be a separate folder from your Excel source for better organization.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex space-x-4">
            <Button 
              onClick={handleStorageFolderSelect}
              disabled={isLoading || !isFileSystemSupported}
              className="flex items-center space-x-2"
            >
              <FolderOpen className="h-4 w-4" />
              <span>{isLoading ? "Selecting..." : "Select Storage Folder"}</span>
            </Button>
            {storagePath && (
              <div className="flex items-center space-x-2 px-3 py-2 bg-green-50 dark:bg-green-950 rounded-md">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span className="text-sm text-green-800 dark:text-green-200">{storagePath}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Step 3: Email Workflow Link */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Webhook className="h-5 w-5" />
            <span>Step 3: Email Workflow Link</span>
            {webhookUrl && <CheckCircle className="h-5 w-5 text-green-600" />}
          </CardTitle>
          <CardDescription>
            Email workflow endpoint URL for automated notifications and processing updates.
            Contact the AutoNerve team to get your specific webhook URL.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="webhook-url">Email Workflow Link</Label>
            <Input
              id="webhook-url"
              type="url"
              placeholder="https://your-email-workflow-endpoint.com (ask AutoNerve team)"
              value={webhookUrl}
              onChange={(e) => handleWebhookUrlChange(e.target.value)}
              className="mt-1"
            />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              💡 Contact the AutoNerve team to get your webhook URL for email notifications
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Complete Button */}
      <div className="flex justify-center pt-6 space-x-4">
        <Button
          onClick={handleComplete}
          disabled={!excelPath || !storagePath || !webhookUrl}
          size="lg"
          className="px-8"
        >
          Complete Setup
        </Button>
        
        {/* Debug Button - Remove in production */}
        <Button
          onClick={debugHandles}
          variant="outline"
          size="lg"
          className="px-4"
        >
          Debug Handles
        </Button>
      </div>
    </div>
  )
}
