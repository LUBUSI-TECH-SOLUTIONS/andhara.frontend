import { useEffect, useRef } from "react"
import { Outlet } from "react-router-dom"
import AppSidebar from "@/components/appSidebar"
import SiteHeader from "@/components/siteHeader"
import { CustomerDialog } from "@/features/customer/components/customerDialog"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { queryClient } from "@/app/queryClient"
import { useAuthStore } from "@/app/stores/authStore"
import { useCustomerStore } from "@/app/stores/customers/customerStore"
import { customerManagementStore } from "@/app/stores/customerManagementStore"

const MainLayout = () => {
  const { setLastActive } = useAuthStore()
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)
  const isWaitingRef = useRef(false)

  // Sin sesión, los diálogos se cierran y los datos se borran: no deben reaparecer al volver a entrar
  useEffect(() => {
    return () => {
      const { closeNewDialog, closeEditDialog } = useCustomerStore.getState()
      closeNewDialog()
      closeEditDialog()
      // Cierra el seguimiento y olvida el cliente que se estaba viendo
      customerManagementStore.getState().setIsCloseManagement()
      queryClient.clear()
    }
  }, [])

  useEffect(() => {
    const handleUserActivity = () => {
      if (!isWaitingRef.current) {
        setLastActive()
        isWaitingRef.current = true
        timeoutRef.current = setTimeout(() => {
          isWaitingRef.current = false
        }, 1000)
      }
    }

    const events = [
      "mousemove",
      "mousedown",
      "keydown",
      "touchstart",
      "scroll",
      "contextmenu",
    ]

    events.forEach(event =>
      window.addEventListener(event, handleUserActivity)
    )

    return () => {
      events.forEach(event =>
        window.removeEventListener(event, handleUserActivity)
      )
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [setLastActive])
  
  return (
    <SidebarProvider>
      <AppSidebar variant="sidebar" />
      <SidebarInset>
        <SiteHeader />
        <section
          className="p-5">
          <Outlet />
        </section>
        <CustomerDialog />
      </SidebarInset>
    </SidebarProvider>
  )
}

export default MainLayout