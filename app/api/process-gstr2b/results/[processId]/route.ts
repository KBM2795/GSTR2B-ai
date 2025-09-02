import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { getProcessResults } from '../../process-state'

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

    const processId = (await params).processId
    if (!processId) {
      return NextResponse.json({ error: 'Process ID required' }, { status: 400 })
    }

    console.log(`Retrieving results for processId: ${processId}`)

    // Try to read stored results from database
    const results = await getProcessResults(processId)
    
    console.log(`Results found:`, results ? 'Yes' : 'No')
    
    if (!results) {
      return NextResponse.json({ error: 'Results not found' }, { status: 404 })
    }
    
    return NextResponse.json(results)
    
  } catch (error) {
    console.error('Results retrieval error:', error)
    return NextResponse.json({
      error: 'Failed to retrieve results'
    }, { status: 500 })
  }
}
