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

// Helper function to send webhook notification
async function sendWebhookNotification(webhookUrl: string, data: any) {
  if (!webhookUrl || webhookUrl.trim() === '') return

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        timestamp: new Date().toISOString(),
        ...data
      }),
      signal: AbortSignal.timeout(10000) // 10 second timeout
    })

    console.log(`Webhook sent to ${webhookUrl}, status: ${response.status}`)
    return {
      success: response.ok,
      status: response.status,
      statusText: response.statusText
    }
  } catch (error) {
    console.error(`Failed to send webhook to ${webhookUrl}:`, error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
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

          // Log webhook for process start
          await DatabaseLogger.logWebhook(userId, 'GSTR2B Process', 'started', 
            `Started streaming GSTR-2B processing for ${totalRows} rows`, {
              step: 'process_start',
              total_rows: totalRows,
              financial_year: financialYear,
              return_period: returnPeriod,
              processing_type: 'streaming',
              process_start_time: processStartTime.toISOString()
            })

          // Send HTTP webhook for process start
          if (config.webhookUrl) {
            await sendWebhookNotification(config.webhookUrl, {
              event: 'gstr2b_process_started',
              data: {
                user_id: userId,
                total_rows: totalRows,
                financial_year: financialYear,
                return_period: returnPeriod,
                processing_type: 'streaming',
                process_start_time: processStartTime.toISOString()
              }
            })
          }
          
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

              // Log webhook for process stop
              await DatabaseLogger.logWebhook(userId, 'GSTR2B Process', 'stopped', 
                `Process stopped by user at row ${i}. ${processedRows} rows processed successfully.`, {
                  step: 'process_stopped',
                  total_rows: totalRows,
                  processed_rows: processedRows,
                  stopped_at_row: i,
                  processing_type: 'streaming',
                  stop_reason: 'user_requested'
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

              // Log webhook for validation error
              await DatabaseLogger.logWebhook(userId, rowObject['Client Name'] || `Row ${i}`, 'error', 
                `Validation failed: Missing username/password`, {
                  step: 'validation_error',
                  row_number: i,
                  total_rows: totalRows,
                  error_type: 'validation',
                  error_details: errorMsg,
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
                // Successfully got file data - return it to frontend for saving
                const clientName = rowObject['Client Name'] || rowObject['File No.'] || `Client_${i}`
                const fileNo = rowObject['File No.'] || rowObject['file_no'] || clientFolder || `File_${i}`
                
                const processedFileData = {
                  clientName,
                  fileNo,
                  filePath: automationResult.filePath,
                  fileBase64: automationResult.fileBase64,
                  folderStructure: {
                    year: financialYear,
                    quarter: getQuarterFromMonth(returnPeriod),
                    month: getMonthName(returnPeriod),
                    client_folder: fileNo,
                    fullPath: `${financialYear}/${getQuarterFromMonth(returnPeriod)}/${getMonthName(returnPeriod)}/${fileNo}`
                  },
                  rowNumber: i,
                  processedAt: new Date().toISOString()
                }

                // File processing successful - increment counter
                successfulFiles.push(processedFileData)
                processedRows++
                
                // Calculate processing time for this row
                const rowEndTime = new Date()
                const processingDuration = rowEndTime.getTime() - rowStartTime.getTime()
                
                // Log successful processing to database
                await DatabaseLogger.logActivity(userId, 'GSTR2B_FILE_SUCCESS', 
                  `Successfully processed GSTR-2B file for ${processedFileData.clientName} in ${processingDuration}ms`, {
                    status: 'success',
                    file: processedFileData.clientName,
                    period: `${returnPeriod}/${financialYear}`,
                    row_number: i,
                    total_rows: totalRows,
                    processed_rows: processedRows,
                    processing_type: 'streaming',
                    processing_duration_ms: processingDuration,
                    row_start_time: rowStartTime.toISOString(),
                    row_end_time: rowEndTime.toISOString()
                  })

                // Log webhook for successful file processing
                await DatabaseLogger.logWebhook(userId, processedFileData.clientName, 'success', 
                  `Successfully processed GSTR-2B file in ${processingDuration}ms`, {
                    step: 'file_processed',
                    row_number: i,
                    total_rows: totalRows,
                    processed_rows: processedRows,
                    processing_duration_ms: processingDuration,
                    file_path: automationResult.filePath,
                    folder_structure: processedFileData.folderStructure.fullPath,
                    processing_type: 'streaming',
                    automation_data: {
                      username: rowUsername,
                      quarter: getQuarterFromMonth(returnPeriod),
                      month: getMonthName(returnPeriod),
                      financial_year: financialYear
                    }
                  })

                // Send HTTP webhook for successful file processing
                if (config.webhookUrl) {
                  await sendWebhookNotification(config.webhookUrl, {
                    event: 'gstr2b_file_success',
                    data: {
                      user_id: userId,
                      client_name: processedFileData.clientName,
                      row_number: i,
                      total_rows: totalRows,
                      processed_rows: processedRows,
                      processing_duration_ms: processingDuration,
                      folder_structure: processedFileData.folderStructure.fullPath,
                      financial_year: financialYear,
                      return_period: returnPeriod,
                      gstin: rowUsername
                    }
                  })
                }

                // Send to external email webhook with detailed payload (like batch processing)
                const emailWebhookPayload = {
                  month: getMonthName(returnPeriod),
                  rowNumber: i,
                  totalRows: totalRows,
                  filePath: automationResult.filePath || 'N/A',
                  fileType: 'excel',
                  processedAt: new Date().toISOString(),
                  // Excel row data with email fields
                  clientName: rowObject['Client Name'] || rowObject['CLIENT NAME'] || rowObject['Name'] || rowObject['name'] || '',
                  fileNo: rowObject['File No.'] || rowObject['file_no'] || rowObject['File No'] || rowObject['fileNo'] || '',
                  email1: rowObject['Email Id 1'] || rowObject['email id 1'] || rowObject['Email1'] || rowObject['email_1'] || '',
                  email2: rowObject['Email Id 2'] || rowObject['email id 2'] || rowObject['Email2'] || rowObject['email_2'] || '',
                  email3: rowObject['Email Id 3'] || rowObject['email id 3'] || rowObject['Email3'] || rowObject['email_3'] || '',
                  automation_result: automationResult
                }

                console.log(`[${new Date().toLocaleTimeString('en-IN')}] Sending row ${i} to external email webhook...`)
                
                try {
                  // Create AbortController for webhook timeout
                  const webhookController = new AbortController()
                  const webhookTimeoutId = setTimeout(() => webhookController.abort(), 180000) // 3 minute timeout
                  
                  // Send to external email webhook
                  const emailWebhookResponse = await fetch(config.webhookUrl, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(emailWebhookPayload),
                    signal: webhookController.signal
                  })
                  
                  clearTimeout(webhookTimeoutId)

                  if (!emailWebhookResponse.ok) {
                    const errorText = await emailWebhookResponse.text()
                    console.error(`Failed to send row ${i} to external email webhook:`, errorText)
                    
                    // Log email webhook error
                    await DatabaseLogger.logWebhook(userId, processedFileData.clientName, 'error', 
                      `External email webhook failed: ${errorText}`, {
                        step: 'external_email_webhook_error',
                        row_number: i,
                        webhook_url: config.webhookUrl,
                        error_details: {
                          status_code: emailWebhookResponse.status,
                          status_text: emailWebhookResponse.statusText,
                          response_body: errorText
                        },
                        email_data: {
                          email1: emailWebhookPayload.email1,
                          email2: emailWebhookPayload.email2,
                          email3: emailWebhookPayload.email3
                        }
                      })
                  } else {
                    // Parse successful email webhook response
                    try {
                      const responseText = await emailWebhookResponse.text()
                      console.log(`Email webhook response for row ${i}:`, responseText)
                      
                      let webhookResult
                      let emailLogMessage = "Email: Successfully processed"
                      
                      // Try to parse response as JSON
                      try {
                        webhookResult = JSON.parse(responseText)
                        
                        // Extract meaningful message from webhook response - prefer email info
                        if (webhookResult.email_sent === true || webhookResult.message?.toLowerCase().includes('email')) {
                          emailLogMessage = `Email: ${webhookResult.message || 'Email sent successfully'}`
                        } else if (webhookResult.message) {
                          const message = webhookResult.message
                          if (message.toLowerCase().includes('email') || message.toLowerCase().includes('sent') || message.toLowerCase().includes('delivered')) {
                            emailLogMessage = `Email: ${message}`
                          } else {
                            emailLogMessage = `Email: ${message}`
                          }
                        }
                      } catch (parseError) {
                        // Plain text response
                        if (responseText.toLowerCase().includes('email') || responseText.toLowerCase().includes('sent')) {
                          emailLogMessage = `Email: ${responseText}`
                        } else {
                          emailLogMessage = `Email: ${responseText || 'Successfully processed'}`
                        }
                      }
                      
                      // Log successful email webhook
                      await DatabaseLogger.logWebhook(userId, processedFileData.clientName, 'success', 
                        emailLogMessage, {
                          step: 'external_email_webhook_success',
                          row_number: i,
                          webhook_url: config.webhookUrl,
                          webhook_response: webhookResult || responseText,
                          email_data: {
                            email1: emailWebhookPayload.email1,
                            email2: emailWebhookPayload.email2,
                            email3: emailWebhookPayload.email3
                          }
                        })
                      
                      console.log(`[${new Date().toLocaleTimeString('en-IN')}] Email webhook successful for ${processedFileData.clientName}: ${emailLogMessage}`)
                      
                    } catch (responseError) {
                      console.error(`Failed to parse email webhook response for row ${i}:`, responseError)
                      
                      // Log email webhook parse error
                      await DatabaseLogger.logWebhook(userId, processedFileData.clientName, 'warning', 
                        `Email webhook response parse error`, {
                          step: 'external_email_webhook_parse_error',
                          row_number: i,
                          webhook_url: config.webhookUrl,
                          error_details: responseError instanceof Error ? responseError.message : 'Unknown error'
                        })
                    }
                  }
                } catch (emailWebhookError) {
                  const webhookErrorMsg = emailWebhookError instanceof Error ? emailWebhookError.message : 'Unknown webhook error'
                  console.error(`Email webhook error for row ${i}:`, webhookErrorMsg)
                  
                  // Log email webhook network error
                  await DatabaseLogger.logWebhook(userId, processedFileData.clientName, 'error', 
                    `Email webhook network error: ${webhookErrorMsg}`, {
                      step: 'external_email_webhook_network_error',
                      row_number: i,
                      webhook_url: config.webhookUrl,
                      error_details: webhookErrorMsg,
                      email_data: {
                        email1: emailWebhookPayload.email1,
                        email2: emailWebhookPayload.email2,
                        email3: emailWebhookPayload.email3
                      }
                    })
                }

                // Small delay after email webhook processing
                await new Promise(resolve => setTimeout(resolve, 500))
                
                console.log(`[${new Date().toLocaleTimeString('en-IN')}] Row ${i} completed successfully in ${processingDuration}ms - ${processedFileData.clientName}`)
                
                // Send periodic progress webhook (every 10 successful files)
                if (config.webhookUrl && processedRows % 10 === 0) {
                  await sendWebhookNotification(config.webhookUrl, {
                    event: 'gstr2b_progress_update',
                    data: {
                      user_id: userId,
                      current_row: i,
                      total_rows: totalRows,
                      processed_rows: processedRows,
                      progress_percentage: Math.round((processedRows/totalRows)*100),
                      financial_year: financialYear,
                      return_period: returnPeriod,
                      latest_client: processedFileData.clientName
                    }
                  })
                }
                
                // Send success message with file data for frontend to save
                const successMessage = `data: ${JSON.stringify({
                  type: 'row-success',
                  currentRow: i,
                  totalRows,
                  processedRows,
                  clientName: processedFileData.clientName,
                  fileData: processedFileData, // Send complete file data to frontend
                  status: 'completed'
                })}\n\n`
                controller.enqueue(encoder.encode(successMessage))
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

                  // Log webhook for captcha error
                  await DatabaseLogger.logWebhook(userId, rowObject['Client Name'] || `Row ${i}`, 'error', 
                    `Captcha recharge exhausted. Process stopped.`, {
                      step: 'captcha_error',
                      row_number: i,
                      total_rows: totalRows,
                      processed_rows: processedRows,
                      error_type: 'captcha_exhausted',
                      error_details: errorMsg,
                      processing_type: 'streaming',
                      stop_reason: 'captcha_recharge_exhausted'
                    })

                  // Send HTTP webhook for captcha error
                  if (config.webhookUrl) {
                    await sendWebhookNotification(config.webhookUrl, {
                      event: 'gstr2b_captcha_error',
                      data: {
                        user_id: userId,
                        client_name: rowObject['Client Name'] || `Row ${i}`,
                        row_number: i,
                        total_rows: totalRows,
                        processed_rows: processedRows,
                        error_details: errorMsg,
                        financial_year: financialYear,
                        return_period: returnPeriod
                      }
                    })
                  }
                  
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
                
                // Log webhook for automation error
                await DatabaseLogger.logWebhook(userId, rowObject['Client Name'] || `Row ${i}`, 'error', 
                  `Automation failed: ${errorMsg}`, {
                    step: 'automation_error',
                    row_number: i,
                    total_rows: totalRows,
                    processed_rows: processedRows,
                    error_type: 'automation_failure',
                    error_details: errorMsg,
                    processing_type: 'streaming'
                  })
                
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

              // Log webhook for network/processing error
              await DatabaseLogger.logWebhook(userId, rowObject['Client Name'] || `Row ${i}`, 'error', 
                `Network/Processing error: ${errorMsg}`, {
                  step: 'processing_error',
                  row_number: i,
                  total_rows: totalRows,
                  processed_rows: processedRows,
                  error_type: 'network_processing',
                  error_details: errorMsg,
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

          // Log webhook for process completion
          await DatabaseLogger.logWebhook(userId, 'GSTR2B Process', 
            captchaErrorOccurred ? 'error' : 'completed', 
            captchaErrorOccurred 
              ? `Process stopped due to captcha error. ${processedRows}/${totalRows} completed.`
              : `Process completed successfully. ${processedRows}/${totalRows} processed.`, {
              step: 'process_complete',
              total_rows: totalRows,
              processed_rows: processedRows,
              successful_files: successfulFiles.length,
              error_count: errors.length,
              processing_type: 'streaming',
              completion_reason: captchaErrorOccurred ? 'captcha_error' : 'normal',
              total_processing_time_ms: totalProcessingTime,
              total_processing_time_readable: `${Math.floor(totalProcessingTime/60000)}m ${Math.floor((totalProcessingTime%60000)/1000)}s`,
              success_rate: `${Math.round((processedRows/totalRows)*100)}%`,
              financial_year: financialYear,
              return_period: returnPeriod
            })

          // Send HTTP webhook for process completion
          if (config.webhookUrl) {
            await sendWebhookNotification(config.webhookUrl, {
              event: captchaErrorOccurred ? 'gstr2b_process_error' : 'gstr2b_process_completed',
              data: {
                user_id: userId,
                total_rows: totalRows,
                processed_rows: processedRows,
                successful_files: successfulFiles.length,
                error_count: errors.length,
                success_rate: `${Math.round((processedRows/totalRows)*100)}%`,
                completion_reason: captchaErrorOccurred ? 'captcha_error' : 'normal',
                total_processing_time_ms: totalProcessingTime,
                total_processing_time_readable: `${Math.floor(totalProcessingTime/60000)}m ${Math.floor((totalProcessingTime%60000)/1000)}s`,
                financial_year: financialYear,
                return_period: returnPeriod,
                processed_files: successfulFiles.map(f => ({
                  client_name: f.clientName,
                  folder_path: f.folderStructure.fullPath
                }))
              }
            })
          }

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

          // Log webhook for stream error
          await DatabaseLogger.logWebhook(userId, 'GSTR2B Process', 'error', 
            `Streaming process encountered an error: ${error instanceof Error ? error.message : 'Unknown error'}`, {
              step: 'stream_error',
              error_type: 'stream_failure',
              error_details: error instanceof Error ? error.message : 'Unknown error',
              processing_type: 'streaming',
              financial_year: financialYear,
              return_period: returnPeriod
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
