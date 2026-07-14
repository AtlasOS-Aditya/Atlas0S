import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useGetSystemSettings, useUpdateSystemSettings, getGetSystemSettingsQueryKey } from "@workspace/api-client-react"
import { useQueryClient } from "@tanstack/react-query"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { Skeleton } from "@/components/ui/skeleton"

// Since shadcn form components aren't fully scaffolding yet, we'll build a standard form that looks correct
const settingsSchema = z.object({
  platformName: z.string().min(1, "Required"),
  maxUploadSizeBytes: z.coerce.number().min(1024),
  storageQuotaBytes: z.coerce.number().min(1024),
  maintenanceMode: z.boolean(),
  allowedFileExtensions: z.string() // We'll parse this to string[]
})

type SettingsFormValues = z.infer<typeof settingsSchema>

export default function Settings() {
  const queryClient = useQueryClient()
  const { data: settings, isLoading } = useGetSystemSettings()
  const updateMutation = useUpdateSystemSettings()

  const { register, handleSubmit, formState: { errors, isDirty }, reset } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      platformName: "",
      maxUploadSizeBytes: 0,
      storageQuotaBytes: 0,
      maintenanceMode: false,
      allowedFileExtensions: ""
    }
  })

  useEffect(() => {
    if (settings) {
      reset({
        platformName: settings.platformName,
        maxUploadSizeBytes: settings.maxUploadSizeBytes,
        storageQuotaBytes: settings.storageQuotaBytes,
        maintenanceMode: settings.maintenanceMode,
        allowedFileExtensions: settings.allowedFileExtensions.join(", ")
      })
    }
  }, [settings, reset])

  const onSubmit = (data: SettingsFormValues) => {
    updateMutation.mutate({
      data: {
        platformName: data.platformName,
        maxUploadSizeBytes: data.maxUploadSizeBytes,
        storageQuotaBytes: data.storageQuotaBytes,
        maintenanceMode: data.maintenanceMode,
        allowedFileExtensions: data.allowedFileExtensions.split(",").map(s => s.trim()).filter(Boolean)
      }
    }, {
      onSuccess: () => {
        toast.success("System parameters updated")
        queryClient.invalidateQueries({ queryKey: getGetSystemSettingsQueryKey() })
      },
      onError: () => {
        toast.error("Failed to update system parameters")
      }
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-3xl">
        <Skeleton className="h-8 w-48 mb-6" />
        <Card><CardContent className="p-6"><Skeleton className="h-64 w-full" /></CardContent></Card>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">System Configuration</h1>
        <p className="text-muted-foreground text-sm mt-1">Core parameters for Atlas OS instance.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Global Identity</CardTitle>
            <CardDescription>Identity and operational state of the cluster.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="platformName">Platform Name</Label>
              <Input id="platformName" {...register("platformName")} />
              {errors.platformName && <span className="text-xs text-destructive">{errors.platformName.message}</span>}
            </div>
            
            <div className="flex items-center space-x-2 pt-2">
              <input 
                type="checkbox" 
                id="maintenanceMode" 
                {...register("maintenanceMode")} 
                className="rounded border-input bg-background w-4 h-4 accent-primary"
              />
              <Label htmlFor="maintenanceMode" className="cursor-pointer text-destructive">Engage Maintenance Mode</Label>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Resource Limits</CardTitle>
            <CardDescription>Configure ingestion and storage constraints.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="maxUploadSizeBytes">Max Upload Size (Bytes)</Label>
                <Input id="maxUploadSizeBytes" type="number" {...register("maxUploadSizeBytes")} className="font-mono text-sm" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="storageQuotaBytes">Storage Quota (Bytes)</Label>
                <Input id="storageQuotaBytes" type="number" {...register("storageQuotaBytes")} className="font-mono text-sm" />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="allowedFileExtensions">Allowed Extensions (comma separated)</Label>
              <Input id="allowedFileExtensions" {...register("allowedFileExtensions")} placeholder=".js, .ts, .json" className="font-mono text-sm" />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={!isDirty || updateMutation.isPending}>
            {updateMutation.isPending ? "Applying..." : "Apply Configuration"}
          </Button>
        </div>
      </form>
    </div>
  )
}
