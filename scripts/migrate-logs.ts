import fs from 'fs'
import path from 'path'
import { DatabaseLogger, ProcessManager, FlagManager } from '../lib/models'

interface LogEntry {
  timestamp: string
  id?: string
  date?: string
  local_date?: string
  [key: string]: any
}

interface ActivityLog extends LogEntry {
  activity?: string
  message: string
  status?: string
  file?: string
  period?: string
  total_rows?: number
}

interface WebhookLog extends LogEntry {
  'Client Name'?: string
  status: number | string
  message: string
  step?: string
  error_type?: string
  error_details?: any
  automation_data?: any
  webhook_response?: any
  webhook_url?: string
  automation_url?: string
}

export class LogMigrator {
  private static logsDir = path.join(process.cwd(), 'logs')

  // Migrate global log files (JSONL format)
  static async migrateGlobalLogs() {
    console.log('🔄 Starting global logs migration...')
    
    // Migrate activity logs
    const activityFiles = fs.readdirSync(this.logsDir)
      .filter(file => file.startsWith('activity-logs-') && file.endsWith('.log'))
    
    for (const file of activityFiles) {
      await this.migrateActivityLogFile(path.join(this.logsDir, file), 'global')
    }

    // Migrate webhook logs
    const webhookFiles = fs.readdirSync(this.logsDir)
      .filter(file => file.startsWith('webhook-responses-') && file.endsWith('.log'))
    
    for (const file of webhookFiles) {
      await this.migrateWebhookLogFile(path.join(this.logsDir, file), 'global')
    }

    console.log('✅ Global logs migration completed')
  }

  // Migrate user-specific logs (JSON array format)
  static async migrateUserLogs() {
    console.log('🔄 Starting user logs migration...')
    
    const usersDir = path.join(this.logsDir, 'users')
    if (!fs.existsSync(usersDir)) {
      console.log('No users directory found, skipping user logs migration')
      return
    }

    const userIds = fs.readdirSync(usersDir)
    
    for (const userId of userIds) {
      const userPath = path.join(usersDir, userId)
      
      // Migrate activity logs
      const activityPath = path.join(userPath, 'activity')
      if (fs.existsSync(activityPath)) {
        const activityFiles = fs.readdirSync(activityPath)
          .filter(file => file.endsWith('.json'))
        
        for (const file of activityFiles) {
          await this.migrateUserActivityFile(path.join(activityPath, file), userId)
        }
      }

      // Migrate webhook logs
      const webhookPath = path.join(userPath, 'webhook')
      if (fs.existsSync(webhookPath)) {
        const webhookFiles = fs.readdirSync(webhookPath)
          .filter(file => file.endsWith('.json'))
        
        for (const file of webhookFiles) {
          await this.migrateUserWebhookFile(path.join(webhookPath, file), userId)
        }
      }
    }

    console.log('✅ User logs migration completed')
  }

  // Migrate JSONL activity log file (global)
  private static async migrateActivityLogFile(filePath: string, userId: string) {
    console.log(`📄 Migrating activity log: ${path.basename(filePath)}`)
    
    try {
      const content = fs.readFileSync(filePath, 'utf8')
      const lines = content.trim().split('\n')
      
      for (const line of lines) {
        if (!line.trim()) continue
        
        try {
          const logEntry: ActivityLog = JSON.parse(line)
          await this.migrateActivityEntry(logEntry, userId)
        } catch (parseError) {
          console.error(`Failed to parse line in ${filePath}:`, line.substring(0, 100))
        }
      }
    } catch (error) {
      console.error(`Failed to migrate activity log ${filePath}:`, error)
    }
  }

  // Migrate JSONL webhook log file (global)
  private static async migrateWebhookLogFile(filePath: string, userId: string) {
    console.log(`📄 Migrating webhook log: ${path.basename(filePath)}`)
    
    try {
      const content = fs.readFileSync(filePath, 'utf8')
      const lines = content.trim().split('\n')
      
      for (const line of lines) {
        if (!line.trim()) continue
        
        try {
          const logEntry: WebhookLog = JSON.parse(line)
          await this.migrateWebhookEntry(logEntry, userId)
        } catch (parseError) {
          console.error(`Failed to parse line in ${filePath}:`, line.substring(0, 100))
        }
      }
    } catch (error) {
      console.error(`Failed to migrate webhook log ${filePath}:`, error)
    }
  }

  // Migrate JSON array activity file (user-specific)
  private static async migrateUserActivityFile(filePath: string, userId: string) {
    console.log(`📄 Migrating user activity log: ${userId}/${path.basename(filePath)}`)
    
    try {
      const content = fs.readFileSync(filePath, 'utf8')
      const logEntries: ActivityLog[] = JSON.parse(content)
      
      for (const logEntry of logEntries) {
        await this.migrateActivityEntry(logEntry, userId)
      }
    } catch (error) {
      console.error(`Failed to migrate user activity log ${filePath}:`, error)
    }
  }

