import mongoose from 'mongoose'

const SystemFlagSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true
  },
  value: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  type: {
    type: String,
    required: true,
    enum: ['stop', 'config', 'status', 'flag'],
    default: 'flag'
  },
  userId: {
    type: String,
    default: null
  },
  processId: {
    type: String,
    default: null
  },
  expiresAt: {
    type: Date,
    default: null
  },
  description: {
    type: String,
    default: null
  }
}, {
  timestamps: true
})

// TTL index for automatic expiration
SystemFlagSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

// Compound indexes
SystemFlagSchema.index({ type: 1, userId: 1 })
SystemFlagSchema.index({ processId: 1, type: 1 })

export default mongoose.models.SystemFlag || mongoose.model('SystemFlag', SystemFlagSchema)
