import SwiftUI
import WidgetKit

struct FeldEintrag: TimelineEntry { let date: Date, s: FeldStand }

struct FeldQuelle: TimelineProvider {
    private var stand: FeldStand { .lesen(FeldStand.speicher?.string(forKey: "stand")) }

    func placeholder(in context: Context) -> FeldEintrag { FeldEintrag(date: Date(), s: .muster) }

    func getSnapshot(in context: Context, completion: @escaping (FeldEintrag) -> Void) {
        let s = stand
        completion(FeldEintrag(date: Date(), s: context.isPreview && !s.on ? .muster : s))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<FeldEintrag>) -> Void) {
        Task {
            let now = Date(), s = stand
            // Während der Aufnahme zählt nur, was die App schickt
            let neu = s.art(now) == .unterwegs ? s : await s.nachgeholt(now)
            completion(Timeline(entries: ([now] + neu.wechsel(now)).map { FeldEintrag(date: $0, s: neu) }, policy: .after(now.addingTimeInterval(30 * 60))))
        }
    }
}

extension FeldStand {
    /// Beispiel für die Auswahl der Widgets, solange das Feld noch nicht eingeschaltet ist
    static var muster: FeldStand {
        let t = Date().timeIntervalSince1970 * 1000
        var x = Texte()
        x.open = "von {b} Pisten offen"; x.lifts = "Lifte"; x.snow = "Neuschnee"; x.plan = "Route für heute planen"; x.at = "Stand {t}"
        return FeldStand(on: true, mode: "area", tx: x, area: Gebiet(id: "", name: "Dein Skigebiet", runs: [84, 96], lifts: [58, 60], snow: 12, at: t, chk: t))
    }
}

struct FeldRahmen: View {
    let e: FeldEintrag
    @Environment(\.widgetFamily) private var groesse
    @Environment(\.colorScheme) private var schema

    var body: some View {
        let grund = FeldFarben(nacht: FeldAnsicht.nacht(e.s, schema), tour: e.s.app == "tour").grund
        let v = FeldAnsicht(s: e.s, jetzt: e.date, breit: groesse != .systemSmall, name: Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "")
        if #available(iOS 17, *) { v.containerBackground(grund, for: .widget) } else { v.background(grund) }
    }
}

@main
struct FeldWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Feld", provider: FeldQuelle()) { FeldRahmen(e: $0) }
            .configurationDisplayName(Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "")
            .description("Offene Pisten, unterwegs die nächste Piste und deine Strecke")
            .supportedFamilies([.systemMedium, .systemSmall])
            .contentMarginsDisabled()
    }
}
