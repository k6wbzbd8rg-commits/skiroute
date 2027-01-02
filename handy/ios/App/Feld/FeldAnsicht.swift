import SwiftUI

extension Color {
    init(hex: UInt32) { self.init(.sRGB, red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255) }
    init(css: String?, sonst: UInt32) { self.init(hex: css.flatMap { $0.count == 7 ? UInt32($0.dropFirst(), radix: 16) : nil } ?? sonst) }
}

struct FeldFarben {
    let grund, flaeche, tinte, grau: Color
    init(nacht: Bool, tour: Bool) {
        grund = Color(hex: nacht ? (tour ? 0x0D2327 : 0x111A2E) : 0xFFFFFF)
        flaeche = Color(hex: nacht ? 0x1F2B49 : 0xEDF1F7)
        tinte = Color(hex: nacht ? 0xF1F5FB : 0x0F1A2E)
        grau = Color(hex: nacht ? 0xA3B1C9 : 0x52607A)
    }
}

/// Inhalt des Felds, klein und breit. Ohne WidgetKit, damit er sich als Bild prüfen lässt.
struct FeldAnsicht: View {
    let s: FeldStand, jetzt: Date, breit: Bool, name: String
    @Environment(\.colorScheme) private var schema

    private var tx: FeldStand.Texte { s.tx ?? .init() }
    private var tour: Bool { s.app == "tour" }
    private var f: FeldFarben { FeldFarben(nacht: Self.nacht(s, schema), tour: tour) }
    static func nacht(_ s: FeldStand, _ schema: ColorScheme) -> Bool { s.theme == "dark" || (s.theme != "light" && schema == .dark) }

    var body: some View {
        inhalt.padding(14).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).foregroundColor(f.tinte).lineLimit(1)
    }

    @ViewBuilder private var inhalt: some View {
        switch s.art(jetzt) {
        case .gebiet: if let a = s.area { gebiet(a) }
        case .unterwegs: if let r = s.rec { unterwegs(r) }
        case .lawine: if let l = s.law { lawine(l, s.lawStufe(jetzt)) }
        case .aus: leer(tx.off)
        case .leer: leer(tx.pick)
        }
    }

    private func kopf(_ t: String, _ rechts: String = "") -> some View {
        HStack(spacing: 7) {
            FeldZeichen(tour: tour).frame(width: 18, height: 18)
            Text(t).font(.system(size: 13, weight: .bold))
            Spacer(minLength: 0)
            if !rechts.isEmpty { Text(rechts).font(.system(size: 12)).foregroundColor(f.grau).fixedSize() }
        }
    }

    private func paar(_ w: String, _ l: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(w).font(.system(size: 17, weight: .bold))
            Text(l).font(.system(size: 12)).foregroundColor(f.grau)
        }.fixedSize()
    }

    private func uhr(_ ms: Double) -> String {
        let d = DateFormatter(), t = FeldStand.datum(ms)
        d.locale = Locale(identifier: s.loc ?? "de-DE")
        if FeldStand.alpen.isDate(t, inSameDayAs: jetzt) { d.timeStyle = .short; d.dateStyle = .none } else { d.setLocalizedDateFormatFromTemplate("dM") }
        return d.string(from: t)
    }

    private func balken(_ z: [Int]?) -> some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Color(hex: 0x8294AE).opacity(0.3))
                if let z, z[1] > 0 { Capsule().fill(Color(hex: 0xFF5A1F)).frame(width: g.size.width * CGFloat(z[0]) / CGFloat(z[1])) }
            }
        }.frame(height: 7)
    }

    @ViewBuilder private func gebiet(_ a: FeldStand.Gebiet) -> some View {
        let gilt = FeldStand.aktuell(FeldStand.datum(a.chk), jetzt), z = gilt ? a.runs : nil
        let stand = gilt ? tx.at.replacingOccurrences(of: "{t}", with: uhr(a.at)) : ""
        let zahl = Text(z.map { String($0[0]) } ?? "–").font(.system(size: breit ? 36 : 44, weight: .heavy))
        let text = Text(z.map { tx.open.replacingOccurrences(of: "{b}", with: String($0[1])) } ?? tx.none).font(.system(size: 13))
        VStack(alignment: .leading, spacing: 0) {
            kopf(a.name, breit ? stand : "")
            Spacer(minLength: 0)
            if breit {
                HStack(alignment: .lastTextBaseline, spacing: 7) {
                    zahl.fixedSize()
                    text.foregroundColor(f.grau).minimumScaleFactor(0.75)
                    Spacer(minLength: 4)
                    if gilt, let l = a.lifts { paar(String(l[0]), tx.lifts) }
                    if gilt, let n = a.snow { paar("\(n) \(tx.cm)", tx.snow).padding(.leading, 7) }
                }
                Spacer(minLength: 0)
                balken(z)
                Spacer(minLength: 0)
                Link(destination: URL(string: "skiroute-feld://plan")!) {
                    Text(tx.plan).font(.system(size: 15, weight: .bold)).foregroundColor(.white).frame(maxWidth: .infinity).frame(height: 40)
                        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color(hex: 0xC2410C)))
                }
            } else {
                zahl
                text.lineLimit(2).minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                balken(z)
                Spacer(minLength: 0)
                Text(stand).font(.system(size: 12)).foregroundColor(f.grau)
            }
        }
    }

    private func naechstes(_ r: FeldStand.Fahrt) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            if r.ref != nil { Text(tx.next).font(.system(size: 12)).foregroundColor(f.grau) }
            HStack(spacing: 8) {
                if let n = r.ref {
                    Text(n).font(.system(size: 14, weight: .heavy)).foregroundColor(.white).padding(.horizontal, 5).frame(minWidth: 26, minHeight: 26)
                        .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Color(css: r.col, sonst: 0x2563EB))).fixedSize()
                }
                Text(r.name).font(.system(size: breit ? 17 : 15, weight: .bold)).lineLimit(2).minimumScaleFactor(0.8)
            }
        }
    }

    @ViewBuilder private func unterwegs(_ r: FeldStand.Fahrt) -> some View {
        if breit {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 0) {
                    kopf(tx.rec + " · " + uhr(r.at))
                    Spacer(minLength: 0)
                    naechstes(r)
                    Spacer(minLength: 0)
                    HStack(spacing: 16) { paar(r.dist, tx.dist); paar(r.hm, r.hmL) }
                }.frame(maxWidth: .infinity, alignment: .leading)
                if let k = r.map { FeldKarte(k: k).frame(width: 112).background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(f.flaeche)) }
            }
        } else {
            VStack(alignment: .leading, spacing: 0) {
                kopf(tx.rec)
                Spacer(minLength: 0)
                naechstes(r)
                Spacer(minLength: 0)
                Text(uhr(r.at) + " · " + r.dist).font(.system(size: 13)).foregroundColor(f.grau)
            }
        }
    }

    private func lawine(_ l: FeldStand.Lawine, _ lv: Int) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            kopf(tx.law)
            Spacer(minLength: 0)
            HStack(spacing: 10) {
                Text(lv == 0 ? "?" : String(lv)).font(.system(size: 26, weight: .heavy)).foregroundColor(lv == 0 || lv >= 4 ? .white : Color(hex: 0x1C1300)).frame(width: 46, height: 46)
                    .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color(hex: [0x64748B, 0xCCFF66, 0xFFFF00, 0xFF9900, 0xD90000, 0x7F1D1D][lv])))
                Text(lv == 0 ? tx.unknown : tx.lv.indices.contains(lv - 1) ? tx.lv[lv - 1] : "").font(.system(size: breit ? 19 : 16, weight: .bold)).lineLimit(2).minimumScaleFactor(0.7)
            }
            Spacer(minLength: 0)
            Text(l.name + "\n" + (lv == 0 ? tx.lawNone : FeldStand.abends(jetzt) ? tx.tomorrow : tx.today)).font(.system(size: 12)).foregroundColor(f.grau).lineLimit(2).minimumScaleFactor(0.8)
        }
    }

    private func leer(_ t: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            kopf(name)
            Spacer(minLength: 0)
            Text(t.isEmpty ? "Öffne die App und schalte das Feld unter Profil ein." : t).font(.system(size: 14)).lineLimit(5).minimumScaleFactor(0.8).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
    }
}

