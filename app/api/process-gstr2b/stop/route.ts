import { NextRequest, NextResponse } from 'next/server'
import { setProcessStopFlag, getCurrentProcessInfo, shouldStopProcessing, setCurrentProcessInfo } from '../process-state'
import { verifyToken } from '@/lib/auth'

// Force Node.js runtime to avoid fetch errors in Electron/production
export const runtime = 'nodejs'

// POST endpoint to stop the processing
export async function POST(request: NextRequest) {
  try {
    // Verify authentication
    const token = request.cookies.get('auth-token')?.value
    if (!token) {
      return NextResponse.json({ error: 'No authentication token' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }

    console.log('Stop processing request received from user:', decoded.userId)

    // Get current process info before stopping
    const currentProcess = await getCurrentProcessInfo()
    const currentRow = currentProcess?.currentRow || 0
    const totalRows = currentProcess?.totalRows || 0

    // Set the stop flag
    console.log('Setting stop flag to true...')
    await setProcessStopFlag(true)
    console.log(`Stop flag set - current value: ${await shouldStopProcessing()}`)

    // Update process status to stopped but keep the info for monitoring
    if (currentProcess) {
      await setCurrentProcessInfo({
        ...currentProcess,
        status: 'stopped'
      })
    }

    return NextResponse.json({
      success: true,
      message: `Processing stop signal sent. Current row ${currentRow}/${totalRows} will complete, but no further rows will be processed.`,
      stopped: true,
      currentProgress: {
        currentRow,
        totalRows,
        processedRows: currentProcess?.processedRows || 0
      },
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    console.error('Stop processing error:', error)
    return NextResponse.json({
      success: false,
      message: 'Failed to stop processing',
      error: error instanceof Error ? error.message : 'Unknown error',
      stopped: false
    }, { status: 500 })
  }
}

// GET endpoint to check processing status
export async function GET() {
  return NextResponse.json({
    success: true,
    message: 'Processing status check',
    isStopped: await shouldStopProcessing(),
    processInfo: await getCurrentProcessInfo(),
    timestamp: new Date().toISOString()
  })
}
