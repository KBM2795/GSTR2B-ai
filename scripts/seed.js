require('dotenv').config()
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')

const MONGODB_URI = process.env.MONGODB_URI

if (!MONGODB_URI) {
  console.error('❌ Please define the MONGODB_URI environment variable inside .env')
  process.exit(1)
}

const UserSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    unique: true,
  },
  name: {
    type: String,
    required: true,
  },
  password: {
    type: String,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
})

// Hash password before saving
UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next()
  
  const salt = await bcrypt.genSalt(10)
  this.password = await bcrypt.hash(this.password, salt)
  next()
})

const User = mongoose.models.User || mongoose.model('User', UserSchema)

const seedUsers = [
  {
    id: 'admin',
    name: 'Administrator',
    password: 'admin123',
  },
  {
    id: 'user1',
    name: 'John Doe',
    password: 'password123',
  },
  {
    id: 'demo',
    name: 'Demo User',
    password: 'demo123',
  },
]

async function seedDatabase() {
  try {
    await mongoose.connect(MONGODB_URI)
    console.log('Connected to MongoDB')

    // Clear existing users
    await User.deleteMany({})
    console.log('Cleared existing users')

    // Add seed users
    for (const userData of seedUsers) {
      const user = new User(userData)
      await user.save()
      console.log(`Created user: ${userData.id} (${userData.name})`)
    }

    console.log('✅ Database seeded successfully!')
    console.log('\n📋 Created users:')
    seedUsers.forEach(user => {
      console.log(`   ID: ${user.id} | Password: ${user.password} | Name: ${user.name}`)
    })
    
    process.exit(0)
  } catch (error) {
    console.error('❌ Error seeding database:', error)
    process.exit(1)
  }
}

seedDatabase()
