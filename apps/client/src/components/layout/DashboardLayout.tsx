import { useEffect, useState } from "react"
import { Outlet, useLocation } from "react-router-dom"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AppSidebar } from "@/components/dashboard/AppSidebar"
import { ProjectsProvider } from "@/projects/ProjectsContext"

function isProjectChatPath(pathname: string) {
  return /^\/dashboard\/(?!projects$)[^/]+$/.test(pathname)
}

export function DashboardLayout() {
  const location = useLocation()
  const chatPage = isProjectChatPath(location.pathname)
  const [sidebarOpen, setSidebarOpen] = useState(!chatPage)

  useEffect(() => {
    if (chatPage) {
      setSidebarOpen(false)
    }
  }, [chatPage])

  return (
    <TooltipProvider>
      <SidebarProvider
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        className="!h-svh max-h-svh min-h-0 overflow-hidden"
      >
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
