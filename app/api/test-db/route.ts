import { NextRequest, NextResponse } from 'next/server'
import dbConnect from '@/lib/mongodb'
import User from '@/lib/models/User'

export async function GET() {
  try {
    await dbConnect()
    
    const users = await User.find({}).limit(10)
    
    return NextResponse.json({
      success: true,
      message: 'Connected to MongoDB successfully',
      users,
    })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: 'Failed to connect to MongoDB',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    await dbConnect()
    
    const body = await request.json()
    const { name, email } = body
    
    if (!name || !email) {
      return NextResponse.json(
        { success: false, message: 'Name and email are required' },
        { status: 400 }
      )
    }
    
    const user = await User.create({ name, email })
    
    return NextResponse.json({
      success: true,
      message: 'User created successfully',
      user,
    })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: 'Failed to create user',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
