import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'
import { verifyToken } from '@/lib/auth'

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

    // Create user-specific logs directory if it doesn't exist
    const userLogsDir = path.join(process.cwd(), 'logs', 'users', userId, 'activity')
    try {
      await fs.access(userLogsDir)
    } catch {
      await fs.mkdir(userLogsDir, { recursive: true })
    }

    // Read activity logs file for the specified date
    const logFile = path.join(userLogsDir, `activity-${date}.json`)
    
    try {
      const logData = await fs.readFile(logFile, 'utf-8')
      const logs = JSON.parse(logData)
      
      return NextResponse.json({ 
        success: true, 
        logs: Array.isArray(logs) ? logs : [],
        date,
        userId 
      })
    } catch (error) {
      // File doesn't exist or is invalid, return empty logs
      return NextResponse.json({ 
        success: true, 
        logs: [],
        date,
        userId 
      })
    }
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

    const userLogsDir = path.join(process.cwd(), 'logs', 'users', userId, 'activity')
    const logFile = path.join(userLogsDir, `activity-${date}.json`)

    if (all === 'true') {
      // Clear all logs for the date
      try {
        await fs.unlink(logFile)
      } catch {
        // File doesn't exist, that's fine
      }
      
      return NextResponse.json({ 
        success: true, 
        message: `All activity logs cleared for ${date}`,
        userId 
      })
    } else if (ids) {
      // Clear specific log entries
      try {
        const logData = await fs.readFile(logFile, 'utf-8')
        let logs = JSON.parse(logData)
        
        if (Array.isArray(logs)) {
          const idsToDelete = ids.split(',').map(id => parseInt(id.trim()))
          // Remove logs by index (assuming ids are indices)
          logs = logs.filter((_, index) => !idsToDelete.includes(index))
          
          await fs.writeFile(logFile, JSON.stringify(logs, null, 2))
          
          return NextResponse.json({ 
            success: true, 
            message: `Deleted ${idsToDelete.length} activity log(s)`,
            userId 
          })
        }
      } catch (error) {
        // File doesn't exist or is invalid
        return NextResponse.json({ 
          success: true, 
          message: 'No logs found to delete',
          userId 
        })
      }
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
