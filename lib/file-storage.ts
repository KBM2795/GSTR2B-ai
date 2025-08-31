import { excelManager } from './excel-manager'

// Use type assertions for File System Access API methods that aren't fully typed yet

export interface FileData {
  clientName: string
  fileNo: string
  fileBase64: string
  filePath: string
  folderStructure: {
    year: string
    quarter: string
    month: string
    client_folder: string
    fullPath: string
  }
}

export interface ProcessingResult {
  success: boolean
  message: string
  summary?: {
    totalRows: number
    processedRows: number
    errorCount: number
    successRate: string
  }
  files?: FileData[]
}

/**
 * Save base64 files from GSTR-2B processing result to local storage
 * Uses the File System Access API through excelManager's storage handle
 */
export async function saveProcessedFiles(result: ProcessingResult): Promise<{
  success: boolean
  savedFiles: string[]
  errors: string[]
}> {
  const savedFiles: string[] = []
  const errors: string[] = []

  if (!result.success || !result.files || result.files.length === 0) {
    return {
      success: false,
      savedFiles: [],
      errors: ['No files to save from processing result']
    }
  }

  console.log(`=== Saving ${result.files.length} processed files to storage ===`)
  
  // Check if storage folder is configured
  const config = excelManager.getConfig()
  if (!config.storageDirHandle) {
    return {
      success: false,
      savedFiles: [],
      errors: ['Storage folder not configured. Please select a storage folder in the setup wizard first.']
    }
  }
  
  // Debug: Log the first file's data structure
  if (result.files.length > 0) {
    const firstFile = result.files[0]
    console.log('Sample file data structure:', {
      clientName: firstFile.clientName,
      fileNo: firstFile.fileNo,
      hasBase64: !!firstFile.fileBase64,
      base64Length: firstFile.fileBase64?.length || 0,
      base64Preview: firstFile.fileBase64?.substring(0, 100) + '...',
      folderStructure: firstFile.folderStructure,
      filePath: firstFile.filePath
    })
  }

  let permissionErrorOccurred = false

  for (const fileData of result.files) {
    try {
      await saveBase64File(fileData)
      const fileName = getFileName(fileData)
      savedFiles.push(fileData.filePath || fileName)
      console.log(`✓ Saved: ${fileData.filePath || fileName}`)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error)
      
      // Check if it's a permission error
      if (errorMessage.includes('Permission denied') || errorMessage.includes('NotAllowedError')) {
        permissionErrorOccurred = true
      }
      
      errors.push(`Failed to save ${fileData.filePath || getFileName(fileData)}: ${errorMessage}`)
      console.error(`✗ Failed to save: ${fileData.filePath || getFileName(fileData)}`, error)
    }
  }

  // If permission errors occurred, provide helpful guidance
  if (permissionErrorOccurred) {
    errors.push('')
    errors.push('💡 To fix permission issues:')
    errors.push('1. Go to the Setup tab and click "Select Storage Folder"')
    errors.push('2. Choose a folder you have write access to (like Documents or Desktop)')
    errors.push('3. Make sure to grant the necessary permissions when prompted')
    errors.push('4. Try the process again')
  }

  return {
    success: savedFiles.length > 0,
    savedFiles,
    errors
  }
}

/**
 * Validate and clean base64 string with Excel file validation
 */
function validateAndCleanBase64(base64Data: string): string {
  if (!base64Data) {
    throw new Error('No base64 data provided')
  }

  // Remove data URL prefix if present (data:application/...;base64,)
  let cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '')
  
  // Remove any whitespace, newlines, or non-base64 characters
  cleanBase64 = cleanBase64.replace(/[^A-Za-z0-9+/=]/g, '')
  
  // Validate base64 format
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleanBase64)) {
    throw new Error('Invalid base64 format')
  }
  
  // Check if length is valid (must be multiple of 4)
  if (cleanBase64.length % 4 !== 0) {
    throw new Error('Invalid base64 length')
  }
  
  // Test decode to check if it's valid base64
  try {
    const testDecode = atob(cleanBase64.substring(0, Math.min(100, cleanBase64.length)))
    console.log(`Base64 validation passed: ${cleanBase64.length} characters, test decode successful`)
  } catch (decodeError) {
    throw new Error('Base64 decode test failed - data appears corrupted')
  }
  
  return cleanBase64
}

