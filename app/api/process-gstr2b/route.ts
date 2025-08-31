import * as XLSX from 'xlsx'
import fs from 'fs'
import path from 'path'
import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import dbConnect from '@/lib/mongodb'
import AppConfig from '@/lib/models/AppConfig'
import { setProcessStopFlag, shouldStopProcessing, setCurrentProcessInfo, getCurrentProcessInfo, storeProcessResults, initializeStopFlagIfNeeded, updateProcessInfo } from './process-state'
import { excelManager } from '@/lib/excel-manager'

// Force Node.js runtime to avoid fetch errors in Electron/production
export const runtime = 'nodejs'

// Helper functions for date/time conversion
function getQuarterFromMonth(month: string) {
  const monthNum = parseInt(month)
  if (monthNum >= 1 && monthNum <= 3) return "Quarter 4"
  if (monthNum >= 4 && monthNum <= 6) return "Quarter 1"
  if (monthNum >= 7 && monthNum <= 9) return "Quarter 2"
  if (monthNum >= 10 && monthNum <= 12) return "Quarter 3"
  return "Quarter 1"
}

function getMonthName(month: string) {
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ]
  return months[parseInt(month) - 1] || "January"
}

// Helper function to get saved webhook URL



// Helper function to save logs to file
function saveLogToFile(logEntry: any, userId?: string) {
  try {
    // Get current date in local timezone for consistent date handling
    const now = new Date()
    const timestamp = now.toISOString()
    
    // Use local date for file naming to match UI expectations
    const localDate = new Date(now.getTime() - (now.getTimezoneOffset() * 60000))
    const dateString = localDate.toISOString().split('T')[0] // YYYY-MM-DD format in local time
    
    console.log('Current time (UTC):', timestamp)
    console.log('Local date for file:', dateString)
    console.log('Timezone offset (minutes):', now.getTimezoneOffset())
    
    // Add timestamp and ID if not present
    const logWithMetadata = {
      ...logEntry,
      timestamp: logEntry.timestamp || timestamp,
      id: logEntry.id || Date.now().toString() + Math.random().toString(36).substr(2, 9),
      date: dateString, // Add explicit date field for filtering
      local_date: dateString, // Also add local_date for clarity
      userId: userId || 'unknown' // Add user ID for filtering
    }

    // Create user-specific logs directory structure
    const baseLogDir = path.join(process.cwd(), 'logs')
    const userLogDir = userId ? path.join(baseLogDir, 'users', userId, 'webhook') : path.join(baseLogDir, 'webhook')
    
    if (!fs.existsSync(userLogDir)) {
      fs.mkdirSync(userLogDir, { recursive: true })
    }

    // Create log file using the local date format in user-specific directory
    const logFile = path.join(userLogDir, `webhook-${dateString}.json`)
    
    // Read existing logs or create empty array
    let logs = []
    try {
      if (fs.existsSync(logFile)) {
        const existingData = fs.readFileSync(logFile, 'utf8')
        logs = JSON.parse(existingData)
        if (!Array.isArray(logs)) {
          logs = []
        }
      }
    } catch (parseError) {
      console.warn('Failed to parse existing log file, starting fresh:', parseError)
      logs = []
    }
    
    // Add new log entry
    logs.push(logWithMetadata)
    
    // Write updated logs back to file
    fs.writeFileSync(logFile, JSON.stringify(logs, null, 2))
    
    console.log('Log saved to file:', logFile)
    console.log('Log entry saved for user:', userId || 'unknown')
    console.log('Log entry saved for local date:', dateString)
    console.log('Log entry:', JSON.stringify(logWithMetadata, null, 2))
    return true
  } catch (error) {
    console.error('Failed to save log to file:', error)
    return false
  }
}

