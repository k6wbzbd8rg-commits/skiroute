import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        FeldBridgeViewController() // mit dem Feld für den Startbildschirm
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
