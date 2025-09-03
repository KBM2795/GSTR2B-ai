import { NextRequest } from 'next/server'
import { verifyToken } from '@/lib/auth'
import dbConnect from '@/lib/mongodb'
import AppConfig from '@/lib/models/AppConfig'
import { DatabaseLogger } from '@/lib/models'
import { 
  shouldStop, 
  resetStopFlag, 
  setActiveProcess, 
  updateProcessProgress, 
  clearActiveProcess, 
  getActiveProcess, 
  isProcessActive 
} from '@/lib/stream-state'

// Force Node.js runtime for streaming
export const runtime = 'nodejs'

// Helper functions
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

// Helper function to save individual file immediately
async function saveIndividualFile(rowFileData: any, config: any, userId: string): Promise<{ success: boolean; savedFiles?: any[]; errors: string[] }> {
  try {
    // Use existing file storage logic but for single file
    const { saveProcessedFilesWithProgress } = await import('@/lib/file-storage')
    
    // Create a temporary result object with single file matching ProcessingResult interface
    const singleFileResult = {
      success: true,
      message: 'Single file processing',
      files: [rowFileData],
      summary: { 
        totalRows: 1,
        processedRows: 1,
        errorCount: 0,
        successRate: '100%'
      }
    }
    
    // Save immediately
    const saveResult = await saveProcessedFilesWithProgress(
      singleFileResult,
      () => {} // No progress callback needed for single file
    )
    
    return saveResult
  } catch (error) {
    console.error('Failed to save individual file:', error)
    return { 
      success: false, 
      errors: ['Failed to save file: ' + (error instanceof Error ? error.message : 'Unknown error')] 
    }
  }
}

