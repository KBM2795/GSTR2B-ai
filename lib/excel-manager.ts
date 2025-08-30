import * as XLSX from 'xlsx'

// Type definitions for File System Access API
declare global {
  interface Window {
    showDirectoryPicker(): Promise<FileSystemDirectoryHandle>
  }
}

interface FileSystemDirectoryHandle {
  name: string
  kind: 'directory'
  getFileHandle(name: string): Promise<FileSystemFileHandle>
  entries(): AsyncIterableIterator<[string, FileSystemHandle]>
  values(): AsyncIterableIterator<FileSystemHandle>
  keys(): AsyncIterableIterator<string>
  queryPermission(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>
  requestPermission(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>
}

interface FileSystemFileHandle {
  name: string
  kind: 'file'
  getFile(): Promise<File>
}

interface FileSystemHandle {
  name: string
  kind: 'file' | 'directory'
}

// Configuration interface
export interface FolderConfig {
  excelDirHandle: FileSystemDirectoryHandle | null
  storageDirHandle: FileSystemDirectoryHandle | null
  excelPath: string
  storagePath: string
}

class ExcelFolderManager {
  private excelDirHandle: FileSystemDirectoryHandle | null = null
  private storageDirHandle: FileSystemDirectoryHandle | null = null
  private readonly EXCEL_HANDLE_KEY = 'gstr2b_excel_dir_handle'
  private readonly STORAGE_HANDLE_KEY = 'gstr2b_storage_dir_handle'
  private initializationPromise: Promise<void>

  constructor() {
    // Start the initialization process but don't wait for it
    this.initializationPromise = this.restoreHandles()
  }

  // Ensure handles are restored before using them
  private async ensureInitialized(): Promise<void> {
    await this.initializationPromise
  }

  // Check if File System Access API is supported
  static isSupported(): boolean {
    return 'showDirectoryPicker' in window
  }

  // Store handle in IndexedDB for persistence
  private async storeHandle(key: string, handle: FileSystemDirectoryHandle): Promise<void> {
    // Check if we're in a browser environment
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      console.warn('IndexedDB not available, skipping handle storage')
      return
    }
    
    try {
      console.log(`Storing handle for key: ${key}`)
      
      // Store the handle in IndexedDB
      const request = indexedDB.open('gstr2b_handles', 1)
      
      return new Promise<void>((resolve, reject) => {
        request.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result
          if (!db.objectStoreNames.contains('handles')) {
            db.createObjectStore('handles')
          }
        }
        
        request.onsuccess = (event) => {
          const db = (event.target as IDBOpenDBRequest).result
          const transaction = db.transaction(['handles'], 'readwrite')
          const store = transaction.objectStore('handles')
          const putRequest = store.put(handle, key)
          
          putRequest.onsuccess = () => {
            console.log(`Successfully stored handle for key: ${key}`)
            resolve()
          }
          
          putRequest.onerror = () => {
            console.error(`Failed to store handle for key: ${key}`, putRequest.error)
            reject(putRequest.error)
          }
        }
        
        request.onerror = () => {
          console.error(`Failed to open IndexedDB for storing handle: ${key}`, request.error)
          reject(request.error)
        }
      })
    } catch (error) {
      console.warn('Failed to store handle in IndexedDB:', error)
    }
  }

  // Retrieve handle from IndexedDB
  private async getStoredHandle(key: string): Promise<FileSystemDirectoryHandle | null> {
    // Check if we're in a browser environment
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      return null
    }
    
