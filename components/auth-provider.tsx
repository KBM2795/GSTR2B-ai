'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'

interface User {
  id: string
  name: string
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (id: string, password: string) => Promise<boolean>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  isAuthenticated: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchUser = async () => {
    try {
      const response = await fetch('/api/auth/me', {
        credentials: 'include'
      })
      
      // Check if response is JSON
      const contentType = response.headers.get('content-type')
      if (!contentType || !contentType.includes('application/json')) {
        setUser(null)
        return
      }
      
      const data = await response.json()
      
      if (data.success) {
        setUser(data.user)
      } else {
        setUser(null)
      }
    } catch (error) {
      // Auth check failed (this is normal if not logged in)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  const login = async (id: string, password: string): Promise<boolean> => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ id, password }),
      })

      // Check if response is JSON
      const contentType = response.headers.get('content-type')
      if (!contentType || !contentType.includes('application/json')) {
        // Server returned non-JSON response
        return false
      }

      const data = await response.json()

      if (data.success) {
        setUser(data.user)
        // Refresh user data from server to ensure consistency
        await fetchUser()
        return true
      }
      return false
    } catch (error) {
      // Login error occurred
      return false
    }
  }

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { 
        method: 'POST',
        credentials: 'include'
      })
    } catch (error) {
      // Logout error occurred
    } finally {
      setUser(null)
    }
  }

  const refreshUser = async () => {
    await fetchUser()
  }

  useEffect(() => {
    // Check authentication status on app load
    fetchUser()
  }, []) // Empty dependency array to run only once on mount

  useEffect(() => {
    // Set up a periodic check to ensure user is still authenticated
    const interval = setInterval(() => {
      if (user) {
        fetchUser()
      }
    }, 5 * 60 * 1000) // Check every 5 minutes
    
    return () => clearInterval(interval)
  }, [user])

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading, 
      login, 
      logout, 
      refreshUser, 
      isAuthenticated: !!user 
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
