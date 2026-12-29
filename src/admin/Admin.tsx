import { Cards } from './Cards'
import { Settings } from './Settings'
import { Stamps } from './Stamps'
import { ImportStudents } from './ImportStudents'
import { StudentPage } from './StudentPage'
import { Students } from './Students'

export default function Admin({ route }: { route: string }) {
  const [, section, id, sub] = route.split('/')
  return (
    <main className="admin with-tabs">
      {section === 'stamps' ? <Stamps key={id} studentId={id} />
        : section === 'settings' ? <Settings />
        : id === 'import' ? <ImportStudents />
        : id === 'cards' ? <Cards key={sub} studentId={sub} />
        : id ? <StudentPage key={id} id={id} />
        : <Students />}
    </main>
  )
}
