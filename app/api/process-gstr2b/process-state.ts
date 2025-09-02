// Process state management for GSTR-2B automation - MongoDB version
import { ProcessManager, FlagManager } from '../../../lib/models'

interface ProcessInfo {
  totalRows: number
  processedRows: number
  currentRow?: any
  startTime: Date
  status: 'running' | 'stopped' | 'completed' | 'error'
  processId?: string
  userId?: string
}

// Global fallback variables (in case database fails)
let stopFlag = false
let currentProcess: ProcessInfo | null = null

// Default user ID for global processes (you might want to make this dynamic)
const DEFAULT_USER_ID = 'system'

// Initialize stop flag from database if it exists
async function initializeStopFlag() {
  try {
    const flag = await FlagManager.getFlag('global_stop_flag')
    stopFlag = flag === true
    console.log('Stop flag initialized from database:', stopFlag)
  } catch (error) {
    console.warn('Failed to initialize stop flag from database:', error)
    stopFlag = false
  }
}

// Initialize process info from database if it exists
async function initializeProcessInfo() {
  try {
    // Get the most recent process for the default user
    const processes = await ProcessManager.getAllUserProcesses(DEFAULT_USER_ID)
    if (processes && processes.length > 0) {
      const latestProcess = processes[0] // Already sorted by lastActivity desc
      if (latestProcess.status === 'running') {
        currentProcess = {
          totalRows: latestProcess.metadata?.totalRows || 0,
          processedRows: latestProcess.metadata?.processedRows || 0,
          currentRow: latestProcess.metadata?.currentRow,
          startTime: latestProcess.startTime || new Date(),
          status: latestProcess.status as any,
          processId: latestProcess.processId,
          userId: latestProcess.userId
        }
        console.log('Process info loaded from database:', currentProcess?.processId)
      }
    }
  } catch (error) {
    console.warn('Failed to initialize process info from database:', error)
    currentProcess = null
  }
}

// Save stop flag to database
async function saveStopFlag(value: boolean) {
  try {
    await FlagManager.setFlag('global_stop_flag', value, 'stop')
    console.log('Stop flag saved to database:', value)
  } catch (error) {
    console.error('Failed to save stop flag to database:', error)
    // Fallback to memory
    stopFlag = value
  }
}

