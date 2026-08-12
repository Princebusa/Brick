import { Outlet } from "react-router-dom"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AppSidebar } from "@/components/dashboard/AppSidebar"
import { ProjectsProvider } from "@/projects/ProjectsContext"

export function DashboardLayout() {
  return (
    <TooltipProvider>
      <SidebarProvider className="!h-svh max-h-svh min-h-0 overflow-hidden">
        <ProjectsProvider>
          <AppSidebar />
          <SidebarInset className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
              <Outlet />
            </div>
          </SidebarInset>
        </ProjectsProvider>
      </SidebarProvider>
    </TooltipProvider>
  )
}
