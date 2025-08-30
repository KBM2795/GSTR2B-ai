import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import fs from 'fs'
import path from 'path'

// GET /api/process-gstr2b/results/[processId]
export async function GET(
  request: NextRequest,
  { params }: { params: { processId: string } }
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

    const processId = params.processId
    if (!processId) {
      return NextResponse.json({ error: 'Process ID required' }, { status: 400 })
    }

    // Try to read stored results
    const resultsPath = path.join(process.cwd(), 'temp', `process-results-${processId}.json`)
    
    if (!fs.existsSync(resultsPath)) {
      return NextResponse.json({ error: 'Results not found' }, { status: 404 })
    }

    const resultsData = fs.readFileSync(resultsPath, 'utf-8')
    const results = JSON.parse(resultsData)
    
    // Optionally clean up old results file
    try {
      fs.unlinkSync(resultsPath)
    } catch (cleanupError) {
      console.warn('Failed to cleanup results file:', cleanupError)
    }
    
    return NextResponse.json(results)
    
  } catch (error) {
    console.error('Results retrieval error:', error)
    return NextResponse.json({
      error: 'Failed to retrieve results'
    }, { status: 500 })
  }
}