  // Migrate JSON array webhook file (user-specific)
  private static async migrateUserWebhookFile(filePath: string, userId: string) {
    console.log(`📄 Migrating user webhook log: ${userId}/${path.basename(filePath)}`)
    
    try {
      const content = fs.readFileSync(filePath, 'utf8')
      const logEntries: WebhookLog[] = JSON.parse(content)
      
      for (const logEntry of logEntries) {
        await this.migrateWebhookEntry(logEntry, userId)
      }
    } catch (error) {
      console.error(`Failed to migrate user webhook log ${filePath}:`, error)
    }
  }

  // Migrate single activity entry
  private static async migrateActivityEntry(entry: ActivityLog, userId: string) {
    try {
      // Use original timestamp if available
      const originalTimestamp = entry.timestamp ? new Date(entry.timestamp) : new Date()
      
      await DatabaseLogger.logActivity(
        userId,
        entry.activity || 'Activity',
        entry.message,
        {
          ...entry,
          // Preserve original timestamp
          createdAt: originalTimestamp
        }
      )
    } catch (error) {
      console.error('Failed to migrate activity entry:', error)
    }
  }

  // Migrate single webhook entry
  private static async migrateWebhookEntry(entry: WebhookLog, userId: string) {
    try {
      // Use original timestamp if available
      const originalTimestamp = entry.timestamp ? new Date(entry.timestamp) : new Date()
      
      await DatabaseLogger.logWebhook(
        userId,
        entry['Client Name'] || 'Unknown Client',
        entry.status,
        entry.message,
        {
          ...entry,
          // Preserve original timestamp
          createdAt: originalTimestamp
        }
      )
    } catch (error) {
      console.error('Failed to migrate webhook entry:', error)
    }
  }

  // Run complete migration
  static async runFullMigration() {
    console.log('🚀 Starting complete logs migration...')
    console.log('This will migrate all existing logs to MongoDB')
    console.log('⚠️  Make sure you have MONGODB_URI configured in .env.local')
    
    try {
      await this.migrateGlobalLogs()
      await this.migrateUserLogs()
      
      console.log('🎉 Migration completed successfully!')
      console.log('📊 You can now use the new database logging system')
      console.log('💡 Consider backing up your logs folder before removing it')
      
    } catch (error) {
      console.error('❌ Migration failed:', error)
      throw error
    }
  }

  // Get migration statistics
  static async getMigrationStats() {
    console.log('📊 Migration Statistics:')
    
    // Count files to migrate
    let globalActivityFiles = 0
    let globalWebhookFiles = 0
    let userActivityFiles = 0
    let userWebhookFiles = 0
    let totalUsers = 0

    if (fs.existsSync(this.logsDir)) {
      globalActivityFiles = fs.readdirSync(this.logsDir)
        .filter(file => file.startsWith('activity-logs-') && file.endsWith('.log')).length
      
      globalWebhookFiles = fs.readdirSync(this.logsDir)
        .filter(file => file.startsWith('webhook-responses-') && file.endsWith('.log')).length

      const usersDir = path.join(this.logsDir, 'users')
      if (fs.existsSync(usersDir)) {
        const userIds = fs.readdirSync(usersDir)
        totalUsers = userIds.length

        for (const userId of userIds) {
          const activityPath = path.join(usersDir, userId, 'activity')
          const webhookPath = path.join(usersDir, userId, 'webhook')
          
          if (fs.existsSync(activityPath)) {
            userActivityFiles += fs.readdirSync(activityPath).filter(f => f.endsWith('.json')).length
          }
          
          if (fs.existsSync(webhookPath)) {
            userWebhookFiles += fs.readdirSync(webhookPath).filter(f => f.endsWith('.json')).length
          }
        }
      }
    }

    console.log(`Global Activity Files: ${globalActivityFiles}`)
    console.log(`Global Webhook Files: ${globalWebhookFiles}`)
    console.log(`Total Users: ${totalUsers}`)
    console.log(`User Activity Files: ${userActivityFiles}`)
    console.log(`User Webhook Files: ${userWebhookFiles}`)
    console.log(`Total Files to Migrate: ${globalActivityFiles + globalWebhookFiles + userActivityFiles + userWebhookFiles}`)
  }
}

// Example usage script
async function runMigration() {
  try {
    // Show stats first
    await LogMigrator.getMigrationStats()
    
    // Run migration
    await LogMigrator.runFullMigration()
    
  } catch (error) {
    console.error('Migration error:', error)
    process.exit(1)
  }
}

// Export for use in other files
export default LogMigrator

// Run if called directly
if (require.main === module) {
  runMigration()
}
