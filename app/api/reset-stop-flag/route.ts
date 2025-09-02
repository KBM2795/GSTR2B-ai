import { NextRequest, NextResponse } from 'next/server'
import { forceResetStopFlag, shouldStopProcessing } from '../process-gstr2b/process-state'

// API endpoint to manually reset stop flag (useful for debugging)
export async function POST(request: NextRequest) {
  try {
    console.log('Manual stop flag reset requested')
    
    // Check current state
    const currentState = await shouldStopProcessing()
    console.log('Current stop flag state:', currentState)
    
    // Force reset
    await forceResetStopFlag()
    
    // Verify reset
    const newState = await shouldStopProcessing()
    console.log('New stop flag state after reset:', newState)
    
    return NextResponse.json({
      success: true,
      message: 'Stop flag reset successfully',
      previousState: currentState,
      newState: newState,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    console.error('Failed to reset stop flag:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to reset stop flag',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}

// Get current stop flag state
export async function GET(request: NextRequest) {
  try {
    const currentState = await shouldStopProcessing()
    
    return NextResponse.json({
      stopFlag: currentState,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return NextResponse.json({
      error: 'Failed to get stop flag state',
      message: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}
