import SwiftUI
import Capacitor

/// Bridge view controller that registers OpticSense's in-app native plugins
/// and ensures native 120Hz vertical momentum scrolling is always enabled.
class OpticBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(LiveShootPlugin())
        if let scrollView = webView?.scrollView {
            scrollView.isScrollEnabled = true
            scrollView.bounces = true
            scrollView.alwaysBounceVertical = true
            scrollView.showsVerticalScrollIndicator = false
        }
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        OpticBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
