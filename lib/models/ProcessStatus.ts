import mongoose from 'mongoose'

const ProcessStatusSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true
  },
  processId: {
    type: String,
    required: true,
    unique: true
  },
  status: {
    type: String,
    required: true,
    enum: ['idle', 'running', 'stopping', 'stopped', 'completed', 'error'],
    default: 'idle'
  },
  currentStep: {
    type: String,
    default: null
  },
  progress: {
    total: {
      type: Number,
      default: 0
    },
    completed: {
      type: Number,
      default: 0
    },
    failed: {
      type: Number,
      default: 0
    },
    percentage: {
      type: Number,
      default: 0
    }
  },
  startTime: {
    type: Date,
    default: null
  },
  endTime: {
    type: Date,
    default: null
  },
  lastActivity: {
    type: Date,
    default: Date.now
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  error: {
    message: String,
    stack: String,
    code: String
  }
}, {
  timestamps: true
})

// Indexes for efficient queries
ProcessStatusSchema.index({ userId: 1, status: 1 })
ProcessStatusSchema.index({ processId: 1 }, { unique: true })
ProcessStatusSchema.index({ lastActivity: -1 })

export default mongoose.models.ProcessStatus || mongoose.model('ProcessStatus', ProcessStatusSchema)
