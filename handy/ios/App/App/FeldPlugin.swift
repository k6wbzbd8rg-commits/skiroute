import Capacitor
import Foundation
import WidgetKit

/// Verbindet feld.js mit dem Feld auf dem Startbildschirm.
@objc(FeldPlugin)
class FeldPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "FeldPlugin"
    let jsName = "Feld"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "add", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "opened", returnType: CAPPluginReturnPromise)
    ]

    /// Ziel, wenn die App über einen Knopf im Feld gestartet wurde
    private static var offen: String?
    private static weak var aktiv: FeldPlugin?

    override func load() { Self.aktiv = self }

    /// true: Die Adresse kam aus dem Feld
    static func oeffnen(_ url: URL) -> Bool {
        guard url.scheme == "skiroute-feld", let ziel = url.host else { return false }
        if let p = aktiv, p.hasListeners("open") { p.notifyListeners("open", data: ["open": ziel]) } else { offen = ziel }
        return true
    }

    @objc func update(_ call: CAPPluginCall) {
        let id = "group." + (Bundle.main.bundleIdentifier ?? "")
        guard let d = UserDefaults(suiteName: id) else { return call.reject("App-Gruppe fehlt: \(id)") }
        d.set(call.getString("json") ?? "{}", forKey: "stand")
        WidgetCenter.shared.reloadTimelines(ofKind: "Feld")
        call.resolve()
    }

    /// Auf dem iPhone fügt man das Feld selbst hinzu, Apps dürfen das nicht.
    @objc func add(_ call: CAPPluginCall) { call.resolve(["ok": false]) }

    @objc func opened(_ call: CAPPluginCall) {
        call.resolve(Self.offen.map { ["open": $0] } ?? [:])
        Self.offen = nil
    }
}

class FeldBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() { bridge?.registerPluginInstance(FeldPlugin()) }
}
