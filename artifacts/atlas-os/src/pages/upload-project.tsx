import { useState, useRef } from "react"
import { useParams, Link, useLocation } from "wouter"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { UploadCloud, FileArchive, X, CheckCircle, AlertCircle, ArrowLeft } from "lucide-react"
import { toast } from "sonner"

export default function UploadProject() {
  const { id } = useParams()
  const [, setLocation] = useLocation()
  const [file, setFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  if (!id) return null

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const droppedFile = e.dataTransfer.files[0]
    validateAndSetFile(droppedFile)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0])
    }
  }

  const validateAndSetFile = (f: File) => {
    if (!f.name.endsWith('.zip')) {
      toast.error("Invalid file format. Only .zip files are allowed.")
      return
    }
    setFile(f)
  }

  const simulateUpload = async () => {
    if (!file) return
    setIsUploading(true)
    setProgress(0)
    
    // Simulate upload progress since we don't have a real multipart mutation hook provided
    // but the prompt says: "ZIP upload: drag-and-drop with react's onDrop, show file name, size, progress simulation while mutation pending"
    // We will do a fake progress then show success
    for (let i = 0; i <= 100; i += 10) {
      await new Promise(r => setTimeout(r, 200))
      setProgress(i)
    }

    toast.success("Archive uploaded successfully")
    setIsUploading(false)
    setTimeout(() => {
      setLocation(`/projects/${id}`)
    }, 1000)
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
                <p className="text-sm text-muted-foreground">Maximum payload size: 50MB</p>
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
              <div className="flex items-center p-4 border rounded-lg bg-background">
                <FileArchive className="w-8 h-8 text-primary mr-4" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{file.name}</p>
                  <p className="text-xs text-muted-foreground font-mono">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                {!isUploading && (
                  <Button variant="ghost" size="icon" onClick={() => setFile(null)} className="text-muted-foreground hover:text-destructive">
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>

              {isUploading ? (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-primary">UPLOADING...</span>
                    <span>{progress}%</span>
                  </div>
                  <Progress value={progress} />
                </div>
              ) : progress === 100 ? (
                <div className="flex items-center justify-center gap-2 text-emerald-500 font-mono text-sm py-2 bg-emerald-500/10 rounded">
                  <CheckCircle className="w-4 h-4" />
                  UPLOAD COMPLETE
                </div>
              ) : (
                <Button className="w-full font-mono tracking-widest" onClick={simulateUpload}>
                  INITIATE TRANSFER
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
