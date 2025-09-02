import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { DatabaseLogger } from '@/lib/models'

// DELETE endpoint for individual activity log
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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
    const userId = decoded.userId

    const { id } = params

    console.log(`Deleting activity log ID: ${id} for user: ${userId}`)

    try {
      const deletedLog = await DatabaseLogger.deleteLogById(id)
      
      if (deletedLog) {
        console.log(`Activity log ${id} deleted successfully`)
        
        return NextResponse.json({ 
          success: true, 
          message: `Activity log ${id} deleted successfully`,
          logId: id,
          userId
        })
      } else {
        return NextResponse.json({ 
          success: false,
          error: `Activity log ${id} not found`,
          message: `Activity log with ID ${id} not found`,
          userId
        }, { status: 404 })
      }
    } catch (error) {
      console.error('Database error:', error)
      return NextResponse.json({ 
        success: false,
        error: 'Database error',
        message: 'Failed to delete activity log from database',
        userId
      }, { status: 500 })
    }
  } catch (error) {
    console.error('Error deleting activity log:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to delete activity log',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}
