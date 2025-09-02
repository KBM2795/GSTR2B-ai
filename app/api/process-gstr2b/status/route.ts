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
    const processInfo = await getCurrentProcessInfo()
    
    // Process is only considered running if status is explicitly 'running'
    // All other statuses (completed, stopped, error, idle) mean not running
    let isActuallyRunning = false
    
    if (processInfo && processInfo.status === 'running') {
      const now = new Date()
      const lastUpdate = processInfo.startTime ? new Date(processInfo.startTime) : new Date(0)
      const timeDiff = now.getTime() - lastUpdate.getTime()
      const maxStaleTime = 5 * 60 * 1000 // 5 minutes in milliseconds
      
      // If it's been more than 5 minutes since the start time and status is still "running",
      // consider it stale and reset the process state
      if (timeDiff > maxStaleTime) {
        console.log('Detected stale process info (running too long), resetting state')
        const { resetProcessState } = await import('../process-state')
        await resetProcessState()
        isActuallyRunning = false
      } else {
        isActuallyRunning = true
      }
    }
    
    // If process completed, stopped, or errored, clean up after 30 seconds
    if (processInfo && ['completed', 'stopped', 'error'].includes(processInfo.status)) {
      const now = new Date()
      const lastUpdate = processInfo.startTime ? new Date(processInfo.startTime) : new Date(0)
      const timeDiff = now.getTime() - lastUpdate.getTime()
      const cleanupTime = 30 * 1000 // 30 seconds
      
      if (timeDiff > cleanupTime) {
        console.log(`Cleaning up ${processInfo.status} process info after 30 seconds`)
        const { resetProcessState } = await import('../process-state')
        await resetProcessState()
      }
    }
    
    return NextResponse.json({
      isRunning: isActuallyRunning,
      currentRow: processInfo?.currentRow || 0,
      totalRows: processInfo?.totalRows || 0,
      processedRows: processInfo?.processedRows || 0,
      startTime: processInfo?.startTime?.toISOString() || null,
      status: isActuallyRunning ? 'running' : (processInfo?.status || 'idle'),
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
