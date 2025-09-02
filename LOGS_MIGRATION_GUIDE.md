# 🔄 Converting Your File-Based Logs to Database

## Your Current Log Structure Analysis

Based on your `logs` folder, you have:

### 📁 **Global Logs** (JSONL format):
- `activity-logs-2025-08-30.log` - Process activities
- `webhook-responses-2025-08-30.log` - Webhook calls

### 👤 **User-Specific Logs** (JSON arrays):
- `logs/users/{userId}/activity/activity-2025-08-31.json`
- `logs/users/{userId}/webhook/webhook-2025-08-31.json`

## 🎯 Migration Plan

### Step 1: Install Dependencies
Your project already has `mongoose` installed ✅

### Step 2: Set Up MongoDB Connection
Add to `.env.local`:
```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/gstr2b?retryWrites=true&w=majority
```

### Step 3: Run Migration Script
```bash
npm run migrate-logs
```

This will convert ALL your existing logs to the database format while preserving timestamps and data structure.

## 🔧 Code Updates Required

### Replace File Writing Operations

#### **BEFORE** (Current file-based approach):
```typescript
// Writing activity logs
const logEntry = {
  activity: "GSTR2B Processing Started",
  message: "Started processing GSTR2B file with 2 rows",
  file: "N/A",
  period: "2022-23-Quarter 3-October",
  total_rows: 2,
  status: "started",
  timestamp: new Date().toISOString(),
  id: generateId(),
  date: new Date().toISOString().split('T')[0],
  local_date: new Date().toISOString().split('T')[0]
}

// File operations that FAIL on Vercel:
fs.appendFileSync('logs/activity-logs-' + date + '.log', JSON.stringify(logEntry) + '\n')
fs.writeFileSync(`logs/users/${userId}/activity/activity-${date}.json`, JSON.stringify(userLogs))
```

#### **AFTER** (Database approach):
```typescript
import { DatabaseLogger } from '@/lib/models'

// Activity logging - matches your current format exactly
await DatabaseLogger.logActivity(
  userId,
  "GSTR2B Processing Started", 
  "Started processing GSTR2B file with 2 rows",
  {
    file: "N/A",
    period: "2022-23-Quarter 3-October", 
    total_rows: 2,
    status: "started"
  }
)
```

### Replace Webhook Logging

#### **BEFORE** (File-based):
```typescript
const webhookEntry = {
  "Client Name": "Row 1",
  status: 400,
  message: "Local automation failed: Missing required fields",
  step: "local_automation",
  error_type: "automation_error",
  error_details: { /* ... */ },
  automation_url: "http://localhost:3000/api/gstr2b",
  timestamp: new Date().toISOString(),
  id: generateId(),
  date: new Date().toISOString().split('T')[0],
  local_date: new Date().toISOString().split('T')[0]
}

// File operations that FAIL on Vercel:
fs.appendFileSync('logs/webhook-responses-' + date + '.log', JSON.stringify(webhookEntry) + '\n')
```

#### **AFTER** (Database approach):
```typescript
import { DatabaseLogger } from '@/lib/models'

// Webhook logging - matches your current format exactly
await DatabaseLogger.logWebhook(
  userId,
  "Row 1",
  400,
  "Local automation failed: Missing required fields",
  {
    step: "local_automation",
    error_type: "automation_error", 
    error_details: { /* ... */ },
    automation_url: "http://localhost:3000/api/gstr2b"
  }
)
```

## 📝 Complete API Route Example

Here's how to update your GSTR2B processing API:

