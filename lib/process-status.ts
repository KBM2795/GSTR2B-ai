// Process status management for robust frontend-backend communication

export interface ProcessStatus {
  isRunning: boolean
  currentRow?: number
  totalRows?: number
  startTime?: string
  processId?: string
  financialYear?: string
  returnPeriod?: string
}

/**
 * Check if any GSTR-2B processing is currently running
 */
export async function checkProcessStatus(): Promise<ProcessStatus | null> {
  try {
    const response = await fetch('/api/process-gstr2b/status', {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    })
    
    if (response.ok) {
      return await response.json()
    }
    return null
  } catch (error) {
    console.error('Failed to check process status:', error)
    return null
  }
}

/**
 * Get results of a completed process (if available)
 */
export async function getProcessResults(processId: string): Promise<any | null> {
  try {
    const response = await fetch(`/api/process-gstr2b/results/${processId}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    })
    
    if (response.ok) {
      return await response.json()
    }
    return null
  } catch (error) {
    console.error('Failed to get process results:', error)
    return null
  }
}

/**
 * Poll for process status updates
 */
export function createProcessStatusPoller(
  onStatusUpdate: (status: ProcessStatus | null) => void,
  intervalMs: number = 2000
): () => void {
  const interval = setInterval(async () => {
    const status = await checkProcessStatus()
    onStatusUpdate(status)
    
    // Stop polling if no process is running
    if (!status?.isRunning) {
      clearInterval(interval)
    }
  }, intervalMs)
  
  // Return cleanup function
  return () => clearInterval(interval)
}

/**
 * Resume monitoring an ongoing process
 */
export async function resumeProcessMonitoring(
  onStatusUpdate: (status: ProcessStatus | null) => void,
  onComplete: (results: any) => void
): Promise<() => void> {
  // Check current status
  const status = await checkProcessStatus()
  
  if (!status?.isRunning) {
    // No process running, check for recent results
    if (status?.processId) {
      const results = await getProcessResults(status.processId)
      if (results) {
        onComplete(results)
      }
    }
    return () => {} // No cleanup needed
  }
  
  // Process is running, start polling
  return createProcessStatusPoller((updatedStatus) => {
    onStatusUpdate(updatedStatus)
    
    // Check if process completed
    if (updatedStatus && !updatedStatus.isRunning && updatedStatus.processId) {
      getProcessResults(updatedStatus.processId).then(results => {
        if (results) {
          onComplete(results)
        }
      })
    }
  })
}
