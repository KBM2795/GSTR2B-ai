# Database Migration Guide

This guide shows how to replace file-based operations with MongoDB database operations for Vercel compatibility.

## Overview

The Vercel platform has a read-only file system that prevents writing logs, status files, and stop flags. We've created MongoDB models to replace these file operations.

## Available Models & Services

### 1. DatabaseLogger
Replace file-based logging with database logging:

```typescript
import { DatabaseLogger } from '@/lib/models'

// OLD: Writing to log files
// fs.writeFileSync('temp/logs/activity.log', message)

// NEW: Database logging
await DatabaseLogger.log(userId, 'activity', 'Process started', { processId: 'gstr2b-001' })
await DatabaseLogger.log(userId, 'error', 'Failed to login', { error: errorMessage })
await DatabaseLogger.log(userId, 'webhook', 'Data received', { data: webhookData })
```

### 2. ProcessManager
Replace process status files with database status tracking:

```typescript
import { ProcessManager } from '@/lib/models'

// OLD: Writing status files
// fs.writeFileSync('temp/status.json', JSON.stringify(status))

// NEW: Database status
await ProcessManager.updateStatus(userId, processId, 'running', { 
  step: 'login',
  progress: 25,
  startTime: new Date()
})

// Get status
const status = await ProcessManager.getStatus(userId, processId)
```

### 3. FlagManager
Replace stop flag files with database flags:

```typescript
import { FlagManager } from '@/lib/models'

// OLD: Writing stop flag files
// fs.writeFileSync('temp/stop.flag', 'true')

// NEW: Database flags
await FlagManager.setFlag('stop_process_' + processId, true, 'stop', userId, processId)

// Check flag
const shouldStop = await FlagManager.getFlag('stop_process_' + processId)
```

## Migration Examples

### Example 1: Replace Log File Writing

**Before (File-based):**
```typescript
function logActivity(message: string) {
  const logDir = path.join(process.cwd(), 'temp', 'logs')
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true })
  }
  
  const logFile = path.join(logDir, 'activity.log')
  const timestamp = new Date().toISOString()
  fs.appendFileSync(logFile, `${timestamp} - ${message}\n`)
}
```

**After (Database):**
```typescript
import { DatabaseLogger } from '@/lib/models'

async function logActivity(userId: string, message: string) {
  await DatabaseLogger.log(userId, 'activity', message)
}
```

### Example 2: Replace Status File Management

**Before (File-based):**
```typescript
function updateProcessStatus(processId: string, status: any) {
  const statusFile = path.join(process.cwd(), 'temp', `${processId}-status.json`)
  fs.writeFileSync(statusFile, JSON.stringify(status))
}

function getProcessStatus(processId: string) {
  const statusFile = path.join(process.cwd(), 'temp', `${processId}-status.json`)
  if (fs.existsSync(statusFile)) {
    return JSON.parse(fs.readFileSync(statusFile, 'utf8'))
  }
  return null
}
```

**After (Database):**
```typescript
import { ProcessManager } from '@/lib/models'

async function updateProcessStatus(userId: string, processId: string, status: any) {
  await ProcessManager.updateStatus(userId, processId, status.status, status)
}

async function getProcessStatus(userId: string, processId: string) {
  return await ProcessManager.getStatus(userId, processId)
}
```

### Example 3: Replace Stop Flag Files

**Before (File-based):**
```typescript
function createStopFlag(processId: string) {
  const flagFile = path.join(process.cwd(), 'temp', `${processId}-stop.flag`)
  fs.writeFileSync(flagFile, 'true')
}

function checkStopFlag(processId: string): boolean {
  const flagFile = path.join(process.cwd(), 'temp', `${processId}-stop.flag`)
  return fs.existsSync(flagFile)
}
```

**After (Database):**
```typescript
import { FlagManager } from '@/lib/models'

async function createStopFlag(userId: string, processId: string) {
  await FlagManager.setFlag(`stop_${processId}`, true, 'stop', userId, processId)
}

async function checkStopFlag(processId: string): Promise<boolean> {
  const flag = await FlagManager.getFlag(`stop_${processId}`)
  return flag === true
}
```

## Environment Setup

Add MongoDB connection string to your `.env.local`:

```
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/gstr2b?retryWrites=true&w=majority
```

For Vercel deployment, add this environment variable in your Vercel dashboard.

## Complete API Route Example

Here's how to update an API route to use database operations:

```typescript
// pages/api/gstr2b/process.ts
import { NextApiRequest, NextApiResponse } from 'next'
import { DatabaseLogger, ProcessManager, FlagManager } from '@/lib/models'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { userId, processId } = req.body
  
  try {
    // Start process
    await ProcessManager.updateStatus(userId, processId, 'running', {
      step: 'initialization',
      progress: 0
    })
    
    await DatabaseLogger.log(userId, 'activity', 'GSTR2B process started', { processId })
    
    // Process logic here...
    
    // Check for stop flag
    const shouldStop = await FlagManager.getFlag(`stop_${processId}`)
    if (shouldStop) {
      await ProcessManager.updateStatus(userId, processId, 'stopped')
      await DatabaseLogger.log(userId, 'activity', 'Process stopped by user', { processId })
      return res.json({ status: 'stopped' })
    }
    
    // Complete process
    await ProcessManager.updateStatus(userId, processId, 'completed', {
      step: 'finished',
      progress: 100
    })
    
    await DatabaseLogger.log(userId, 'activity', 'GSTR2B process completed', { processId })
    
    res.json({ status: 'completed' })
    
  } catch (error) {
    await DatabaseLogger.log(userId, 'error', 'Process failed', { 
      processId, 
      error: error.message 
    })
    
    await ProcessManager.updateStatus(userId, processId, 'error', {
      error: error.message
    })
    
    res.status(500).json({ error: error.message })
  }
}
```

## Benefits

1. **Vercel Compatible**: No file system writes
2. **Persistent**: Data survives across deployments
3. **Scalable**: Multiple instances can share data
4. **Queryable**: Rich query capabilities with MongoDB
5. **Indexed**: Fast lookups with proper indexing
6. **Structured**: Type-safe with Mongoose schemas

## Next Steps

1. Update your existing API routes to use these database helpers
2. Replace all `fs.writeFileSync`, `fs.appendFileSync` calls
3. Replace all status file reads/writes
4. Replace all stop flag file operations
5. Test with Vercel deployment

This migration will make your application fully compatible with Vercel's serverless environment.
