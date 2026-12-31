import { QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ActivityScreen } from './features/activity/ActivityScreen'
import { AddScreen } from './features/add/AddScreen'
import { AuthForm } from './features/auth/AuthForm'
import { RequireAuth } from './features/auth/RequireAuth'
import { GoalsScreen } from './features/goals/GoalsScreen'
import { HomeScreen } from './features/home/HomeScreen'
import { LandingPage } from './features/landing/LandingPage'
import { ReportScreen } from './features/report/ReportScreen'
import { CheckScreen } from './features/review/CheckScreen'
import { SettingsScreen } from './features/settings/SettingsScreen'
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
              <Route path="/me" element={<HomeScreen />} />
              <Route path="/me/add" element={<AddScreen />} />
              <Route path="/me/check" element={<CheckScreen />} />
              <Route path="/me/activity" element={<ActivityScreen />} />
              <Route path="/me/report" element={<ReportScreen />} />
              <Route path="/me/goals" element={<GoalsScreen />} />
              <Route path="/me/settings" element={<SettingsScreen />} />
            </Route>
          </Route>
          {/* Reached only when the share menu opens Snapkas before its service worker runs. */}
          <Route path="/share" element={<Navigate to="/me/add" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