/**
 * Convert base64 to ArrayBuffer with proper Excel file handling
 */
async function base64ToArrayBuffer(base64Data: string): Promise<ArrayBuffer> {
  const cleanBase64 = validateAndCleanBase64(base64Data)
  
  try {
    // Method 1: Direct atob conversion (more reliable for Excel files)
    console.log('Converting base64 using atob method...')
    const binaryString = atob(cleanBase64)
    const bytes = new Uint8Array(binaryString.length)
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i)
    }
    
    // Verify this looks like an Excel file by checking the header
    const header = Array.from(bytes.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join('')
    console.log('File header (first 4 bytes):', header)
    
    // Excel files should start with PK (ZIP signature: 50 4B)
    if (header.startsWith('504b')) {
      console.log('✓ Valid Excel file signature detected')
      return bytes.buffer
    } else {
      console.log('⚠️ Warning: File does not have Excel signature, but proceeding...')
      return bytes.buffer
    }
  } catch (error) {
    console.warn('atob method failed, trying fetch fallback:', error)
    
    try {
      // Method 2: Use fetch API as fallback
      console.log('Converting base64 using fetch method...')
      const response = await fetch(`data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${cleanBase64}`)
      if (!response.ok) {
        throw new Error(`Fetch failed: ${response.status}`)
      }
      const arrayBuffer = await response.arrayBuffer()
      
      // Verify this looks like an Excel file
      const bytes = new Uint8Array(arrayBuffer)
      const header = Array.from(bytes.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join('')
      console.log('File header from fetch (first 4 bytes):', header)
      
      return arrayBuffer
    } catch (fetchError) {
      throw new Error(`Both base64 decode methods failed: ${error}, ${fetchError}`)
    }
  }
}

/**
 * Save a single base64 file to storage using File System Access API
 */