    try {
      return new Promise((resolve, reject) => {
        const request = indexedDB.open('gstr2b_handles', 1)
        
        request.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result
          if (!db.objectStoreNames.contains('handles')) {
            db.createObjectStore('handles')
          }
        }
        
        request.onsuccess = (event) => {
          const db = (event.target as IDBOpenDBRequest).result
          const transaction = db.transaction(['handles'], 'readonly')
          const store = transaction.objectStore('handles')
          const getRequest = store.get(key)
          
          getRequest.onsuccess = () => {
            resolve(getRequest.result || null)
          }
          
          getRequest.onerror = () => {
            resolve(null)
          }
        }
        
        request.onerror = () => {
          resolve(null)
        }
      })
    } catch (error) {
      console.warn('Failed to retrieve handle from IndexedDB:', error)
      return null
    }
  }

  // Restore handles from IndexedDB
  private async restoreHandles(): Promise<void> {
    // Skip restoration if not in browser environment
    if (typeof window === 'undefined') {
      return
    }
    
    try {
      const [excelHandle, storageHandle] = await Promise.all([
        this.getStoredHandle(this.EXCEL_HANDLE_KEY),
        this.getStoredHandle(this.STORAGE_HANDLE_KEY)
      ])

      if (excelHandle) {
        // Verify the handle is still valid by checking permissions
        try {
          const permission = await excelHandle.queryPermission({ mode: 'read' })
          if (permission === 'granted') {
            this.excelDirHandle = excelHandle
            console.log('Restored Excel folder handle:', excelHandle.name)
          } else if (permission === 'prompt') {
            // Try to request permission
            const requestedPermission = await excelHandle.requestPermission({ mode: 'read' })
            if (requestedPermission === 'granted') {
              this.excelDirHandle = excelHandle
              console.log('Restored Excel folder handle after permission request:', excelHandle.name)
            }
          }
        } catch (error) {
          console.warn('Failed to verify Excel folder permissions:', error)
        }
      }

      if (storageHandle) {
        // Verify the handle is still valid by checking permissions
        try {
          let permission = await storageHandle.queryPermission({ mode: 'readwrite' })
          if (permission === 'granted') {
            this.storageDirHandle = storageHandle
            console.log('Restored storage folder handle:', storageHandle.name)
          } else if (permission === 'prompt') {
            // Try to request permission
            const requestedPermission = await storageHandle.requestPermission({ mode: 'readwrite' })
            if (requestedPermission === 'granted') {
              this.storageDirHandle = storageHandle
              console.log('Restored storage folder handle after permission request:', storageHandle.name)
            } else {
              // If readwrite permission fails, try with read permission
              const readPermission = await storageHandle.queryPermission({ mode: 'read' })
              if (readPermission === 'granted' || readPermission === 'prompt') {
                if (readPermission === 'prompt') {
                  const readRequestedPermission = await storageHandle.requestPermission({ mode: 'read' })
                  if (readRequestedPermission === 'granted') {
                    this.storageDirHandle = storageHandle
                    console.log('Restored storage folder handle with read permission after request:', storageHandle.name)
                  }
                } else {
                  this.storageDirHandle = storageHandle
                  console.log('Restored storage folder handle with read permission:', storageHandle.name)
                }
              }
            }
          } else {
            // If denied, try with read permission as fallback
            try {
              const readPermission = await storageHandle.queryPermission({ mode: 'read' })
              if (readPermission === 'granted') {
                this.storageDirHandle = storageHandle
                console.log('Restored storage folder handle with read permission (fallback):', storageHandle.name)
              } else if (readPermission === 'prompt') {
                const readRequestedPermission = await storageHandle.requestPermission({ mode: 'read' })
                if (readRequestedPermission === 'granted') {
                  this.storageDirHandle = storageHandle
                  console.log('Restored storage folder handle with read permission after fallback request:', storageHandle.name)
                }
              }
            } catch (readError) {
              console.warn('Failed to get read permission for storage folder:', readError)
              // As a last resort, try to use the handle anyway
              this.storageDirHandle = storageHandle
              console.log('Restored storage folder handle without permission verification (last resort):', storageHandle.name)
            }
          }
        } catch (error) {
          console.warn('Failed to verify storage folder permissions, using handle anyway:', error)
          // Use the handle anyway as a fallback
          this.storageDirHandle = storageHandle
          console.log('Restored storage folder handle without permission check (error fallback):', storageHandle.name)
        }
      }
    } catch (error) {
      console.warn('Failed to restore handles:', error)
    }
  }

  // Get current handles info
  async getCurrentHandles(): Promise<{ excel: string | null; storage: string | null }> {
    await this.ensureInitialized()
    
    // Also check what's stored in IndexedDB for debugging
    const storedExcel = await this.getStoredHandle(this.EXCEL_HANDLE_KEY)
    const storedStorage = await this.getStoredHandle(this.STORAGE_HANDLE_KEY)
    
    console.log('=== Handle Status Debug ===')
    console.log('IndexedDB stored handles:', {
      excel: storedExcel ? `${storedExcel.name} (${storedExcel.kind})` : 'none',
      storage: storedStorage ? `${storedStorage.name} (${storedStorage.kind})` : 'none'
    })
    
    console.log('Current active handles:', {
      excel: this.excelDirHandle ? `${this.excelDirHandle.name} (${this.excelDirHandle.kind})` : 'none',
      storage: this.storageDirHandle ? `${this.storageDirHandle.name} (${this.storageDirHandle.kind})` : 'none'
    })

    // If we have a stored handle but no active handle, try to restore it
    if (storedStorage && !this.storageDirHandle) {
      console.log('Attempting to restore storage handle that was in IndexedDB but not active...')
      try {
        // Try to use the stored handle directly
        this.storageDirHandle = storedStorage
        console.log('Successfully restored storage handle from IndexedDB')
      } catch (error) {
        console.warn('Failed to restore storage handle from IndexedDB:', error)
      }
    }

    if (storedExcel && !this.excelDirHandle) {
      console.log('Attempting to restore excel handle that was in IndexedDB but not active...')
      try {
        // Try to use the stored handle directly
        this.excelDirHandle = storedExcel
        console.log('Successfully restored excel handle from IndexedDB')
      } catch (error) {
        console.warn('Failed to restore excel handle from IndexedDB:', error)
      }
    }

    console.log('Final handle status:', {
      excel: this.excelDirHandle?.name || null,
      storage: this.storageDirHandle?.name || null
    })
    console.log('=== End Handle Status Debug ===')
    
    return {
      excel: this.excelDirHandle?.name || null,
      storage: this.storageDirHandle?.name || null
    }
  }

  // Pick Excel source folder
  async pickExcelFolder(): Promise<{ handle: FileSystemDirectoryHandle; path: string }> {
    try {
      const dirHandle = await window.showDirectoryPicker()
      this.excelDirHandle = dirHandle
      const path = dirHandle.name
      
      // Store the handle for persistence
      await this.storeHandle(this.EXCEL_HANDLE_KEY, dirHandle)
      
      console.log('Excel folder selected and stored:', path)
      return { handle: dirHandle, path }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Folder selection was cancelled')
      }
      throw new Error(`Failed to select Excel folder: ${error}`)
    }
  }

  // Pick storage output folder
  async pickStorageFolder(): Promise<{ handle: FileSystemDirectoryHandle; path: string }> {
    try {
      const dirHandle = await window.showDirectoryPicker()
      this.storageDirHandle = dirHandle
      const path = dirHandle.name
      
      // Store the handle for persistence
      await this.storeHandle(this.STORAGE_HANDLE_KEY, dirHandle)
      
      console.log('Storage folder selected and stored:', path)
      return { handle: dirHandle, path }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Folder selection was cancelled')
      }
      throw new Error(`Failed to select storage folder: ${error}`)
    }
  }

  // List all Excel files in the selected folder
  async listExcelFiles(): Promise<{ name: string; size: number; lastModified: number }[]> {
    await this.ensureInitialized()
    
    if (!this.excelDirHandle) {
      throw new Error('Excel folder not selected. Please select a folder first.')
    }

    const excelFiles: { name: string; size: number; lastModified: number }[] = []
    const excelExtensions = ['.xlsx', '.xls', '.csv']

    try {
      for await (const [name, handle] of this.excelDirHandle.entries()) {
        if (handle.kind === 'file') {
          const isExcelFile = excelExtensions.some(ext => 
            name.toLowerCase().endsWith(ext)
          )
          
          if (isExcelFile) {
            const file = await (handle as FileSystemFileHandle).getFile()
            excelFiles.push({
              name: file.name,
              size: file.size,
              lastModified: file.lastModified
            })
          }
        }
      }
      
      // Sort by last modified date (newest first)
      excelFiles.sort((a, b) => b.lastModified - a.lastModified)
      console.log(`Found ${excelFiles.length} Excel files`)
      return excelFiles
    } catch (error) {
      throw new Error(`Failed to list Excel files: ${error}`)
    }
  }

  // Read and parse an Excel file
  async readExcelFile(fileName: string): Promise<any[][]> {
    await this.ensureInitialized()
    
    
    if (!this.excelDirHandle) {
      throw new Error('Excel folder not selected. Please select a folder first.')
    }

    try {
      console.log(`Reading Excel file: ${fileName}`)
      
      const fileHandle = await this.excelDirHandle.getFileHandle(fileName)
      const file = await fileHandle.getFile()

      
      const arrayBuffer = await file.arrayBuffer()
      
      // Parse Excel file with xlsx
      const workbook = XLSX.read(arrayBuffer, { type: 'array' })
      
      // Get first sheet name
      const sheetName = workbook.SheetNames[0]
      const sheet = workbook.Sheets[sheetName]
      
      // Convert to JSON array (array of arrays format)
      const data = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][]
      
      console.log(`Excel file parsed successfully. Rows: ${data.length}`)
      return data
    } catch (error) {
      if (error instanceof Error && error.name === 'NotFoundError') {
        throw new Error(`Excel file "${fileName}" not found in the selected folder`)
      }
      throw new Error(`Failed to read Excel file "${fileName}": ${error}`)
    }
  }

  // Read Excel file and return as objects (with headers)
  async readExcelFileAsObjects(fileName: string): Promise<Record<string, any>[]> {
    await this.ensureInitialized()
    
    if (!this.excelDirHandle) {
      throw new Error('Excel folder not selected. Please select a folder first.')
    }

    try {
      console.log(`Reading Excel file as objects: ${fileName}`)
      const fileHandle = await this.excelDirHandle.getFileHandle(fileName)
      const file = await fileHandle.getFile()
      
      const arrayBuffer = await file.arrayBuffer()
      
      // Parse Excel file with xlsx
      const workbook = XLSX.read(arrayBuffer, { type: 'array' })
      
      // Get first sheet name
      const sheetName = workbook.SheetNames[0]
      const sheet = workbook.Sheets[sheetName]
      
      // Convert to JSON objects (first row as headers)
      const data = XLSX.utils.sheet_to_json(sheet) as Record<string, any>[]
      
      console.log(`Excel file parsed as objects. Records: ${data.length}`)
      return data
    } catch (error) {
      if (error instanceof Error && error.name === 'NotFoundError') {
        throw new Error(`Excel file "${fileName}" not found in the selected folder`)
      }
      throw new Error(`Failed to read Excel file "${fileName}": ${error}`)
    }
  }

  // Save processed data to storage folder
  async saveToStorage(fileName: string, data: string): Promise<void> {
    await this.ensureInitialized()
    
    if (!this.storageDirHandle) {
      throw new Error('Storage folder not selected. Please select a folder first.')
    }

    try {
      console.log(`Saving file to storage: ${fileName}`)
      
      // Note: Writing files requires additional permissions
      // This is a placeholder for when the File System Access API supports writing
      // For now, we'll trigger a download
      const blob = new Blob([data], { type: 'text/plain' })
      const url = URL.createObjectURL(blob)
      
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      
      console.log(`File "${fileName}" downloaded successfully`)
    } catch (error) {
      throw new Error(`Failed to save file "${fileName}": ${error}`)
    }
  }

  // Save Excel data to storage folder
  async saveExcelToStorage(fileName: string, data: any[][]): Promise<void> {
    try {
      console.log(`Creating Excel file: ${fileName}`)
      
      // Create workbook and worksheet
      const workbook = XLSX.utils.book_new()
      const worksheet = XLSX.utils.aoa_to_sheet(data)
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1')
      
      // Generate Excel file
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
      const blob = new Blob([excelBuffer], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      })
      
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      
      console.log(`Excel file "${fileName}" downloaded successfully`)
    } catch (error) {
      throw new Error(`Failed to save Excel file "${fileName}": ${error}`)
    }
  }

  // Get current configuration
  getConfig(): FolderConfig {
    return {
      excelDirHandle: this.excelDirHandle,
      storageDirHandle: this.storageDirHandle,
      excelPath: this.excelDirHandle?.name || '',
      storagePath: this.storageDirHandle?.name || ''
    }
  }

  // Manual restore method for handles
  async manualRestoreHandles(): Promise<{ excel: boolean; storage: boolean }> {
    console.log('Manual restore handles called...')
    
    try {
      const [excelHandle, storageHandle] = await Promise.all([
        this.getStoredHandle(this.EXCEL_HANDLE_KEY),
        this.getStoredHandle(this.STORAGE_HANDLE_KEY)
      ])

      let excelRestored = false
      let storageRestored = false

      if (excelHandle && !this.excelDirHandle) {
        try {
          this.excelDirHandle = excelHandle
          excelRestored = true
          console.log('Manually restored Excel handle:', excelHandle.name)
        } catch (error) {
          console.warn('Failed to manually restore Excel handle:', error)
        }
      } else if (this.excelDirHandle) {
        excelRestored = true
      }

      if (storageHandle && !this.storageDirHandle) {
        try {
          this.storageDirHandle = storageHandle
          storageRestored = true
          console.log('Manually restored storage handle:', storageHandle.name)
        } catch (error) {
          console.warn('Failed to manually restore storage handle:', error)
        }
      } else if (this.storageDirHandle) {
        storageRestored = true
      }

      return { excel: excelRestored, storage: storageRestored }
    } catch (error) {
      console.error('Error during manual restore:', error)
      return { excel: false, storage: false }
    }
  }

  // Reset configuration
  reset(): void {
    this.excelDirHandle = null
    this.storageDirHandle = null
  }
}

// Export singleton instance
export const excelManager = new ExcelFolderManager()

// Export the manual restore function for debugging
export const manualRestoreHandles = () => excelManager.manualRestoreHandles()

export default ExcelFolderManager