// Helper function to save activity logs to file
function saveActivityLogToFile(logEntry: any, userId?: string) {
  try {
    // Get current date in local timezone for consistent date handling
    const now = new Date()
    const timestamp = now.toISOString()
    
    // Use local date for file naming to match UI expectations
    const localDate = new Date(now.getTime() - (now.getTimezoneOffset() * 60000))
    const dateString = localDate.toISOString().split('T')[0] // YYYY-MM-DD format in local time
    
    // Add timestamp and ID if not present
    const logWithMetadata = {
      ...logEntry,
      timestamp: logEntry.timestamp || timestamp,
      id: logEntry.id || Date.now().toString() + Math.random().toString(36).substr(2, 9),
      date: dateString, // Add explicit date field for filtering
      local_date: dateString, // Also add local_date for clarity
      userId: userId || 'unknown' // Add user ID for filtering
    }

    // Create user-specific logs directory structure
    const baseLogDir = path.join(process.cwd(), 'logs')
    const userLogDir = userId ? path.join(baseLogDir, 'users', userId, 'activity') : path.join(baseLogDir, 'activity')
    
    if (!fs.existsSync(userLogDir)) {
      fs.mkdirSync(userLogDir, { recursive: true })
    }

    // Create activity log file using the local date format in user-specific directory
    const logFile = path.join(userLogDir, `activity-${dateString}.json`)
    
    // Read existing logs or create empty array
    let logs = []
    try {
      if (fs.existsSync(logFile)) {
        const existingData = fs.readFileSync(logFile, 'utf8')
        logs = JSON.parse(existingData)
        if (!Array.isArray(logs)) {
          logs = []
        }
      }
    } catch (parseError) {
      console.warn('Failed to parse existing activity log file, starting fresh:', parseError)
      logs = []
    }
    
    // Add new log entry
    logs.push(logWithMetadata)
    
    // Write updated logs back to file
    fs.writeFileSync(logFile, JSON.stringify(logs, null, 2))
    
    console.log('Activity log saved to file:', logFile)
    console.log('Activity log entry saved for user:', userId || 'unknown')
    console.log('Activity log entry saved for local date:', dateString)
    console.log('Activity log entry:', JSON.stringify(logWithMetadata, null, 2))
    return true
  } catch (error) {
    console.error('Failed to save activity log to file:', error)
    return false
  }
}