// Save process info to database
async function saveProcessInfo(processInfo: ProcessInfo | null) {
  try {
    if (processInfo === null) {
      // Mark current process as completed/stopped
      if (currentProcess?.processId) {
        await ProcessManager.updateStatus(
          currentProcess.userId || DEFAULT_USER_ID,
          currentProcess.processId,
          'stopped'
        )
        console.log('Process marked as stopped in database')
      }
    } else {
      const userId = processInfo.userId || DEFAULT_USER_ID
      const processId = processInfo.processId || `proc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      
      await ProcessManager.updateStatus(userId, processId, processInfo.status, {
        totalRows: processInfo.totalRows,
        processedRows: processInfo.processedRows,
        currentRow: processInfo.currentRow,
        startTime: processInfo.startTime
      })
      
      console.log('Process info saved to database:', processId)
    }
  } catch (error) {
    console.error('Failed to save process info to database:', error)
    // Fallback to memory
    currentProcess = processInfo
  }
}

// Initialize on module load (async initialization)
let isInitialized = false

async function ensureInitialized() {
  if (!isInitialized) {
    await initializeStopFlag()
    await initializeProcessInfo()
    isInitialized = true
  }
}

export async function setProcessStopFlag(shouldStop: boolean) {
  await ensureInitialized()
  console.log(`Setting stop flag: ${stopFlag} -> ${shouldStop}`)
  stopFlag = shouldStop
  await saveStopFlag(shouldStop)
}

export async function shouldStopProcessing(): Promise<boolean> {
  await ensureInitialized()
  
  try {
    // Always check the database for the most up-to-date status
    const flag = await FlagManager.getFlag('global_stop_flag')
    const dbStopFlag = flag === true
    
    // If the database has a different value than our memory, update memory
    if (dbStopFlag !== stopFlag) {
      console.log(`Stop flag mismatch - memory: ${stopFlag}, database: ${dbStopFlag}, using database value`)
      stopFlag = dbStopFlag
    }
    
    return stopFlag
  } catch (error) {
    console.warn('Failed to read stop flag from database, using memory value:', error)
    return stopFlag
  }
}

export async function setCurrentProcessInfo(info: ProcessInfo) {
  await ensureInitialized()
  
  // Generate processId if not provided
  if (!info.processId) {
    info.processId = `proc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }
  
  // Set default userId if not provided
  if (!info.userId) {
    info.userId = DEFAULT_USER_ID
  }
  
  currentProcess = info
  await saveProcessInfo(info)
}

export async function getCurrentProcessInfo(): Promise<ProcessInfo | null> {
  await ensureInitialized()
  
  try {
    // Get the most recent process for the default user
    const processes = await ProcessManager.getAllUserProcesses(DEFAULT_USER_ID)
    if (processes && processes.length > 0) {
      const latestProcess = processes[0] // Already sorted by lastActivity desc
      
      const dbProcessInfo: ProcessInfo = {
        totalRows: latestProcess.metadata?.totalRows || 0,
        processedRows: latestProcess.metadata?.processedRows || 0,
        currentRow: latestProcess.metadata?.currentRow,
        startTime: latestProcess.startTime || new Date(),
        status: latestProcess.status as any,
        processId: latestProcess.processId,
        userId: latestProcess.userId
      }
      
      // If the database has different data than our memory, update memory
      if (!currentProcess || currentProcess.processId !== dbProcessInfo.processId) {
        console.log('Process info mismatch, updating from database:', dbProcessInfo.processId)
        currentProcess = dbProcessInfo
      }
      
      return dbProcessInfo
    }
  } catch (error) {
    console.warn('Failed to read process info from database, using memory value:', error)
  }
  
  return currentProcess
}

export async function resetProcessState() {
  await ensureInitialized()
  console.log('Resetting process state and clearing stop flag')
  stopFlag = false
  currentProcess = null
  await saveStopFlag(false)
  await saveProcessInfo(null)
}

// Update process info (for progress updates, status changes, etc.)
export async function updateProcessInfo(updates: Partial<ProcessInfo>) {
  await ensureInitialized()
  const currentInfo = await getCurrentProcessInfo()
  
  if (currentInfo) {
    const updatedInfo = { ...currentInfo, ...updates }
    currentProcess = updatedInfo
    await saveProcessInfo(updatedInfo)
    console.log('Process info updated:', updatedInfo.processId, updates)
  } else {
    console.warn('Cannot update process info: no current process found')
  }
}

// Force reset stop flag (useful for clearing stuck states)
export async function forceResetStopFlag() {
  await ensureInitialized()
  console.log('Force resetting stop flag to false')
  stopFlag = false
  await saveStopFlag(false)
}

// Initialize stop flag on first access (useful for clearing stuck states)
export async function initializeStopFlagIfNeeded() {
  await ensureInitialized()
  console.log('Checking and initializing stop flag if needed...')
  
  try {
    const flag = await FlagManager.getFlag('global_stop_flag')
    if (flag === null) {
      console.log('Stop flag does not exist in database, creating with false value')
      await saveStopFlag(false)
    } else {
      console.log('Current stop flag value from database:', flag)
      stopFlag = flag === true
    }
  } catch (error) {
    console.warn('Failed to initialize stop flag, defaulting to false:', error)
    stopFlag = false
    await saveStopFlag(false)
  }
}

// Store results for later retrieval
export async function storeProcessResults(processId: string, results: any, userId?: string) {
  try {
    const flagKey = `process_results_${processId}`
    console.log(`Storing results for process ${processId} with key: ${flagKey}`)
    console.log(`Results type:`, typeof results)
    console.log(`Results content:`, JSON.stringify(results, null, 2))
    
    // Store with processId and userId for better organization, expire after 24 hours
    await FlagManager.setFlag(
      flagKey, 
      results, 
      'status', 
      userId, 
      processId, 
      1440, // 24 hours = 1440 minutes
      `GSTR2B processing results for process ${processId}`
    )
    console.log(`Results stored in database for process ${processId}`)
  } catch (error) {
    console.error('Failed to store process results in database:', error)
  }
}

// Retrieve stored results
export async function getProcessResults(processId: string) {
  try {
    const flagKey = `process_results_${processId}`
    console.log(`Looking for flag with key: ${flagKey}`)
    
    const results = await FlagManager.getFlag(flagKey)
    console.log(`Flag retrieval result:`, results ? 'Found' : 'Not found')
    
    return results
  } catch (error) {
    console.error('Failed to retrieve process results from database:', error)
    return null
  }
}

// Clean up old results (optional - call this periodically)
export async function cleanupOldResults() {
  try {
    // This would require additional logic to find and delete old result flags
    // For now, you can implement this based on your needs
    console.log('Cleanup old results - implement based on your needs')
  } catch (error) {
    console.error('Failed to cleanup old results:', error)
  }
}