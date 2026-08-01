import { Link } from "react-router-dom"

export function Footer() {
  return (
    <footer className=" fixed w-full bottom-0">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[16px] text-base font-heading font-semibold tracking-tight">
          © {new Date().getFullYear()} Brick
        </p>

        <div className="flex gap-4 text-sm text-base">
          <Link to="/" className="hover:text-foreground">
            Home
          </Link>
          <Link to="/signin" className="hover:text-foreground">
            Sign in
          </Link>
          <Link to="/signup" className="hover:text-foreground">
            Sign up
          </Link>
        </div>
      </div>
    </footer>
  )
}
