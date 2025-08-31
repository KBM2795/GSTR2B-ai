import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'
import { verifyToken } from '@/lib/auth'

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
    const { searchParams } = new URL(request.url)
    const date = searchParams.get('date') || new Date().toISOString().split('T')[0]

    console.log(`Deleting activity log ID: ${id} for user: ${userId} date: ${date}`)

    const userLogsDir = path.join(process.cwd(), 'logs', 'users', userId, 'activity')
    const logFile = path.join(userLogsDir, `activity-${date}.json`)

    try {
      const logData = await fs.readFile(logFile, 'utf-8')
      let logs = JSON.parse(logData)
      
      if (Array.isArray(logs)) {
        // Find and remove the log with the matching ID
        const initialLength = logs.length
        logs = logs.filter(log => log.id !== id)
        
        if (logs.length < initialLength) {
          // Log was found and removed
          if (logs.length === 0) {
            // Delete file if no logs remain
            await fs.unlink(logFile)
            console.log(`Activity log file deleted (was empty) for ${date}`)
          } else {
            await fs.writeFile(logFile, JSON.stringify(logs, null, 2))
            console.log(`Activity log ${id} deleted for ${date}`)
          }
          
          return NextResponse.json({ 
            success: true, 
            message: `Activity log ${id} deleted successfully`,
            date,
            logId: id,
            remaining: logs.length,
            userId
          })
        } else {
          return NextResponse.json({ 
            success: false,
            error: `Activity log ${id} not found`,
            message: `Activity log with ID ${id} not found for ${date}`,
            userId
          }, { status: 404 })
        }
      } else {
        return NextResponse.json({ 
          success: false,
          error: 'Invalid log file format',
          message: 'Log file is not in the expected JSON array format'
        }, { status: 500 })
      }
    } catch (error) {
      // File doesn't exist or is invalid
      return NextResponse.json({ 
        success: false,
        error: `Activity log file not found for date ${date}`,
        message: `No activity log file found for ${date}`,
        userId
      }, { status: 404 })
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
