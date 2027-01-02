import { Cards } from './Cards'
import { Daily } from './Daily'
import { Settings } from './Settings'
import { Stats } from './Stats'
import { Stamps } from './Stamps'
import { StudentPage } from './StudentPage'
import { Students } from './Students'

export default function Admin({ route }: { route: string }) {
  const [, section, id, sub] = route.split('/')
  return (
    <main className="admin with-tabs">
      {section === 'stamps' ? <Stamps key={id} studentId={id} />
        : section === 'stats' ? <Stats />
        : section === 'settings' ? <Settings />
        : id === 'daily' ? <Daily />
        : id === 'cards' ? <Cards key={sub} studentId={sub} />
        : id ? <StudentPage key={id} id={id} />
        : <Students />}
    </main>
  )
}
