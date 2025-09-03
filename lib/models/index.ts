import dbConnect from '../mongodb'
import Log from './Log'
import ProcessStatus from './ProcessStatus'
import SystemFlag from './SystemFlag'
import { Types } from 'mongoose'

// Utility function to get current time in IST
function getISTTime() {
  const now = new Date()
  // Convert to IST (UTC + 5:30)
  const istTime = new Date(now.getTime() + (5.5 * 60 * 60 * 1000))
  return istTime
}

// Utility function to format IST time with proper formatting
function getFormattedISTTime() {
  const istTime = getISTTime()
  return istTime.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  })
}

// Utility function to format IST date as string
function getISTDateString() {
  const now = new Date()
  // Convert to IST for date calculations
  const istTime = new Date(now.getTime() + (5.5 * 60 * 60 * 1000))
  return istTime.toISOString().split('T')[0] // YYYY-MM-DD format
}

export class DatabaseLogger {
  static async log(userId: string, type: 'activity' | 'webhook' | 'error' | 'info', message: string, data?: any) {
    try {
      await dbConnect()
      
      const istTime = getISTTime()
      const formattedTime = getFormattedISTTime()
      
      const log = new Log({
        userId,
        type,
        message,
        data: {
          ...data,
          ist_timestamp: formattedTime,
          ist_time_full: istTime.toISOString(),
          log_time: formattedTime
        },
        level: type === 'error' ? 'error' : 'info',
        timestamp: istTime // Store IST time directly
      })
      
      await log.save()
      console.log(`[${formattedTime}] LOG: ${type.toUpperCase()} - ${message}`)
      return log
    } catch (error) {
      console.error('Failed to save log to database:', error)
      throw error
    }
  }

  // Activity logging helper that matches your current format
  static async logActivity(userId: string, activity: string, message: string, additionalData?: any) {
    const istDateString = getISTDateString()
    const formattedTime = getFormattedISTTime()
    
    const activityData = {
      activity,
      message,
      status: additionalData?.status || 'info',
      file: additionalData?.file || 'N/A',
      period: additionalData?.period,
      total_rows: additionalData?.total_rows,
      id: additionalData?.id || `${Date.now()}${Math.random().toString(36).substr(2, 9)}`,
      date: istDateString, // Use IST date
      local_date: istDateString, // Use IST date
      logged_at: formattedTime, // Add formatted timestamp
      ...additionalData
    }

    return await this.log(userId, 'activity', message, activityData)
  }

  // Webhook logging helper that matches your current format
  static async logWebhook(userId: string, clientName: string, status: number | string, message: string, webhookData?: any) {
    const istDateString = getISTDateString()
    const webhookLog = {
      'Client Name': clientName,
      status,
      message,
      step: webhookData?.step,
      error_type: webhookData?.error_type,
      error_details: webhookData?.error_details,
      automation_data: webhookData?.automation_data,
      webhook_response: webhookData?.webhook_response,
      webhook_url: webhookData?.webhook_url,
      automation_url: webhookData?.automation_url,
      id: webhookData?.id || `${Date.now()}${Math.random().toString(36).substr(2, 9)}`,
      date: istDateString, // Use IST date
      local_date: istDateString, // Use IST date
      ...webhookData
    }

    return await this.log(userId, 'webhook', message, webhookLog)
  }

  static async getLogsForUser(userId: string, type?: string, limit: number = 100) {
    try {
      await dbConnect()
      
      const filter: any = { userId }
      if (type) filter.type = type
      
      return await Log.find(filter)
        .sort({ timestamp: -1 })
        .limit(limit)
        .lean()
    } catch (error) {
      console.error('Failed to retrieve logs:', error)
      throw error
    }
  }

  static async getLogsByDate(userId: string, date: string, type?: string) {
    try {
      await dbConnect()
      
      const startDate = new Date(date + 'T00:00:00.000Z')
      const endDate = new Date(date + 'T23:59:59.999Z')
      
      const filter: any = { 
        userId,
        timestamp: { $gte: startDate, $lte: endDate }
      }
      if (type) filter.type = type
      
      return await Log.find(filter)
        .sort({ timestamp: -1 })
        .lean()
    } catch (error) {
      console.error('Failed to retrieve logs by date:', error)
      throw error
    }
  }

