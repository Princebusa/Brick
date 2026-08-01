import { useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import {
  Home,
  Search,
  FolderKanban,
  PanelLeftClose,
  PanelLeft,
  LogOut,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar"
import { SearchChatsDialog } from "@/components/dashboard/SearchChatsDialog"
import { useAuth } from "@/auth/AuthContext"
import { Button } from "@/components/ui/button"
import { useProjects } from "@/projects/ProjectsContext"
import { getProjectTitle } from "@/lib/projects"

export function AppSidebar() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { projects, loading: projectsLoading } = useProjects()
  const { state, toggleSidebar } = useSidebar()
  const [searchOpen, setSearchOpen] = useState(false)
  const isCollapsed = state === "collapsed"
  const initial = (user?.name || user?.email || "?").charAt(0).toUpperCase()
  const recentProjects = projects.slice(0, 8)

  async function handleLogout() {
    await logout()
    navigate("/signin")
  }

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          {isCollapsed ? (
            <div className="group/logo relative flex items-center justify-center py-1">
              <Link
                to="/dashboard"
                className="flex size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground transition-opacity group-hover/logo:opacity-0"
                aria-label="Brick"
              >
                <span className="font-heading text-sm font-semibold">B</span>
              </Link>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={toggleSidebar}
                className="cursor-pointer absolute inset-0 m-auto size-8 opacity-0 transition-opacity group-hover/logo:opacity-100"
                aria-label="Expand sidebar"
              >
                <PanelLeft className="size-4 "/>
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 px-1 py-1">
              <Link
                to="/dashboard"
                className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 hover:bg-sidebar-accent"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
                  <span className="font-heading text-sm font-semibold">B</span>
                </div>
                <span className="font-heading truncate text-base font-semibold">
                  Brick
                </span>
              </Link>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={toggleSidebar}
                className="cursor-pointer"
                aria-label="Minimize sidebar"
              >
                <PanelLeftClose className="size-4 text-gray-700" />
              </Button>
            </div>
          )}
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    render={<Link to="/dashboard" />}
                    isActive={location.pathname === "/dashboard"}
                    tooltip="Home"
                  >
                    <Home />
                    <span className="font-body text-[14px] font-semibold tracking-[-0.1px] text-gray-800">
                      Home
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="Search"
                    onClick={() => setSearchOpen(true)}
                  >
                    <Search />
                    <span className="font-body text-[14px] font-semibold tracking-[-0.1px] text-gray-800">
                      Search
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>Projects</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    render={<Link to="/dashboard/projects" />}
                    isActive={location.pathname === "/dashboard/projects"}
                    tooltip="All projects"
                  >
                    <FolderKanban />
                    <span className="font-body text-[14px] font-semibold tracking-[-0.1px] text-gray-800">
                      All projects
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel>Recent</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {projectsLoading ? (
                  <SidebarMenuItem>
                    <span className="px-2 py-1.5 text-xs text-muted-foreground">
                      Loading...
                    </span>
                  </SidebarMenuItem>
                ) : recentProjects.length === 0 ? (
                  <SidebarMenuItem>
                    <span className="px-2 py-1.5 text-xs text-muted-foreground">
                      No projects yet
                    </span>
                  </SidebarMenuItem>
                ) : (
                  recentProjects.map((project) => {
                    const title = getProjectTitle(project)

                    return (
                      <SidebarMenuItem key={project.id}>
                        <SidebarMenuButton
                          render={<Link to={`/dashboard/${project.id}`} />}
                          isActive={
                            location.pathname === `/dashboard/${project.id}`
                          }
                          tooltip={title}
                        >
                          <span className="font-body text-[14px] font-semibold tracking-[-0.1px] text-gray-800">
                            {title}
                          </span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarSeparator className="mx-0" />

          {isCollapsed ? (
            <div className="flex flex-col items-center gap-1">
              <div
                className="flex size-8 items-center justify-center rounded-full bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground"
                title={user?.email}
              >
                {initial}
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={handleLogout}
                aria-label="Log out"
                className="cursor-pointer text-sidebar-foreground/70 hover:text-sidebar-foreground"
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground">
                {initial}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-sidebar-foreground">
                  {user?.name || "Account"}
                </p>
                <p className="truncate text-[11px] text-sidebar-foreground/60">
                  {user?.email}
                </p>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={handleLogout}
                aria-label="Log out"
                className="cursor-pointer shrink-0 text-sidebar-foreground/70 hover:text-sidebar-foreground"
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          )}
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <SearchChatsDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  )
}
