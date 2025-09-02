import mongoose from 'mongoose'

const LogSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true
  },
  type: {
    type: String,
    required: true,
    enum: ['activity', 'webhook', 'error', 'info']
  },
  message: {
    type: String,
    required: true
  },
  data: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  level: {
    type: String,
    enum: ['info', 'warn', 'error', 'debug'],
    default: 'info'
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  source: {
    type: String,
    default: 'gstr2b-app'
  }
}, {
  timestamps: true
})

// Compound indexes for efficient queries
LogSchema.index({ userId: 1, type: 1, timestamp: -1 })
LogSchema.index({ type: 1, timestamp: -1 })

export default mongoose.models.Log || mongoose.model('Log', LogSchema)
