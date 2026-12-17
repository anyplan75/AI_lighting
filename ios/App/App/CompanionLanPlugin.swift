import Foundation
import Capacitor
import WebKit
import Darwin

/// 같은 Wi-Fi Companion 탐색과 앱 안 /remote/ 열기.
/// 토큰은 호출 때 받은 값만 쓰고 코드에 두지 않는다.
@objc(CompanionLanPlugin)
public class CompanionLanPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CompanionLanPlugin"
    public let jsName = "CompanionLan"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "discover", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openRemote", returnType: CAPPluginReturnPromise),
    ]

    private let port = 3920

    @objc func discover(_ call: CAPPluginCall) {
        DispatchQueue.global(qos: .userInitiated).async {
            let hosts = self.scanCompanions()
            let preferred = hosts.first(where: { !$0.contains("127.0.0.1") && !$0.contains("localhost") }) ?? hosts.first
            call.resolve([
                "hosts": hosts,
                "host": preferred as Any,
            ])
        }
    }

    @objc func connect(_ call: CAPPluginCall) {
        guard let hostRaw = call.getString("host"), !hostRaw.isEmpty else {
            call.reject("호스트 필요")
            return
        }
        guard let token = call.getString("token"), !token.isEmpty else {
            call.reject("토큰 필요")
            return
        }
        guard let origin = normalizeOrigin(hostRaw), isAllowedCompanionOrigin(origin) else {
            call.reject("허용되지 않은 Companion 주소")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            if !self.probe(origin) {
                call.reject("Companion에 닿지 않습니다")
                return
            }
            if !self.probeTally(origin, token: token) {
                call.reject("토큰이 맞지 않습니다")
                return
            }
            DispatchQueue.main.async {
                self.loadRemote(origin: origin, token: token, call: call)
            }
        }
    }

    @objc func openRemote(_ call: CAPPluginCall) {
        guard let hostRaw = call.getString("host"), !hostRaw.isEmpty else {
            call.reject("호스트 필요")
            return
        }
        guard let token = call.getString("token"), !token.isEmpty else {
            call.reject("토큰 필요")
            return
        }
        guard let origin = normalizeOrigin(hostRaw), isAllowedCompanionOrigin(origin) else {
            call.reject("허용되지 않은 Companion 주소")
            return
        }

        DispatchQueue.main.async {
            self.loadRemote(origin: origin, token: token, call: call)
        }
    }

    private func loadRemote(origin: String, token: String, call: CAPPluginCall) {
        guard let url = URL(string: origin + "/remote/?app=1") else {
            call.reject("원격 주소 오류")
            return
        }
        guard let webView = self.bridge?.webView else {
            call.reject("화면 없음")
            return
        }
        let tokenJSON: String
        if let data = try? JSONEncoder().encode(token),
           let encoded = String(data: data, encoding: .utf8) {
            tokenJSON = encoded
        } else {
            call.reject("토큰 처리 실패")
            return
        }
        let source = "try{localStorage.setItem('ailighting.companionToken', \(tokenJSON));}catch(e){}"
        let script = WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        webView.configuration.userContentController.addUserScript(script)
        UserDefaults.standard.set(origin, forKey: "ailighting.companionHost")
        webView.load(URLRequest(url: url))
        call.resolve(["ok": true, "url": url.absoluteString])
    }

    private func scanCompanions() -> [String] {
        var found: [String] = []
        let saved = UserDefaults.standard.string(forKey: "ailighting.companionHost")
        if let saved, probe(saved) {
            found.append(normalizeOrigin(saved) ?? saved)
        }
        if probe("http://127.0.0.1:\(port)") {
            let loop = "http://127.0.0.1:\(port)"
            if !found.contains(loop) { found.append(loop) }
        }
        guard let ip = wifiIPv4(), isPrivateLanIPv4(ip) else { return found }
        let prefix = ip.split(separator: ".").dropLast().joined(separator: ".")
        let selfLast = ip.split(separator: ".").last.flatMap { Int($0) } ?? -1
        let group = DispatchGroup()
        let lock = NSLock()
        let queue = DispatchQueue(label: "ailighting.companion.scan", attributes: .concurrent)
        let sem = DispatchSemaphore(value: 32)
        for last in 1...254 {
            if last == selfLast { continue }
            let host = "http://\(prefix).\(last):\(port)"
            group.enter()
            queue.async {
                sem.wait()
                let ok = self.probe(host)
                sem.signal()
                if ok {
                    lock.lock()
                    if !found.contains(host) { found.append(host) }
                    lock.unlock()
                }
                group.leave()
            }
        }
        _ = group.wait(timeout: .now() + 8)
        return found
    }

    private func probe(_ origin: String) -> Bool {
        guard let base = normalizeOrigin(origin),
              let url = URL(string: base + "/api/health") else { return false }
        var request = URLRequest(url: url, timeoutInterval: 0.8)
        request.httpMethod = "GET"
        let sem = DispatchSemaphore(value: 0)
        var ok = false
        URLSession.shared.dataTask(with: request) { data, response, _ in
            defer { sem.signal() }
            guard let http = response as? HTTPURLResponse, http.statusCode == 200, let data else { return }
            guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
            ok = (json["ok"] as? Bool) == true && (json["companion"] as? Bool) == true
        }.resume()
        _ = sem.wait(timeout: .now() + 1.0)
        return ok
    }

    private func probeTally(_ origin: String, token: String) -> Bool {
        guard let url = URL(string: origin + "/api/tally") else { return false }
        var request = URLRequest(url: url, timeoutInterval: 2.0)
        request.httpMethod = "GET"
        request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        request.setValue(token, forHTTPHeaderField: "X-Companion-Token")
        let sem = DispatchSemaphore(value: 0)
        var ok = false
        URLSession.shared.dataTask(with: request) { _, response, _ in
            defer { sem.signal() }
            ok = (response as? HTTPURLResponse)?.statusCode == 200
        }.resume()
        _ = sem.wait(timeout: .now() + 2.2)
        return ok
    }

    private func wifiIPv4() -> String? {
        var address: String?
        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddr) == 0, let first = ifaddr else { return nil }
        defer { freeifaddrs(ifaddr) }
        var ptr: UnsafeMutablePointer<ifaddrs>? = first
        while let current = ptr {
            let flags = Int32(current.pointee.ifa_flags)
            let name = String(cString: current.pointee.ifa_name)
            if (flags & IFF_UP) != 0,
               (flags & IFF_LOOPBACK) == 0,
               name == "en0" || name.hasPrefix("en"),
               let sa = current.pointee.ifa_addr,
               sa.pointee.sa_family == UInt8(AF_INET) {
                var hostname = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                getnameinfo(sa, socklen_t(sa.pointee.sa_len), &hostname, socklen_t(hostname.count), nil, 0, NI_NUMERICHOST)
                let ip = String(cString: hostname)
                if isPrivateLanIPv4(ip) {
                    address = ip
                    if name == "en0" { break }
                }
            }
            ptr = current.pointee.ifa_next
        }
        return address
    }

    private func normalizeOrigin(_ raw: String) -> String? {
        var value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if value.isEmpty { return nil }
        if !value.lowercased().hasPrefix("http://") && !value.lowercased().hasPrefix("https://") {
            value = "http://" + value
        }
        guard var parts = URLComponents(string: value) else { return nil }
        if parts.port == nil { parts.port = port }
        guard let host = parts.host, let scheme = parts.scheme else { return nil }
        return "\(scheme)://\(host):\(parts.port ?? port)"
    }

    private func isAllowedCompanionOrigin(_ origin: String) -> Bool {
        guard let host = URL(string: origin)?.host else { return false }
        return host == "localhost" || isPrivateLanIPv4(host)
    }

    private func isPrivateLanIPv4(_ ip: String) -> Bool {
        if ip == "127.0.0.1" { return true }
        let parts = ip.split(separator: ".").compactMap { Int($0) }
        guard parts.count == 4, parts.allSatisfy({ $0 >= 0 && $0 <= 255 }) else { return false }
        if parts[0] == 10 { return true }
        if parts[0] == 192 && parts[1] == 168 { return true }
        if parts[0] == 172 && parts[1] >= 16 && parts[1] <= 31 { return true }
        return false
    }
}
