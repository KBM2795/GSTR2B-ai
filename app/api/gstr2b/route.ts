import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import dbConnect from '@/lib/mongodb'
import AppConfig from '@/lib/models/AppConfig'
import { runGstr2bAutomation } from '@/lib/gstr2b-automation'

// POST - Process GSTR-2B automation
export async function POST(req: NextRequest) {
  try {
    await dbConnect()
    
    // Get user from token
    const token = req.cookies.get('auth-token')?.value
    if (!token) {
      return NextResponse.json({ error: 'No authentication token' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }
    const userId = decoded.userId

    // Get user's configuration for storage path
    const config = await AppConfig.findOne({ userId })
    if (!config) {
      return NextResponse.json({ 
        error: 'User configuration not found. Please complete setup first.' 
      }, { status: 404 })
    }

    const body = await req.json()
    const { 
      username, 
      password, 
      quarter, 
      month, 
      finYear,
      clientFolder = '',
      headless = true 
    } = body

    // If password is not provided, attempt to use a default stored password in config
    let effectivePassword = password
    if (!effectivePassword && (config as any).defaultPassword) {
      effectivePassword = (config as any).defaultPassword
      console.log('Using default password from AppConfig for automation')
    }

    // Validate required fields
    if (!username || !effectivePassword || !quarter || !month || !finYear) {
      return NextResponse.json({ 
        error: 'Missing required fields',
        required: ['username', 'password (or set defaultPassword in app config)', 'quarter', 'month', 'finYear']
      }, { status: 400 })
    }

    console.log('GSTR-2B automation request:', { username, quarter, month, finYear, clientFolder })

    // Run GSTR-2B automation with user's storage path
    // Send data to external API for GSTR-2B processing
    const externalApiUrl = 'https://gstr2b.onrender.com/gstr2b'
    const payload = {
      username,
      password: effectivePassword,
      quarter,
      month,
      finYear,
      storagePath: config.storagePath,
      client_folder: clientFolder,
      headless,
      returnFile: true,
      cleanupDownloads: true
    }

    // Enhanced fetch with proper timeout handling and retry logic
    const fetchWithTimeout = async (url: string, options: any, timeoutMs: number = 300000) => {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
      
      try {
        const response = await fetch(url, {
          ...options,
          signal: controller.signal,
          headers: {
            ...options.headers,
            'Connection': 'keep-alive',
            'Keep-Alive': 'timeout=300'
          }
        })
        clearTimeout(timeoutId)
        return response
      } catch (error: unknown) {
        clearTimeout(timeoutId)
        if (error instanceof Error) {
          if (error.name === 'AbortError') {
            throw new Error('Request timeout - external service took too long to respond')
          }
          throw error
        }
        throw new Error('Unknown error occurred during fetch')
      }
    }

    let externalResponse: Response | undefined
    let retryCount = 0
    const maxRetries = 2

    while (retryCount <= maxRetries) {
      try {
        console.log(`Attempting GSTR2B API call (attempt ${retryCount + 1}/${maxRetries + 1})`)
        
        externalResponse = await fetchWithTimeout(externalApiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }, 300000) // 5 minute timeout

        break // Success, exit retry loop
        
      } catch (error: unknown) {
        retryCount++
        const errorMessage = error instanceof Error ? error.message : 'Unknown error'
        console.error(`GSTR2B API attempt ${retryCount} failed:`, errorMessage)
        
        if (retryCount > maxRetries) {
          return NextResponse.json({
            error: 'External GSTR2B service is currently unavailable. Please try again later.',
            details: errorMessage.includes('timeout') ? 'Service timeout' : 'Connection failed',
            retryAfter: '5 minutes'
          }, { status: 503 })
        }
        
        // Wait before retry (exponential backoff)
        await new Promise(resolve => setTimeout(resolve, 2000 * retryCount))
      }
    }

    // Check if we have a valid response
    if (!externalResponse) {
      return NextResponse.json({
        error: 'Failed to get response from GSTR2B service after all retry attempts',
        details: 'All retry attempts exhausted'
      }, { status: 503 })
    }

    // Enhanced response handling
    let result
    try {
      if (!externalResponse.ok) {
        throw new Error(`HTTP ${externalResponse.status}: ${externalResponse.statusText}`)
      }
      
      result = await externalResponse.json()
    } catch (error: unknown) {
      console.error('Failed to parse external API response:', error)
      const errorMessage = error instanceof Error ? error.message : 'Parse error'
      return NextResponse.json({
        error: 'Invalid response from GSTR2B service',
        details: errorMessage
      }, { status: 502 })
    }

    // Handle specific HTTP status codes
    if (externalResponse.status === 408) {
        return NextResponse.json({
            error: 'Request timed out. Please try again later.',
            timeout: true
        }, { status: 408 })
    }

    console.log('GSTR2B API Response:', result);
    

    if (result.success) {
      return NextResponse.json({ 
        success: true, // Explicitly set success flag
        message: 'GSTR-2B processed successfully',
        filePath: result.filePath,
        fileBase64: result.fileBase64,
        folderStructure: result.folderStructure,
        durationMs: result.durationMs
      }, { status: 200 })
    } else {
      return NextResponse.json({ 
        success: false, // Explicitly set success flag
        error: result.error || 'GSTR-2B processing failed',
        errorCode: result.errorCode,
        errorDetail: result.errorDetail,
        durationMs: result.durationMs
      }, { status: 400 })
    }

  } catch (error: unknown) {
    console.error('Error processing GSTR-2B automation:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    return NextResponse.json({ 
      error: 'Failed to process GSTR-2B automation',
      details: errorMessage
    }, { status: 500 })
  }
}

// GET - Check GSTR-2B automation status
export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get('auth-token')?.value
    if (!token) {
      return NextResponse.json({ error: 'No authentication token' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }

    return NextResponse.json({ 
      message: 'GSTR-2B automation service is available',
      status: 'ready',
      features: [
        'Automated GST portal login',
        'Captcha solving with TrueCaptcha and OCR.Space',
        'GSTR-2B Excel download',
        'Organized file storage by year/quarter/month'
      ]
    }, { status: 200 })

  } catch (error: unknown) {
    console.error('Error checking GSTR-2B automation status:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
    return NextResponse.json({ 
      error: 'Failed to check automation status',
      details: errorMessage
    }, { status: 500 })
  }
}
