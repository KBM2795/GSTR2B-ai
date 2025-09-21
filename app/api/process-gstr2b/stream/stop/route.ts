import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { setStopFlag, clearActiveProcess } from '@/lib/stream-state'
import { DatabaseLogger } from '@/lib/models'

export async function POST(request: NextRequest) {
  try {
    // Verify user authentication
    const token = request.cookies.get('auth-token')?.value
    if (!token) {
      return NextResponse.json({ error: 'No authentication token' }, { status: 401 })
    }

    const decoded = verifyToken(token)
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid authentication token' }, { status: 401 })
    }

    const userId = decoded.userId

    // Set the stop flag immediately for fast response
    setStopFlag(true)
    
    console.log(`=== EMERGENCY STOP REQUESTED by user ${userId} ===`)
    
    // Log the stop request
    try {
      await DatabaseLogger.logActivity(userId, 'GSTR2B_EMERGENCY_STOP', 
        'Emergency stop requested by user', {
          status: 'warning',
          stop_timestamp: new Date().toISOString(),
          stop_method: 'user_initiated'
        })
      
      await DatabaseLogger.logWebhook(userId, 'System', 'stop_requested', 
        'Emergency stop signal sent to all active processes', {
          step: 'emergency_stop',
          stop_timestamp: new Date().toISOString(),
          stop_method: 'user_initiated'
        })
    } catch (logError) {
      console.warn('Failed to log stop request:', logError)
      // Continue with stop even if logging fails
    }
    
    // Clear active process immediately
    clearActiveProcess()
    
    console.log('=== STOP SIGNAL SENT SUCCESSFULLY ===')
    
    return NextResponse.json({ 
      success: true,
      message: 'Emergency stop signal sent to all active processes',
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    console.error('Critical error in stop endpoint:', error)
    
    // Force stop even on error
    setStopFlag(true)
    clearActiveProcess()
    
    return NextResponse.json({ 
      error: 'Failed to process stop request, but stop signal has been sent',
      forceStop: true
    }, { status: 500 })
  }
}
