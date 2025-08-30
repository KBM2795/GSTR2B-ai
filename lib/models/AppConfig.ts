import mongoose from 'mongoose'

const AppConfigSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  excelPath: {
    type: String,
    required: true
  },
  storagePath: {
    type: String,
    required: true
  },
  webhookUrl: {
    type: String,
    required: true
  },
  // Directory handles are not serializable, so we'll store metadata
  excelFolderName: {
    type: String,
    required: true
  },
  storageFolderName: {
    type: String,
    required: true
  },
  // Additional metadata for folder access
  lastUsedExcelFiles: [{
    name: String,
    lastModified: Date,
    size: Number
  }],
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
})

// Update the updatedAt field before saving
AppConfigSchema.pre('save', function(next) {
  this.updatedAt = new Date()
  next()
})

export default mongoose.models.AppConfig || mongoose.model('AppConfig', AppConfigSchema)
