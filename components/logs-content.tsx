"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { LogsManagement } from "@/components/logs-management"
import { CheckCircle, XCircle, ChevronLeft, ChevronRight, RefreshCw, Trash2 } from "lucide-react"

import { Types } from 'mongoose'

// Utility function to convert UTC timestamp to IST display
function formatToIST(timestamp: string) {
  const date = new Date(timestamp)
  // Add 5.5 hours for IST
  const istDate = new Date(date.getTime() + (5.5 * 60 * 60 * 1000))
  return istDate.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  })
}

interface ActivityLogEntry {
  _id: Types.ObjectId
  type: string
  message: string
  timestamp: string
  level: string
  data: {
    activity?: string
    status?: string
    file?: string
    period?: string
    total_rows?: number
    date?: string
    local_date?: string
    [key: string]: any
  }
  [key: string]: any // Allow additional fields
}

export function LogsContent() {
  const [activeTab, setActiveTab] = useState("webhook-logs")
  const [currentPage, setCurrentPage] = useState(1)
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [selectedDate, setSelectedDate] = useState(() => {
    // Get current date in IST
    const now = new Date()
    const istDate = new Date(now.getTime() + (5.5 * 60 * 60 * 1000))
    return istDate.toISOString().split('T')[0] // YYYY-MM-DD format
  })
  const itemsPerPage = 10

  // Function to get color based on success rate percentage
  const getSuccessRateColor = (message: string) => {
    // Extract percentage from message (e.g., "Success rate: 85.50%")
    const percentMatch = message.match(/Success rate:\s*(\d+(?:\.\d+)?)%/)
    if (percentMatch) {
      const percentage = parseFloat(percentMatch[1])
      if (percentage === 100) return 'text-green-600'
      if (percentage >= 50) return 'text-orange-600'
      return 'text-red-600'
    }
    // Default color logic for non-percentage messages
    return ''
  }

  // Function to get background color for status badges based on success rate
  const getSuccessRateBadgeColor = (message: string, status: string) => {
    const percentMatch = message.match(/Success rate:\s*(\d+(?:\.\d+)?)%/)
    if (percentMatch) {
      const percentage = parseFloat(percentMatch[1])
      if (percentage === 100) return 'bg-green-100 text-green-800'
      if (percentage >= 50) return 'bg-orange-100 text-orange-800'
      return 'bg-red-100 text-red-800'
    }
    // Default color logic for non-percentage messages
    if (status === "success" || status === "started" || status === "completed") {
      return 'bg-green-100 text-green-800'
    }
    return 'bg-red-100 text-red-800'
  }

  // Delete activity log function
  const deleteActivityLog = async (logId: string) => {
    if (!window.confirm('Delete this activity log? This cannot be undone.')) {
      return
    }

    try {
      // Remove from local state immediately for better UX
      setActivityLogs(prev => prev.filter(log => log._id.toString() !== logId))
      
      // Try to delete via API if available
      try {
        const response = await fetch(`/api/activity-logs/${logId}`, {
          method: 'DELETE'
        })
        
        if (!response.ok) {
          console.warn('Failed to delete activity log via API, but removed from local state')
        }
      } catch (error) {
        console.warn('API not available for activity log deletion, but removed from local state:', error)
      }
    } catch (error) {
      console.error('Failed to delete activity log:', error)
      // Refresh logs to restore state if deletion failed
      fetchActivityLogs()
    }
  }

  // Clear all activity logs function
  const clearAllActivityLogs = async () => {
    if (!window.confirm(`Clear all activity logs for ${selectedDate}? This cannot be undone.`)) {
      return
    }

    try {
      // Clear local state immediately for better UX
      setActivityLogs([])
      
      // Try to clear via API if available
      try {
        const response = await fetch(`/api/activity-logs?date=${selectedDate}`, {
          method: 'DELETE'
        })
        
        if (!response.ok) {
          console.warn('Failed to clear activity logs via API, but cleared from local state')
        }
      } catch (error) {
        console.warn('API not available for activity log clearing, but cleared from local state:', error)
      }
    } catch (error) {
      console.error('Failed to clear activity logs:', error)
      // Refresh logs to restore state if clearing failed
      fetchActivityLogs()
    }
  }

  // Activity logs pagination
  const activityTotalPages = Math.ceil(activityLogs.length / itemsPerPage)
  const activityStartIndex = (currentPage - 1) * itemsPerPage
  const activityEndIndex = activityStartIndex + itemsPerPage
  const currentActivityLogs = activityLogs.slice(activityStartIndex, activityEndIndex)

  // Fetch activity logs
  const fetchActivityLogs = async () => {
    setIsLoading(true)
    try {
      const response = await fetch(`/api/activity-logs?date=${selectedDate}`)
      if (response.ok) {
        const data = await response.json()
        setActivityLogs(data.logs || [])
      } else {
        console.error('Failed to fetch activity logs:', response.statusText)
        setActivityLogs([])
      }
    } catch (error) {
      console.error('Error fetching activity logs:', error)
      setActivityLogs([])
    } finally {
      setIsLoading(false)
    }
  }

  // Load activity logs when tab changes or date changes
  useEffect(() => {
    if (activeTab === "activity-logs") {
      fetchActivityLogs()
    }
  }, [activeTab, selectedDate])

  return (
    <div className="space-y-6">
      {/* Tab Navigation */}
      <div className="flex space-x-1 bg-muted p-1 rounded-lg">
        <button
          onClick={() => setActiveTab("webhook-logs")}
          className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === "webhook-logs"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Webhook Logs
        </button>
        <button
          onClick={() => setActiveTab("activity-logs")}
          className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === "activity-logs"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Activity Logs
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === "webhook-logs" && (
        <LogsManagement />
      )}

      {activeTab === "activity-logs" && (
        <Card>
          <CardHeader>
            <CardTitle className="font-serif">Activity Logs</CardTitle>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <label htmlFor="activity-date" className="text-sm font-medium">Date:</label>
                <input
                  id="activity-date"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-3 py-1 border border-border rounded-md text-sm"
                />
                <Button 
                  onClick={fetchActivityLogs} 
                  disabled={isLoading}
                  size="sm"
                  className="flex items-center gap-2"
                >
                  <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
                {activityLogs.length > 0 && (
                  <Button 
                    onClick={clearAllActivityLogs}
                    variant="destructive" 
                    size="sm"
                    className="flex items-center gap-2"
                  >
                    <Trash2 className="h-4 w-4" />
                    Clear All
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-12">
                <RefreshCw className="h-8 w-8 mx-auto mb-4 text-muted-foreground animate-spin" />
                <p className="text-muted-foreground">Loading activity logs...</p>
              </div>
            ) : activityLogs.length === 0 ? (
              <div className="text-center py-12">
                <CheckCircle className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                <h3 className="text-lg font-medium text-foreground mb-2">No Activity Logs</h3>
                <p className="text-muted-foreground">
                  No activity logs found for {selectedDate}. Activity logs will appear here after automation runs.
                </p>
              </div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Activity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Message</TableHead>
                      <TableHead>Timestamp</TableHead>
                      <TableHead className="w-20">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {currentActivityLogs.map((log) => {
                      // Handle both activity logs and webhook logs that might be returned
                      let activity, status, isSuccess
                      
                      if (log.type === 'activity') {
                        // Proper activity log structure
                        activity = log.data?.activity || 'Activity'
                        status = log.data?.status || log.level || 'info'
                      } else if (log.type === 'webhook') {
                        // Webhook log structure (fallback)
                        activity = log.data?.['Client Name'] || log.data?.step || 'Webhook'
                        const statusCode = log.data?.status ? Number(log.data.status) : 200
                        status = log.data?.error_type || (statusCode >= 400 ? 'error' : 'success')
                      } else {
                        // Generic fallback
                        activity = log.type || 'Activity'
                        status = log.level || 'info'
                      }
                      
                      isSuccess = status === "success" || status === "started" || status === "completed" || status === "info"
                      
                      return (
                        <TableRow key={log._id.toString()}>
                          <TableCell className="font-medium">{activity}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {isSuccess ? (
                                <CheckCircle className="h-4 w-4 text-green-600" />
                              ) : (
                                <XCircle className="h-4 w-4 text-red-600" />
                              )}
                              <span className={`px-2 py-1 rounded-full text-xs font-medium ${getSuccessRateBadgeColor(log.message, status)}`}>
                                {status}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="max-w-md">
                            <div className={`truncate ${getSuccessRateColor(log.message)}`} title={log.message}>
                              {log.message}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {formatToIST(log.timestamp)}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteActivityLog(log._id.toString())}
                              className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
                              title="Delete this activity log"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>

                {activityTotalPages > 1 && (
                  <div className="flex items-center justify-between mt-4">
                    <p className="text-sm text-muted-foreground">
                      Showing {activityStartIndex + 1} to {Math.min(activityEndIndex, activityLogs.length)} of{" "}
                      {activityLogs.length} activity logs
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(currentPage - 1)}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </Button>
                      <span className="text-sm">
                        Page {currentPage} of {activityTotalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(currentPage + 1)}
                        disabled={currentPage === activityTotalPages}
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
