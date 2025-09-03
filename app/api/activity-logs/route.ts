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
      console.log(`Attempting to delete all activity logs for userId: ${userId}, date: ${date}`)
      const logs = await DatabaseLogger.getActivityLogsByDate(userId, date)
      console.log(`Found ${logs?.length || 0} logs to delete`)
      
      if (logs && logs.length > 0) {
        // Convert ObjectIds to strings properly
        const logIds = logs.map((log: any) => {
          const id = log._id?.toString() || log._id
          console.log(`Log ID: ${id} (type: ${typeof id})`)
          return id
        })
        
        console.log(`Deleting log IDs: ${logIds.join(', ')}`)
        const deleteResult = await DatabaseLogger.deleteLogsByIds(logIds)
        console.log(`Delete result:`, deleteResult)
        
        return NextResponse.json({ 
          success: true, 
          message: `All activity logs cleared for ${date} (${deleteResult.deletedCount}/${logIds.length} logs deleted)`,
          deletedCount: deleteResult.deletedCount,
          totalFound: logIds.length,
          userId 
        })
      } else {
        return NextResponse.json({ 
          success: true, 
          message: `No activity logs found for ${date}`,
          deletedCount: 0,
          userId 
        })
      }
    } else if (ids) {
      // Clear specific log entries
      console.log(`Attempting to delete specific log IDs: ${ids}`)
      const idsToDelete = ids.split(',').map(id => id.trim())
      
      // Validate that the IDs are valid MongoDB ObjectIds
      const validIds = idsToDelete.filter(id => {
        try {
          new Types.ObjectId(id)
          return true
        } catch (e) {
          console.warn(`Invalid ObjectId: ${id}`)
          return false
        }
      })
      
      if (validIds.length === 0) {
        return NextResponse.json({ error: 'No valid log IDs provided' }, { status: 400 })
      }
      
      console.log(`Valid IDs to delete: ${validIds.join(', ')}`)
      const result = await DatabaseLogger.deleteLogsByIds(validIds)
      console.log(`Delete result:`, result)
      
      return NextResponse.json({ 
        success: true, 
        message: `Deleted ${result.deletedCount} activity log(s)`,
        deletedCount: result.deletedCount,
        requestedCount: idsToDelete.length,
        validCount: validIds.length,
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
