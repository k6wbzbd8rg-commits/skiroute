import Foundation

/// Was im Feld auf dem Startbildschirm steht. Den Stand legt feld.js ab.
/// Gleiche Regeln wie Feld.java auf Android: Veraltetes wird nie als aktuell gezeigt.
struct FeldStand: Codable, Equatable {
    struct Gebiet: Codable, Equatable { var id: String, name: String, runs: [Int]?, lifts: [Int]?, snow: Int?, at: Double, chk: Double }
    struct Lawine: Codable, Equatable { var home: String, ids: [String], name: String, lv: Int, day: String }
    struct Linie: Codable, Equatable { var c: String, p: [Int] }
    struct Karte: Codable, Equatable { var lines: [Linie], pos: [Int]? }
    struct Fahrt: Codable, Equatable { var at: Double, ref: String?, col: String?, name: String, dist: String, hm: String, hmL: String, map: Karte? }
    struct Texte: Codable, Equatable {
        var open = "", lifts = "", snow = "", plan = "", rec = "", next = "", dist = "", at = "{t}", none = "", pick = "", off = "", cm = "cm"
        var law = "", lawNone = "", unknown = "", today = "", tomorrow = "", lv: [String] = []
    }
    enum Art { case aus, leer, gebiet, unterwegs, lawine }

    var app = "ski", on = false, mode: String?, theme: String?, loc: String?, tx: Texte?, area: Gebiet?, law: Lawine?, rec: Fahrt?

    static let gruppe = "group." + (Bundle.main.bundleIdentifier ?? "").replacingOccurrences(of: ".feld", with: "")
    static var speicher: UserDefaults? { UserDefaults(suiteName: gruppe) }

    static func lesen(_ json: String?) -> FeldStand {
        json.flatMap { try? JSONDecoder().decode(FeldStand.self, from: Data($0.utf8)) } ?? FeldStand()
    }

    static let alpen: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Europe/Vienna")!; return c }()
    static func datum(_ ms: Double) -> Date { Date(timeIntervalSince1970: ms / 1000) }

    func art(_ now: Date) -> Art {
        if !on { return .aus }
        if mode != "area", let r = rec, now.timeIntervalSince(Self.datum(r.at)) < 3 * 3600 { return .unterwegs }
        if app == "tour" { return law == nil ? .leer : .lawine }
        return area == nil ? .leer : .gebiet
    }

    /// Meldung von LiftRadar: ab 10 Uhr muss sie von heute sein, davor zählt auch die letzte von gestern.
    static func aktuell(_ d: Date, _ now: Date) -> Bool {
        d.timeIntervalSince1970 > 0 && now.timeIntervalSince(d) <= 24 * 3600 && (alpen.isDate(d, inSameDayAs: now) || alpen.component(.hour, from: now) < 10)
    }

    static func abends(_ now: Date) -> Bool { alpen.component(.hour, from: now) >= 17 }

    /// Berichte gelten von 17 Uhr bis 17 Uhr und heißen nach dem Tag, an dem sie enden.
    static func lawTag(_ now: Date) -> String {
        let d = alpen.dateComponents([.year, .month, .day], from: abends(now) ? alpen.date(byAdding: .day, value: 1, to: now)! : now)
        return String(format: "%04d-%02d-%02d", d.year!, d.month!, d.day!)
    }

    /// 0 heißt: unbekannt.
    func lawStufe(_ now: Date) -> Int { law.map { $0.day == Self.lawTag(now) && (1...5).contains($0.lv) ? $0.lv : 0 } ?? 0 }

    /// Wann sich die Anzeige von selbst ändern muss, auch wenn kein Netz da ist: Mitternacht, 10 und 17 Uhr, Ende einer vergessenen Aufnahme.
    func wechsel(_ now: Date) -> [Date] {
        var l = [0, 10, 17].compactMap { Self.alpen.nextDate(after: now, matching: DateComponents(hour: $0, minute: 0, second: 0), matchingPolicy: .nextTime) }
        if let r = rec { l.append(Self.datum(r.at).addingTimeInterval(3 * 3600 + 1)) }
        if let a = area { l.append(Self.datum(a.chk).addingTimeInterval(24 * 3600 + 1)) }
        return l.filter { $0 > now }.sorted()
    }

    // MARK: Nachholen, wenn die App zu ist

