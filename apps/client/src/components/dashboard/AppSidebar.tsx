import { useState } from "react"
import { Link, useLocation } from "react-router-dom"
import {
  Home,
  Search,
  FolderKanban,
  PanelLeftClose,
  PanelLeft,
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
  useSidebar,
} from "@/components/ui/sidebar"
import { SearchChatsDialog } from "@/components/dashboard/SearchChatsDialog"
import { recentChats } from "@/data/chats"

export function AppSidebar() {
  const location = useLocation()
  const { state, toggleSidebar } = useSidebar()
  const [searchOpen, setSearchOpen] = useState(false)
  const isCollapsed = state === "collapsed"

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                render={<Link to="/dashboard" />}
                tooltip="Brick"
              >
                <div className="flex size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
                  <span className="font-heading text-sm font-semibold">B</span>
                </div>
                <span className="font-heading text-base font-semibold">Brick</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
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
                    <span className="font-semibold text-gray-800 font-body text-[14px] tracking-[-0.1px]">Home</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="Search"
                    onClick={() => setSearchOpen(true)}
                  >
                    <Search />
                    <span className="font-semibold text-gray-800 font-body text-[14px] tracking-[-0.1px]">Search</span>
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
                    <span className="font-semibold text-gray-800 font-body text-[14px] tracking-[-0.1px]">All projects</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel>Recent</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {recentChats.map((chat) => (
                  <SidebarMenuItem key={chat.id}>
                    <SidebarMenuButton
                      render={<Link to={`/dashboard/${chat.id}`} />}
                      isActive={location.pathname === `/dashboard/${chat.id}`}
                      tooltip={chat.title}
                    >
                    
                      <span className="font-semibold text-gray-800 font-body text-[14px] tracking-[-0.1px]">{chat.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={toggleSidebar}
                tooltip={isCollapsed ? "Expand sidebar" : "Minimize sidebar"}
              >
                {isCollapsed ? <PanelLeft /> : <PanelLeftClose />}
                <span>{isCollapsed ? "Expand" : "Minimize"}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <SearchChatsDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  )
}
