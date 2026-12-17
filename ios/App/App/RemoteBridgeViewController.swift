import UIKit
import Capacitor

/// CompanionLan 플러그인을 앱 시작 때 등록한다.
class RemoteBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(CompanionLanPlugin())
    }
}
