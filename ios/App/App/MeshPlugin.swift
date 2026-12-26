import Capacitor
import MultipeerConnectivity

// Moves short texts between nearby phones and knows nothing about what they mean:
// src/lib/mesh.ts checks every message.
// shortcut: Multipeer is deprecated since iOS 27 and allows 8 phones; move to Network framework (Apple TN3213) for real use.
@objc(MeshPlugin)
class MeshPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MeshPlugin"
    let jsName = "Mesh"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise)
    ]

    private let service = "hc-mesh"
    private let maxBytes = 2048
    private var session: MCSession?
    private var advertiser: MCNearbyServiceAdvertiser?
    private var browser: MCNearbyServiceBrowser?
    private var found: Set<MCPeerID> = []
    private var timer: Timer?

    @objc func start(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), !name.isEmpty, name.utf8.count <= 63 else {
            return call.reject("A name of 1 to 63 bytes is needed")
        }
        // Everything below runs on the main queue: Multipeer calls back on its own queues.
        DispatchQueue.main.async {
            self.close()
            let me = MCPeerID(displayName: name)
            let session = MCSession(peer: me, securityIdentity: nil, encryptionPreference: .required)
            let advertiser = MCNearbyServiceAdvertiser(peer: me, discoveryInfo: nil, serviceType: self.service)
            let browser = MCNearbyServiceBrowser(peer: me, serviceType: self.service)
            session.delegate = self
            advertiser.delegate = self
            browser.delegate = self
            advertiser.startAdvertisingPeer()
            browser.startBrowsingForPeers()
            (self.session, self.advertiser, self.browser) = (session, advertiser, browser)
            // A lost or refused connection is tried again while the other phone is still in range.
            self.timer = Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { _ in
                self.found.forEach { self.invite($0) }
            }
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.close()
            call.resolve()
        }
    }

    @objc func send(_ call: CAPPluginCall) {
        guard let data = call.getString("text")?.data(using: .utf8), data.count <= maxBytes else {
            return call.reject("The text is missing or too long")
        }
        DispatchQueue.main.async {
            guard let session = self.session, !session.connectedPeers.isEmpty else { return call.resolve() }
            do {
                try session.send(data, toPeers: session.connectedPeers, with: .reliable)
                call.resolve()
            } catch {
                call.reject(error.localizedDescription, nil, error)
            }
        }
    }

    private func close() {
        timer?.invalidate()
        advertiser?.stopAdvertisingPeer()
        browser?.stopBrowsingForPeers()
        session?.delegate = nil
        session?.disconnect()
        (session, advertiser, browser, timer) = (nil, nil, nil, nil)
        found = []
        notifyListeners("peers", data: ["peers": [String]()])
    }

    private func invite(_ peer: MCPeerID) {
        guard let session, let browser, !session.connectedPeers.contains(peer) else { return }
        // Both phones see each other; only the smaller name invites, so they never cross.
        guard session.myPeerID.displayName < peer.displayName else { return }
        browser.invitePeer(peer, to: session, withContext: nil, timeout: 8)
    }

    private func report(_ error: Error) {
        DispatchQueue.main.async { self.notifyListeners("problem", data: ["message": error.localizedDescription]) }
    }
}

extension MeshPlugin: MCNearbyServiceAdvertiserDelegate, MCNearbyServiceBrowserDelegate {
    func advertiser(
        _ advertiser: MCNearbyServiceAdvertiser, didReceiveInvitationFromPeer peerID: MCPeerID,
        withContext context: Data?, invitationHandler: @escaping (Bool, MCSession?) -> Void
    ) {
        DispatchQueue.main.async { invitationHandler(self.session != nil, self.session) }
    }

    func browser(_ browser: MCNearbyServiceBrowser, foundPeer peerID: MCPeerID, withDiscoveryInfo info: [String: String]?) {
        DispatchQueue.main.async {
            guard browser === self.browser else { return }
            self.found.insert(peerID)
            self.invite(peerID)
        }
    }

    func browser(_ browser: MCNearbyServiceBrowser, lostPeer peerID: MCPeerID) {
        DispatchQueue.main.async { self.found.remove(peerID) }
    }

    func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didNotStartAdvertisingPeer error: Error) { report(error) }
    func browser(_ browser: MCNearbyServiceBrowser, didNotStartBrowsingForPeers error: Error) { report(error) }
}

extension MeshPlugin: MCSessionDelegate {
    func session(_ session: MCSession, peer peerID: MCPeerID, didChange state: MCSessionState) {
        DispatchQueue.main.async {
            guard session === self.session else { return }
            self.notifyListeners("peers", data: ["peers": session.connectedPeers.map(\.displayName)])
        }
    }

    func session(_ session: MCSession, didReceive data: Data, fromPeer peerID: MCPeerID) {
        guard data.count <= maxBytes, let text = String(data: data, encoding: .utf8) else { return }
        DispatchQueue.main.async { self.notifyListeners("message", data: ["text": text]) }
    }

    // Required by the protocol. Files and streams are never accepted.
    func session(_ session: MCSession, didReceive stream: InputStream, withName name: String, fromPeer peerID: MCPeerID) {}
    func session(
        _ session: MCSession, didStartReceivingResourceWithName name: String, fromPeer peerID: MCPeerID, with progress: Progress
    ) { progress.cancel() }
    func session(
        _ session: MCSession, didFinishReceivingResourceWithName name: String, fromPeer peerID: MCPeerID,
        at localURL: URL?, withError error: Error?
    ) {}
}
