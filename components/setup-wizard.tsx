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
  const [excelFiles, setExcelFiles] = useState<any[]>([])
  const [isExcelFolderSelected, setIsExcelFolderSelected] = useState(false)
  const [isStorageFolderSelected, setIsStorageFolderSelected] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [isFileSystemSupported, setIsFileSystemSupported] = useState(false)
  const [showInstructions, setShowInstructions] = useState(true)

  const downloadTemplate = () => {
    const link = document.createElement('a')
    link.href = '/GSt Client Data Format.xlsx'
    link.download = 'GST Client Data Format.xlsx'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  useEffect(() => {
    // Check if File System Access API is supported
    if (typeof window !== 'undefined') {
      setIsFileSystemSupported('showDirectoryPicker' in window)
    }
  }, [])

  const saveConfigToDatabase = async (config: any) => {
    try {
      // Include Excel files if available and all required fields are present
      const configWithFiles = {
        ...config,
        ...(excelFiles.length > 0 && config.excelPath && config.storagePath && config.webhookUrl && {
          lastUsedExcelFiles: excelFiles
        })
      }

      const response = await fetch('/api/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(configWithFiles),
      })

      if (!response.ok) {
        throw new Error('Failed to save configuration')
      }

      const result = await response.json()
      console.log('Configuration saved:', result)
    } catch (error) {
      console.error('Error saving configuration:', error)
      // Don't throw error here as we want to allow user to continue
    }
  }

  const handleExcelFolderSelect = async () => {
    setIsLoading(true)
    setError("")
    
    try {
      if (!isFileSystemSupported) {
        throw new Error("File System Access API is not supported in this browser. Please use Chrome, Edge, or another compatible browser.")
      }

      // Dynamically import excelManager
      const { excelManager } = await import("@/lib/excel-manager")
      const { path } = await excelManager.pickExcelFolder()
      setExcelPath(path)
      setIsExcelFolderSelected(true)

      // Scan for Excel files in the selected folder and store in state
      try {
        const files = await excelManager.listExcelFiles()
        setExcelFiles(files)
        console.log('Found Excel files:', files)
      } catch (fileError) {
        console.warn('Could not scan Excel files:', fileError)
        // Continue with setup even if file scanning fails
      }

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
      if (!isFileSystemSupported) {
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

  const handleComplete = () => {
    if (excelPath && storagePath && webhookUrl) {
      localStorage.setItem("gstr2bConfig", JSON.stringify({ excelPath, storagePath, webhookUrl }))
      onComplete({ excelPath, storagePath, webhookUrl })
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2">
          Setup GSTR2B Automation
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          Configure your Excel source and storage locations to get started
        </p>
      </div>

      {/* Setup Instructions */}
      {showInstructions && (
        <Card className="border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Info className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <span className="text-blue-800 dark:text-blue-200">Setup Instructions</span>
              </div>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setShowInstructions(false)}
                className="text-blue-600 hover:text-blue-700"
              >
                ×
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-blue-800 dark:text-blue-200">
              <h4 className="font-semibold mb-2">Before you start, please create the following folder structure:</h4>
              <div className="space-y-3 text-sm">
                <div className="flex items-start space-x-2">
                  <span className="font-mono bg-blue-100 dark:bg-blue-900 px-2 py-1 rounded text-xs">1.</span>
                  <div>
                    <p className="font-medium">Create a main project folder (e.g., "GSTR2B-Project")</p>
                    <p className="text-blue-700 dark:text-blue-300">This will be your Excel source folder</p>
                  </div>
                </div>
                
                <div className="flex items-start space-x-2">
                  <span className="font-mono bg-blue-100 dark:bg-blue-900 px-2 py-1 rounded text-xs">2.</span>
                  <div>
                    <p className="font-medium">Download and place the Excel format template in this folder</p>
                    <Button 
                      onClick={downloadTemplate}
                      size="sm"
                      variant="outline"
                      className="mt-2 bg-white dark:bg-gray-800 border-blue-300 text-blue-700 dark:text-blue-300"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      Download Excel Template
                    </Button>
                  </div>
                </div>
                
                <div className="flex items-start space-x-2">
                  <span className="font-mono bg-blue-100 dark:bg-blue-900 px-2 py-1 rounded text-xs">3.</span>
                  <div>
                    <p className="font-medium">Create a subfolder called "GSTR2B-ClientData" inside your main folder</p>
                    <p className="text-blue-700 dark:text-blue-300">This will store all processed GSTR2B files</p>
                  </div>
                </div>
                
                <div className="bg-blue-100 dark:bg-blue-900 p-3 rounded-lg mt-3">
                  <h5 className="font-semibold text-blue-900 dark:text-blue-100 mb-2">Example folder structure:</h5>
                  <div className="font-mono text-xs text-blue-800 dark:text-blue-200 space-y-1">
                    <div className="flex items-center space-x-1">
                      <Folder className="h-3 w-3" />
                      <span>GSTR2B-Project/</span>
                    </div>
                    <div className="flex items-center space-x-1 ml-4">
                      <FileText className="h-3 w-3" />
                      <span>GST Client Data Format.xlsx</span>
                    </div>
                    <div className="flex items-center space-x-1 ml-4">
                      <Folder className="h-3 w-3" />
                      <span>GSTR2B-ClientData/</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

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
            Choose the main project folder containing your Excel template and client data files
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex space-x-4">
            <Button 
              onClick={handleExcelFolderSelect}
              disabled={isLoading}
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
            Choose the "GSTR2B-ClientData" subfolder where processed files and results will be saved
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex space-x-4">
            <Button 
              onClick={handleStorageFolderSelect}
              disabled={isLoading}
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
            <br />
            <span className="text-sm text-muted-foreground mt-1 block">
              📧 Contact the AutoNerve team to get your webhook URL
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="webhook-url">Email Workflow Link</Label>
            <Input
              id="webhook-url"
              type="url"
              placeholder="https://autonerve-webhook-endpoint.com/gstr2b"
              value={webhookUrl}
              onChange={(e) => handleWebhookUrlChange(e.target.value)}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">
              💡 Don't have a webhook URL? Contact the AutoNerve team to set up email notifications for your GSTR2B processing.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Complete Button */}
      <div className="flex justify-center items-center space-x-4 pt-6">
        <Button
          onClick={handleComplete}
          disabled={!excelPath || !storagePath || !webhookUrl}
          size="lg"
          className="px-8"
        >
          Complete Setup
        </Button>
        
        {!showInstructions && (
          <Button
            onClick={() => setShowInstructions(true)}
            variant="outline"
            size="lg"
            className="px-6"
          >
            <Info className="h-4 w-4 mr-2" />
            Show Setup Help
          </Button>
        )}
      </div>

      {/* Additional Help Section */}
      <Card className="mt-6 border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900">
        <CardContent className="p-4">
          <div className="text-center text-sm text-gray-600 dark:text-gray-400">
            <p className="mb-2">
              <strong>Need help?</strong> Make sure you have:
            </p>
            <div className="flex justify-center space-x-6 text-xs">
              <span>✅ Main project folder selected</span>
              <span>✅ GSTR2B-ClientData subfolder selected</span>
              <span>✅ Webhook URL from AutoNerve team</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
