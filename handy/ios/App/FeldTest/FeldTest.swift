// Prüft Regeln und Aussehen des Felds auf einem Mac, ohne iPhone. Aufruf im Ordner handy/ios/App:
// swiftc -parse-as-library Feld/FeldStand.swift Feld/FeldAnsicht.swift FeldTest/FeldTest.swift -o /tmp/feldtest && /tmp/feldtest bilder
import AppKit
import SwiftUI

@main @MainActor
struct FeldTest {
    static var bad = 0
    static func check(_ n: String, _ ok: Bool) { if !ok { bad += 1 }; print(ok ? "ok  " : "FAIL", n) }
    static func um(_ t: Int, _ h: Int, _ m: Int = 0) -> Date { FeldStand.alpen.date(from: DateComponents(year: 2027, month: 1, day: t, hour: h, minute: m))! }
    static func ms(_ d: Date) -> String { String(Int(d.timeIntervalSince1970 * 1000)) }

    static let tx = #"{"open":"von {b} Pisten offen","lifts":"Lifte","snow":"Neuschnee","plan":"Route für heute planen","rec":"Unterwegs","next":"Als Nächstes","dist":"Strecke","at":"Stand {t}","none":"Keine aktuelle Meldung","pick":"Öffne SkiRoute und such dein Skigebiet.","off":"Schalte das Feld in SkiRoute unter Profil ein.","cm":"cm","law":"Lawinenlage","lawNone":"Kein aktueller Bericht","unknown":"Unbekannt","today":"bis heute 17 Uhr","tomorrow":"bis morgen 17 Uhr","lv":["Gering","Mäßig","Erheblich","Groß","Sehr groß"]}"#
    static func stand(_ mehr: String, _ thema: String = "auto") -> FeldStand { .lesen("{\"v\":1,\"on\":true,\"mode\":\"auto\",\"loc\":\"de-DE\",\"theme\":\"\(thema)\",\"tx\":\(tx),\(mehr)}") }
    static func gebiet(_ d: Date) -> String { "\"app\":\"ski\",\"law\":null,\"area\":{\"id\":\"skiwelt\",\"name\":\"SkiWelt\",\"runs\":[193,224],\"lifts\":[82,83],\"snow\":12,\"at\":\(ms(d)),\"chk\":\(ms(d))}" }
    static func fahrt(_ d: Date) -> String { "\"rec\":{\"at\":\(ms(d)),\"ref\":\"42a\",\"col\":\"#dc2626\",\"name\":\"Brandstadl Talabfahrt\",\"dist\":\"18 km\",\"hm\":\"3.210 m\",\"hmL\":\"bergab\",\"map\":{\"lines\":[{\"c\":\"\",\"p\":[150,900,100,500,250,150,500,50]},{\"c\":\"#dc2626\",\"p\":[500,50,750,200,900,450]},{\"c\":\"#3b74f0\",\"p\":[900,450,600,800,150,900]}],\"pos\":[500,50]}}" }
    static func lawine(_ tag: String) -> String { "\"app\":\"tour\",\"area\":null,\"law\":{\"home\":\"AT-07-17\",\"ids\":[\"AT-07-17\",\"AT-07-18\"],\"name\":\"Kitzbüheler Alpen Ost\",\"lv\":3,\"day\":\"\(tag)\"}" }

    static func main() throws {
        check("Meldung von heute gilt", FeldStand.aktuell(um(2, 8, 20), um(2, 16)))
        check("Vor 10 Uhr zählt die letzte von gestern", FeldStand.aktuell(um(1, 13, 40), um(2, 9, 30)) && !FeldStand.aktuell(um(1, 13, 40), um(2, 10)))
        let law = stand(lawine("2027-01-02"))
        check("Lawinenstufe verfällt um 17 Uhr", law.lawStufe(um(2, 16, 59)) == 3 && law.lawStufe(um(2, 17)) == 0)
        check("Höchste Stufe, keine ähnlich heißende Region", law.stufe(["AT-07-17": 2, "AT-07-17:high": 3, "AT-07-18:low": 1, "AT-07-1": 5, "AT-07-170": 5]) == 3)
        check("Eigene Region fehlt: unbekannt", law.stufe(["AT-07-18": 4]) == 0)

        func lies<T: Decodable>(_ s: String, _ t: T.Type) throws -> T { try JSONDecoder().decode(t, from: Data(s.utf8)) }
        let r = try lies(#"{"id":"x","checked_at":"2027-01-02T13:43:26.772453+01:00","slopes":{"open":5,"total":9},"lifts":{"open":null,"total":4},"snow":{"fresh_cm":null}}"#, FeldStand.Eintrag.self)
        let d = try lies(#"{"fetched_at":"2027-01-02T13:40:00+01:00","slopes":[{"status":"open"},{"status":"closed"},{"status":"unknown"}]}"#, FeldStand.Einzeln.self)
        var s = stand(gebiet(um(1, 9)))
        check("Summen übernommen", s.gebiet(r, nil, um(2, 14)) && s.area?.runs == [5, 9] && s.area?.lifts == nil && s.area?.snow == nil)
        check("Einzelmeldungen gezählt", s.gebiet(r, d, um(2, 14)) && s.area?.runs == [1, 2])
        check("Alte Meldung ändert nichts", !s.gebiet(r, d, um(3, 14)))

        let b = stand(gebiet(um(2, 13, 40)) + "," + fahrt(um(2, 13, 50)))
        check("Unterwegs hat Vorrang, eine vergessene Aufnahme nicht", b.art(um(2, 14)) == .unterwegs && b.art(um(2, 17)) == .gebiet)
        check("Ohne Stand ist das Feld aus", FeldStand.lesen(nil).art(um(2, 14)) == .aus && stand("\"app\":\"ski\"").art(um(2, 14)) == .leer)
        check("Wechsel ohne Netz vorgemerkt", b.wechsel(um(2, 14)).contains(um(2, 17)) && b.wechsel(um(2, 14)).contains(um(3, 10)))

        guard CommandLine.arguments.count > 1 else { exit(bad == 0 ? 0 : 1) }
        let ordner = URL(fileURLWithPath: CommandLine.arguments[1]); try FileManager.default.createDirectory(at: ordner, withIntermediateDirectories: true)
        let arten = [gebiet(um(2, 13, 40)), gebiet(um(1, 13, 40)), "\"app\":\"ski\"," + fahrt(um(2, 13, 50)), lawine("2027-01-02"), lawine("2027-01-01"), "\"app\":\"ski\""]
        let blatt = VStack(spacing: 14) {
            ForEach(arten.indices, id: \.self) { i in
                HStack(spacing: 14) {
                    ForEach(0..<4, id: \.self) { j in
                        let s = stand(arten[i], j < 2 ? "dark" : "light")
                        FeldAnsicht(s: s, jetzt: um(2, 14), breit: j % 2 == 0, name: "SkiRoute").frame(width: j % 2 == 0 ? 338 : 158, height: 158)
                            .background(FeldFarben(nacht: j < 2, tour: s.app == "tour").grund).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    }
                }
            }
        }.padding(14).background(Color(hex: 0xA0B0C4))
        let k = ImageRenderer(content: blatt); k.scale = 1.5
        let png = k.cgImage.flatMap { NSBitmapImageRep(cgImage: $0).representation(using: .png, properties: [:]) }
        check("Gezeichnet", png != nil); try png?.write(to: ordner.appendingPathComponent("feld-iphone.png"))
        exit(bad == 0 ? 0 : 1)
    }
}