async function saveBase64File(fileData: FileData): Promise<void> {
  if (!fileData.fileBase64) {
    throw new Error('No base64 data provided')
  }

  // Get storage directory handle from excel manager
  const config = excelManager.getConfig()
  if (!config.storageDirHandle) {
    throw new Error('Storage folder not selected. Please select a storage folder first in the setup.')
  }

  try {
    // Convert base64 to array buffer with validation
    const arrayBuffer = await base64ToArrayBuffer(fileData.fileBase64)
    const bytes = new Uint8Array(arrayBuffer)

    console.log(`Converting base64 data: ${fileData.fileBase64.substring(0, 50)}... -> ${bytes.length} bytes`)

    // Create folder structure in storage
    const folderStructure = fileData.folderStructure
    let currentHandle = config.storageDirHandle

    try {
      // Navigate/create year folder
      if (folderStructure.year) {
        console.log(`Creating/navigating to year folder: ${folderStructure.year}`)
        currentHandle = await (currentHandle as any).getDirectoryHandle(folderStructure.year, { create: true })
      }

      // Navigate/create quarter folder
      if (folderStructure.quarter) {
        console.log(`Creating/navigating to quarter folder: ${folderStructure.quarter}`)
        currentHandle = await (currentHandle as any).getDirectoryHandle(folderStructure.quarter, { create: true })
      }

      // Navigate/create month folder
      if (folderStructure.month) {
        console.log(`Creating/navigating to month folder: ${folderStructure.month}`)
        currentHandle = await (currentHandle as any).getDirectoryHandle(folderStructure.month, { create: true })
      }

      // Navigate/create client folder if specified
      if (folderStructure.client_folder) {
        console.log(`Creating/navigating to client folder: ${folderStructure.client_folder}`)
        currentHandle = await (currentHandle as any).getDirectoryHandle(folderStructure.client_folder, { create: true })
      }

      // Create and write the file
      const fileName = getFileName(fileData)
      
      // Ensure filename has correct extension
      const correctedFileName = fileName.toLowerCase().endsWith('.xlsx') ? fileName : fileName.replace(/\.[^.]*$/, '') + '.xlsx'
      if (correctedFileName !== fileName) {
        console.log(`Corrected filename from "${fileName}" to "${correctedFileName}"`)
      }
      
      console.log(`Creating file: ${correctedFileName}`)
      const fileHandle = await (currentHandle as any).getFileHandle(correctedFileName, { create: true })
      const writable = await (fileHandle as any).createWritable()
      
      // Write the entire buffer at once to ensure data integrity
      await writable.write(arrayBuffer)
      await writable.close()
      
      console.log(`✓ File saved to folder structure: ${correctedFileName} (${bytes.length} bytes)`)
      
      // Verify the saved file by reading its header
      try {
        const savedFileHandle = await (currentHandle as any).getFileHandle(correctedFileName)
        const savedFile = await (savedFileHandle as any).getFile()
        const savedBuffer = await savedFile.arrayBuffer()
        const savedBytes = new Uint8Array(savedBuffer)
        const savedHeader = Array.from(savedBytes.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join('')
        console.log(`Verification: Saved file header: ${savedHeader}, size: ${savedBytes.length} bytes`)
      } catch (verifyError) {
        console.warn('Could not verify saved file:', verifyError)
      }

    } catch (folderError: any) {
      // Handle folder access errors
      console.error('Error creating folder structure:', folderError)
      
      if (folderError.name === 'NotAllowedError' || folderError.message?.includes('permission')) {
        throw new Error('Permission denied: Unable to create folders in the selected storage location. Please select a different storage folder or grant the necessary permissions.')
      } else if (folderError.name === 'SecurityError') {
        throw new Error('Security error: The selected storage location is not accessible. Please choose a different folder.')
      } else {
        throw new Error(`Failed to create folder structure: ${folderError.message}`)
      }
    }

  } catch (error: any) {
    console.error('Error saving file to storage:', error)
    
    // Check if it's a permission error and provide helpful message
    if (error.name === 'NotAllowedError' || error.message?.includes('permission')) {
      throw new Error('Permission denied: Please grant file access permissions or select a different storage folder in the setup.')
    } else if (error.name === 'SecurityError') {
      throw new Error('Security error: Cannot access the selected storage location. Please choose a different folder in the setup.')
    }
    
    // Fallback to download if File System Access API fails
    try {
      console.log('Attempting fallback download due to storage error...')
      const arrayBuffer = await base64ToArrayBuffer(fileData.fileBase64)
      downloadFile(new Uint8Array(arrayBuffer), getFileName(fileData))
      console.log('Fallback: File downloaded instead of saved to folder structure')
    } catch (downloadError) {
      throw new Error(`Failed to save file and fallback download failed: ${error.message}`)
    }
  }
}

/**
 * Download file to user's default download folder with correct MIME type
 */
function downloadFile(data: Uint8Array, fileName: string): void {
  // Create a new ArrayBuffer to avoid SharedArrayBuffer issues
  const buffer = new ArrayBuffer(data.length)
  const view = new Uint8Array(buffer)
  view.set(data)
  
  // Verify file header to ensure it's a valid Excel file
  const header = Array.from(view.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join('')
  console.log('Download file header:', header)
  
  // Determine the correct MIME type based on file extension and header
  let mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  
  if (fileName.toLowerCase().endsWith('.xlsx')) {
    mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  } else if (fileName.toLowerCase().endsWith('.xls')) {
    mimeType = 'application/vnd.ms-excel'
  }
  
  // Verify Excel signature (should start with PK for .xlsx files)
  if (header.startsWith('504b')) {
    console.log('✓ Valid Excel file signature for download')
  } else {
    console.log('⚠️ Warning: File does not have expected Excel signature')
    // Force correct filename extension
    if (!fileName.toLowerCase().endsWith('.xlsx')) {
      fileName = fileName.replace(/\.[^.]*$/, '') + '.xlsx'
      console.log('Fixed filename to:', fileName)
    }
  }
  
  const blob = new Blob([buffer], { type: mimeType })
  
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.style.display = 'none'
  
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  
  URL.revokeObjectURL(url)
  console.log(`Downloaded file: ${fileName} with MIME type: ${mimeType}`)
}

/**
 * Extract filename from file data and ensure proper Excel extension
 */
function getFileName(fileData: FileData): string {
  let fileName = ''
  
  // First try to get filename from filePath if provided
  if (fileData.filePath) {
    // Extract filename from full path (handle both Windows and Unix path separators)
    const pathParts = fileData.filePath.split(/[\\\/]/)
    fileName = pathParts[pathParts.length - 1]
    console.log(`Extracted filename from path: ${fileData.filePath} -> ${fileName}`)
  }
  
  // If no filename from path, use clientName and fileNo if available
  if (!fileName && fileData.clientName && fileData.fileNo) {
    fileName = `${fileData.clientName}_${fileData.fileNo}.xlsx`
    console.log(`Generated filename from client data: ${fileName}`)
  }
  
  // If still no filename, generate from folder structure
  if (!fileName) {
    const { year, quarter, month, client_folder } = fileData.folderStructure
    const baseFileName = `GSTR-2B-${year || 'Unknown'}-${quarter || 'Q'}-${month || 'M'}`
    const clientPrefix = client_folder ? `${client_folder}-` : ''
    fileName = `${clientPrefix}${baseFileName}.xlsx`
    console.log(`Generated filename from folder structure: ${fileName}`)
  }
  
  // Clean up the filename - remove any invalid characters
  fileName = fileName.replace(/[<>:"/\\|?*]/g, '_')
  
  // Ensure the filename has the correct Excel extension
  if (!fileName.toLowerCase().endsWith('.xlsx') && !fileName.toLowerCase().endsWith('.xls')) {
    // Remove any existing extension and add .xlsx
    fileName = fileName.replace(/\.[^.]*$/, '') + '.xlsx'
  }
  
  // If filename ends with .xls, change to .xlsx (modern format)
  if (fileName.toLowerCase().endsWith('.xls') && !fileName.toLowerCase().endsWith('.xlsx')) {
    fileName = fileName.replace(/\.xls$/i, '.xlsx')
  }
  
  console.log('Final filename:', fileName)
  return fileName
}

/**
 * Save multiple files with progress tracking
 */
export async function saveProcessedFilesWithProgress(
  result: ProcessingResult,
  onProgress?: (current: number, total: number, fileName: string) => void
): Promise<{
  success: boolean
  savedFiles: string[]
  errors: string[]
}> {
  const savedFiles: string[] = []
  const errors: string[] = []

  if (!result.success || !result.files || result.files.length === 0) {
    return {
      success: false,
      savedFiles: [],
      errors: ['No files to save from processing result']
    }
  }

  // Check if storage folder is configured
  const config = excelManager.getConfig()
  if (!config.storageDirHandle) {
    return {
      success: false,
      savedFiles: [],
      errors: ['Storage folder not configured. Please select a storage folder in the setup wizard first.']
    }
  }

  const totalFiles = result.files.length
  console.log(`Saving ${totalFiles} processed files to storage...`)

  let permissionErrorOccurred = false

  for (let i = 0; i < result.files.length; i++) {
    const fileData = result.files[i]
    const fileName = getFileName(fileData)
    
    if (onProgress) {
      onProgress(i + 1, totalFiles, fileName)
    }

    try {
      await saveBase64File(fileData)
      savedFiles.push(fileData.filePath || fileName)
      console.log(`✓ Saved (${i + 1}/${totalFiles}): ${fileName}`)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error)
      
      // Check if it's a permission error
      if (errorMessage.includes('Permission denied') || errorMessage.includes('NotAllowedError')) {
        permissionErrorOccurred = true
      }
      
      errors.push(`Failed to save ${fileName}: ${errorMessage}`)
      console.error(`✗ Failed to save (${i + 1}/${totalFiles}): ${fileName}`, error)
    }
  }

  // If permission errors occurred, provide helpful guidance
  if (permissionErrorOccurred) {
    errors.push('')
    errors.push('💡 To fix permission issues:')
    errors.push('1. Go to the Setup tab and click "Select Storage Folder"')
    errors.push('2. Choose a folder you have write access to (like Documents or Desktop)')
    errors.push('3. Make sure to grant the necessary permissions when prompted')
    errors.push('4. Try the process again')
  }

  return {
    success: savedFiles.length > 0,
    savedFiles,
    errors
  }
}
