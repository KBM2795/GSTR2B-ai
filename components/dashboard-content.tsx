"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FileSpreadsheet, FolderOpen, Calculator, FileText, Loader2, CheckCircle, AlertCircle } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { ExcelManager } from "@/components/excel-manager"
import { excelManager } from '@/lib/excel-manager'
import { PermissionChecker } from "@/components/permission-checker"
import { saveProcessedFilesWithProgress } from '@/lib/file-storage'
import { checkProcessStatus, resumeProcessMonitoring } from '@/lib/process-status'
import { setGlobalProcessRunning } from '@/components/dashboard-layout'
import { useToast } from '@/components/ui/toast'

// Suppress browser extension errors that don't affect app functionality
if (typeof window !== 'undefined') {
  const originalError = console.error
  console.error = (...args) => {
    const message = args[0]?.toString() || ''
    // Ignore browser extension errors
    if (message.includes('listener indicated an asynchronous response') ||
        message.includes('message channel closed') ||
        message.includes('Extension context invalidated')) {
      return
    }
    originalError.apply(console, args)
  }
}

interface DashboardContentProps {
  config: { excelPath: string; storagePath: string; webhookUrl: string }
}

interface ExcelFile {
  name: string
  size: number
  lastModified: number
}

export function DashboardContent({ config }: DashboardContentProps) {
  const { toast } = useToast()
  const [financialYear, setFinancialYear] = useState("")
  const [returnPeriod, setReturnPeriod] = useState("")
  const [clientFolder, setClientFolder] = useState("")
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingResult, setProcessingResult] = useState<{
    success: boolean
    message: string
    filePath?: string
    durationMs?: number
  } | null>(null)
  const [isStopping, setIsStopping] = useState(false)

  // New states for client-side Excel handling
  const [excelFiles, setExcelFiles] = useState<ExcelFile[]>([])
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [previewData, setPreviewData] = useState<any[][]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [fileSaveProgress, setFileSaveProgress] = useState<{
    current: number
    total: number
    fileName: string
  } | null>(null)
  const [isRecoveringProcess, setIsRecoveringProcess] = useState(false)

  // New states for real-time streaming progress
  const [streamProgress, setStreamProgress] = useState<{
    currentRow: number
    totalRows: number
    processedRows: number
    recentActivity: string
    successfulFiles: number
    errors: number
  } | null>(null)
  const [streamStatus, setStreamStatus] = useState<'idle' | 'connecting' | 'streaming' | 'completed' | 'error'>('idle')
  const [eventSource, setEventSource] = useState<EventSource | null>(null)

  // Helper function to update both local and global processing state
  const updateProcessingState = (processing: boolean) => {
    setIsProcessing(processing)
    setGlobalProcessRunning(processing)
  }

  // Initialize global state on mount and check for active streaming process
  useEffect(() => {
    // Set initial global state based on local state
    setGlobalProcessRunning(isProcessing)

    // Check for active streaming process on page load/refresh
    const checkActiveStreamingProcess = async () => {
      try {
        console.log('Checking for active streaming process...')
        const response = await fetch('/api/process-gstr2b/stream', {
          method: 'GET'
        })
        
        if (response.ok) {
          const data = await response.json()
          console.log('Active process check result:', data)
          
          if (data.isActive && data.process) {
            console.log('Found active streaming process, reconnecting...')
            
            // Update states to reflect active process
            updateProcessingState(true)
            setStreamStatus('streaming')
            setStreamProgress({
              currentRow: data.process.currentRow,
              totalRows: data.process.totalRows,
              processedRows: data.process.processedRows,
              recentActivity: `Resumed: Processing ${data.process.clientName}`,
              successfulFiles: data.process.processedRows,
              errors: 0
            })
            
            // Show reconnection toast
            toast({
              type: 'info',
              title: 'Process Reconnected',
              description: `Reconnected to active GSTR-2B process. Currently at row ${data.process.currentRow} of ${data.process.totalRows}.`,
              duration: 5000
            })
            
            // Reconnect to the stream
            connectToStream(true) // true indicates this is a reconnection
          }
        }
      } catch (error) {
        console.error('Failed to check active streaming process:', error)
      }
    }

    checkActiveStreamingProcess()
  }, []) // Remove isProcessing dependency to run only on mount

  // Function to connect to stream (for initial connection and reconnection)
  const connectToStream = async (isReconnection = false) => {
    if (!isReconnection) {
      // This is a new connection, so we need the form data
      if (!financialYear || !returnPeriod || !selectedFile) {
        return false
      }
      
      setStreamStatus('connecting')
      setStreamProgress({
        currentRow: 0,
        totalRows: 0,
        processedRows: 0,
        recentActivity: 'Connecting to processing stream...',
        successfulFiles: 0,
        errors: 0
      })
    } else {
      // This is a reconnection, just update status
      setStreamStatus('streaming')
    }

    try {
      let response
      
      if (!isReconnection) {
        // Read file data for new connection
        const data = await excelManager.readExcelFile(selectedFile!)
        const totalRows = Array.isArray(data) ? data.length - 1 : 0
        
        if (totalRows === 0) {
          setProcessingResult({ success: false, message: 'No data rows found in Excel file.' })
          return false
        }
        
        setPreviewData(Array.isArray(data) ? data.slice(0, 10) : [])
        
        // Start new streaming process
        response = await fetch('/api/process-gstr2b/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            financialYear,
            returnPeriod,
            clientFolder,
            selectedFile,
            fileData: data
          })
        })
      } else {
        // For reconnection, we would create a "reconnect" stream endpoint
        // For now, just simulate the stream connection since the process continues server-side
        console.log('Reconnection mode - active process continues server-side')
        return true
      }

      if (!response || !response.ok) {
        throw new Error(`HTTP ${response?.status}: ${response?.statusText}`)
      }

      if (!response.body) {
        throw new Error('No response body for streaming')
      }

      setStreamStatus('streaming')
      
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      try {
        while (true) {
          const { value, done } = await reader.read()
          
          if (done) {
            console.log('Stream completed')
            break
          }

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const eventData = JSON.parse(line.slice(6))
                handleStreamEvent(eventData)
              } catch (e) {
                console.warn('Failed to parse stream event:', line)
              }
            }
          }
        }
      } finally {
        reader.releaseLock()
      }
      
      return true
    } catch (error) {
      console.error('Error connecting to stream:', error)
      setStreamStatus('error')
      setProcessingResult({
        success: false,
        message: error instanceof Error ? error.message : 'Failed to connect to stream'
      })
      return false
    }
  }

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const list = await excelManager.listExcelFiles()
        if (!mounted) return
        setExcelFiles(list)
        if (list && list.length > 0 && !selectedFile) {
          setSelectedFile(list[0].name)
        }
      } catch (err) {
        // folder not set or permission denied — ExcelManager handles UI elsewhere
        console.warn('Could not load excel files:', err)
      }
    })()
    return () => { mounted = false }
  }, [])

  // Cleanup effect for EventSource
  useEffect(() => {
    return () => {
      if (eventSource) {
        eventSource.close()
      }
    }
  }, [eventSource])

  // Check for ongoing or completed processes on component mount
  useEffect(() => {
    let mounted = true
    let cleanupPoller: (() => void) | null = null

    ;(async () => {
      try {
        setIsRecoveringProcess(true)
        
        // Check if there's an ongoing or completed process
        const status = await checkProcessStatus()
        
        if (!mounted) return
        
        if (status?.isRunning) {
          // Process is running, resume monitoring
          console.log('Detected ongoing process, resuming monitoring...')
          updateProcessingState(true)
          
          // Show toast notification
          toast({
            type: 'warning',
            title: 'Process Resumed',
            description: 'A GSTR-2B process was detected running and has been resumed.',
            duration: 7000
          })
          
          cleanupPoller = await resumeProcessMonitoring(
            (updatedStatus) => {
              if (!mounted) return
              // Update progress if available
              console.log('Process status update:', updatedStatus)
            },
            async (results) => {
              if (!mounted) return
              // Process completed, handle results
              
              await handleProcessCompletion(results)
            }
          )
        } else if (status?.processId) {
          // Check for completed results
          try {
            const response = await fetch(`/api/process-gstr2b/results/${status.processId}`)
            if (response.ok) {
              const results = await response.json()
             
              await handleProcessCompletion(results)
            }
          } catch (error) {
            console.log('No recoverable results found')
          }
        }
      } catch (error) {
        console.error('Process recovery failed:', error)
      } finally {
        if (mounted) {
          setIsRecoveringProcess(false)
        }
      }
    })()

    return () => {
      mounted = false
      if (cleanupPoller) {
        cleanupPoller()
      }
    }
  }, [])

  // Handle process completion (from normal flow or recovery)
  const handleProcessCompletion = async (result: any) => {
    updateProcessingState(false)
    
    // Debug: Log the complete result structure
    console.log('=== PROCESS COMPLETION DEBUG ===')
    console.log('Result object:', result)
    console.log('Result has files:', !!result.files)
    console.log('Files array length:', result.files?.length || 0)
    console.log('Captcha error occurred:', result.captchaError)
    console.log('Result success:', result.success)
    
    // Check if this was a captcha error scenario
    if (result.captchaError || (result.files && result.files.length === 0 && result.errors && result.errors.length > 0)) {
      console.log('❌ Process completed but no files due to errors (likely captcha issues)')
      
      setProcessingResult({
        success: false,
        message: result.captchaError 
          ? `Processing failed: ${result.message || 'Captcha recharge exhausted'}`
          : `Processing failed: ${result.errors?.[0] || result.message || 'All automation requests failed'}`
      })
      
      // Show error toast
      toast({
        type: 'error',
        title: 'Processing Failed',
        description: result.captchaError 
          ? 'Captcha recharge has been exhausted. Please recharge and try again.'
          : 'All automation requests failed. Please check your configuration and try again.',
        duration: 10000
      })
      
      return
    }
    
    if (result.files && result.files.length > 0) {
      console.log('Files structure preview:')
    } else {
      console.log('❌ No files found in result object')
      console.log('Available result properties:', Object.keys(result))
    }
    
    // Save processed files to storage
    if (result.files && result.files.length > 0) {
      console.log(`Saving ${result.files.length} files to storage...`)
      setFileSaveProgress({ current: 0, total: result.files.length, fileName: 'Starting...' })
      
      const saveResult = await saveProcessedFilesWithProgress(
        result,
        (current, total, fileName) => {
          setFileSaveProgress({ current, total, fileName })
        }
      )
      
      setFileSaveProgress(null)
      
      console.log('Save result:', saveResult)
      
      if (saveResult.success) {
        setProcessingResult({
          success: true,
          message: `GSTR-2B processing completed successfully. ${saveResult.savedFiles.length} files saved.`,
          filePath: result.summary?.totalRows ? `Processed ${result.summary.totalRows} rows` : undefined,
          durationMs: result.durationMs
        })
        
        // Show success toast
        toast({
          type: 'success',
          title: 'Files Saved Successfully',
          description: `${saveResult.savedFiles.length} files have been saved to your storage folder.`,
          duration: 5000
        })
      } else {
        setProcessingResult({
          success: false,
          message: `Processing completed but file saving failed: ${saveResult.errors.join('\n')}`
        })
        
        // Show error toast with helpful guidance
        toast({
          type: 'error',
          title: 'File Saving Failed',
          description: saveResult.errors.length > 0 ? saveResult.errors[0] : 'Unable to save files to storage.',
          duration: 10000
        })
      }
    } else {
      // Handle case where process completed but no files were generated
      setProcessingResult({
        success: result.success && !result.captchaError,
        message: result.message || 'GSTR-2B batch processing completed',
        filePath: result.summary?.totalRows ? `Processed ${result.summary.totalRows} rows` : undefined,
        durationMs: result.durationMs
      })
      
      // Show appropriate toast based on whether it was truly successful
      if (result.success && !result.captchaError) {
        toast({
          type: 'success',
          title: 'Processing Completed',
          description: 'GSTR-2B processing finished, but no files were generated.',
          duration: 5000
        })
      }
    }
  }

  const handleProcessGSTR2B = async () => {
    if (!financialYear || !returnPeriod) {
      setProcessingResult({
        success: false,
        message: "Please select financial year and return period"
      })
      return
    }

    if (!selectedFile) {
      setProcessingResult({ success: false, message: 'No Excel file selected. Please pick a file from Excel Manager.' })
      return
    }

    updateProcessingState(true)
    setProcessingResult(null)
    setStreamProgress(null)
    setStreamStatus('connecting')

    // Read file client-side via excelManager
    setIsLoading(true)
    setPreviewError(null)

    try {
      const data = await excelManager.readExcelFile(selectedFile)
      const totalRows = Array.isArray(data) ? data.length - 1 : 0 // Exclude header row
      
      if (totalRows === 0) {
        setProcessingResult({ success: false, message: 'No data rows found in Excel file.' })
        updateProcessingState(false)
        setIsLoading(false)
        return
      }

      // Show preview (first 10 rows)
      setPreviewData(Array.isArray(data) ? data.slice(0, 10) : [])

      console.log('=== STARTING STREAMING PROCESS ===')
      console.log(`Total rows to process: ${totalRows}`)

      // Initialize progress state
      setStreamProgress({
        currentRow: 0,
        totalRows,
        processedRows: 0,
        recentActivity: 'Connecting to processing stream...',
        successfulFiles: 0,
        errors: 0
      })

      // Start streaming process
      const response = await fetch('/api/process-gstr2b/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          financialYear,
          returnPeriod,
          clientFolder,
          selectedFile,
          fileData: data
        })
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }

      // Set up EventSource for streaming updates
      if (!response.body) {
        throw new Error('No response body for streaming')
      }

      setStreamStatus('streaming')
      
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      try {
        while (true) {
          const { value, done } = await reader.read()
          
          if (done) {
            console.log('Stream completed')
            break
          }

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || '' // Keep the last incomplete line

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const eventData = JSON.parse(line.slice(6))
                handleStreamEvent(eventData)
              } catch (e) {
                console.warn('Failed to parse stream event:', line)
              }
            }
          }
        }
      } finally {
        reader.releaseLock()
      }

    } catch (error) {
      console.error('Error in streaming process:', error)
      setStreamStatus('error')
      setProcessingResult({
        success: false,
        message: error instanceof Error ? error.message : 'Network error: Failed to process GSTR-2B batch'
      })
    } finally {
      updateProcessingState(false)
      setIsLoading(false)
    }
  }

  // Handle file saving in frontend using file-storage system
  const handleFileSaving = async (fileData: any, clientName: string) => {
    try {
      console.log('Frontend: Saving file for client:', clientName, {
        hasBase64: !!fileData.fileBase64,
        folderStructure: fileData.folderStructure
      })

      // Create ProcessingResult structure for file-storage system
      const processingResult = {
        success: true,
        message: 'Frontend file saving',
        files: [{
          clientName: fileData.clientName,
          fileNo: fileData.fileNo,
          fileBase64: fileData.fileBase64,
          filePath: fileData.filePath,
          folderStructure: fileData.folderStructure
        }],
        summary: {
          totalRows: 1,
          processedRows: 1,
          errorCount: 0,
          successRate: '100%'
        }
      }

      // Use file-storage system to save the file
      const saveResult = await saveProcessedFilesWithProgress(
        processingResult,
        (current, total, fileName) => {
          console.log(`Saving file: ${current}/${total} - ${fileName}`)
        }
      )

      if (saveResult.success) {
        // Update progress for successful save
        setStreamProgress(prev => prev ? {
          ...prev,
          successfulFiles: prev.successfulFiles + 1,
          recentActivity: `✅ ${clientName} - File saved, email notifications processing...`
        } : null)
        
        // Show success toast
        toast({
          type: 'success',
          title: 'File Processed',
          description: `${clientName} saved successfully. Email notifications being sent...`,
          duration: 4000
        })
      } else {
        // Handle save error
        console.error('Frontend save failed:', saveResult.errors)
        
        setStreamProgress(prev => prev ? {
          ...prev,
          errors: prev.errors + 1,
          recentActivity: `❌ ${clientName} - Save failed: ${saveResult.errors.join(', ')}`
        } : null)
        
        toast({
          type: 'error',
          title: 'File Save Error',
          description: `Failed to save file for ${clientName}: ${saveResult.errors.join(', ')}`,
          duration: 8000
        })
      }
    } catch (error) {
      console.error('Frontend file saving error:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      
      setStreamProgress(prev => prev ? {
        ...prev,
        errors: prev.errors + 1,
        recentActivity: `❌ ${clientName} - Save error: ${errorMessage}`
      } : null)
      
      toast({
        type: 'error',
        title: 'File Save Error',
        description: `Failed to save file for ${clientName}: ${errorMessage}`,
        duration: 8000
      })
    }
  }

  // Handle individual stream events
  const handleStreamEvent = (eventData: any) => {
    console.log('Stream event:', eventData)

    switch (eventData.type) {
      case 'connected':
        setStreamProgress(prev => prev ? { ...prev, recentActivity: 'Connected to stream' } : null)
        break

      case 'start':
        setStreamProgress(prev => prev ? { 
          ...prev, 
          totalRows: eventData.totalRows,
          recentActivity: `Starting to process ${eventData.totalRows} rows`
        } : null)
        break

      case 'progress':
        setStreamProgress(prev => prev ? {
          ...prev,
          currentRow: eventData.currentRow,
          processedRows: eventData.processedRows,
          recentActivity: `Processing ${eventData.clientName}...`
        } : null)
        break

      case 'row-success':
        // Handle file saving in frontend when we receive file data from backend
        if (eventData.fileData) {
          handleFileSaving(eventData.fileData, eventData.clientName)
          
          // Update progress to show file processing and email notification
          setStreamProgress(prev => prev ? {
            ...prev,
            currentRow: eventData.currentRow,
            processedRows: eventData.processedRows,
            recentActivity: `✅ ${eventData.clientName} - File saved, sending email notifications...`
          } : null)
        } else {
          // Update progress for successful processing
          setStreamProgress(prev => prev ? {
            ...prev,
            currentRow: eventData.currentRow,
            processedRows: eventData.processedRows,
            successfulFiles: prev.successfulFiles + 1,
            recentActivity: `✅ ${eventData.clientName} - File saved and emails sent successfully`
          } : null)
          
          // Show success toast for individual file with email info
          toast({
            type: 'success',
            title: 'File Processed',
            description: `${eventData.clientName} processed, saved, and email notifications sent`,
            duration: 4000
          })
        }
        break

      case 'row-error':
        setStreamProgress(prev => prev ? {
          ...prev,
          currentRow: eventData.currentRow,
          processedRows: eventData.processedRows,
          errors: prev.errors + 1,
          recentActivity: `❌ ${eventData.clientName} - ${eventData.error}`
        } : null)
        
        // Show specific toast based on error type
        if (eventData.status === 'save-error') {
          const details = eventData.details ? ` Details: ${eventData.details.join(', ')}` : ''
          toast({
            type: 'error',
            title: 'File Save Error',
            description: `Failed to save file for ${eventData.clientName}: File processing succeeded but saving failed.${details}`,
            duration: 10000
          })
        } else if (eventData.status === 'automation-error') {
          toast({
            type: 'error',
            title: 'Automation Error',
            description: `GSTR-2B automation failed for ${eventData.clientName}`,
            duration: 6000
          })
        } else if (eventData.status === 'network-error') {
          toast({
            type: 'error',
            title: 'Network Error',
            description: `Network/timeout error for ${eventData.clientName}`,
            duration: 6000
          })
        } else if (eventData.status === 'error') {
          toast({
            type: 'error',
            title: 'Validation Error',
            description: `Data validation failed for ${eventData.clientName}`,
            duration: 6000
          })
        }
        break

      case 'captcha-error':
        setStreamStatus('error')
        setProcessingResult({
          success: false,
          message: 'Processing stopped: Captcha recharge exhausted. Please recharge and try again.'
        })
        
        toast({
          type: 'error',
          title: 'Captcha Error',
          description: 'Captcha recharge has been exhausted. Please recharge and try again.',
          duration: 10000
        })
        break

      case 'stopped':
        setStreamStatus('completed')
        setProcessingResult({
          success: false,
          message: eventData.message
        })
        break

      case 'completed':
        setStreamStatus('completed')
        setProcessingResult({
          success: !eventData.captchaError,
          message: eventData.message,
          filePath: `Processed ${eventData.processedRows}/${eventData.totalRows} rows successfully`
        })
        
        if (eventData.processedRows > 0) {
          toast({
            type: 'success',
            title: 'Processing Completed',
            description: `${eventData.processedRows} files processed and saved successfully`,
            duration: 5000
          })
        }
        break

      case 'error':
        setStreamStatus('error')
        setProcessingResult({
          success: false,
          message: eventData.message
        })
        break
    }
  }

  const handleStopProcess = async () => {
    setIsStopping(true)
    try {
      // Close any active event source
      if (eventSource) {
        eventSource.close()
        setEventSource(null)
      }
      
      // Call stop endpoint for streaming
      await fetch('/api/process-gstr2b/stream/stop', { method: 'POST' })
      
      // Update UI state
      setStreamStatus('completed')
      setProcessingResult({
        success: false,
        message: 'Batch processing stopped by user.'
      })
      
      // Show toast notification
      toast({
        type: 'warning',
        title: 'Process Stopped',
        description: 'Processing has been stopped. All completed files have been saved.',
        duration: 5000
      })
      
    } catch (error) {
      setProcessingResult({
        success: false,
        message: 'Failed to stop batch process.'
      })
    } finally {
      setIsStopping(false)
      updateProcessingState(false)
      setStreamProgress(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader 
        title="Dashboard" 
        description="Excel file automation for GSTR2B processing"
      />
      
      {/* Configuration Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-l-4 border-l-primary">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              GST Data Source
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground font-mono truncate">{config.excelPath}</p>
            {/* Show available excel files */}
            {excelFiles.length > 0 && (
              <div className="mt-2 text-xs font-mono">
                <strong>Files:</strong> {excelFiles.map(f => f.name).join(', ')}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-secondary">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-secondary" />
              Output Directory
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground font-mono truncate">{config.storagePath}</p>
          </CardContent>
        </Card>
      </div>

      {/* GSTR2B Processing Form */}
      <Card>
        <CardHeader>
          <CardTitle className="font-sans flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
            GSTR2B Return Processing
          </CardTitle>
          <CardDescription>Configure parameters for automated GST return filing and reconciliation</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Removed GSTIN and Password fields */}

          <div className="space-y-2">
            <Label htmlFor="financial-year" className="text-sm font-medium">
              Financial Year
            </Label>
            <Input
              id="financial-year"
              placeholder="e.g. 2024-25"
              value={financialYear}
              onChange={e => setFinancialYear(e.target.value)}
              className="font-mono"
              maxLength={9}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="return-period" className="text-sm font-medium">
              Return Period
            </Label>
            <Select value={returnPeriod} onValueChange={setReturnPeriod}>
              <SelectTrigger>
                <SelectValue placeholder="Select return period" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="01">January</SelectItem>
                <SelectItem value="02">February</SelectItem>
                <SelectItem value="03">March</SelectItem>
                <SelectItem value="04">April</SelectItem>
                <SelectItem value="05">May</SelectItem>
                <SelectItem value="06">June</SelectItem>
                <SelectItem value="07">July</SelectItem>
                <SelectItem value="08">August</SelectItem>
                <SelectItem value="09">September</SelectItem>
                <SelectItem value="10">October</SelectItem>
                <SelectItem value="11">November</SelectItem>
                <SelectItem value="12">December</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="client-folder" className="text-sm font-medium">
              Client Folder (Optional)
            </Label>
            <Input
              id="client-folder"
              placeholder="Enter client name for organized storage"
              value={clientFolder}
              onChange={(e) => setClientFolder(e.target.value)}
            />
          </div>

          {/* Real-time Streaming Progress */}
          {streamProgress && streamStatus === 'streaming' && (
            <div className="p-4 rounded-lg border bg-blue-50 border-blue-200 text-blue-800">
              <div className="flex items-center gap-2 mb-3">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="font-medium">Processing in Real-time</span>
              </div>
              
              {/* Progress Bar */}
              <div className="mb-3">
                <div className="flex justify-between text-sm mb-1">
                  <span>Progress: {streamProgress.processedRows} of {streamProgress.totalRows} rows</span>
                  <span>{streamProgress.totalRows > 0 ? Math.round((streamProgress.processedRows / streamProgress.totalRows) * 100) : 0}%</span>
                </div>
                <div className="w-full bg-blue-200 rounded-full h-2">
                  <div 
                    className="bg-blue-600 h-2 rounded-full transition-all duration-300" 
                    style={{ 
                      width: `${streamProgress.totalRows > 0 ? (streamProgress.processedRows / streamProgress.totalRows) * 100 : 0}%` 
                    }}
                  ></div>
                </div>
              </div>

              {/* Current Status */}
              <div className="text-sm space-y-1">
                <p><strong>Current Row:</strong> {streamProgress.currentRow}</p>
                <p><strong>Recent Activity:</strong> {streamProgress.recentActivity}</p>
                <div className="flex gap-4 mt-2">
                  <span className="text-green-700">✅ Success: {streamProgress.successfulFiles}</span>
                  <span className="text-red-700">❌ Errors: {streamProgress.errors}</span>
                </div>
              </div>
            </div>
          )}

          {/* Process Recovery Indicator */}
          {isRecoveringProcess && (
            <div className="p-4 rounded-lg border bg-yellow-50 border-yellow-200 text-yellow-800">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="font-medium">Checking for ongoing processes...</span>
              </div>
              <p className="mt-1 text-sm">
                Scanning for any running or completed GSTR-2B processes to recover.
              </p>
            </div>
          )}

          {/* File Save Progress */}
          {fileSaveProgress && (
            <div className="p-4 rounded-lg border bg-blue-50 border-blue-200 text-blue-800">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="font-medium">Saving Files</span>
              </div>
              <p className="mt-1 text-sm">
                Saving {fileSaveProgress.current} of {fileSaveProgress.total} files
              </p>
              <p className="mt-1 text-xs font-mono">{fileSaveProgress.fileName}</p>
              <div className="mt-2 w-full bg-blue-200 rounded-full h-2">
                <div 
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300" 
                  style={{ width: `${(fileSaveProgress.current / fileSaveProgress.total) * 100}%` }}
                ></div>
              </div>
            </div>
          )}

          {/* Processing Result */}
          {processingResult && (
            <div className={`p-4 rounded-lg border ${
              processingResult.success 
                ? 'bg-green-50 border-green-200 text-green-800' 
                : 'bg-red-50 border-red-200 text-red-800'
            }`}>
              <div className="flex items-center gap-2">
                {processingResult.success ? (
                  <CheckCircle className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                <span className="font-medium">
                  {processingResult.success ? 'Success' : 'Error'}
                </span>
              </div>
              <p className="mt-1 text-sm">{processingResult.message}</p>
              {processingResult.filePath && (
                <p className="mt-1 text-xs font-mono">{processingResult.filePath}</p>
              )}
              {processingResult.durationMs && (
                <p className="mt-1 text-xs">
                  Completed in {(processingResult.durationMs / 1000).toFixed(1)}s
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <Button
              onClick={handleProcessGSTR2B}
              className="flex-1 font-medium"
              size="lg"
              disabled={!financialYear || !returnPeriod || isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing GSTR-2B...
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4 mr-2" />
                  Process GSTR2B Return
                </>
              )}
            </Button>
            {isProcessing && (
              <Button
                variant="destructive"
                onClick={handleStopProcess}
                className="font-medium px-4 min-w-[80px]"
                size="lg"
                disabled={isStopping}
              >
                {isStopping ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Stop"
                )}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <PermissionChecker />

      {/* Excel File Manager */}
      <ExcelManager config={config} />
    </div>
  )
}
