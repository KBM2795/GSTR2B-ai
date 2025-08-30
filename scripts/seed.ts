import { config } from 'dotenv'
import { resolve } from 'path'

// Load environment variables from .env file
config({ path: resolve(__dirname, '../.env') })

import dbConnect from '../lib/mongodb'
import User from '../lib/models/User'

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
    await dbConnect()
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
