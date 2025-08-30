"use client"

interface TestSetupProps {
  onComplete: (config: { excelPath: string; storagePath: string; webhookUrl: string }) => void
}

export default function TestSetup({ onComplete }: TestSetupProps) {
  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="text-2xl font-bold mb-4">Test Setup Component</h1>
        <p className="text-muted-foreground mb-4">This is a test component to verify dynamic imports work.</p>
        <button 
          onClick={() => onComplete({ excelPath: "test", storagePath: "test", webhookUrl: "test" })}
          className="px-4 py-2 bg-blue-500 text-white rounded"
        >
          Complete Test Setup
        </button>
      </div>
    </div>
  )
}
