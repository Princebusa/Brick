import { Link, useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/auth/AuthContext"

export function Header() {
  const { user, logout, loading } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate("/")
  }

  return (
    <header className="fixed top-0 z-50 w-full">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link
          to="/"
          className="font-heading text-[21px] font-semibold tracking-tight"
        >
          Brick
        </Link>

        <nav className="flex items-center gap-2">
          {loading ? null : user ? (
            <>
              <Link to="/dashboard">
                <Button
                  variant="ghost"
                  size="sm"
                  className="font-heading text-[15px]"
                >
                  Dashboard
                </Button>
              </Link>
              <Button
                size="sm"
                className="font-heading text-[15px]"
                onClick={handleLogout}
              >
                Log out
              </Button>
            </>
          ) : (
            <>
              <Link to="/signin">
                <Button
                  variant="ghost"
                  size="sm"
                  className="font-heading text-[15px]"
                >
                  Sign in
                </Button>
              </Link>
              <Link to="/signup">
                <Button size="sm" className="font-heading text-[15px]">
                  Sign up
                </Button>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