/// App-Zeichen, gezeichnet wie icon.svg
struct FeldZeichen: View {
    let tour: Bool
    var body: some View {
        Canvas { c, g in
            let k = g.width / 512
            func form(_ p: [(CGFloat, CGFloat)]) -> Path { var w = Path(); w.addLines(p.map { CGPoint(x: $0.0 * k, y: $0.1 * k) }); w.closeSubpath(); return w }
            c.fill(Path(roundedRect: CGRect(origin: .zero, size: g), cornerRadius: 112 * k), with: .color(Color(hex: tour ? 0x08171A : 0x0B1220)))
            c.fill(form([(60, 400), (200, 170), (260, 260), (310, 190), (452, 400)]), with: .color(Color(hex: tour ? 0x0F8C82 : 0xFF5A1F)))
            c.fill(form([(200, 170), (160, 236), (200, 216), (230, 246)]), with: .color(.white))
            c.fill(form([(310, 190), (285, 225), (315, 213), (337, 233)]), with: .color(.white))
        }.accessibilityHidden(true)
    }
}

/// Kleine Karte der Runde: gepunktet = gefahren oder Lift, farbig = Pisten, Punkt = du
struct FeldKarte: View {
    let k: FeldStand.Karte
    var body: some View {
        Canvas { c, g in
            let rand: CGFloat = 14, b = min(g.width, g.height) - 2 * rand, ox = (g.width - b) / 2, oy = (g.height - b) / 2
            func pt(_ x: Int, _ y: Int) -> CGPoint { CGPoint(x: ox + CGFloat(x) * b / 1000, y: oy + CGFloat(y) * b / 1000) }
            for farbig in [false, true] {
                for l in k.lines where l.c.isEmpty != farbig {
                    var w = Path()
                    w.addLines(stride(from: 0, to: l.p.count - 1, by: 2).map { pt(l.p[$0], l.p[$0 + 1]) })
                    c.stroke(w, with: .color(Color(css: l.c, sonst: 0x8294AE)), style: StrokeStyle(lineWidth: farbig ? 4.5 : 2.5, lineCap: .round, lineJoin: .round, dash: farbig ? [] : [1, 5]))
                }
            }
            if let p = k.pos, p.count == 2 {
                let m = pt(p[0], p[1])
                for (r, col) in [(12, Color(hex: 0xFF5A1F).opacity(0.3)), (8, .white), (5.8, Color(hex: 0xFF5A1F))] as [(CGFloat, Color)] {
                    c.fill(Path(ellipseIn: CGRect(x: m.x - r, y: m.y - r, width: 2 * r, height: 2 * r)), with: .color(col))
                }
            }
        }.accessibilityHidden(true)
    }
}
