import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { FileSpreadsheet, Download, Eye, RefreshCw, FolderOpen, AlertCircle } from "lucide-react"
import { excelManager, manualRestoreHandles } from "@/lib/excel-manager"

interface ExcelFile {
  name: string
  size: number
  lastModified: number
}

interface ExcelManagerProps {
  config: {
    excelPath: string
    storagePath: string
    webhookUrl: string
  } | null
}

export function ExcelManager({ config }: ExcelManagerProps) {
  const [excelFiles, setExcelFiles] = useState<ExcelFile[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [previewData, setPreviewData] = useState<any[][]>([])
  const [handlesStatus, setHandlesStatus] = useState<{ excel: string | null; storage: string | null }>({ excel: null, storage: null })

  // Check for available handles
  const checkHandles = async () => {
    try {
      let handles = await excelManager.getCurrentHandles()
      
      // If handles are missing, try manual restoration
      if (!handles.excel || !handles.storage) {
        console.log('Some handles missing, attempting manual restore...')
        const restored = await manualRestoreHandles()
        console.log('Manual restore result:', restored)
        
        // Check handles again after restoration attempt
        handles = await excelManager.getCurrentHandles()
      }
      
      setHandlesStatus(handles)
      return handles
    } catch (error) {
      console.error('Failed to check handles:', error)
      return { excel: null, storage: null }
    }
  }

  // Load Excel files when component mounts or config changes
  useEffect(() => {
    const initializeManager = async () => {
      await checkHandles()
      if (config?.excelPath) {
        await loadExcelFiles()
      }
    }
    
    initializeManager()
  }, [config])

  const loadExcelFiles = async () => {
    setIsLoading(true)
    setError("")
    
    try {
      const files = await excelManager.listExcelFiles()
      setExcelFiles(files)

      // Update the server with the file list
      await fetch('/api/excel/files', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ excelFiles: files }),
      })

    } catch (error) {
      console.error('Error loading Excel files:', error)
      setError(error instanceof Error ? error.message : 'Failed to load Excel files')
    } finally {
      setIsLoading(false)
    }
  }

  const handleFilePreview = async (fileName: string) => {
    setIsLoading(true)
    setError("")
    
    try {
      const data = await excelManager.readExcelFile(fileName)
      setPreviewData(data.slice(0, 10)) // Show first 10 rows
      setSelectedFile(fileName)
    } catch (error) {
      console.error('Error previewing file:', error)
      setError(error instanceof Error ? error.message : 'Failed to preview file')
    } finally {
      setIsLoading(false)
    }
  }

  const handleFileProcess = async (fileName: string) => {
    setIsLoading(true)
    setError("")
    
    try {
      // Check if Excel folder handle is available
      const handles = await excelManager.getCurrentHandles()
      if (!handles.excel) {
        // Prompt user to select Excel folder
        try {
          await excelManager.pickExcelFolder()
        } catch (pickError) {
          setError('Excel folder access is required. Please select your Excel folder.')
          setIsLoading(false)
          return
        }
      }

      // Read the Excel file as array-of-arrays (header row + data rows)
      const data = await excelManager.readExcelFile(fileName)

      // Prompt user for required processing parameters
      const financialYear = window.prompt('Enter Financial Year (e.g. 2024-25)') || ''
      const returnPeriod = window.prompt('Enter Return Period month number (e.g. 01 for Jan)') || ''
      if (!financialYear || !returnPeriod) {
        setError('Financial year and return period are required to process the file')
        setIsLoading(false)
        return
      }

      // Send parsed file data to server for processing
      const resp = await fetch('/api/process-gstr2b', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          financialYear,
          returnPeriod,
          clientFolder: config?.excelPath || '',
          fileData: data
        })
      })

      const result = await resp.json()
      if (resp.ok) {
        alert(result.message || 'Batch processing started successfully')
      } else {
        setError(result.error || result.message || 'Failed to start batch processing')
      }
      
    } catch (error) {
      console.error('Error processing file:', error)
      setError(error instanceof Error ? error.message : 'Failed to process file')
    } finally {
      setIsLoading(false)
    }
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const formatDate = (timestamp: number): string => {
    return new Date(timestamp).toLocaleDateString() + ' ' + new Date(timestamp).toLocaleTimeString()
  }

  if (!config) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <FolderOpen className="h-12 w-12 mx-auto text-gray-400 mb-4" />
          <p className="text-gray-600 dark:text-gray-400">
            Please complete the setup wizard to access Excel file management.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Excel File Manager</h2>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Manage and process Excel files from: {config.excelPath}
          </p>
        </div>
        <Button onClick={loadExcelFiles} disabled={isLoading} className="flex items-center space-x-2">
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Folder Access Status */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <h3 className="font-medium">Folder Access Status</h3>
              <div className="flex items-center space-x-4 text-sm">
                <div className="flex items-center space-x-2">
                  <div className={`w-2 h-2 rounded-full ${handlesStatus.excel ? 'bg-green-500' : 'bg-red-500'}`}></div>
                  <span>Excel Folder: {handlesStatus.excel || 'Not accessible'}</span>
                </div>
                <div className="flex items-center space-x-2">
                  <div className={`w-2 h-2 rounded-full ${handlesStatus.storage ? 'bg-green-500' : 'bg-red-500'}`}></div>
                  <span>Storage Folder: {handlesStatus.storage || 'Not accessible'}</span>
                </div>
              </div>
            </div>
            <div className="flex space-x-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={checkHandles}
                className="flex items-center space-x-2"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Check Access</span>
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={async () => {
                  console.log('Manual restore button clicked')
                  const restored = await manualRestoreHandles()
                  console.log('Manual restore result:', restored)
                  await checkHandles()
                }}
                className="flex items-center space-x-2"
              >
                <FolderOpen className="h-3 w-3" />
                <span>Restore</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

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

      {/* Files Table */}
      <Card>
        <CardHeader>
          <CardTitle>Available Excel Files</CardTitle>
          <CardDescription>
            {excelFiles.length} Excel files found in the source folder
          </CardDescription>
        </CardHeader>
        <CardContent>
          {excelFiles.length === 0 ? (
            <div className="text-center py-8">
              <FileSpreadsheet className="h-12 w-12 mx-auto text-gray-400 mb-4" />
              <p className="text-gray-600 dark:text-gray-400">
                No Excel files found in the selected folder.
              </p>
              <Button onClick={loadExcelFiles} className="mt-4">
                Refresh Files
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File Name</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Last Modified</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {excelFiles.map((file) => (
                  <TableRow key={file.name}>
                    <TableCell className="font-medium">{file.name}</TableCell>
                    <TableCell>{formatFileSize(file.size)}</TableCell>
                    <TableCell>{formatDate(file.lastModified)}</TableCell>
                    <TableCell>
                      <div className="flex space-x-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleFilePreview(file.name)}
                          disabled={isLoading}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleFileProcess(file.name)}
                          disabled={isLoading}
                        >
                          <Download className="h-4 w-4" />
                          Process
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* File Preview */}
      {selectedFile && previewData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Preview: {selectedFile}</CardTitle>
            <CardDescription>
              Showing first 10 rows of the Excel file
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableBody>
                  {previewData.map((row, rowIndex) => (
                    <TableRow key={rowIndex}>
                      {row.map((cell: any, cellIndex: number) => (
                        <TableCell key={cellIndex} className="text-sm">
                          {cell?.toString() || ''}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
