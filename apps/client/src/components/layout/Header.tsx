import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"

export function Header() {
  return (
    <header className="fixed top-0 z-50 w-full  ">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link to="/" className="font-heading text-[21px] font-semibold tracking-tight">
          Brick
        </Link>

        <nav className="flex items-center gap-2">
          <Link to="/signin">
            <Button variant="ghost" size="sm" className='font-heading text-[15px]'>
              Sign in
            </Button>
          </Link>
          <Link to="/signup">
            <Button size="sm" className='font-heading text-[15px]'>Sign up</Button>
          </Link>
        </nav>
      </div>
    </header>
  )
}

