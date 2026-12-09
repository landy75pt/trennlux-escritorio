import SwiftUI
import Capacitor
import LocalAuthentication
import UIKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        SalaoBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Regista o plugin próprio da app do salão na ponte do Capacitor.
class SalaoBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(SalaoNativePlugin())
    }
}

/// Funções nativas usadas pela página https://flaviapereira.taskio.ch/salao quando aberta dentro da app:
/// - Face ID / Touch ID (LocalAuthentication), em vez do WebAuthn do Safari;
/// - apagar a bolinha vermelha do ícone.
@objc(SalaoNativePlugin)
public class SalaoNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SalaoNativePlugin"
    public let jsName = "SalaoNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "biometry", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearBadge", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBadge", returnType: CAPPluginReturnPromise),
    ]

    /// { available: Bool, kind: "faceId" | "touchId" | "none" }
    @objc func biometry(_ call: CAPPluginCall) {
        let context = LAContext()
        var error: NSError?
        let available = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
        let kind: String
        switch context.biometryType {
        case .faceID: kind = "faceId"
        case .touchID: kind = "touchId"
        default: kind = "none"
        }
        call.resolve(["available": available, "kind": kind])
    }

    /// { ok: Bool } — pede Face ID (com recurso ao código do iPhone se o Face ID falhar).
    @objc func authenticate(_ call: CAPPluginCall) {
        let context = LAContext()
        context.localizedCancelTitle = call.getString("cancel")
        let reason = call.getString("reason") ?? "FP Aesthetic"
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { ok, _ in
            call.resolve(["ok": ok])
        }
    }

    @objc func clearBadge(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if #available(iOS 16.0, *) {
                UNUserNotificationCenter.current().setBadgeCount(0)
            } else {
                UIApplication.shared.applicationIconBadgeNumber = 0
            }
            call.resolve()
        }
    }

    /// { n: Int } — número na bolinha do ícone (pedidos de marcação por responder); 0 apaga.
    @objc func setBadge(_ call: CAPPluginCall) {
        let n = max(0, call.getInt("n") ?? 0)
        DispatchQueue.main.async {
            if #available(iOS 16.0, *) {
                UNUserNotificationCenter.current().setBadgeCount(n)
            } else {
                UIApplication.shared.applicationIconBadgeNumber = n
            }
            call.resolve()
        }
    }
}
