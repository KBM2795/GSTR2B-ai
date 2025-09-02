import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { DatabaseLogger } from '@/lib/models'

// Webhook logs API route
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
    const limit = parseInt(searchParams.get('limit') || '100')
    
    try {
      // Get webhook logs from database
      let logs = await DatabaseLogger.getLogsForUser(userId, 'webhook', limit)
      
      // Filter by date if specified
      if (date) {
        const filterDate = new Date(date)
        const nextDay = new Date(filterDate)
        nextDay.setDate(nextDay.getDate() + 1)
        
        logs = logs.filter(log => {
          const logDate = new Date(log.timestamp)
          return logDate >= filterDate && logDate < nextDay
        })
      }
      
      return NextResponse.json({ 
        success: true, 
        logs: logs || [],
        date,
        userId,
        count: logs?.length || 0
      })
    } catch (error) {
      console.error('Error fetching webhook logs from database:', error)
      return NextResponse.json({ 
        success: true, 
        logs: [],
        date,
        userId,
        count: 0
      })
    }
  } catch (error) {
    console.error('Error fetching webhook logs:', error)
    return NextResponse.json(
      { error: 'Failed to fetch webhook logs' },
      { status: 500 }
    )
  }
}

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
    const userId = decoded.userId

    const body = await request.json()
    const { log } = body
    
    if (!log) {
      return NextResponse.json({ error: 'Log data is required' }, { status: 400 })
    }

    try {
      // Save webhook log to database
      const clientName = log['Client Name'] || log.clientName || 'Unknown Client'
      const status = log.status || 'unknown'
      const message = log.message || 'No message'
      
      const savedLog = await DatabaseLogger.logWebhook(userId, clientName, status, message, log)
      
      return NextResponse.json({ 
        success: true, 
        message: 'Webhook log added successfully',
        logId: savedLog._id,
        userId
      })
    } catch (error) {
      console.error('Error saving webhook log to database:', error)
      return NextResponse.json(
        { error: 'Failed to save webhook log to database' },
        { status: 500 }
      )
    }
  } catch (error) {
    console.error('Error adding webhook log:', error)
    return NextResponse.json(
      { error: 'Failed to add webhook log' },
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
    
    // Note: For MongoDB implementation, we'll need to import the Log model directly
    // since DatabaseLogger doesn't have delete methods
    const { Log } = await import('@/lib/models')
    
    if (all === 'true' && date) {
      // Clear all webhook logs for the user and date
      try {
        const filterDate = new Date(date)
        const nextDay = new Date(filterDate)
        nextDay.setDate(nextDay.getDate() + 1)
        
        const result = await Log.deleteMany({
          userId,
          type: 'webhook',
          timestamp: {
            $gte: filterDate,
            $lt: nextDay
          }
        })
        
        return NextResponse.json({ 
          success: true, 
          message: `Deleted ${result.deletedCount} webhook logs for ${date}`,
          deletedCount: result.deletedCount,
          userId 
        })
      } catch (error) {
        console.error('Error deleting webhook logs by date:', error)
        return NextResponse.json(
          { error: 'Failed to delete webhook logs' },
          { status: 500 }
        )
      }
    } else if (all === 'true') {
      // Clear all webhook logs for the user
      try {
        const result = await Log.deleteMany({
          userId,
          type: 'webhook'
        })
        
        return NextResponse.json({ 
          success: true, 
          message: `Deleted all ${result.deletedCount} webhook logs`,
          deletedCount: result.deletedCount,
          userId 
        })
      } catch (error) {
        console.error('Error deleting all webhook logs:', error)
        return NextResponse.json(
          { error: 'Failed to delete webhook logs' },
          { status: 500 }
        )
      }
    } else if (ids) {
      // Clear specific log entries by MongoDB ObjectIds
      try {
        const { ObjectId } = await import('mongodb')
        const idsToDelete = ids.split(',').map(id => id.trim())
        
        // Convert string IDs to ObjectIds
        const objectIds = idsToDelete.map(id => {
          try {
            return new ObjectId(id)
          } catch {
            return null
          }
        }).filter(id => id !== null)
        
        const result = await Log.deleteMany({
          _id: { $in: objectIds },
          userId,
          type: 'webhook'
        })
        
        return NextResponse.json({ 
          success: true, 
          message: `Deleted ${result.deletedCount} webhook log(s)`,
          deletedCount: result.deletedCount,
          userId 
        })
      } catch (error) {
        console.error('Error deleting webhook logs by IDs:', error)
        return NextResponse.json(
          { error: 'Failed to delete specific webhook logs' },
          { status: 500 }
        )
      }
    }

    return NextResponse.json({ error: 'Invalid delete operation. Use ?all=true or ?ids=id1,id2' }, { status: 400 })
  } catch (error) {
    console.error('Error deleting webhook logs:', error)
    return NextResponse.json(
      { error: 'Failed to delete webhook logs' },
      { status: 500 }
    )
  }
}
