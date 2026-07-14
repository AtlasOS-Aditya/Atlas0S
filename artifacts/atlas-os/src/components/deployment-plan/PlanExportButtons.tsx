import { Button } from "@/components/ui/button";
import { FileJson, FileText, Printer, Download } from "lucide-react";
import { useExportPlan } from "@/hooks/use-deployment-plan";
import { toast } from "sonner";

interface Props {
  planId: string;
  projectId: string;
}

export function PlanExportButtons({ planId, projectId }: Props) {
  const exportMutation = useExportPlan();

  const handleExport = (format: "json" | "markdown") => {
    exportMutation.mutate(
      { planId, projectId, format },
      {
        onSuccess: () => {
          toast.success(`Plan exported as ${format === "json" ? "JSON" : "Markdown"}`);
        },
        onError: () => {
          toast.error("Export failed. Please try again.");
        },
      }
    );
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-muted-foreground mr-1 flex items-center gap-1">
        <Download className="w-3.5 h-3.5" /> Export as:
      </span>
      <Button
        variant="outline"
        size="sm"
        className="h-7 text-xs gap-1.5"
        onClick={() => handleExport("markdown")}
        disabled={exportMutation.isPending}
      >
        <FileText className="w-3.5 h-3.5" />
        Markdown
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="h-7 text-xs gap-1.5"
        onClick={() => handleExport("json")}
        disabled={exportMutation.isPending}
      >
        <FileJson className="w-3.5 h-3.5" />
        JSON
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="h-7 text-xs gap-1.5"
        onClick={handlePrint}
      >
        <Printer className="w-3.5 h-3.5" />
        PDF
      </Button>
    </div>
  );
}
