import { useState, useRef } from "react"
import { useParams, Link, useLocation } from "wouter"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { UploadCloud, FileArchive, X, CheckCircle, AlertCircle, ArrowLeft } from "lucide-react"
import { toast } from "sonner"

// Build the upload URL from Vite's BASE_URL so it works under the proxy path
function uploadUrl(projectId: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "")
  return `${base}/api/v1/projects/${projectId}/upload`
}

export default function UploadProject() {
  const { id } = useParams()
  const [, setLocation] = useLocation()
  const [file, setFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [uploadDone, setUploadDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const xhrRef = useRef<XMLHttpRequest | null>(null)

  if (!id) return null

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const droppedFile = e.dataTransfer.files[0]
    if (droppedFile) validateAndSetFile(droppedFile)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0])
    }
  }

  const validateAndSetFile = (f: File) => {
    if (!f.name.endsWith(".zip")) {
      toast.error("Invalid file format. Only .zip files are allowed.")
      return
    }
    setFile(f)
    setProgress(0)
    setUploadDone(false)
    setError(null)
  }

  const handleUpload = () => {
    if (!file || !id) return

    const formData = new FormData()
    formData.append("file", file)

    const xhr = new XMLHttpRequest()
    xhrRef.current = xhr

    setIsUploading(true)
    setProgress(0)
    setError(null)

    // Real upload progress
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        setProgress(Math.round((e.loaded / e.total) * 100))
      }
    }

    xhr.onload = () => {
      setIsUploading(false)
      if (xhr.status >= 200 && xhr.status < 300) {
        setProgress(100)
        setUploadDone(true)
        toast.success("Archive uploaded successfully")
        setTimeout(() => setLocation(`/projects/${id}`), 1200)
      } else {
        let msg = "Upload failed"
        try {
          const body = JSON.parse(xhr.responseText) as {
            message?: string
            error?: string | { code?: string; message?: string }
          }
          const errField = body.error
          const errMsg = typeof errField === "string" ? errField : errField?.message
          msg = body.message ?? errMsg ?? msg
        } catch {
          // ignore parse error
        }
        setError(msg)
        toast.error(msg)
      }
    }

    xhr.onerror = () => {
      setIsUploading(false)
      const msg = "Network error — could not reach the server"
      setError(msg)
      toast.error(msg)
    }

    xhr.ontimeout = () => {
      setIsUploading(false)
      const msg = "Upload timed out — try a smaller file or check your connection"
      setError(msg)
      toast.error(msg)
    }

    xhr.timeout = 120_000 // 2-minute timeout
    xhr.open("POST", uploadUrl(id))
    xhr.send(formData)
  }

  const handleCancel = () => {
    xhrRef.current?.abort()
    setIsUploading(false)
    setProgress(0)
    toast.info("Upload cancelled")
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 mt-8">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild className="rounded-full">
          <Link href={`/projects/${id}`}>
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Upload Payload</h1>
          <p className="text-muted-foreground text-sm">Transfer a ZIP archive to the project sector.</p>
        </div>
      </div>

      <Card className="border-dashed border-2 border-border/50 bg-card/30 hover:bg-card/50 transition-colors">
        <CardContent className="p-12">
          {!file ? (
            <div
              className="flex flex-col items-center justify-center text-center space-y-4 cursor-pointer"
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <UploadCloud className="w-8 h-8 text-primary" />
              </div>
              <div>
                <p className="text-lg font-medium">Click or drag ZIP file here</p>
                <p className="text-sm text-muted-foreground">Maximum payload size: 300MB</p>
              </div>
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept=".zip"
                onChange={handleFileChange}
              />
            </div>
          ) : (
            <div className="space-y-6">
              {/* File info row */}
              <div className="flex items-center p-4 border rounded-lg bg-background">
                <FileArchive className="w-8 h-8 text-primary mr-4 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{file.name}</p>
                  <p className="text-xs text-muted-foreground font-mono">
                    {(file.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
                {!isUploading && !uploadDone && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => { setFile(null); setError(null) }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>

              {/* Error banner */}
              {error && (
                <div className="flex items-center gap-2 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded p-3 font-mono">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}

              {/* State: uploading */}
              {isUploading && (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-primary">UPLOADING...</span>
                    <span>{progress}%</span>
                  </div>
                  <Progress value={progress} />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancel}
                    className="w-full text-xs mt-1"
                  >
                    Cancel
                  </Button>
                </div>
              )}

              {/* State: done */}
              {!isUploading && uploadDone && (
                <div className="flex items-center justify-center gap-2 text-emerald-500 font-mono text-sm py-2 bg-emerald-500/10 rounded">
                  <CheckCircle className="w-4 h-4" />
                  UPLOAD COMPLETE — redirecting…
                </div>
              )}

              {/* State: ready to upload (or retry after error) */}
              {!isUploading && !uploadDone && (
                <Button className="w-full font-mono tracking-widest" onClick={handleUpload}>
                  {error ? "RETRY TRANSFER" : "INITIATE TRANSFER"}
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