// GET endpoint to check for active process (for handling refresh)
export async function GET(request: NextRequest) {
  try {
    // Get user from token
    const token = request.cookies.get('auth-token')?.value
    if (!token) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return Response.json({ error: 'Invalid token' }, { status: 401 })
    }
    const userId = decoded.userId

    const activeProcess = getActiveProcess()
    
    // Check if there's an active process for this user
    if (isProcessActive() && activeProcess.userId === userId) {
      return Response.json({
        isActive: true,
        process: {
          startTime: activeProcess.startTime,
          currentRow: activeProcess.currentRow || 0,
          totalRows: activeProcess.totalRows || 0,
          processedRows: activeProcess.processedRows || 0,
          clientName: activeProcess.clientName || '',
          status: activeProcess.status || 'processing'
        }
      })
    } else {
      return Response.json({
        isActive: false,
        process: null
      })
    }
  } catch (error) {
    console.error('Error checking active process:', error)
    return Response.json({ error: 'Failed to check active process' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    await dbConnect()
    
    // Get user from token
    const token = request.cookies.get('auth-token')?.value
    if (!token) {
      return new Response('Unauthorized', { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return new Response('Invalid token', { status: 401 })
    }
    const userId = decoded.userId

    // Get user's configuration
    const config = await AppConfig.findOne({ userId })
    if (!config) {
      return new Response('Configuration not found', { status: 404 })
    }

    const body = await request.json()
    const { 
      financialYear, 
      returnPeriod, 
      clientFolder = '',
      selectedFile = null,
      fileData = null
    } = body

    // Validate required fields
    if (!financialYear || !returnPeriod || !fileData) {
      return new Response('Missing required fields', { status: 400 })
    }

    // Reset stop flag
    resetStopFlag()

    // Set up Server-Sent Events stream
    const encoder = new TextEncoder()
    
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // Send initial connection message
          const initMessage = `data: ${JSON.stringify({
            type: 'connected',
            message: 'Stream connected successfully'
          })}\n\n`
          controller.enqueue(encoder.encode(initMessage))

          const jsonData = fileData
          const headers = jsonData[0] as string[]
          const totalRows = jsonData.length - 1 // Exclude header row
          
          // Set active process for refresh handling
          setActiveProcess({
            userId,
            totalRows,
            currentRow: 0,
            processedRows: 0,
            status: 'starting'
          })
          
          // Track process timing
          const processStartTime = new Date()
          
          // Log process start to database
          await DatabaseLogger.logActivity(userId, 'GSTR2B_STREAM_START', 
            `Started streaming GSTR-2B processing for ${totalRows} rows`, {
              status: 'info',
              file: selectedFile || 'Unknown file',
              period: `${returnPeriod}/${financialYear}`,
              total_rows: totalRows,
              processing_type: 'streaming',
              process_start_time: processStartTime.toISOString()
            })
          
          // Send initial progress
          const startMessage = `data: ${JSON.stringify({
            type: 'start',
            totalRows,
            message: `Starting to process ${totalRows} rows`
          })}\n\n`
          controller.enqueue(encoder.encode(startMessage))

          let processedRows = 0
          let successfulFiles: any[] = []
          let errors: string[] = []
          let captchaErrorOccurred = false
          
          // Process each row (skip header at index 0)
          for (let i = 1; i < jsonData.length; i++) {
            // Check if stop was requested
            if (shouldStop()) {
              // Log process stop to database
              await DatabaseLogger.logActivity(userId, 'GSTR2B_STREAM_STOPPED', 
                `Streaming process stopped by user at row ${i}. ${processedRows} rows were processed successfully.`, {
                  status: 'warning',
                  file: selectedFile || 'Unknown file',
                  period: `${returnPeriod}/${financialYear}`,
                  total_rows: totalRows,
                  processed_rows: processedRows,
                  stopped_at_row: i,
                  processing_type: 'streaming'
                })
              
              const stopMessage = `data: ${JSON.stringify({
                type: 'stopped',
                processedRows,
                totalRows,
                message: `Process stopped by user at row ${i}. ${processedRows} rows were processed successfully.`
              })}\n\n`
              controller.enqueue(encoder.encode(stopMessage))
              break
            }

            const rowData = jsonData[i] as any[]
            const rowObject: Record<string, any> = {}
            headers.forEach((header, index) => {
              rowObject[header] = rowData[index] || ''
            })

            // Update active process progress
            const clientName = rowObject['Client Name'] || rowObject['File No.'] || `Row ${i}`
            updateProcessProgress({
              currentRow: i,
              processedRows,
              clientName,
              status: 'processing'
            })

            // Send progress update
            const progressMessage = `data: ${JSON.stringify({
              type: 'progress',
              currentRow: i,
              totalRows,
              processedRows,
              clientName,
              status: 'processing'
            })}\n\n`
            controller.enqueue(encoder.encode(progressMessage))

            // Validate row data
            const rowUsername = rowObject['ID'] || rowObject['id'] || rowObject['GSTIN'] || rowObject['Gstin'] || null
            const rowPassword = rowObject['Password'] || rowObject['PASSWORD'] || rowObject['password'] || null
            
            if (!rowUsername || !rowPassword) {
              const errorMsg = `Row ${i}: Missing username/password`
              errors.push(errorMsg)
              
              // Log validation error to database
              await DatabaseLogger.logActivity(userId, 'GSTR2B_VALIDATION_ERROR', 
                `Validation failed for row ${i}: Missing username/password`, {
                  status: 'error',
                  file: rowObject['Client Name'] || `Row ${i}`,
                  period: `${returnPeriod}/${financialYear}`,
                  row_number: i,
                  total_rows: totalRows,
                  error: errorMsg,
                  processing_type: 'streaming'
                })
              
              const errorMessage = `data: ${JSON.stringify({
                type: 'row-error',
                currentRow: i,
                totalRows,
                processedRows,
                clientName: rowObject['Client Name'] || `Row ${i}`,
                error: errorMsg,
                status: 'error'
              })}\n\n`
              controller.enqueue(encoder.encode(errorMessage))
              continue
            }

            try {
              // Track row processing time
              const rowStartTime = new Date()
              
              // Call GSTR-2B automation API
              const automationPayload = {
                username: rowUsername,
                password: rowPassword,
                quarter: getQuarterFromMonth(returnPeriod),
                month: getMonthName(returnPeriod),
                finYear: financialYear,
                clientFolder: rowObject['File No.'] || rowObject['file_no'] || clientFolder || '',
                headless: true
              }

              console.log(`[${new Date().toLocaleTimeString('en-IN')}] Processing row ${i} - calling GSTR-2B automation API...`)
              
              // Create abort controller with timeout
              const controller_timeout = new AbortController()
              const timeoutId = setTimeout(() => controller_timeout.abort(), 300000) // 5 minute timeout
              
              const gstr2bResponse = await fetch('https://gstr2b.onrender.com/gstr2b', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(automationPayload),
                signal: controller_timeout.signal
              })

              clearTimeout(timeoutId)

              if (!gstr2bResponse.ok) {
                throw new Error(`HTTP ${gstr2bResponse.status}: ${gstr2bResponse.statusText}`)
              }

              const automationResult = await gstr2bResponse.json()

              if (automationResult.success && automationResult.fileBase64) {
                // Successfully got file data
                const processedFileData = {
                  clientName: rowObject['Client Name'] || rowObject['File No.'] || `Client_${i}`,
                  filePath: automationResult.filePath,
                  fileBase64: automationResult.fileBase64,
                  rowNumber: i,
                  processedAt: new Date().toISOString()
                }

                // Save file immediately
                const saveResult = await saveIndividualFile(processedFileData, config, userId)
                
                if (saveResult.success) {
                  successfulFiles.push(processedFileData)
                  processedRows++
                  
                  // Calculate processing time for this row
                  const rowEndTime = new Date()
                  const processingDuration = rowEndTime.getTime() - rowStartTime.getTime()
                  
                  // Get the saved file path safely
                  let savedFilePath = 'File saved successfully'
                  if ('savedFiles' in saveResult && saveResult.savedFiles && saveResult.savedFiles.length > 0) {
                    savedFilePath = saveResult.savedFiles[0]?.path || saveResult.savedFiles[0]?.name || savedFilePath
                  }
                  
                  // Log successful processing to database
                  await DatabaseLogger.logActivity(userId, 'GSTR2B_FILE_SUCCESS', 
                    `Successfully processed and saved GSTR-2B file for ${processedFileData.clientName} in ${processingDuration}ms`, {
                      status: 'success',
                      file: processedFileData.clientName,
                      period: `${returnPeriod}/${financialYear}`,
                      row_number: i,
                      total_rows: totalRows,
                      processed_rows: processedRows,
                      file_path: savedFilePath,
                      processing_type: 'streaming',
                      processing_duration_ms: processingDuration,
                      row_start_time: rowStartTime.toISOString(),
                      row_end_time: rowEndTime.toISOString()
                    })
                  
                  console.log(`[${new Date().toLocaleTimeString('en-IN')}] Row ${i} completed successfully in ${processingDuration}ms - ${processedFileData.clientName}`)
                  
                  // Send success message
                  const successMessage = `data: ${JSON.stringify({
                    type: 'row-success',
                    currentRow: i,
                    totalRows,
                    processedRows,
                    clientName: processedFileData.clientName,
                    filePath: savedFilePath,
                    status: 'completed'
                  })}\n\n`
                  controller.enqueue(encoder.encode(successMessage))
                } else {
                  const errorMsg = `Row ${i}: File processing succeeded but saving failed`
                  errors.push(errorMsg)
                  
                  const saveErrorMessage = `data: ${JSON.stringify({
                    type: 'row-error',
                    currentRow: i,
                    totalRows,
                    processedRows,
                    clientName: processedFileData.clientName,
                    error: errorMsg,
                    status: 'save-error'
                  })}\n\n`
                  controller.enqueue(encoder.encode(saveErrorMessage))
                }
              } else {
                // Handle captcha or other errors
                const errorMsg = automationResult.error || 'Automation failed'
                
                if (errorMsg.includes('captcha') || errorMsg.includes('recharge')) {
                  captchaErrorOccurred = true
                  
                  // Log captcha error to database
                  await DatabaseLogger.logActivity(userId, 'GSTR2B_CAPTCHA_ERROR', 
                    `Captcha recharge exhausted at row ${i}. Process stopped.`, {
                      status: 'error',
                      file: rowObject['Client Name'] || `Row ${i}`,
                      period: `${returnPeriod}/${financialYear}`,
                      row_number: i,
                      total_rows: totalRows,
                      processed_rows: processedRows,
                      error: errorMsg,
                      processing_type: 'streaming'
                    })
                  
                  const captchaMessage = `data: ${JSON.stringify({
                    type: 'captcha-error',
                    currentRow: i,
                    totalRows,
                    processedRows,
                    message: 'Captcha recharge exhausted. Stopping process.',
                    status: 'captcha-error'
                  })}\n\n`
                  controller.enqueue(encoder.encode(captchaMessage))
                  break
                }
                
                errors.push(`Row ${i}: ${errorMsg}`)
                
                const errorMessage = `data: ${JSON.stringify({
                  type: 'row-error',
                  currentRow: i,
                  totalRows,
                  processedRows,
                  clientName: rowObject['Client Name'] || `Row ${i}`,
                  error: errorMsg,
                  status: 'automation-error'
                })}\n\n`
                controller.enqueue(encoder.encode(errorMessage))
              }

            } catch (error: unknown) {
              const errorMsg = error instanceof Error ? error.message : 'Unknown error'
              errors.push(`Row ${i}: ${errorMsg}`)
              
              // Log network/processing error to database
              await DatabaseLogger.logActivity(userId, 'GSTR2B_PROCESSING_ERROR', 
                `Processing failed for row ${i}: ${errorMsg}`, {
                  status: 'error',
                  file: rowObject['Client Name'] || `Row ${i}`,
                  period: `${returnPeriod}/${financialYear}`,
                  row_number: i,
                  total_rows: totalRows,
                  error: errorMsg,
                  processing_type: 'streaming'
                })
              
              const errorMessage = `data: ${JSON.stringify({
                type: 'row-error',
                currentRow: i,
                totalRows,
                processedRows,
                clientName: rowObject['Client Name'] || `Row ${i}`,
                error: errorMsg,
                status: 'network-error'
              })}\n\n`
              controller.enqueue(encoder.encode(errorMessage))
            }

            // Small delay to prevent overwhelming
            await new Promise(resolve => setTimeout(resolve, 100))
          }

          // Log process completion to database
          const processEndTime = new Date()
          const totalProcessingTime = processEndTime.getTime() - processStartTime.getTime()
          
          await DatabaseLogger.logActivity(userId, 'GSTR2B_STREAM_COMPLETE', 
            captchaErrorOccurred 
              ? `Streaming process stopped due to captcha error. ${processedRows}/${totalRows} rows completed in ${Math.round(totalProcessingTime/1000)}s.`
              : `Streaming process completed successfully. ${processedRows}/${totalRows} rows processed in ${Math.round(totalProcessingTime/1000)}s.`, {
              status: captchaErrorOccurred ? 'error' : 'success',
              file: selectedFile || 'Unknown file',
              period: `${returnPeriod}/${financialYear}`,
              total_rows: totalRows,
              processed_rows: processedRows,
              successful_files: successfulFiles.length,
              error_count: errors.length,
              processing_type: 'streaming',
              completion_reason: captchaErrorOccurred ? 'captcha_error' : 'normal',
              total_processing_time_ms: totalProcessingTime,
              total_processing_time_readable: `${Math.floor(totalProcessingTime/60000)}m ${Math.floor((totalProcessingTime%60000)/1000)}s`,
              process_start_time: processStartTime.toISOString(),
              process_end_time: processEndTime.toISOString()
            })

          // Send completion message
          const completionMessage = `data: ${JSON.stringify({
            type: 'completed',
            totalRows,
            processedRows,
            successfulFiles: successfulFiles.length,
            errors: errors.length,
            captchaError: captchaErrorOccurred,
            message: captchaErrorOccurred 
              ? 'Processing stopped due to captcha error'
              : `Processing completed. ${processedRows}/${totalRows} rows successful.`
          })}\n\n`
          controller.enqueue(encoder.encode(completionMessage))

          // Clear active process when completed
          clearActiveProcess()

          // Close the stream
          controller.close()

        } catch (error: unknown) {
          // Clear active process on error
          clearActiveProcess()
          
          // Log stream error to database
          await DatabaseLogger.logActivity(userId, 'GSTR2B_STREAM_ERROR', 
            `Streaming process encountered an error: ${error instanceof Error ? error.message : 'Unknown error'}`, {
              status: 'error',
              file: selectedFile || 'Unknown file',
              period: `${returnPeriod}/${financialYear}`,
              error: error instanceof Error ? error.message : 'Unknown error',
              processing_type: 'streaming'
            })
          
          const errorMessage = `data: ${JSON.stringify({
            type: 'error',
            message: error instanceof Error ? error.message : 'Stream error occurred'
          })}\n\n`
          controller.enqueue(encoder.encode(errorMessage))
          controller.close()
        }
      }
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    })

  } catch (error: unknown) {
    console.error('Stream setup error:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    return new Response(`Stream setup failed: ${errorMessage}`, { status: 500 })
  }
}
