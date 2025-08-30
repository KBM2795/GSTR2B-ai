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

// Initialize stop flag from file if it exists
function initializeStopFlag() {
  try {
    const stopFlagPath = getStopFlagPath()
    if (fs.existsSync(stopFlagPath)) {
      const data = fs.readFileSync(stopFlagPath, 'utf8')
      const parsed = JSON.parse(data)
      stopFlag = parsed.stopFlag || false
      console.log('Stop flag initialized from file:', stopFlag)
    }
  } catch (error) {
    console.warn('Failed to initialize stop flag from file:', error)
    stopFlag = false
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

// Initialize on module load
initializeStopFlag()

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
  
  console.log(`shouldStopProcessing() returning: ${stopFlag}`)
  return stopFlag
}

export function setCurrentProcessInfo(info: ProcessInfo) {
  // Generate processId if not provided
  if (!info.processId) {
    info.processId = `proc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }
  currentProcess = info
}

export function getCurrentProcessInfo(): ProcessInfo | null {
  return currentProcess
}

export function resetProcessState() {
  console.log('Resetting process state and clearing stop flag')
  stopFlag = false
  currentProcess = null
  saveStopFlag(false)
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