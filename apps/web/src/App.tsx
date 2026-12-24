import { QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthForm } from './features/auth/AuthForm'
import { RequireAuth } from './features/auth/RequireAuth'
import { useSession } from './features/auth/useSession'
import { TransactionsScreen } from './features/transactions/TransactionsScreen'
import { createQueryClient } from './lib/queryClient'

function Home() {
  const { signOut } = useSession()
  return (
    <main className="mx-auto max-w-md p-4">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Snapkas</h1>
        <button type="button" className="underline" onClick={() => void signOut()}>
          Log out
        </button>
      </header>
      <TransactionsScreen />
    </main>
  )
}

function App() {
  const [queryClient] = useState(createQueryClient)
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<AuthForm mode="login" />} />
          <Route path="/signup" element={<AuthForm mode="signup" />} />
          <Route element={<RequireAuth />}>
            <Route path="/me" element={<Home />} />
          </Route>
          <Route path="*" element={<Navigate to="/me" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
