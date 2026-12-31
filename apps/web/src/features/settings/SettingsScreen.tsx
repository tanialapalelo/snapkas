import { useQuery } from '@tanstack/react-query'
import { Download, LogOut } from 'lucide-react'
import { listCategories } from '../../lib/api'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { useSession } from '../auth/useSession'
import { CategoryList } from '../categories/CategoryList'
import { RepeatList } from '../repeats/RepeatList'

export function SettingsScreen() {
  const categories = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const { me, signOut } = useSession()
  return (
    <div className="screen">
      <Header title="Settings" />
      <div className="columns">
        <div className="grid min-w-0 content-start gap-3">
          {categories.data ? (
            <>
              <CategoryList categories={categories.data} />
              <RepeatList categories={categories.data} />
            </>
          ) : categories.isError ? <LoadFailed onRetry={() => void categories.refetch()} /> : <p className="text-muted">Loading…</p>}
        </div>
        <div className="grid min-w-0 content-start gap-3">
          <section className="card grid gap-3" aria-label="Your data">
            <div>
              <h2 className="font-medium">Your data</h2>
              <p className="text-[13px] text-[var(--text-secondary)]">Every entry and every goal deposit in one table. Open it in Google Sheets with File, Import.</p>
            </div>
            <a href="/api/export" download className="btn justify-self-start">
              <Download aria-hidden size={16} />
              Download everything
            </a>
          </section>
          <section className="card grid gap-2" id="share" aria-label="Share from your phone">
            <h2 className="font-medium">Share from your phone</h2>
            <p className="text-sm">
              On Android, open Snapkas in Chrome and choose "Add to Home screen", then "Install". From then on Snapkas is in the share menu of your pictures and screenshots. You can share ten at once.
            </p>
            <p className="text-sm">An iPhone does not let a web app into its share menu. There, choose the picture on the Add page, or copy the screenshot and paste it.</p>
            <p className="text-[13px] text-[var(--text-secondary)]">A shared picture waits on your phone until it is read, and is then removed.</p>
          </section>
          <section className="card flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0 truncate text-sm">{me.data?.email}</span>
            <button type="button" className="btn" onClick={() => void signOut()}>
              <LogOut aria-hidden size={16} />
              Log out
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}
