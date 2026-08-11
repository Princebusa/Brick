import { Outlet } from "react-router-dom"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AppSidebar } from "@/components/dashboard/AppSidebar"
import { ProjectsProvider } from "@/projects/ProjectsContext"

export function DashboardLayout() {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <ProjectsProvider>
          <AppSidebar />
          <SidebarInset className="min-h-svh overflow-hidden md:min-h-svh">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <Outlet />
            </div>
          </SidebarInset>
        </ProjectsProvider>
      </SidebarProvider>
    </TooltipProvider>
  )
}