```typescript
// pages/api/gstr2b/process.ts
import { NextApiRequest, NextApiResponse } from 'next'
import { DatabaseLogger, ProcessManager } from '@/lib/models'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { userId, rows, period } = req.body
  const processId = `gstr2b-${Date.now()}`
  
  try {
    // Start logging (replaces file writes)
    await DatabaseLogger.logActivity(
      userId,
      "GSTR2B Processing Started",
      `Started processing GSTR2B file with ${rows.length} rows`,
      {
        file: "N/A",
        period,
        total_rows: rows.length,
        status: "started"
      }
    )

    // Update process status (replaces status files)
    await ProcessManager.updateStatus(userId, processId, 'running', {
      step: 'initialization',
      totalRows: rows.length,
      processedRows: 0
    })

    let processedRows = 0
    let errorCount = 0

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      
      try {
        // Process each row...
        const result = await processGSTR2BRow(row)
        
        if (result.success) {
          processedRows++
          
          // Log successful webhook (replaces webhook file writes)
          await DatabaseLogger.logWebhook(
            userId,
            row['Client Name'] || `Row ${i + 1}`,
            'success',
            'Email: Successfully processed',
            {
              automation_data: result.data,
              webhook_response: result.webhookResponse
            }
          )
        } else {
          errorCount++
          
          // Log failed webhook (replaces webhook file writes)
          await DatabaseLogger.logWebhook(
            userId,
            row['Client Name'] || `Row ${i + 1}`,
            400,
            'Local automation failed: ' + result.error,
            {
              step: 'local_automation',
              error_type: 'automation_error',
              error_details: result.errorDetails
            }
          )
        }

        // Update progress (replaces status file updates)
        await ProcessManager.updateStatus(userId, processId, 'running', {
          step: 'processing',
          processedRows: i + 1,
          successCount: processedRows,
          errorCount
        })

      } catch (rowError) {
        errorCount++
        await DatabaseLogger.logActivity(
          userId,
          "Row Processing Error",
          `Error processing row ${i + 1}: ${rowError.message}`,
          {
            status: "error",
            row_number: i + 1,
            error: rowError.message
          }
        )
      }
    }

    // Final summary (replaces summary file writes)
    const successRate = ((processedRows / rows.length) * 100).toFixed(2)
    
    await DatabaseLogger.logActivity(
      userId,
      "PROCESSING_SUMMARY",
      `Processed ${processedRows}/${rows.length} rows. Success rate: ${successRate}%`,
      {
        status: "completed",
        summary: {
          totalRows: rows.length,
          processedRows,
          errorCount,
          successRate: successRate + '%',
          period,
          processedAt: new Date().toISOString()
        }
      }
    )

    await ProcessManager.updateStatus(userId, processId, 'completed', {
      step: 'finished',
      totalRows: rows.length,
      processedRows,
      errorCount,
      successRate
    })

    res.json({
      success: true,
      processed: processedRows,
      errors: errorCount,
      successRate
    })

  } catch (error) {
    await DatabaseLogger.logActivity(
      userId,
      "Process Error",
      `GSTR2B processing failed: ${error.message}`,
      {
        status: "error",
        error: error.message
      }
    )

    await ProcessManager.updateStatus(userId, processId, 'error', {
      error: error.message
    })

    res.status(500).json({ error: error.message })
  }
}
```

## 🔍 Reading Logs (Dashboard)

### Get User Activity Logs:
```typescript
import { DatabaseLogger } from '@/lib/models'

// Get recent activity logs
const activityLogs = await DatabaseLogger.getLogsForUser(userId, 'activity', 50)

// Get recent webhook logs  
const webhookLogs = await DatabaseLogger.getLogsForUser(userId, 'webhook', 50)

// Get all logs
const allLogs = await DatabaseLogger.getLogsForUser(userId, undefined, 100)
```

### Get Process Status:
```typescript
import { ProcessManager } from '@/lib/models'

// Get current process status
const status = await ProcessManager.getStatus(userId, processId)

// Get all user processes
const allProcesses = await ProcessManager.getAllUserProcesses(userId)
```

## 🚀 Benefits After Migration

1. **✅ Vercel Compatible** - No more read-only file system errors
2. **📊 Rich Queries** - Search logs by date, type, user, etc.
3. **⚡ Performance** - Indexed database queries vs file scanning
4. **🔄 Real-time** - Multiple instances can share data
5. **📈 Scalable** - Handles large log volumes efficiently
6. **🎯 Type Safe** - Full TypeScript support

## ⚠️ Important Notes

1. **Backup First**: Keep your `logs` folder as backup until migration is verified
2. **Environment Variable**: Ensure `MONGODB_URI` is set in both local and Vercel environments
3. **Migration**: Run `npm run migrate-logs` to convert existing logs
4. **Testing**: Test logging in development before deploying to Vercel

## 📋 Migration Checklist

- [ ] Set up MongoDB connection string
- [ ] Run migration script: `npm run migrate-logs`
- [ ] Update API routes to use `DatabaseLogger.logActivity()` and `DatabaseLogger.logWebhook()`
- [ ] Replace all `fs.writeFileSync`, `fs.appendFileSync` calls
- [ ] Update dashboard to read from database instead of files
- [ ] Test locally before deploying to Vercel
- [ ] Deploy to Vercel with MONGODB_URI environment variable
- [ ] Verify logs are working in production

Your migration preserves the exact structure and format of your current logs while making them Vercel-compatible! 🎉
