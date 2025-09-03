// Shared state management for streaming process
let globalStopFlag = false
let activeProcess: {
  isActive: boolean
  userId?: string
  startTime?: Date
  currentRow?: number
  totalRows?: number
  processedRows?: number
  clientName?: string
  status?: string
} = {
  isActive: false
}

export function setStopFlag(value: boolean) {
  globalStopFlag = value
  console.log('Stop flag set to:', value)
}

export function shouldStop(): boolean {
  return globalStopFlag
}

export function resetStopFlag() {
  globalStopFlag = false
}

export function setActiveProcess(data: {
  userId: string
  totalRows: number
  currentRow?: number
  processedRows?: number
  clientName?: string
  status?: string
}) {
  activeProcess = {
    isActive: true,
    startTime: new Date(),
    ...data
  }
  console.log('Active process set:', activeProcess)
}

export function updateProcessProgress(data: {
  currentRow: number
  processedRows: number
  clientName?: string
  status?: string
}) {
  if (activeProcess.isActive) {
    activeProcess = {
      ...activeProcess,
      ...data
    }
  }
}

export function clearActiveProcess() {
  activeProcess = { isActive: false }
  console.log('Active process cleared')
}

export function getActiveProcess() {
  return activeProcess
}

export function isProcessActive(): boolean {
  return activeProcess.isActive
}
