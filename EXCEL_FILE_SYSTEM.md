# GSTR2B Automation with Excel File System Access

This application implements Excel file reading and processing capabilities using the modern File System Access API, allowing users to select folders containing Excel files and process them directly in the browser.

## Features

### 📁 Folder Access System
- **Excel Source Folder**: Select a folder containing Excel files (.xlsx, .xls, .csv)
- **Storage Output Folder**: Choose where processed files will be saved
- **Browser-based Access**: Uses File System Access API for direct folder interaction

### 📊 Excel File Management
- **File Discovery**: Automatically lists all Excel files in the selected folder
- **File Preview**: View first 10 rows of any Excel file
- **File Processing**: Process Excel files with custom GSTR2B logic
- **Export Results**: Download processed files in Excel format

### 🔄 Database Integration
- **Configuration Storage**: All settings saved to MongoDB
- **User-specific**: Each user has their own configuration
- **Auto-save**: Configuration automatically saved on changes

### 🌐 Webhook Integration
- **Email Workflow**: Configure email workflow endpoints
- **Processing Notifications**: Automatic notifications when files are processed
- **Real-time Updates**: Webhook calls for processing status

## Browser Compatibility

The File System Access API is currently supported in:
- ✅ Chrome 86+
- ✅ Edge 86+
- ✅ Opera 72+
- ❌ Firefox (not yet supported)
- ❌ Safari (not yet supported)

For unsupported browsers, the app will show a compatibility notice.

## Implementation Details

### File System Access Flow

1. **Folder Selection**
   ```typescript
   const dirHandle = await window.showDirectoryPicker()
   ```

2. **File Discovery**
   ```typescript
   for await (const [name, handle] of dirHandle.entries()) {
     if (handle.kind === 'file' && isExcelFile(name)) {
       // Process Excel file
     }
   }
   ```

3. **File Reading**
   ```typescript
   const fileHandle = await dirHandle.getFileHandle(fileName)
   const file = await fileHandle.getFile()
   const arrayBuffer = await file.arrayBuffer()
   const workbook = XLSX.read(arrayBuffer, { type: 'array' })
   ```

### Excel Processing Pipeline

1. **Data Reading**: Read Excel file using XLSX library
2. **Data Processing**: Apply GSTR2B business logic
3. **Result Generation**: Create processed Excel output
4. **Webhook Notification**: Send processing status to configured endpoint
5. **File Download**: Trigger download of processed file

### Database Schema

```typescript
interface AppConfig {
  userId: ObjectId
  excelPath: string
  storagePath: string
  webhookUrl: string
  excelFolderName: string
  storageFolderName: string
  lastUsedExcelFiles: Array<{
    name: string
    lastModified: Date
    size: number
  }>
  createdAt: Date
  updatedAt: Date
}
```

## API Endpoints

### Configuration Management
- `GET /api/config` - Retrieve user configuration
- `POST /api/config` - Save/update configuration
- `DELETE /api/config` - Delete configuration

### Excel File Operations
- `GET /api/excel/files` - Get Excel files list
- `POST /api/excel/files` - Update Excel files list

## Security Considerations

1. **User Consent**: File System Access API requires explicit user permission
2. **Sandboxed Access**: Can only access user-selected directories
3. **No Server Storage**: Files are processed client-side, not uploaded to server
4. **Database Security**: User configurations stored securely with authentication

## Setup Instructions

### 1. Install Dependencies
```bash
npm install xlsx @types/node --legacy-peer-deps
```

### 2. Configure Environment
Ensure MongoDB connection is set up in `.env`:
```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
```

### 3. Database Models
The app includes:
- `User.ts` - User authentication
- `AppConfig.ts` - Configuration storage

### 4. File System Manager
The `ExcelManager` class handles:
- Folder selection
- File discovery
- Excel parsing
- Data processing
- File export

## Usage Guide

### Initial Setup
1. Navigate to setup wizard
2. Click "Select Excel Folder" to choose source directory
3. Click "Select Storage Folder" for output location  
4. Enter email workflow URL
5. Complete setup

### Processing Files
1. Go to Dashboard
2. View "Excel File Manager" section
3. Click "Refresh" to scan for new files
4. Click "Preview" to view file contents
5. Click "Process" to transform data
6. Download processed file automatically

### Managing Settings
1. Go to Settings page
2. Update folder paths using folder picker buttons
3. Modify email workflow URL
4. Save configuration

## Error Handling

- **Browser Compatibility**: Shows warning for unsupported browsers
- **File Access Errors**: Handles permission denied and file not found
- **Processing Errors**: Displays detailed error messages
- **Network Errors**: Graceful handling of API failures

## File Structure

```
lib/
├── excel-manager.ts          # File System Access wrapper
├── models/
│   └── AppConfig.ts          # Database model
└── mongodb.ts                # Database connection

components/
├── setup-wizard.tsx          # Initial configuration
├── excel-manager.tsx         # File management UI
├── dashboard-content.tsx     # Main dashboard
└── settings-content.tsx      # Configuration settings

app/
├── api/
│   ├── config/route.ts       # Configuration API
│   └── excel/files/route.ts  # Excel files API
├── setup/page.tsx            # Setup route
├── dashboard/page.tsx        # Dashboard route
└── settings/page.tsx         # Settings route
```

## Development Notes

- File System Access API is experimental but stable in Chromium browsers
- Excel processing happens entirely client-side for security
- Database stores metadata only, not file contents
- Webhook integration allows external workflow automation
- Progressive enhancement ensures app works without file system access

## Future Enhancements

1. **Batch Processing**: Process multiple files simultaneously
2. **File Watching**: Auto-detect new files in selected folders
3. **Cloud Storage**: Integration with Google Drive, OneDrive
4. **Custom Templates**: User-defined processing templates
5. **Advanced Filtering**: File type and date range filters
