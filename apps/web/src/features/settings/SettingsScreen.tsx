import { useQuery } from '@tanstack/react-query'
import { listCategories } from '../../lib/api'
import { LoadFailed } from '../../ui/LoadFailed'
import { Header } from '../../ui/Screen'
import { ChangePassword } from '../auth/ChangePassword'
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
        <div className="part gap-9!">
          {categories.data ? (
            <>
              <CategoryList categories={categories.data} />
              <RepeatList categories={categories.data} />
            </>
          ) : categories.isError ? <LoadFailed onRetry={() => void categories.refetch()} /> : <p className="text-muted">Loading…</p>}
        </div>
        <div className="part gap-9!">
          <section className="part" aria-label="Your data">
            <h2>Your data</h2>
            <p>Every entry and every goal deposit in one table. Open it in Google Sheets with File, Import.</p>
            <a href="/api/export" download className="btn justify-self-start">
              Download everything
            </a>
          </section>
          <section className="part" id="share" aria-label="Share from your phone">
            <h2>Share from your phone</h2>
            <p>
              On Android, open Snapkas in Chrome and choose "Add to Home screen", then "Install". From then on Snapkas is in the share menu of your pictures and screenshots. You can share ten at once.
            </p>
            <p>An iPhone does not let a web app into its share menu. There, choose the picture on the Add page, or copy the screenshot and paste it.</p>
            <p className="text-label text-muted">A shared picture waits on your phone until it is read, and is then removed.</p>
          </section>
          <section className="part" aria-label="Account">
            <h2>Account</h2>
            <p className="truncate">{me.data?.email}</p>
            <ChangePassword email={me.data?.email ?? ''} />
            <button type="button" className="btn justify-self-start" onClick={() => void signOut()}>
              Log out
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}
