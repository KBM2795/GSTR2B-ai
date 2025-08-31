import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { resetProcessState } from '../process-state'

// POST /api/process-gstr2b/cleanup
export async function POST(request: NextRequest) {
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

    // Force reset the process state
    resetProcessState()
    
    return NextResponse.json({
      success: true,
      message: 'Process state cleaned up successfully'
    })
    
  } catch (error) {
    console.error('Process cleanup error:', error)
    return NextResponse.json({
      error: 'Failed to cleanup process state'
    }, { status: 500 })
  }
}
