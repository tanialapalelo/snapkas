import { QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthForm } from './features/auth/AuthForm'
import { RequireAuth } from './features/auth/RequireAuth'
import { DashboardScreen } from './features/dashboard/DashboardScreen'
import { LandingPage } from './features/landing/LandingPage'
import { TransactionsScreen } from './features/transactions/TransactionsScreen'
import { createQueryClient } from './lib/queryClient'
import { AppLayout } from './ui/AppLayout'

function App() {
  const [queryClient] = useState(createQueryClient)
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<AuthForm mode="login" />} />
          <Route path="/signup" element={<AuthForm mode="signup" />} />
          <Route element={<RequireAuth />}>
            <Route element={<AppLayout />}>
              <Route path="/me" element={<DashboardScreen />} />
              <Route path="/me/transactions" element={<TransactionsScreen />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
