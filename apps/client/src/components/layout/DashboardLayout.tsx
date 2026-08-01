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
          <SidebarInset>
            <div className="flex flex-1 flex-col">
              <Outlet />
            </div>
          </SidebarInset>
        </ProjectsProvider>
      </SidebarProvider>
    </TooltipProvider>
  )
}
