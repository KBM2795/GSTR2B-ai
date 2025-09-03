import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { setStopFlag } from '@/lib/stream-state'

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

    // Set the stop flag
    setStopFlag(true)
    
    console.log('Stream stop flag set by user')
    
    return NextResponse.json({ 
      success: true,
      message: 'Stop signal sent to streaming process'
    })

  } catch (error) {
    console.error('Error setting stop flag:', error)
    return NextResponse.json({ 
      error: 'Failed to stop process'
    }, { status: 500 })
  }
}
