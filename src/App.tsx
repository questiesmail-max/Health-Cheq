import { useOnline } from './useOnline.ts'

export default function App() {
  const online = useOnline()

  return (
    <main>
      <h1>Health Cheq</h1>
      <p role="status" className={online ? 'status online' : 'status offline'}>
        {online ? 'Online' : 'Offline'}
      </p>
    </main>
  )
}
