// Process state management for GSTR-2B automation
import fs from 'fs'
import path from 'path'

interface ProcessInfo {
  totalRows: number
  processedRows: number
  currentRow?: any
  startTime: Date
  status: 'running' | 'stopped' | 'completed' | 'error'
  processId?: string
}

let stopFlag = false
let currentProcess: ProcessInfo | null = null

// File-based persistence for stop flag
const getStopFlagPath = () => path.join(process.cwd(), 'temp', 'stop-flag.json')

// File-based persistence for process info
const getProcessInfoPath = () => path.join(process.cwd(), 'temp', 'process-info.json')

// Initialize stop flag from file if it exists
function initializeStopFlag() {
  try {
    const stopFlagPath = getStopFlagPath()
    if (fs.existsSync(stopFlagPath)) {
      const data = fs.readFileSync(stopFlagPath, 'utf8')
      const parsed = JSON.parse(data)
      stopFlag = parsed.stopFlag || false
    }
  } catch (error) {
    console.warn('Failed to initialize stop flag from file:', error)
    stopFlag = false
  }
}

// Initialize process info from file if it exists
function initializeProcessInfo() {
  try {
    const processInfoPath = getProcessInfoPath()
    if (fs.existsSync(processInfoPath)) {
      const data = fs.readFileSync(processInfoPath, 'utf8')
      const parsed = JSON.parse(data)
      // Convert startTime back to Date object
      if (parsed.startTime) {
        parsed.startTime = new Date(parsed.startTime)
      }
      currentProcess = parsed
      console.log('Process info loaded from file:', currentProcess?.processId)
    }
  } catch (error) {
    console.warn('Failed to initialize process info from file:', error)
    currentProcess = null
  }
}

// Save stop flag to file
function saveStopFlag(value: boolean) {
  try {
    const tempDir = path.join(process.cwd(), 'temp')
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true })
    }
    
    const stopFlagPath = getStopFlagPath()
    fs.writeFileSync(stopFlagPath, JSON.stringify({ 
      stopFlag: value, 
      timestamp: new Date().toISOString() 
    }, null, 2))
    console.log('Stop flag saved to file:', value)
  } catch (error) {
    console.error('Failed to save stop flag to file:', error)
  }
}

// Save process info to file
function saveProcessInfo(processInfo: ProcessInfo | null) {
  try {
    const tempDir = path.join(process.cwd(), 'temp')
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true })
    }
    
    const processInfoPath = getProcessInfoPath()
    if (processInfo === null) {
      // Delete the file if process info is null
      if (fs.existsSync(processInfoPath)) {
        fs.unlinkSync(processInfoPath)
        console.log('Process info file deleted')
      }
    } else {
      fs.writeFileSync(processInfoPath, JSON.stringify({
        ...processInfo,
        timestamp: new Date().toISOString()
      }, null, 2))
      console.log('Process info saved to file:', processInfo.processId)
    }
  } catch (error) {
    console.error('Failed to save process info to file:', error)
  }
}

// Initialize on module load
initializeStopFlag()
initializeProcessInfo()

export function setProcessStopFlag(shouldStop: boolean) {
  console.log(`Setting stop flag: ${stopFlag} -> ${shouldStop}`)
  stopFlag = shouldStop
  saveStopFlag(shouldStop)
}

export function shouldStopProcessing(): boolean {
  // Always check the file for the most up-to-date status
  try {
    const stopFlagPath = getStopFlagPath()
    if (fs.existsSync(stopFlagPath)) {
      const data = fs.readFileSync(stopFlagPath, 'utf8')
      const parsed = JSON.parse(data)
      const fileStopFlag = parsed.stopFlag || false
      
      // If the file has a different value than our memory, update memory
      if (fileStopFlag !== stopFlag) {
        console.log(`Stop flag mismatch - memory: ${stopFlag}, file: ${fileStopFlag}, using file value`)
        stopFlag = fileStopFlag
      }
    }
  } catch (error) {
    console.warn('Failed to read stop flag from file, using memory value:', error)
  }
  
  return stopFlag
}

export function setCurrentProcessInfo(info: ProcessInfo) {
  // Generate processId if not provided
  if (!info.processId) {
    info.processId = `proc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }
  currentProcess = info
  saveProcessInfo(info)
}

export function getCurrentProcessInfo(): ProcessInfo | null {
  // Always check the file for the most up-to-date status
  try {
    const processInfoPath = getProcessInfoPath()
    if (fs.existsSync(processInfoPath)) {
      const data = fs.readFileSync(processInfoPath, 'utf8')
      const parsed = JSON.parse(data)
      
      // Convert startTime back to Date object
      if (parsed.startTime) {
        parsed.startTime = new Date(parsed.startTime)
      }
      
      // If the file has different data than our memory, update memory
      if (!currentProcess || currentProcess.processId !== parsed.processId) {
        console.log('Process info mismatch, updating from file:', parsed.processId)
        currentProcess = parsed
      }
      
      return parsed
    }
  } catch (error) {
    console.warn('Failed to read process info from file, using memory value:', error)
  }
  
  return currentProcess
}

export function resetProcessState() {
  console.log('Resetting process state and clearing stop flag')
  stopFlag = false
  currentProcess = null
  saveStopFlag(false)
  saveProcessInfo(null)
}

// Update process info (for progress updates, status changes, etc.)
export function updateProcessInfo(updates: Partial<ProcessInfo>) {
  const currentInfo = getCurrentProcessInfo()
  if (currentInfo) {
    const updatedInfo = { ...currentInfo, ...updates }
    currentProcess = updatedInfo
    saveProcessInfo(updatedInfo)
    console.log('Process info updated:', updatedInfo.processId, updates)
  } else {
    console.warn('Cannot update process info: no current process found')
  }
}

// Force reset stop flag (useful for clearing stuck states)
export function forceResetStopFlag() {
  console.log('Force resetting stop flag to false')
  stopFlag = false
  saveStopFlag(false)
}

// Initialize stop flag on first access (useful for clearing stuck states)
export function initializeStopFlagIfNeeded() {
  console.log('Checking and initializing stop flag if needed...')
  try {
    const stopFlagPath = getStopFlagPath()
    if (!fs.existsSync(stopFlagPath)) {
      console.log('Stop flag file does not exist, creating with false value')
      saveStopFlag(false)
    } else {
      // Read current value and log it
      const data = fs.readFileSync(stopFlagPath, 'utf8')
      const parsed = JSON.parse(data)
      console.log('Current stop flag value from file:', parsed.stopFlag)
      stopFlag = parsed.stopFlag || false
    }
  } catch (error) {
    console.warn('Failed to initialize stop flag, defaulting to false:', error)
    stopFlag = false
    saveStopFlag(false)
  }
}

// Store results for later retrieval
export function storeProcessResults(processId: string, results: any) {
  try {
    const tempDir = path.join(process.cwd(), 'temp')
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true })
    }
    
    const resultsPath = path.join(tempDir, `process-results-${processId}.json`)
    fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2))
    console.log(`Results stored for process ${processId}`)
  } catch (error) {
    console.error('Failed to store process results:', error)
  }
}