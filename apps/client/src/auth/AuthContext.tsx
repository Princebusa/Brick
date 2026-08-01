import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"
import { apiFetch } from "@/lib/api"

export type User = {
  id: string
  email: string
  name: string | null
}

type AuthContextValue = {
  user: User | null
  loading: boolean
  signup: (input: {
    email: string
    password: string
    name?: string
  }) => Promise<void>
  signin: (input: { email: string; password: string }) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  async function refreshUser() {
    try {
      const data = await apiFetch<{ user: User }>("/auth/me")
      setUser(data.user)
    } catch {
      setUser(null)
    }
  }

  useEffect(() => {
    async function loadUser() {
      try {
        await refreshUser()
      } finally {
        setLoading(false)
      }
    }

    loadUser()
  }, [])

  async function signup(input: {
    email: string
    password: string
    name?: string
  }) {
    const data = await apiFetch<{ user: User }>("/auth/signup", {
      method: "POST",
      body: JSON.stringify(input),
    })
    setUser(data.user)
  }

  async function signin(input: { email: string; password: string }) {
    const data = await apiFetch<{ user: User }>("/auth/signin", {
      method: "POST",
      body: JSON.stringify(input),
    })
    setUser(data.user)
  }

  async function logout() {
    await apiFetch<{ ok: boolean }>("/auth/logout", {
      method: "POST",
    })
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signup,
        signin,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider")
  }

  return context
}
