import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { TransactionsScreen } from './features/transactions/TransactionsScreen'

function App() {
  const [queryClient] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={queryClient}>
      <main className="mx-auto max-w-md p-4">
        <h1 className="mb-4 text-2xl font-semibold">Snapkas</h1>
        <TransactionsScreen />
      </main>
    </QueryClientProvider>
  )
}

export default App