    struct Uebersicht: Decodable { var resorts: [Eintrag] }
    struct Summe: Decodable { var open: Int?, total: Int? }
    struct Schnee: Decodable { var fresh_cm: Double? }
    struct Eintrag: Decodable { var id: String, checked_at: String?, details: String?, slopes: Summe?, lifts: Summe?, snow: Schnee? }
    struct Teil: Decodable { var status: String? }
    struct Einzeln: Decodable { var updated_at: String?, fetched_at: String?, slopes: [Teil]?, lifts: [Teil]? }
    struct Stufen: Decodable { var maxDangerRatings: [String: Int] }

    static func zeit(_ iso: String?) -> Date? {
        guard let s = iso?.replacingOccurrences(of: "\\.\\d+", with: "", options: .regularExpression) else { return nil }
        return ISO8601DateFormatter().date(from: s)
    }

    private static func zahl(_ l: [Teil]?, _ s: Summe?) -> [Int]? {
        let known = (l ?? []).filter { ($0.status ?? "unknown") != "unknown" }
        if !known.isEmpty { return [known.filter { $0.status == "open" }.count, known.count] }
        if let o = s?.open, let t = s?.total, t > 0 { return [o, t] }
        return nil
    }

    /// Neue Meldung übernehmen. Gezählt wird wie in feldAreaOf (feld.js). false: nichts Aktuelles dabei.
    mutating func gebiet(_ r: Eintrag, _ d: Einzeln?, _ now: Date) -> Bool {
        guard var a = area else { return false }
        let upd = Self.zeit(d?.updated_at), got = Self.zeit(d?.fetched_at), chk = Self.zeit(r.checked_at)
        let nutzbar = got.map { Self.aktuell($0, now) } == true && !(upd.map { now.timeIntervalSince($0) >= 30 * 3600 } ?? false)
        let summen = chk.map { Self.aktuell($0, now) } == true && (d == nil || nutzbar)
        let einzeln = nutzbar && !((d?.slopes ?? []).isEmpty && (d?.lifts ?? []).isEmpty)
        guard summen || einzeln, let c = einzeln ? got : chk else { return false }
        a.runs = Self.zahl(einzeln ? d?.slopes : nil, summen ? r.slopes : nil)
        a.lifts = Self.zahl(einzeln ? d?.lifts : nil, summen ? r.lifts : nil)
        a.snow = summen ? r.snow?.fresh_cm.flatMap { $0 > 0 ? Int($0.rounded()) : nil } : nil
        a.chk = c.timeIntervalSince1970 * 1000
        a.at = (einzeln ? upd ?? c : c).timeIntervalSince1970 * 1000
        area = a
        return true
    }

    /// Höchste Stufe in allen Regionen, die am Ort zählen. Fehlt die eigene Region, gibt es keine Angabe (0).
    func stufe(_ m: [String: Int]) -> Int {
        guard let l = law else { return 0 }
        var top = 0, eigene = false
        for (k, v) in m where (1...5).contains(v) {
            let id = String(k.split(separator: ":")[0])
            if l.ids.contains(id) { top = max(top, v); if id == l.home { eigene = true } }
        }
        return eigene ? top : 0
    }

    private static func holen<T: Decodable>(_ u: String, _ t: T.Type) async -> T? {
        guard let url = URL(string: u), let (d, r) = try? await URLSession.shared.data(for: URLRequest(url: url, timeoutInterval: 8)), (r as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }

    func nachgeholt(_ now: Date) async -> FeldStand {
        var s = self
        guard on else { return s }
        if app == "tour" {
            let tag = Self.lawTag(now)
            guard law != nil, let m = await Self.holen("https://static.avalanche.report/eaws_bulletins/\(tag)/\(tag).ratings.json", Stufen.self) else { return s }
            let lv = stufe(m.maxDangerRatings)
            if lv > 0 { s.law?.lv = lv; s.law?.day = tag }
        } else if let id = area?.id {
            let base = "https://liftradar.eu/"
            guard let r = await Self.holen(base + "json/index.json", Uebersicht.self)?.resorts.first(where: { $0.id == id }) else { return s }
            var d: Einzeln?
            if let p = r.details, p.range(of: "^[\\w./-]+$", options: .regularExpression) != nil { d = await Self.holen(base + p, Einzeln.self) }
            _ = s.gebiet(r, d, now)
        }
        return s
    }
}
