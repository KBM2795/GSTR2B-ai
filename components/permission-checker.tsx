"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CheckCircle, XCircle, AlertCircle, RefreshCw } from "lucide-react"
import { excelManager } from "@/lib/excel-manager"

interface PermissionStatus {
  excelFolder: 'granted' | 'denied' | 'prompt' | 'not-configured' | 'error'
  storageFolder: 'granted' | 'denied' | 'prompt' | 'not-configured' | 'error'
  excelPath?: string
  storagePath?: string
  lastChecked: Date
}

export function PermissionChecker() {
  const [checking, setChecking] = useState(false)
  const [status, setStatus] = useState<PermissionStatus | null>(null)

  const checkPermissions = async () => {
    setChecking(true)
    try {
      const config = excelManager.getConfig()
      const newStatus: PermissionStatus = {
        excelFolder: 'not-configured',
        storageFolder: 'not-configured',
        excelPath: config.excelPath,
        storagePath: config.storagePath,
        lastChecked: new Date()
      }

      // Check Excel folder permissions
      if (config.excelDirHandle) {
        try {
          const excelPermission = await config.excelDirHandle.queryPermission({ mode: 'read' })
          newStatus.excelFolder = excelPermission
        } catch (error) {
          console.error('Error checking Excel folder permission:', error)
          newStatus.excelFolder = 'error'
        }
      }

      // Check Storage folder permissions
      if (config.storageDirHandle) {
        try {
          const storagePermission = await config.storageDirHandle.queryPermission({ mode: 'readwrite' })
          newStatus.storageFolder = storagePermission
        } catch (error) {
          console.error('Error checking storage folder permission:', error)
          newStatus.storageFolder = 'error'
        }
      }

      setStatus(newStatus)
    } catch (error) {
      console.error('Error checking permissions:', error)
    } finally {
      setChecking(false)
    }
  }

  const requestPermissions = async () => {
    setChecking(true)
    try {
      const config = excelManager.getConfig()
      
      // Request Excel folder permission if needed
      if (config.excelDirHandle && status?.excelFolder === 'prompt') {
        try {
          await config.excelDirHandle.requestPermission({ mode: 'read' })
        } catch (error) {
          console.error('Failed to request Excel folder permission:', error)
        }
      }

      // Request Storage folder permission if needed
      if (config.storageDirHandle && status?.storageFolder === 'prompt') {
        try {
          await config.storageDirHandle.requestPermission({ mode: 'readwrite' })
        } catch (error) {
          console.error('Failed to request storage folder permission:', error)
        }
      }

      // Re-check permissions
      await checkPermissions()
    } catch (error) {
      console.error('Error requesting permissions:', error)
    } finally {
      setChecking(false)
    }
  }

  const getStatusIcon = (permission: string) => {
    switch (permission) {
      case 'granted':
        return <CheckCircle className="h-5 w-5 text-green-500" />
      case 'denied':
        return <XCircle className="h-5 w-5 text-red-500" />
      case 'prompt':
        return <AlertCircle className="h-5 w-5 text-yellow-500" />
      case 'not-configured':
        return <XCircle className="h-5 w-5 text-gray-400" />
      case 'error':
        return <XCircle className="h-5 w-5 text-red-500" />
      default:
        return <XCircle className="h-5 w-5 text-gray-400" />
    }
  }

  const getStatusText = (permission: string) => {
    switch (permission) {
      case 'granted':
        return 'Granted ✅'
      case 'denied':
        return 'Denied ❌'
      case 'prompt':
        return 'Needs Permission ⚠️'
      case 'not-configured':
        return 'Not Configured ⚪'
      case 'error':
        return 'Error ❌'
      default:
        return 'Unknown ❓'
    }
  }

  const getStatusColor = (permission: string) => {
    switch (permission) {
      case 'granted':
        return 'text-green-600'
      case 'denied':
        return 'text-red-600'
      case 'prompt':
        return 'text-yellow-600'
      case 'not-configured':
        return 'text-gray-600'
      case 'error':
        return 'text-red-600'
      default:
        return 'text-gray-600'
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Browser Permission Checker
          <RefreshCw className="h-5 w-5" />
        </CardTitle>
        <CardDescription>
          Check and manage browser file access permissions for Excel and Storage folders
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Button 
            onClick={checkPermissions} 
            disabled={checking}
            variant="outline"
          >
            {checking ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : null}
            Check Permissions
          </Button>
          
          {status && (status.excelFolder === 'prompt' || status.storageFolder === 'prompt') && (
            <Button 
              onClick={requestPermissions} 
              disabled={checking}
              variant="default"
            >
              Request Permissions
            </Button>
          )}
        </div>

        {status && (
          <div className="space-y-4 mt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Excel Folder Status */}
              <div className="p-4 border rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  {getStatusIcon(status.excelFolder)}
                  <h3 className="font-semibold">Excel Folder</h3>
                </div>
                <p className={`text-sm ${getStatusColor(status.excelFolder)}`}>
                  {getStatusText(status.excelFolder)}
                </p>
                {status.excelPath && (
                  <p className="text-xs text-gray-500 mt-1 break-all">
                    {status.excelPath}
                  </p>
                )}
              </div>

              {/* Storage Folder Status */}
              <div className="p-4 border rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  {getStatusIcon(status.storageFolder)}
                  <h3 className="font-semibold">Storage Folder</h3>
                </div>
                <p className={`text-sm ${getStatusColor(status.storageFolder)}`}>
                  {getStatusText(status.storageFolder)}
                </p>
                {status.storagePath && (
                  <p className="text-xs text-gray-500 mt-1 break-all">
                    {status.storagePath}
                  </p>
                )}
              </div>
            </div>

            <div className="text-xs text-gray-500">
              Last checked: {status.lastChecked.toLocaleString()}
            </div>

            {/* Troubleshooting Tips */}
            {(status.excelFolder !== 'granted' || status.storageFolder !== 'granted') && (
              <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                <h4 className="font-semibold text-yellow-800 mb-2">Troubleshooting Tips:</h4>
                <ul className="text-sm text-yellow-700 space-y-1">
                  {status.excelFolder === 'not-configured' && (
                    <li>• Excel folder not selected - Go to Setup and select your Excel file</li>
                  )}
                  {status.storageFolder === 'not-configured' && (
                    <li>• Storage folder not selected - Go to Setup and select storage folder</li>
                  )}
                  {status.excelFolder === 'prompt' && (
                    <li>• Excel folder needs permission - Click "Request Permissions" above</li>
                  )}
                  {status.storageFolder === 'prompt' && (
                    <li>• Storage folder needs permission - Click "Request Permissions" above</li>
                  )}
                  {status.excelFolder === 'denied' && (
                    <li>• Excel folder access denied - Reselect the folder in Setup</li>
                  )}
                  {status.storageFolder === 'denied' && (
                    <li>• Storage folder access denied - Reselect the folder in Setup</li>
                  )}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}