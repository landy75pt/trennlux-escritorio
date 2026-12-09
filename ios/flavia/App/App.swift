// App iPhone da FP Aesthetic (Flávia Pereira, Wetzikon).
// Abre a app da Flávia (https://flaviapereira.taskio.ch/salao) num WKWebView com dados persistentes,
// com ecrã próprio sem internet, puxar para atualizar e ligações externas (telefone, WhatsApp, Instagram, mapas) fora da app.
import UIKit
import WebKit

enum Config {
    static let host = "flaviapereira.taskio.ch"
    static let start = URL(string: "https://flaviapereira.taskio.ch/salao")!
    static let areia = UIColor(red: 0xEC/255, green: 0xDA/255, blue: 0xC7/255, alpha: 1)
    static let preto = UIColor(red: 0x04/255, green: 0x03/255, blue: 0x01/255, alpha: 1)
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let w = UIWindow(frame: UIScreen.main.bounds)
        w.rootViewController = WebViewController()
        w.makeKeyAndVisible()
        window = w
        return true
    }
}

final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!
    private let offline = OfflineView()
    private let refresh = UIRefreshControl()

    private var fundo: UIColor { UIColor { $0.userInterfaceStyle == .dark ? Config.preto : Config.areia } }

    override func loadView() {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        cfg.allowsInlineMediaPlayback = true
        cfg.applicationNameForUserAgent = "FPAestheticApp/1.0 Mobile/15E148"
        // Dentro da app: a página comporta-se como app instalada (sem o convite «Instale a app»).
        let js = """
        try{Object.defineProperty(navigator,'standalone',{get:()=>true})}catch(e){}
        (function(){const m=window.matchMedia.bind(window);window.matchMedia=q=>/display-mode:\\s*standalone/.test(q)?{matches:true,media:q,onchange:null,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){},dispatchEvent(){return false}}:m(q)})();
        document.documentElement.classList.add('app-ios');
        """
        cfg.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let css = "var s=document.createElement('style');s.textContent='#inst{display:none!important}';document.head.appendChild(s);"
        cfg.userContentController.addUserScript(WKUserScript(source: css, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.isOpaque = false
        web.backgroundColor = fundo
        web.scrollView.backgroundColor = fundo
        web.scrollView.contentInsetAdjustmentBehavior = .never
        if #available(iOS 16.4, *) { web.isInspectable = false }
        refresh.addTarget(self, action: #selector(recarregar), for: .valueChanged)
        web.scrollView.refreshControl = refresh
        let v = UIView()
        v.backgroundColor = fundo
        web.translatesAutoresizingMaskIntoConstraints = false
        v.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: v.safeAreaLayoutGuide.topAnchor),
            web.bottomAnchor.constraint(equalTo: v.safeAreaLayoutGuide.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: v.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: v.trailingAnchor),
        ])
        offline.translatesAutoresizingMaskIntoConstraints = false
        offline.isHidden = true
        offline.onRetry = { [weak self] in self?.carregar() }
        v.addSubview(offline)
        NSLayoutConstraint.activate([
            offline.topAnchor.constraint(equalTo: v.topAnchor),
            offline.bottomAnchor.constraint(equalTo: v.bottomAnchor),
            offline.leadingAnchor.constraint(equalTo: v.leadingAnchor),
            offline.trailingAnchor.constraint(equalTo: v.trailingAnchor),
        ])
        view = v
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        carregar()
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .default }

    private func carregar() {
        offline.isHidden = true
        if web.url == nil { web.load(URLRequest(url: Config.start)) } else { web.reload() }
    }

    @objc private func recarregar() { carregar() }

    // Só o endereço da Flávia fica dentro da app; o resto abre no Safari ou na app certa.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        let scheme = url.scheme?.lowercased() ?? ""
        if (scheme == "https" || scheme == "http") && url.host == Config.host { return decisionHandler(.allow) }
        if scheme == "about" || scheme == "blob" || scheme == "data" { return decisionHandler(.allow) }
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
    }

    // Janelas novas (target=_blank): fora da app.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if url.host == Config.host { webView.load(action.request) } else { UIApplication.shared.open(url) }
        }
        return nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        refresh.endRefreshing()
        offline.isHidden = true
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { falhou(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { falhou(error) }

    private func falhou(_ error: Error) {
        refresh.endRefreshing()
        let e = error as NSError
        if e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled { return }
        offline.isHidden = false
    }

    // Avisos e confirmações da página (por exemplo «Apagar?») como janelas do iPhone.
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let de = Locale.preferredLanguages.first?.hasPrefix("de") == true
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: de ? "Abbrechen" : "Cancelar", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        a.addTextField { $0.text = defaultText }
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(a.textFields?.first?.text) })
        present(a, animated: true)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
}

// Ecrã sem internet, com o logótipo FP e as cores dela (PT ou DE conforme o iPhone).
final class OfflineView: UIView {
    var onRetry: (() -> Void)?
    override init(frame: CGRect) {
        super.init(frame: frame)
        let de = Locale.preferredLanguages.first?.hasPrefix("de") == true
        let tinta = UIColor { $0.userInterfaceStyle == .dark ? Config.areia : Config.preto }
        backgroundColor = UIColor { $0.userInterfaceStyle == .dark ? Config.preto : Config.areia }
        let fp = UILabel()
        fp.text = "FP"
        fp.font = UIFont(name: "Didot", size: 72) ?? .systemFont(ofSize: 72, weight: .light)
        fp.textColor = tinta
        let nome = UILabel()
        nome.text = "A E S T H E T I C S"
        nome.font = .systemFont(ofSize: 12, weight: .medium)
        nome.textColor = tinta
        let titulo = UILabel()
        titulo.text = de ? "Keine Internetverbindung" : "Sem ligação à internet"
        titulo.font = UIFont(name: "Didot", size: 24) ?? .systemFont(ofSize: 24)
        titulo.textColor = tinta
        let texto = UILabel()
        texto.text = de ? "Bitte prüfen Sie WLAN oder mobile Daten und versuchen Sie es erneut." : "Confirme o Wi-Fi ou os dados móveis e tente de novo."
        texto.font = .systemFont(ofSize: 16)
        texto.textColor = tinta.withAlphaComponent(0.7)
        texto.numberOfLines = 0
        texto.textAlignment = .center
        var bc = UIButton.Configuration.filled()
        bc.title = de ? "Erneut versuchen" : "Tentar de novo"
        bc.baseBackgroundColor = tinta
        bc.baseForegroundColor = UIColor { $0.userInterfaceStyle == .dark ? Config.preto : Config.areia }
        bc.cornerStyle = .capsule
        bc.contentInsets = NSDirectionalEdgeInsets(top: 14, leading: 28, bottom: 14, trailing: 28)
        let b = UIButton(configuration: bc, primaryAction: UIAction { [weak self] _ in self?.onRetry?() })
        let s = UIStackView(arrangedSubviews: [fp, nome, titulo, texto, b])
        s.axis = .vertical
        s.alignment = .center
        s.spacing = 14
        s.setCustomSpacing(36, after: nome)
        s.setCustomSpacing(28, after: texto)
        s.translatesAutoresizingMaskIntoConstraints = false
        addSubview(s)
        NSLayoutConstraint.activate([
            s.centerYAnchor.constraint(equalTo: centerYAnchor),
            s.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 32),
            s.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -32),
        ])
    }
    required init?(coder: NSCoder) { fatalError() }
}
