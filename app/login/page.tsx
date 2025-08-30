'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { useAuth } from '@/components/auth-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Eye, EyeOff, Lock, User, AlertCircle, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export default function LoginPage() {
  const [id, setId] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [touched, setTouched] = useState({ id: false, password: false })
  const router = useRouter()
  const { login } = useAuth()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const success = await login(id, password)
      
      if (success) {
        // Redirect to main page after successful login
        router.push('/')
        router.refresh()
      } else {
        setError('Invalid credentials. Please try again.')
      }
    } catch (error) {
      setError('An error occurred. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleBlur = (field: 'id' | 'password') => {
    setTouched(prev => ({ ...prev, [field]: true }))
  }

  const isIdValid = id.length > 0
  const isPasswordValid = password.length > 0
  const showIdError = touched.id && !isIdValid
  const showPasswordError = touched.password && !isPasswordValid

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 dark:from-gray-900 dark:via-gray-800 dark:to-gray-700 p-4">
      <div className="absolute inset-0 bg-grid-pattern opacity-5"></div>
      
      <Card className="w-full max-w-md relative z-10 shadow-2xl border-0 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm">
        <CardHeader className="space-y-1 pb-6">
          <div className="flex items-center justify-center mb-4">
            <div className="w-16 h-16 relative flex-shrink-0">
              <Image
                src="/icon.png"
                alt="GSTR2B Automation Tool Logo"
                fill
                className="object-contain"
                priority
                sizes="64px"
              />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold text-center bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
            GSTR2B Tool
          </CardTitle>
          <CardDescription className="text-center text-muted-foreground">
            Sign in to access the GSTR2B Automation Tool
          </CardDescription>
        </CardHeader>
        
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* User ID Field */}
            <div className="space-y-2">
              <Label htmlFor="id" className="text-sm font-medium">
                User ID
              </Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="id"
                  type="text"
                  placeholder="Enter your user ID"
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  onBlur={() => handleBlur('id')}
                  required
                  disabled={loading}
                  className={cn(
                    "pl-10 transition-all duration-200",
                    "focus:ring-2 focus:ring-primary/20 focus:border-primary",
                    showIdError && "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                  )}
                />
              </div>
              {showIdError && (
                <div className="flex items-center space-x-1 text-red-600 text-sm animate-in slide-in-from-top-1 duration-200">
                  <AlertCircle className="h-3 w-3" />
                  <span>User ID is required</span>
                </div>
              )}
            </div>

            {/* Password Field */}
            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-medium">
                Password
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => handleBlur('password')}
                  required
                  disabled={loading}
                  className={cn(
                    "pl-10 pr-10 transition-all duration-200",
                    "focus:ring-2 focus:ring-primary/20 focus:border-primary",
                    showPasswordError && "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                  )}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-1 top-1/2 transform -translate-y-1/2 h-7 w-7 p-0 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={loading}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              </div>
              {showPasswordError && (
                <div className="flex items-center space-x-1 text-red-600 text-sm animate-in slide-in-from-top-1 duration-200">
                  <AlertCircle className="h-3 w-3" />
                  <span>Password is required</span>
                </div>
              )}
            </div>

            {/* Error Message */}
            {error && (
              <div className="flex items-center space-x-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md animate-in slide-in-from-top-2 duration-300">
                <AlertCircle className="h-4 w-4 text-red-600" />
                <span className="text-red-700 dark:text-red-400 text-sm">{error}</span>
              </div>
            )}

            {/* Submit Button */}
            <Button 
              type="submit" 
              className="w-full h-11 transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98]" 
              disabled={loading || !isIdValid || !isPasswordValid}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </Button>
          </form>

          {/* Demo Credentials */}
          
        </CardContent>
      </Card>
    </div>
  )
}
