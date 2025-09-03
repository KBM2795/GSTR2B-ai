import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { DatabaseLogger } from '@/lib/models'
import { Types } from 'mongoose'

// Activity logs API route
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
    const userId = decoded.userId

    const { searchParams } = new URL(request.url)
    const date = searchParams.get('date')
    
    if (!date) {
      return NextResponse.json({ error: 'Date parameter is required' }, { status: 400 })
    }

    // Fetch activity logs from database for the specified date and user
    console.log(`Fetching activity logs for userId: ${userId}, date: ${date}`)
    const logs = await DatabaseLogger.getActivityLogsByDate(userId, date)
    console.log(`Found ${logs?.length || 0} activity logs`)
    console.log('Sample log types:', logs?.slice(0, 3).map(log => ({ type: log.type, message: log.message })))
      
    return NextResponse.json({ 
      success: true, 
      logs: logs || [],
      date,
      userId,
      count: logs?.length || 0
    })
  } catch (error) {
    console.error('Error fetching activity logs:', error)
    return NextResponse.json(
      { error: 'Failed to fetch activity logs' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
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

    const { searchParams } = new URL(request.url)
    const date = searchParams.get('date')
    const all = searchParams.get('all')
    const ids = searchParams.get('ids')
    
    if (!date) {
      return NextResponse.json({ error: 'Date parameter is required' }, { status: 400 })
    }

    if (all === 'true') {
      // Clear all activity logs for the date
      const logs = await DatabaseLogger.getActivityLogsByDate(userId, date)
      const logIds = logs.map((log: any) => log._id.toString())
      
      if (logIds.length > 0) {
        await DatabaseLogger.deleteLogsByIds(logIds)
      }
      
      return NextResponse.json({ 
        success: true, 
        message: `All activity logs cleared for ${date} (${logIds.length} logs deleted)`,
        userId 
      })
    } else if (ids) {
      // Clear specific log entries
      const idsToDelete = ids.split(',').map(id => id.trim())
      const result = await DatabaseLogger.deleteLogsByIds(idsToDelete)
      
      return NextResponse.json({ 
        success: true, 
        message: `Deleted ${result.deletedCount} activity log(s)`,
        deletedCount: result.deletedCount,
        userId 
      })
    }

    return NextResponse.json({ error: 'Invalid delete operation' }, { status: 400 })
  } catch (error) {
    console.error('Error deleting activity logs:', error)
    return NextResponse.json(
      { error: 'Failed to delete activity logs' },
      { status: 500 }
    )
  }
}
