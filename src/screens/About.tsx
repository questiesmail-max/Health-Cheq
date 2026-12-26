import { ExternalLink, Header } from '../components.tsx'

export function About({ onBack }: { onBack: () => void }) {
  return (
    <main>
      <Header title="About & privacy" onBack={onBack} />
      <section className="card">
        <p>Names, readings and notes are encrypted on this phone. The passphrase is never stored, and nobody can recover it.</p>
        <p>There is no Health Cheq server, no account and no tracking.</p>
        <p>The blockchain gets a fingerprint and a record count. Nearby phones get a signed fingerprint. Neither gets patient data.</p>
        <p>The app sends patient data to nobody. It leaves only in a file you export for a clinic, and you choose where that goes.</p>
        <p>Add patients only if they agree. To erase every record on this phone, use Forget all data under Forgot passphrase? on the unlock screen.</p>
      </section>
      <p className="meta">© 2026 Thanaphat Chatsungnoen · open source, AGPL-3.0</p>
      <ExternalLink url="https://github.com/questiesmail-max/Health-Cheq" label="Source code on GitHub" />
    </main>
  )
}