export async function POST(request: NextRequest) {
  try {
    // Initialize stop flag properly on each request
    initializeStopFlagIfNeeded()
    
    await dbConnect()
    
    // Get user from token
    const token = request.cookies.get('auth-token')?.value
    if (!token) {
      return NextResponse.json({ error: 'No authentication token' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }
    const userId = decoded.userId

    // Get user's configuration
    const config = await AppConfig.findOne({ userId })
    if (!config) {
      return NextResponse.json({ 
        error: 'User configuration not found. Please complete setup first.' 
      }, { status: 404 })
    }
    if (!config.storagePath) {
      return NextResponse.json({
        error: 'Storage path is missing in your configuration. Please set up your storage location in the app settings.'
      }, { status: 400 })
    }

    const body = await request.json()
    const { 
      financialYear, 
      returnPeriod, 
      gstin, 
      gstPassword,
      clientFolder = '',
      selectedFile = null,
      fileData = null // optional array of rows provided by client
    } = body

    // Validate required fields (gstin/gstPassword not required for batch)
    if (!financialYear || !returnPeriod) {
      return NextResponse.json({ 
        error: 'Missing required fields',
        required: ['financialYear', 'returnPeriod']
      }, { status: 400 })
    }

    

    console.log('Processing GSTR-2B batch:', { 
      financialYear, 
      returnPeriod, 
      gstin, 
      clientFolder,
      selectedFile: selectedFile || 'Auto-detect from Excel folder'
    })

    // Verify paths are set in user's configuration
    if (!config.excelPath) {
      return NextResponse.json({
        success: false,
        error: 'Excel path is missing in your configuration. Please set it in app settings.'
      }, { status: 400 })
    }

    // Get Excel files from user's configuration (only needed when client doesn't provide fileData)
    let filePath: string | null = null
    

    // Use webhook URL from user configuration
    const webhookUrl = config.webhookUrl
    console.log('Using webhook URL:', webhookUrl)

    // Declare variables before use
    let jsonData: any[] = []
    let headers: string[] = []
    let sheetName: string | null = null
    let totalRows = 0

    if (fileData) {
      console.log('Processing client-provided file data. Rows:', Array.isArray(fileData) ? fileData.length : 'unknown')
    } else {
      console.log('Processing file:', {
        filePath,
        fileName: filePath ? path.basename(filePath) : 'N/A'
      })

      
      // Do not access server file system for Excel files.
      // Require client to provide parsed Excel rows (fileData) using excel-manager in the browser.
      if (!fileData && !selectedFile) {
        return NextResponse.json({
          success: false,
          error: 'No fileData or selectedFile provided',
          message: 'This API expects the client to read the Excel file using excel-manager and send fileData (rows) in the request body.'
        }, { status: 400 })
      }

      // If selectedFile is provided but fileData is not, instruct client to send fileData
      if (selectedFile && !fileData) {
        console.log('selectedFile provided without fileData. Expecting client to send fileData for:', selectedFile)
      }

    }

  // Read Excel or CSV file OR use client-provided fileData
  let workbook: XLSX.WorkBook | null = null
  let processedRows = 0
  let errors: string[] = []

    try {
      if (fileData && Array.isArray(fileData)) {
        jsonData = fileData
      } else {
        // Do not read files from the server filesystem. Require client to send parsed rows.
        return NextResponse.json({
          success: false,
          error: 'No fileData provided',
          message: 'Server is configured to accept Excel data from the client. Use excel-manager on the client to read the Excel file and include fileData in the request body.'
        }, { status: 400 })
      }

      if (!jsonData || jsonData.length === 0) {
        return NextResponse.json({
          success: false,
          error: 'Empty file',
          message: 'The Excel file contains no data'
        }, { status: 400 })
      }

  // Get headers from first row
  headers = jsonData[0] as string[]
      totalRows = jsonData.length - 1 // Exclude header row
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error)
      console.error('Error preparing Excel data:', errMsg)
      return NextResponse.json({ success: false, error: 'Failed to prepare Excel data', message: errMsg }, { status: 400 })
    }

    console.log(`Found ${totalRows} data rows in Excel file`)

    // Log the start of processing to activity logs
    const processingStartLog = {
      "activity": "GSTR2B Processing Started",
      "message": `Started processing GSTR2B file with ${totalRows} rows`,
      "file": filePath ? path.basename(filePath) : 'N/A',
      "period": `${financialYear}-${getQuarterFromMonth(returnPeriod)}-${getMonthName(returnPeriod)}`,
      "total_rows": totalRows,
      "status": "started"
    }
    saveActivityLogToFile(processingStartLog, userId)

    // Check if stop was already requested before starting (from previous session)
    console.log('Checking initial stop flag state...')
    if (shouldStopProcessing()) {
      console.log('Stop flag detected from previous session - clearing it and continuing with new process')
      setProcessStopFlag(false)
      
      // Double-check that it was cleared
      if (shouldStopProcessing()) {
        console.error('Failed to clear stop flag - aborting process')
        const stopMessage = `Process cannot start due to persistent stop flag. Manual intervention required.`
        
        const stopLog = {
          id: Date.now().toString(),
          timestamp: new Date().toISOString(),
          type: 'error',
          message: stopMessage,
          details: `Stop flag appears to be stuck - file system issue or permission problem`
        }
        saveActivityLogToFile(stopLog, userId)
        
        return Response.json({ 
          success: false, 
          message: stopMessage,
          processedRows: 0,
          totalRows: totalRows,
          stopped: true,
          error: 'persistent_stop_flag'
        })
      }
    }

    // Always reset stop flag when starting a new process
    console.log('Starting new process - ensuring stop flag is false')
    setProcessStopFlag(false)

    // Process each row (skip header)
    let captchaErrorOccurred = false
    let captchaErrorMessage = ''
    let successfulFiles: any[] = [] // Collect successful automation results
    
    for (let i = 1; i < jsonData.length; i++) {
      // Check if stop was requested before processing this row
      console.log(`Checking stop flag before processing row ${i + 1}...`)
      let stop = shouldStopProcessing()
      console.log(`Current stop flag value: ${stop}`);
      
      if (stop) {
        console.log(`Processing stopped at row ${i + 1} by user request`)
        const stopMessage = `Process stopped by user at row ${i + 1}. ${i} rows were processed successfully.`
        
        const stopLog = {
          id: Date.now().toString(),
          timestamp: new Date().toISOString(),
          type: 'warning',
          message: stopMessage,
          details: `Total rows: ${jsonData.length - 1}, Processed: ${i}, Remaining: ${jsonData.length - 1 - i}`
        }
        saveActivityLogToFile(stopLog, userId)
        
        return Response.json({ 
          success: false, 
          message: stopMessage,
          processedRows: i,
          totalRows: jsonData.length - 1,
          stopped: true
        })
      }
      
      console.log(`Stop flag check passed - processing row ${i + 1}`)
      
      // Update current process info for monitoring
      updateProcessInfo({
        currentRow: i + 1,
        totalRows: jsonData.length - 1,
        processedRows: i,
        status: 'running'
      })
      
      // Create an abort controller for this specific automation request
      const automationController = new AbortController()
      
      // Set up a stop flag monitor that will abort the request if stop is requested
      const stopMonitorInterval = setInterval(() => {
        if (shouldStopProcessing()) {
          console.log(`Stop flag detected during automation for row ${i + 1}, aborting request...`)
          automationController.abort()
          clearInterval(stopMonitorInterval)
        }
      }, 1000) // Check every second
      
      // Also set up timeout
      const automationTimeoutId = setTimeout(() => {
        console.log(`Automation timeout for row ${i + 1}`)
        automationController.abort()
        clearInterval(stopMonitorInterval)
      }, 300000) // 5 minute timeout
      
      // Stop processing if captcha error occurred
      if (captchaErrorOccurred) {
        console.log(`Skipping row ${i} due to captcha error`)
        errors.push(`Row ${i}: Skipped due to captcha recharge exhaustion`)
        continue
      }
      
      const rowData = jsonData[i] as any[]
      
      // Create row object with headers
      const rowObject: Record<string, any> = {}
      headers.forEach((header, index) => {
        rowObject[header] = rowData[index] || ''
      })

      // Add metadata
      const enrichedData = {
        ...rowObject,
        metadata: {
          financialYear,
          returnPeriod,
          quarter: getQuarterFromMonth(returnPeriod),
          month: getMonthName(returnPeriod),
          rowNumber: i,
          totalRows,
          filePath,
          fileType: 'xlsx',
          processedAt: new Date().toISOString()
        }
      }

      // Step 1: Prepare automation payload (moved outside try block for error handling)
      // Ensure we have a username in the row
      const rowUsername = rowObject['ID'] || rowObject['id'] || rowObject['GSTIN'] || rowObject['Gstin'] || null
      if (!rowUsername) {
        errors.push(`Row ${i + 1}: missing username/ID; skipping`)
        continue
      }

      const rowPassword = rowObject['Password'] || rowObject['PASSWORD'] || rowObject['password'] || null
      if (!rowPassword) {
        errors.push(`Row ${i + 1}: missing username/ID; skipping`)
        continue
      }

      const automationPayload: any = {
        username: rowUsername,
        password: rowPassword,
        quarter: getQuarterFromMonth(returnPeriod),
        month: getMonthName(returnPeriod),
        finYear: financialYear,
        clientFolder: rowObject['File No.'] || rowObject['file_no'] || clientFolder || '',
        headless: true
      }

      try {
        console.log(`Processing row ${i} - calling GSTR-2B automation API...`)
        
        console.log('Automation payload:', automationPayload)
        
        // Call our integrated GSTR-2B API endpoint (using the abort controller from above)
        const  automationResponse = await fetch(`${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/gstr2b`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Cookie': `auth-token=${token}` // Pass authentication token
          },
          body: JSON.stringify(automationPayload),
          signal: automationController.signal
        })
        
        // Clear the timeout and stop monitor since the request completed
        clearTimeout(automationTimeoutId)
        clearInterval(stopMonitorInterval)
        
        // Check if stop was requested during the automation process
        if (shouldStopProcessing()) {
          console.log(`Processing stopped after automation completed for row ${i + 1} by user request`)
          const stopMessage = `Process stopped by user after automation for row ${i + 1}. ${i} rows were processed successfully.`
          
          const stopLog = {
            id: Date.now().toString(),
            timestamp: new Date().toISOString(),
            type: 'warning',
            message: stopMessage,
            details: `Total rows: ${jsonData.length - 1}, Processed: ${i}, Remaining: ${jsonData.length - 1 - i}, Stopped after automation`
          }
          saveActivityLogToFile(stopLog, userId)
          
          return Response.json({ 
            success: false, 
            message: stopMessage,
            processedRows: i,
            totalRows: jsonData.length - 1,
            stopped: true
          })
        }

        console.log(automationResponse);
        
        
        if (!automationResponse.ok) {
          const errorText = await automationResponse.text()
          let parsedError = null
          let detailedMessage = errorText
          
          // Try to parse error response as JSON for better error handling
          try {
            parsedError = JSON.parse(errorText)
            if (parsedError.error) {
              detailedMessage = parsedError.error
            } else if (parsedError.message) {
              detailedMessage = parsedError.message
            }
          } catch (parseError) {
            console.log(`Failed to parse automation error response as JSON: ${parseError}`)
          }
          
          errors.push(`Row ${i}: Local automation failed - ${detailedMessage}`)
          console.error(`Failed automation for row ${i}:`, {
            status: automationResponse.status,
            statusText: automationResponse.statusText,
            errorText: errorText,
            parsedError: parsedError
          })
          
          // Check for specific error types (captcha, network, etc.)
          let errorType = 'automation_error'
          if (detailedMessage.toLowerCase().includes('captcha')) {
            errorType = 'captcha_error'
          } else if (detailedMessage.toLowerCase().includes('timeout')) {
            errorType = 'timeout_error'
          } else if (detailedMessage.toLowerCase().includes('network')) {
            errorType = 'network_error'
          } else if (detailedMessage.toLowerCase().includes('authentication') || detailedMessage.toLowerCase().includes('login')) {
            errorType = 'auth_error'
          }
          
          // Log detailed automation error
          const errorLog = {
            "Client Name": rowObject['Client Name'] || rowObject['client_name'] || `Row ${i}`,
            "status": automationResponse.status,
            "message": `Local automation failed: ${detailedMessage}`,
            "step": "local_automation",
            "error_type": errorType,
            "error_details": {
              "status_code": automationResponse.status,
              "status_text": automationResponse.statusText,
              "raw_error": errorText,
              "parsed_error": parsedError,
              "automation_payload": automationPayload
            },
            "automation_url": `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/gstr2b`
          }
          saveLogToFile(errorLog, userId)
          continue // Skip to next row if automation fails
        }
        
        // Get automation result (should contain base64 file data)
        let automationResult
        try {
          automationResult = await automationResponse.json()
          console.log('=== AUTOMATION RESULT DEBUG ===')
          console.log('Automation completed for row', i, 'result summary:', {
            success: automationResult.success,
            hasFileBase64: !!automationResult.fileBase64,
            filePath: automationResult.filePath,
            fileBase64Length: automationResult.fileBase64?.length || 0,
            hasFolderStructure: !!automationResult.folderStructure,
            hasMessage: !!automationResult.message
          })
          
          console.log('Full automation result keys:', Object.keys(automationResult))
          
          // Debug the actual data being collected
          if (automationResult && (automationResult.success !== false)) {
            console.log('✓ Valid automation result detected (success is not false)')
            console.log('File data preview:', {
              clientName: rowObject['Client Name'] || rowObject['client_name'] || rowObject['Name'] || rowObject['name'] || `Row ${i}`,
              fileNo: rowObject['File No.'] || rowObject['file_no'] || rowObject['File No'] || rowObject['fileNo'] || '',
              hasBase64: !!automationResult.fileBase64,
              base64Preview: automationResult.fileBase64 ? automationResult.fileBase64.substring(0, 50) + '...' : null,
              filePath: automationResult.filePath,
              folderStructure: automationResult.folderStructure
            })
          } else {
            console.log('❌ Invalid automation result or failed')
            console.log('Full automation result:', JSON.stringify(automationResult, null, 2))
          }
          
          // Check if automation was successful but returned an error
          if (automationResult.success === false) {
            const errorMessage = automationResult.error || automationResult.message || 'Unknown automation error'
            errors.push(`Row ${i}: Automation returned error - ${errorMessage}`)
            
            const errorLog = {
              "Client Name": rowObject['Client Name'] || rowObject['client_name'] || `Row ${i}`,
              "status": "automation_error",
              "message": `Automation returned error: ${errorMessage}`,
              "step": "local_automation_result",
              "error_details": automationResult,
              "automation_payload": automationPayload
            }
            saveLogToFile(errorLog, userId)
            continue // Skip to next row if automation returned an error
          }
          
        } catch (jsonError) {
          const errorMessage = `Failed to parse automation response as JSON: ${jsonError instanceof Error ? jsonError.message : 'Unknown error'}`
          errors.push(`Row ${i}: ${errorMessage}`)
          console.error(`JSON parse error for automation response for row ${i}:`, jsonError)
          
          const errorLog = {
            "Client Name": rowObject['Client Name'] || rowObject['client_name'] || `Row ${i}`,
            "status": "json_parse_error",
            "message": errorMessage,
            "step": "local_automation_parse",
            "error_details": {
              "parse_error": jsonError instanceof Error ? jsonError.message : 'Unknown error',
              "automation_payload": automationPayload
            }
          }
          saveLogToFile(errorLog, userId)
          continue // Skip to next row if we can't parse the automation response
        }
        
        // Step 2: Send result to external n8n webhook
        const webhookPayload = {
          month: getMonthName(returnPeriod),
          rowNumber: i,
          totalRows: jsonData.length - 1,
          filePath: filePath || 'N/A',
          fileType: 'excel',
          processedAt: new Date().toISOString(),
          // Excel row data
          clientName: rowObject['Client Name'] || rowObject['CLIENT NAME'] || rowObject['Name'] || rowObject['name'] || '',
          fileNo: rowObject['File No.'] || rowObject['file_no'] || rowObject['File No'] || rowObject['fileNo'] || '',
          email1: rowObject['Email Id 1'] || rowObject['email id 1'] || rowObject['Email1'] || rowObject['email_1'] || '',
          email2: rowObject['Email Id 2'] || rowObject['email id 2'] || rowObject['Email2'] || rowObject['email_2'] || '',
          email3: rowObject['Email Id 3'] || rowObject['email id 3'] || rowObject['Email3'] || rowObject['email_3'] || '',
          automation_result: automationResult
        }
        
        console.log(`Sending row ${i} to external webhook...`)
        
        // Create AbortController for webhook timeout
        const webhookController = new AbortController()
        const webhookTimeoutId = setTimeout(() => webhookController.abort(), 180000) // 3 minute timeout
        
        // Send to external webhook
        const webhookResponse = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(webhookPayload),
          signal: webhookController.signal
        })
        
        clearTimeout(webhookTimeoutId)

        if (!webhookResponse.ok) {
          const errorText = await webhookResponse.text()
          errors.push(`Row ${i}: External webhook failed - ${errorText}`)
          console.error(`Failed to send row ${i} to external webhook:`, errorText)
          console.error(`External webhook response status:`, webhookResponse.status)
          console.error(`External webhook response headers:`, Object.fromEntries(webhookResponse.headers.entries()))
          
          // Determine appropriate error message based on status code
          let errorMessage = errorText || `HTTP ${webhookResponse.status}`
          if (webhookResponse.status === 404) {
            errorMessage = `Webhook endpoint not found (404): ${errorText || 'Endpoint unavailable'}`
          } else if (webhookResponse.status === 500) {
            errorMessage = `Webhook server error (500): ${errorText || 'Internal server error'}`
          } else if (webhookResponse.status === 503) {
            errorMessage = `Webhook service unavailable (503): ${errorText || 'Service temporarily unavailable'}`
          }
          
          // Log webhook error response with more details
          const errorLog = {
            "Client Name": rowObject['Client Name'] || rowObject['client_name'] || `Row ${i}`,
            "status": webhookResponse.status,
            "message": errorMessage,
            "webhook_url": webhookUrl,
            "step": "external_webhook",
            "error_details": {
              "status_code": webhookResponse.status,
              "status_text": webhookResponse.statusText,
              "response_body": errorText
            }
          }
          console.log('External Webhook Error Log:', JSON.stringify(errorLog, null, 2))
          
          // Save error log to file
          saveLogToFile(errorLog, userId)
          
        } else {
          processedRows++
          
          // Collect successful file data for frontend
          // Check if automation was successful (either explicit success:true, or no success field with valid data, or just not success:false)
          const isSuccessful = automationResult && automationResult.success !== false && (
            automationResult.fileBase64 || automationResult.filePath || automationResult.message
          )
          
          if (isSuccessful) {
            console.log('✓ Collecting file data from successful automation result')
            const fileData = {
              clientName: rowObject['Client Name'] || rowObject['client_name'] || rowObject['Name'] || rowObject['name'] || `Row ${i}`,
              fileNo: rowObject['File No.'] || rowObject['file_no'] || rowObject['File No'] || rowObject['fileNo'] || '',
              fileBase64: automationResult.fileBase64 || null,
              filePath: automationResult.filePath || null,
              folderStructure: automationResult.folderStructure || {
                year: financialYear,
                quarter: getQuarterFromMonth(returnPeriod),
                month: getMonthName(returnPeriod),
                client_folder: rowObject['File No.'] || rowObject['file_no'] || clientFolder || '',
                fullPath: automationResult.filePath || null
              }
            }
            
            console.log('File data collected:', {
              clientName: fileData.clientName,
              fileNo: fileData.fileNo,
              hasBase64: !!fileData.fileBase64,
              base64Length: fileData.fileBase64?.length || 0,
              filePath: fileData.filePath,
              folderStructure: fileData.folderStructure
            })
            
            successfulFiles.push(fileData)
          } else {
            console.log('❌ Skipping file collection - automation result not successful or missing data')
            console.log('Automation result for analysis:', JSON.stringify(automationResult, null, 2))
          }
          
          try {
            const responseText = await webhookResponse.text()
            console.log(`Raw external webhook response for row ${i}:`, responseText)
            
            let webhookResult
            let logMessage = "Success - Processed through local automation and external webhook"
            let clientName = rowObject['Client Name'] || rowObject['client_name'] || `Row ${i}`
            
            // Try to parse response as JSON
            try {
              webhookResult = JSON.parse(responseText)
              console.log(`Parsed external webhook response for row ${i}:`, webhookResult)
              
              // Extract data from external webhook response format
              if (webhookResult['Client Name']) {
                clientName = webhookResult['Client Name']
              }
              
              // Extract meaningful message from webhook response - prefer email info over generic webhook message
              if (webhookResult.email_sent === true || webhookResult.message?.toLowerCase().includes('email')) {
                logMessage = `Email: ${webhookResult.message || 'Email sent successfully'}`
              } else if (webhookResult.message) {
                // Check if message contains meaningful info, avoid showing generic "External webhook:" prefix
                const message = webhookResult.message
                if (message.toLowerCase().includes('email') || message.toLowerCase().includes('sent') || message.toLowerCase().includes('delivered')) {
                  logMessage = `Email: ${message}`
                } else if (webhookResult.status === 200 || webhookResult.status === "200") {
                  // For successful webhook responses (200 status), assume it's email-related since this is an email webhook
                  logMessage = `Email: ${message}`
                } else {
                  logMessage = message
                }
              } else if (webhookResult.status === 200 || webhookResult.status === "200") {
                // Success response without message
                logMessage = "Email: Successfully processed"
              }
              
            } catch (parseError) {
              console.log(`External webhook response for row ${i} is not JSON, treating as plain text`)
              webhookResult = { message: responseText }
              // For plain text responses, check if they contain email-related keywords
              if (responseText.toLowerCase().includes('email') || responseText.toLowerCase().includes('sent') || responseText.toLowerCase().includes('delivered')) {
                logMessage = `Email: ${responseText}`
              } else if (webhookResponse.ok) {
                // For successful webhook responses (2xx status), assume it's email-related since this is an email webhook
                logMessage = `Email: ${responseText || 'Successfully processed'}`
              } else {
                logMessage = responseText || "Success - Processed through local automation and external webhook"
              }
            }
            
            // Log successful processing
            const successLog = {
              "Client Name": clientName,
              "status": "success",
              "message": logMessage,
              "automation_data": automationResult,
              "webhook_response": webhookResult
            }
            console.log('Success Log:', JSON.stringify(successLog, null, 2))
            
            // Save success log to file
            saveLogToFile(successLog, userId)
            
          } catch (parseError) {
            console.log(`Row ${i} - Error processing external webhook response:`, parseError)
            
            // Save basic success log with error info
            const basicSuccessLog = {
              "Client Name": rowObject['Client Name'] || rowObject['client_name'] || `Row ${i}`,
              "status": webhookResponse.status,
              "message": `Success - External webhook response processing error: ${parseError instanceof Error ? parseError.message : 'Unknown error'}`,
              "webhook_url": webhookUrl,
              "automation_data": automationResult
            }
            saveLogToFile(basicSuccessLog, userId)
          }
        }

      } catch (error) {
        // Clear the timeout and stop monitor in case of error
        clearTimeout(automationTimeoutId)
        clearInterval(stopMonitorInterval)
        
        const errorMessage = error instanceof Error ? error.message : 'Unknown error'
        console.error(`Error processing row ${i}:`, errorMessage)
        console.error(`Full error details:`, error)
        
        // Check if the error was due to abort from stop flag
        if (error instanceof Error && error.name === 'AbortError') {
          if (shouldStopProcessing()) {
            console.log(`Processing stopped during automation for row ${i + 1} by user request`)
            const stopMessage = `Process stopped by user during automation for row ${i + 1}. ${i} rows were processed successfully.`
            
            const stopLog = {
              id: Date.now().toString(),
              timestamp: new Date().toISOString(),
              type: 'warning',
              message: stopMessage,
              details: `Total rows: ${jsonData.length - 1}, Processed: ${i}, Remaining: ${jsonData.length - 1 - i}, Stopped during automation`
            }
            saveActivityLogToFile(stopLog, userId)
            
            return Response.json({ 
              success: false, 
              message: stopMessage,
              processedRows: i,
              totalRows: jsonData.length - 1,
              stopped: true
            })
          } else {
            console.log(`Automation request timed out for row ${i + 1}`)
            errors.push(`Row ${i + 1}: Automation request timed out (5 minutes)`)
          }
        } else {
          // Handle other types of errors
          // Determine which step failed based on error details
          let failedStep = 'unknown'
          let errorUrl = 'unknown'
          
          if (errorMessage.includes('gstr2b') || errorMessage.includes('automation')) {
            failedStep = 'local_automation'
            errorUrl = `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/gstr2b`
          } else if (errorMessage.includes('webhook') || errorMessage.includes('n8nautonerve')) {
            failedStep = 'external_webhook'
            errorUrl = webhookUrl
          }
          
          // Categorize error types
          let errorType = 'general_error'
          if (errorMessage.includes('aborted') || errorMessage.includes('timeout')) {
            errorType = 'timeout_error'
          } else if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ENOTFOUND')) {
            errorType = 'connection_error'
          } else if (errorMessage.includes('fetch')) {
            errorType = 'network_error'
          }
          
          // Log error in specified format with comprehensive context
          const errorLog = {
            "Client Name": rowObject['Client Name'] || rowObject['client_name'] || `Row ${i}`,
            "status": 500, // Internal error status
            "message": `${failedStep} failed: ${errorMessage}`,
            "step": failedStep,
            "error_type": errorType,
            "error_details": {
              "error_message": errorMessage,
              "error_name": error instanceof Error ? error.constructor.name : 'Unknown',
              "error_stack": error instanceof Error ? error.stack : String(error),
              "automation_payload": failedStep === 'local_automation' ? automationPayload : undefined
            },
            "target_url": errorUrl
          }
          console.log('Processing Error Log:', JSON.stringify(errorLog, null, 2))
          
          // Save error log to file
          saveLogToFile(errorLog, userId)
          
          // Add user-friendly error messages
          if (errorType === 'timeout_error') {
            if (failedStep === 'local_automation') {
              errors.push(`Row ${i}: Local automation timeout - Process took longer than 5 minutes`)
            } else {
              errors.push(`Row ${i}: External webhook timeout - Request took longer than 3 minutes`)
            }
          } else if (errorType === 'connection_error') {
            if (failedStep === 'local_automation') {
              errors.push(`Row ${i}: Cannot connect to local automation server (http://localhost:3001)`)
            } else {
              errors.push(`Row ${i}: Cannot connect to external webhook server - Service may be unavailable`)
            }
          } else if (failedStep === 'external_webhook' && errorMessage.includes('404')) {
            errors.push(`Row ${i}: Webhook endpoint not found (404) - Service configuration issue`)
          } else {
            errors.push(`Row ${i}: ${errorMessage}`)
          }
        }
      }

      // Small delay to avoid overwhelming the servers
      await new Promise(resolve => setTimeout(resolve, 100))
    }

    // Save processing summary log
    const summaryMessage = captchaErrorOccurred 
      ? `Processing stopped due to captcha error. Processed ${processedRows}/${totalRows} rows before stopping.`
      : `Processed ${processedRows}/${totalRows} rows. Success rate: ${((processedRows / totalRows) * 100).toFixed(2)}%`
    
    const summaryLog = {
      "Client Name": "PROCESSING_SUMMARY",
      "status": captchaErrorOccurred ? 400 : 200,
      "message": summaryMessage,
      "summary": {
        totalRows,
        processedRows,
        errorCount: errors.length,
        successRate: totalRows > 0 ? ((processedRows / totalRows) * 100).toFixed(2) + '%' : '0%',
        period: `${financialYear}-${getQuarterFromMonth(returnPeriod)}-${getMonthName(returnPeriod)}`,
        filePath: filePath ? path.basename(filePath) : 'N/A',
        processedAt: new Date().toISOString(),
        captchaError: captchaErrorOccurred,
        captchaErrorMessage: captchaErrorOccurred ? captchaErrorMessage : undefined,
        stoppedEarly: captchaErrorOccurred
      }
    }
    saveActivityLogToFile(summaryLog, userId)

    // Clear stop flag and mark process as completed
    setProcessStopFlag(false)
    const processInfo = getCurrentProcessInfo()
    const finalProcessInfo = {
      currentRow: 0,
      totalRows: 0,
      processedRows: totalRows,
      startTime: new Date(),
      status: 'completed' as const,
      processId: processInfo?.processId
    }
    setCurrentProcessInfo(finalProcessInfo)

    // Collect process logs from file (optional: you can adjust this logic as needed)
    // For now, we will collect logs from the current session if available
    const processLogs: any[] = [] // You can populate this array with logs if needed

    // Collect activity logs from file (optional: you can adjust this logic as needed)
    const activityLogs: any[] = [] // You can populate this array with activity logs if needed

    // Store results for later retrieval
    if (processInfo?.processId) {
      storeProcessResults(processInfo.processId, {
        success: !captchaErrorOccurred,
        totalRows,
        processedRows,
        errorCount: errors.length,
        logs: processLogs,
        activityLogs: activityLogs,
        completedAt: new Date().toISOString()
      })
    }

    // Prepare final response
    const finalResponse = {
      success: !captchaErrorOccurred, // Mark as failed if captcha error occurred
      message: captchaErrorOccurred 
        ? 'GSTR2B processing stopped due to captcha service limitation'
        : 'GSTR2B file processing completed',
      captchaError: captchaErrorOccurred,
      captchaErrorMessage: captchaErrorOccurred ? captchaErrorMessage : undefined,
      summary: {
        totalRows,
        processedRows,
        errorCount: errors.length,
        successRate: totalRows > 0 ? ((processedRows / totalRows) * 100).toFixed(2) + '%' : '0%',
        stoppedEarly: captchaErrorOccurred
      },
      details: {
        financialYear,
        returnPeriod,
        quarter: getQuarterFromMonth(returnPeriod),
        month: getMonthName(returnPeriod),
        filePath,
        sheetName,
        headers,
        processedAt: new Date().toISOString()
      },
      errors: errors.length > 0 ? errors : undefined,
      troubleshooting: captchaErrorOccurred ? {
        issue: 'Captcha service credits exhausted',
        solutions: [
          '1. Check your TrueCaptcha account balance and add credits',
          '2. Verify your AntiCaptcha account has sufficient balance',
          '3. Consider running automation in non-headless mode for manual captcha solving',
          '4. Wait for captcha service credits to refresh (if applicable)'
        ],
        serviceUrls: {
          trueCaptcha: 'https://apitruecaptcha.org',
          antiCaptcha: 'https://anti-captcha.com'
        }
      } : undefined,
      // File data from automation results - collect from successful rows
      files: successfulFiles
    }

    console.log('=== FINAL RESPONSE DEBUG ===')
    console.log('Final response files count:', finalResponse.files.length)
    console.log('Files summary:', finalResponse.files.map((file, index) => ({
      index,
      clientName: file.clientName,
      hasBase64: !!file.fileBase64,
      base64Length: file.fileBase64?.length || 0,
      filePath: file.filePath
    })))

    // Store results for potential recovery
    if (finalProcessInfo.processId) {
      storeProcessResults(finalProcessInfo.processId, finalResponse)
    }

    // Return summary
    return Response.json(finalResponse)

  } catch (error) {
    console.error('API error:', error)
    
    // Clear stop flag and process info on error
    setProcessStopFlag(false)
    setCurrentProcessInfo({
      currentRow: 0,
      totalRows: 0,
      processedRows: 0,
      startTime: new Date(),
      status: 'error'
    })
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    
    return Response.json({
      success: false,
      error: errorMessage,
      message: 'Failed to process GSTR2B file'
    }, { status: 500 })
  }
}