  static async getActivityLogsByDate(userId: string, date: string) {
    return await this.getLogsByDate(userId, date, 'activity')
  }

  static async getWebhookLogsByDate(userId: string, date: string) {
    return await this.getLogsByDate(userId, date, 'webhook')
  }

  static async deleteLogById(logId: string) {
    try {
      await dbConnect()
      
      return await Log.findByIdAndDelete(logId)
    } catch (error) {
      console.error('Failed to delete log:', error)
      throw error
    }
  }

  static async deleteLogsByIds(logIds: string[]) {
    try {
      await dbConnect()
      
      // Convert string IDs to ObjectIds for MongoDB
      const objectIds = logIds.map(id => {
        try {
          return new Types.ObjectId(id)
        } catch (e) {
          console.warn(`Invalid ObjectId: ${id}`)
          return null
        }
      }).filter(id => id !== null)
      
      console.log(`Attempting to delete ${objectIds.length} logs from database`)
      const result = await Log.deleteMany({ _id: { $in: objectIds } })
      console.log(`Database delete result:`, result)
      
      return result
    } catch (error) {
      console.error('Failed to delete logs:', error)
      throw error
    }
  }
}

export class ProcessManager {
  static async updateStatus(userId: string, processId: string, status: string, data?: any) {
    try {
      await dbConnect()
      
      const istTime = getISTTime()
      const update: any = {
        status,
        lastActivity: istTime, // Use IST
        ...(data && { metadata: data })
      }
      
      if (status === 'running' && !data?.startTime) {
        update.startTime = istTime // Use IST
      }
      
      if (['completed', 'stopped', 'error'].includes(status)) {
        update.endTime = istTime // Use IST
      }
      
      return await ProcessStatus.findOneAndUpdate(
        { userId, processId },
        update,
        { upsert: true, new: true }
      )
    } catch (error) {
      console.error('Failed to update process status:', error)
      throw error
    }
  }

  static async getStatus(userId: string, processId: string) {
    try {
      await dbConnect()
      
      return await ProcessStatus.findOne({ userId, processId }).lean()
    } catch (error) {
      console.error('Failed to get process status:', error)
      throw error
    }
  }

  static async getAllUserProcesses(userId: string) {
    try {
      await dbConnect()
      
      return await ProcessStatus.find({ userId })
        .sort({ lastActivity: -1 })
        .lean()
    } catch (error) {
      console.error('Failed to get user processes:', error)
      throw error
    }
  }
}

export class FlagManager {
  static async setFlag(key: string, value: any, type: 'stop' | 'config' | 'status' | 'flag' = 'flag', userId?: string, processId?: string, expiresInMinutes?: number, description?: string) {
    try {
      await dbConnect()
      
      const update: any = {
        value,
        type,
        ...(userId && { userId }),
        ...(processId && { processId }),
        ...(description && { description })
      }
      
      if (expiresInMinutes) {
        const istTime = getISTTime()
        update.expiresAt = new Date(istTime.getTime() + expiresInMinutes * 60 * 1000)
      }
      
      return await SystemFlag.findOneAndUpdate(
        { key },
        update,
        { upsert: true, new: true }
      )
    } catch (error) {
      console.error('Failed to set flag:', error)
      throw error
    }
  }

  static async getFlag(key: string) {
    try {
      await dbConnect()
      
     
      const flag = await SystemFlag.findOne({ key }).lean() as any
     
      
      
      return flag?.value || null
    } catch (error) {
      console.error('Failed to get flag:', error)
      return null
    }
  }

  static async deleteFlag(key: string) {
    try {
      await dbConnect()
      
      return await SystemFlag.deleteOne({ key })
    } catch (error) {
      console.error('Failed to delete flag:', error)
      throw error
    }
  }

  static async getFlagsByType(type: string, userId?: string) {
    try {
      await dbConnect()
      
      const filter: any = { type }
      if (userId) filter.userId = userId
      
      return await SystemFlag.find(filter).lean()
    } catch (error) {
      console.error('Failed to get flags by type:', error)
      throw error
    }
  }
}

// Export all models
export { Log, ProcessStatus, SystemFlag }
