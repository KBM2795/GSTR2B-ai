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

    const externalResponse = await fetch(externalApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })

    const result = await externalResponse.json()
    if (externalResponse.status === 408) {
        return NextResponse.json({
            error: 'Request timed out. Please try again later.',
            timeout: true
        }, { status: 408 })
    }

    console.log(result);
    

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

  } catch (error: any) {
    console.error('Error processing GSTR-2B automation:', error)
    return NextResponse.json({ 
      error: 'Failed to process GSTR-2B automation',
      details: error.message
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

  } catch (error: any) {
    console.error('Error checking GSTR-2B automation status:', error)
    return NextResponse.json({ 
      error: 'Failed to check automation status',
      details: error.message
    }, { status: 500 })
  }
}
