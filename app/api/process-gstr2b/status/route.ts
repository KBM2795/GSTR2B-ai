import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { getCurrentProcessInfo } from '../process-state'

// GET /api/process-gstr2b/status
export async function GET(request: NextRequest) {
  try {
    // Get user from token
    const token = request.cookies.get('auth-token')?.value
    if (!token) {
      return NextResponse.json({ error: 'No authentication token' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }

    // Get current process info
    const processInfo = getCurrentProcessInfo()
    
    return NextResponse.json({
      isRunning: processInfo?.status === 'running' || false,
      currentRow: processInfo?.currentRow || 0,
      totalRows: processInfo?.totalRows || 0,
      processedRows: processInfo?.processedRows || 0,
      startTime: processInfo?.startTime?.toISOString() || null,
      status: processInfo?.status || 'idle',
      processId: processInfo?.processId || null
    })
    
  } catch (error) {
    console.error('Process status check error:', error)
    return NextResponse.json({
      isRunning: false,
      error: 'Failed to check process status'
    }, { status: 500 })
  }
}
